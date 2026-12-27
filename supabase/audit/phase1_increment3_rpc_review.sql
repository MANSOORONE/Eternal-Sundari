-- PROPOSED 021, REVIEW ONLY. Do not execute. Requires approved 001–020.
-- No configuration is enabled or seeded; service-role only, SECURITY INVOKER.
BEGIN;
ALTER TABLE public.orders ADD COLUMN reconciliation_required boolean NOT NULL DEFAULT false;
-- Explicit accountant-reviewed tax policy required; no inferred GST rates.
CREATE TABLE public.phase1_checkout_policy(
 singleton boolean PRIMARY KEY DEFAULT true CHECK(singleton),
 launch_category_id uuid NOT NULL REFERENCES public.categories(id),
 seller_state text NOT NULL CHECK(seller_state IN ('Telangana','Andhra Pradesh')),
 fees_tax_category uuid REFERENCES public.tax_categories(id),
 enabled boolean NOT NULL DEFAULT false
);
ALTER TABLE public.phase1_checkout_policy ENABLE ROW LEVEL SECURITY;
REVOKE ALL ON public.phase1_checkout_policy FROM PUBLIC,anon,authenticated,service_role;
GRANT SELECT,INSERT,UPDATE ON public.phase1_checkout_policy TO service_role;

-- Rates use region 'intra' or 'inter' (proposal requiring accountant signoff).
CREATE FUNCTION public.phase1_tax_breakdown(p_category uuid,p_region text,p_gross numeric)
RETURNS jsonb LANGUAGE plpgsql SECURITY INVOKER SET search_path='' AS $$
DECLARE rates jsonb; rate_sum numeric; tax_total numeric; n integer; distinct_n integer;
BEGIN
 SELECT jsonb_agg(jsonb_build_object('component',r.component,'rate',r.rate) ORDER BY r.component),
        sum(r.rate),count(*),count(DISTINCT r.component)
 INTO rates,rate_sum,n,distinct_n
 FROM public.tax_rates r JOIN public.tax_categories c ON c.id=r.tax_category_id
 WHERE c.id=p_category AND c.active AND r.active AND r.region=p_region
 AND r.effective_from<=(now() AT TIME ZONE 'Asia/Kolkata')::date
 AND (r.effective_to IS NULL OR r.effective_to>(now() AT TIME ZONE 'Asia/Kolkata')::date);
 IF n=0 OR n<>distinct_n OR rate_sum>100 OR
    (p_region='intra' AND (NOT rates @> '[{"component":"CGST"}]' OR NOT rates @> '[{"component":"SGST"}]' OR rates @> '[{"component":"IGST"}]')) OR
    (p_region='inter' AND (NOT rates @> '[{"component":"IGST"}]' OR rates @> '[{"component":"CGST"}]' OR rates @> '[{"component":"SGST"}]'))
 THEN RAISE EXCEPTION 'ES_TAX_NOT_CONFIGURED'; END IF;
 tax_total:=round(p_gross*rate_sum/(100+rate_sum),2);
 RETURN jsonb_build_object('rate',rate_sum,'tax',tax_total,'components',rates);
END $$;

CREATE FUNCTION public.phase1_order_snapshot(p_order uuid)
RETURNS jsonb LANGUAGE sql SECURITY INVOKER SET search_path='' AS $$
 SELECT jsonb_build_object('id',o.id,'order_number',o.order_number,'order_status',o.order_status,
 'payment_status',o.payment_status,'payment_method',o.payment_method,'subtotal',o.subtotal,
 'discount',o.discount,'shipping',o.shipping,'cod_fee',o.cod_fee,'tax',o.tax,
 'grand_total',o.grand_total,'currency',o.currency,'placed_at',o.placed_at,
 'reconciliation_required',o.reconciliation_required,'expires_at',
 (SELECT min(r.expires_at) FROM public.inventory_reservations r JOIN public.order_items i ON i.id=r.order_item_id WHERE i.order_id=o.id AND r.status='held'))
 FROM public.orders o WHERE o.id=p_order
$$;

CREATE FUNCTION public.phase1_read_order(p_customer uuid,p_guest_hash text,p_order uuid)
RETURNS jsonb LANGUAGE plpgsql SECURITY INVOKER SET search_path='' AS $$
BEGIN
 PERFORM public.phase1_commerce_lock(p_customer,p_guest_hash);
 IF NOT EXISTS(SELECT 1 FROM public.orders o JOIN public.checkout_idempotency k ON k.order_id=o.id
 WHERE o.id=p_order AND ((p_customer IS NOT NULL AND o.customer_id=p_customer) OR
 (p_guest_hash IS NOT NULL AND k.owner_hash='guest:'||p_guest_hash AND o.customer_id IS NULL))) THEN
 RAISE EXCEPTION 'ES_ORDER_NOT_FOUND'; END IF;
 RETURN public.phase1_order_snapshot(p_order);
END $$;

CREATE FUNCTION public.phase1_list_orders(p_customer uuid,p_guest_hash text,p_limit integer,p_offset integer)
RETURNS jsonb LANGUAGE plpgsql SECURITY INVOKER SET search_path='' AS $$
DECLARE result jsonb;
BEGIN
 PERFORM public.phase1_commerce_lock(p_customer,p_guest_hash);
 IF p_limit NOT BETWEEN 1 AND 50 OR p_offset NOT BETWEEN 0 AND 10000 THEN RAISE EXCEPTION 'ES_CHECKOUT_CONFLICT'; END IF;
 SELECT coalesce(jsonb_agg(public.phase1_order_snapshot(q.id) ORDER BY q.placed_at DESC,q.id),'[]'::jsonb)
 INTO result FROM (SELECT o.id,o.placed_at FROM public.orders o JOIN public.checkout_idempotency k ON k.order_id=o.id
 WHERE (p_customer IS NOT NULL AND o.customer_id=p_customer) OR
 (p_guest_hash IS NOT NULL AND k.owner_hash='guest:'||p_guest_hash AND o.customer_id IS NULL)
 ORDER BY o.placed_at DESC,o.id LIMIT p_limit OFFSET p_offset) q;
 RETURN result;
END $$;

CREATE FUNCTION public.phase1_begin_order(p_customer uuid,p_guest_hash text,p_key text,p_request_hash text,p_body jsonb)
RETURNS jsonb LANGUAGE plpgsql SECURITY INVOKER SET search_path='' AS $$
DECLARE own text; idem public.checkout_idempotency%ROWTYPE; oid uuid:=gen_random_uuid();
 pinrow public.serviceable_pincodes%ROWTYPE; policy public.shipping_settings%ROWTYPE;
 taxpolicy public.phase1_checkout_policy%ROWTYPE; region text;
 line record; v record; promo public.product_promotions%ROWTYPE; cp public.coupons%ROWTYPE;
 stock public.inventory_items%ROWTYPE; lines jsonb:='[]'; item jsonb; component jsonb;
 subtotal numeric:=0; promo_total numeric:=0; net numeric:=0; coupon_total numeric:=0;
 running numeric:=0; allocated numeric:=0; coupon_line numeric; gross numeric;
 fee numeric; total numeric; tax_total numeric:=0; t jsonb; fees_t jsonb; item_id uuid;
 component_running numeric; component_allocated numeric; component_tax numeric;
 units numeric; disc numeric; expiry timestamptz;
BEGIN
 PERFORM public.phase1_commerce_lock(p_customer,p_guest_hash);
 own:=CASE WHEN p_customer IS NOT NULL THEN 'customer:'||p_customer::text ELSE 'guest:'||p_guest_hash END;
 IF p_key IS NULL OR p_request_hash IS NULL OR p_body->>'payment_method' IS DISTINCT FROM 'online'
 OR jsonb_typeof(p_body->'items') IS DISTINCT FROM 'array' THEN RAISE EXCEPTION 'ES_CHECKOUT_CONFLICT'; END IF;
 IF jsonb_array_length(p_body->'items') NOT BETWEEN 1 AND 50 THEN RAISE EXCEPTION 'ES_CHECKOUT_CONFLICT'; END IF;
 INSERT INTO public.checkout_idempotency(idempotency_key,owner_hash,request_hash)
 VALUES(p_key,own,p_request_hash) ON CONFLICT DO NOTHING;
 SELECT * INTO idem FROM public.checkout_idempotency WHERE idempotency_key=p_key FOR UPDATE;
 IF idem.owner_hash<>own OR idem.request_hash<>p_request_hash THEN RAISE EXCEPTION 'ES_CHECKOUT_CONFLICT'; END IF;
 IF idem.order_id IS NOT NULL THEN RETURN public.phase1_order_snapshot(idem.order_id); END IF;
 SELECT * INTO pinrow FROM public.serviceable_pincodes WHERE pin=p_body->>'pin' AND active AND serviceable FOR SHARE;
 IF NOT FOUND THEN RAISE EXCEPTION 'ES_PIN_UNAVAILABLE'; END IF;
 SELECT * INTO STRICT policy FROM public.shipping_settings WHERE enabled FOR SHARE;
 SELECT * INTO STRICT taxpolicy FROM public.phase1_checkout_policy WHERE enabled FOR SHARE;
 region:=CASE WHEN taxpolicy.seller_state=pinrow.state THEN 'intra' ELSE 'inter' END;
 -- Lock products first (inventory trigger also locks products), then variants and stock in stable order.
 PERFORM p.id FROM public.products p WHERE p.id IN
 (SELECT pv.product_id FROM public.product_variants pv JOIN jsonb_array_elements(p_body->'items') a ON pv.id=(a->>'variant_id')::uuid)
 ORDER BY p.id FOR UPDATE;
 IF (SELECT count(DISTINCT a->>'variant_id') FROM jsonb_array_elements(p_body->'items') a)<>jsonb_array_length(p_body->'items') THEN RAISE EXCEPTION 'ES_CHECKOUT_CONFLICT'; END IF;
 FOR line IN SELECT (a->>'variant_id')::uuid AS variant_id,(a->>'quantity')::int AS qty
 FROM jsonb_array_elements(p_body->'items') a ORDER BY 1 LOOP
  IF line.qty NOT BETWEEN 1 AND 99 THEN RAISE EXCEPTION 'ES_CHECKOUT_CONFLICT'; END IF;
  SELECT pv.id,pv.product_id,pv.attributes||jsonb_build_object('color',pv.color_name,'size',pv.size) AS attributes,pv.sku,coalesce(pv.price_override,p.price) AS unit,
    p.name,p.return_policy,p.return_policy_reason,p.tax_category_id
  INTO v FROM public.product_variants pv JOIN public.products p ON p.id=pv.product_id
  JOIN public.categories c ON c.id=p.category_id
  LEFT JOIN public.categories sc ON sc.id=p.subcategory_id
  WHERE pv.id=line.variant_id AND pv.active AND p.active AND p.publication_status='published'
  AND p.category_id=taxpolicy.launch_category_id AND p.currency='INR' AND c.active AND c.archived_at IS NULL
  AND (p.subcategory_id IS NULL OR (sc.active AND sc.archived_at IS NULL)) FOR UPDATE OF pv FOR SHARE OF c;
  IF NOT FOUND THEN RAISE EXCEPTION 'ES_STOCK_UNAVAILABLE'; END IF;
  SELECT * INTO stock FROM public.inventory_items WHERE variant_id=v.id AND product_id=v.product_id FOR UPDATE;
  IF NOT FOUND OR stock.available<line.qty THEN RAISE EXCEPTION 'ES_STOCK_UNAVAILABLE'; END IF;
  units:=v.unit*line.qty;
  SELECT * INTO promo FROM public.product_promotions WHERE product_id=v.product_id AND (variant_id IS NULL OR variant_id=v.id)
  AND active AND starts_at<=now() AND ends_at>now() ORDER BY priority DESC,id LIMIT 1;
  disc:=0;
  IF FOUND THEN disc:=least(units,round(CASE WHEN promo.discount_type='percentage' THEN units*promo.discount_value/100 ELSE promo.discount_value*line.qty END,2)); END IF;
  subtotal:=subtotal+units; promo_total:=promo_total+disc;
  lines:=lines||jsonb_build_array(jsonb_build_object('stock',stock.id,'variant',v.id,'product',v.product_id,
   'sku',stock.sku,'attributes',v.attributes,'name',v.name,'return_policy',v.return_policy,'reason',v.return_policy_reason,
   'category',v.tax_category_id,'qty',line.qty,'unit',v.unit,'gross',units,'promo',disc));
 END LOOP;
 net:=subtotal-promo_total;
 IF p_body->>'coupon' IS NOT NULL THEN
  SELECT * INTO cp FROM public.coupons WHERE code=p_body->>'coupon' AND active AND valid_from<=now() AND valid_until>now() FOR UPDATE;
  IF NOT FOUND OR net<cp.min_order OR net<=0 THEN RAISE EXCEPTION 'ES_COUPON_INVALID'; END IF;
  -- Guest per-customer limits require verified identity; fail closed until OTP exists.
  IF cp.per_customer_limit IS NOT NULL AND p_customer IS NULL THEN RAISE EXCEPTION 'ES_COUPON_INVALID'; END IF;
  IF cp.usage_limit IS NOT NULL AND (SELECT count(*) FROM public.coupon_redemptions WHERE coupon_id=cp.id AND status IN ('reserved','redeemed'))>=cp.usage_limit THEN RAISE EXCEPTION 'ES_COUPON_INVALID'; END IF;
  IF cp.per_customer_limit IS NOT NULL AND (SELECT count(*) FROM public.coupon_redemptions WHERE coupon_id=cp.id AND customer_id=p_customer AND status IN ('reserved','redeemed'))>=cp.per_customer_limit THEN RAISE EXCEPTION 'ES_COUPON_INVALID'; END IF;
  coupon_total:=least(net,coalesce(cp.max_discount,net),round(CASE WHEN cp.discount_type='percentage' THEN net*cp.discount_value/100 ELSE cp.discount_value END,2));
 END IF;
 -- Proposal: free shipping calculated after all discounts, before fees.
 fee:=CASE WHEN net-coupon_total>policy.free_shipping_threshold THEN 0 ELSE coalesce(pinrow.shipping_override,policy.standard_fee) END;
 total:=net-coupon_total+fee;
 expiry:=clock_timestamp()+interval '15 minutes';
 IF total<=0 OR total IS DISTINCT FROM (p_body->>'expected_total')::numeric THEN RAISE EXCEPTION 'ES_PRICE_CHANGED'; END IF;
 INSERT INTO public.orders(id,order_number,customer_id,customer_type,contact_name,contact_phone,contact_email,
 payment_method,order_status,payment_status,subtotal,discount,shipping,cod_fee,tax,grand_total,coupon_code_snapshot,shipping_address,shipping_method_snapshot)
 VALUES(oid,'ES-'||replace(oid::text,'-',''),p_customer,CASE WHEN p_customer IS NULL THEN 'guest' ELSE 'registered' END,
 p_body->>'contact_name',p_body->>'contact_phone',p_body->>'contact_email','online','pending_payment','pending',
 subtotal,promo_total+coupon_total,fee,0,0,total,cp.code,
 jsonb_build_object('address_line',p_body->>'address_line','pin',pinrow.pin,'city',pinrow.city,'state',pinrow.state),
 jsonb_build_object('version',policy.version));
 FOR item IN SELECT value FROM jsonb_array_elements(lines) LOOP
  gross:=(item->>'gross')::numeric-(item->>'promo')::numeric;
  running:=running+gross;
  coupon_line:=CASE WHEN net=0 THEN 0 ELSE round(coupon_total*running/net,2)-allocated END;
  allocated:=allocated+coupon_line; gross:=gross-coupon_line;
  t:=public.phase1_tax_breakdown((item->>'category')::uuid,region,gross);
  tax_total:=tax_total+(t->>'tax')::numeric;
  INSERT INTO public.order_items(order_id,product_id,variant_id,product_name,sku_snapshot,variant_snapshot,quantity,unit_price,discount,taxable_amount,tax_rate,tax_amount,line_total,return_policy_snapshot,return_policy_reason)
  VALUES(oid,(item->>'product')::uuid,(item->>'variant')::uuid,item->>'name',item->>'sku',item->'attributes',(item->>'qty')::int,(item->>'unit')::numeric,(item->>'promo')::numeric+coupon_line,
   gross-(t->>'tax')::numeric,(t->>'rate')::numeric,(t->>'tax')::numeric,gross,item->>'return_policy',item->>'reason') RETURNING id INTO item_id;
  component_running:=0; component_allocated:=0;
  FOR component IN SELECT value FROM jsonb_array_elements(t->'components') LOOP
   component_running:=component_running+(component->>'rate')::numeric;
   component_tax:=CASE WHEN (t->>'rate')::numeric=0 THEN 0 ELSE round((t->>'tax')::numeric*component_running/(t->>'rate')::numeric,2)-component_allocated END;
   component_allocated:=component_allocated+component_tax;
   INSERT INTO public.order_tax_lines(order_id,order_item_id,component,rate,taxable_amount,tax_amount)
   VALUES(oid,item_id,component->>'component',(component->>'rate')::numeric,gross-(t->>'tax')::numeric,component_tax);
  END LOOP;
  UPDATE public.inventory_items SET reserved=reserved+(item->>'qty')::int,version=version+1,updated_at=now()
  WHERE id=(item->>'stock')::uuid RETURNING * INTO stock;
  INSERT INTO public.inventory_reservations(inventory_item_id,order_item_id,quantity,created_at,expires_at)
  VALUES(stock.id,item_id,(item->>'qty')::int,now(),expiry);
  INSERT INTO public.inventory_movements(inventory_item_id,movement_type,quantity_delta,reserved_delta,on_hand_after,reserved_after,reference_type,reference_id,reason,idempotency_key)
  VALUES(stock.id,'reservation',0,(item->>'qty')::int,stock.on_hand,stock.reserved,'order',oid,'Checkout hold','reserve:'||item_id::text);
 END LOOP;
 IF fee>0 THEN
  fees_t:=public.phase1_tax_breakdown(taxpolicy.fees_tax_category,region,fee);
  tax_total:=tax_total+(fees_t->>'tax')::numeric;
  component_running:=0; component_allocated:=0;
  FOR component IN SELECT value FROM jsonb_array_elements(fees_t->'components') LOOP
   component_running:=component_running+(component->>'rate')::numeric;
   component_tax:=CASE WHEN (fees_t->>'rate')::numeric=0 THEN 0 ELSE round((fees_t->>'tax')::numeric*component_running/(fees_t->>'rate')::numeric,2)-component_allocated END;
   component_allocated:=component_allocated+component_tax;
   INSERT INTO public.order_tax_lines(order_id,component,rate,taxable_amount,tax_amount)
   VALUES(oid,component->>'component',(component->>'rate')::numeric,fee-(fees_t->>'tax')::numeric,component_tax);
  END LOOP;
 END IF;
 UPDATE public.orders SET tax=tax_total WHERE id=oid;
 IF cp.id IS NOT NULL THEN INSERT INTO public.coupon_redemptions(coupon_id,order_id,customer_id,guest_identity_hash,discount_amount)
 VALUES(cp.id,oid,p_customer,p_guest_hash,coupon_total); END IF;
 INSERT INTO public.order_status_history(order_id,new_status,source) VALUES(oid,'pending_payment','customer');
 UPDATE public.checkout_idempotency SET order_id=oid WHERE idempotency_key=p_key;
 RETURN public.phase1_order_snapshot(oid);
END $$;

CREATE FUNCTION public.phase1_claim_payment(p_customer uuid,p_guest_hash text,p_order uuid)
RETURNS jsonb LANGUAGE plpgsql SECURITY INVOKER SET search_path='' AS $$
DECLARE o public.orders%ROWTYPE; p public.payments%ROWTYPE;
BEGIN
 PERFORM public.phase1_read_order(p_customer,p_guest_hash,p_order);
 SELECT * INTO o FROM public.orders WHERE id=p_order FOR UPDATE;
 IF o.order_status<>'pending_payment' OR o.payment_method<>'online' OR o.reconciliation_required
 OR NOT EXISTS(SELECT 1 FROM public.inventory_reservations r JOIN public.order_items i ON i.id=r.order_item_id WHERE i.order_id=o.id AND r.status='held')
 OR EXISTS(SELECT 1 FROM public.inventory_reservations r JOIN public.order_items i ON i.id=r.order_item_id WHERE i.order_id=o.id AND (r.status<>'held' OR r.expires_at<=clock_timestamp()))
 THEN RAISE EXCEPTION 'ES_PAYMENT_UNAVAILABLE'; END IF;
 SELECT * INTO p FROM public.payments WHERE idempotency_key='razorpay:'||p_order::text;
 IF FOUND THEN RETURN jsonb_build_object('amount',p.amount,'provider_order_id',p.provider_order_id,'should_create',false); END IF;
 INSERT INTO public.payments(order_id,provider,payment_type,status,amount,idempotency_key)
 VALUES(p_order,'razorpay','online','created',o.grand_total,'razorpay:'||p_order::text);
 RETURN jsonb_build_object('amount',o.grand_total,'should_create',true);
END $$;

CREATE FUNCTION public.phase1_attach_payment(p_customer uuid,p_guest_hash text,p_order uuid,p_provider_order text)
RETURNS jsonb LANGUAGE plpgsql SECURITY INVOKER SET search_path='' AS $$
BEGIN
 PERFORM public.phase1_read_order(p_customer,p_guest_hash,p_order);
 PERFORM 1 FROM public.orders WHERE id=p_order FOR UPDATE;
 UPDATE public.payments SET provider_order_id=p_provider_order,status='pending',updated_at=now()
 WHERE idempotency_key='razorpay:'||p_order::text AND provider_order_id IS NULL AND status='created';
 IF NOT FOUND THEN RAISE EXCEPTION 'ES_PAYMENT_UNAVAILABLE'; END IF;
 RETURN jsonb_build_object('status','attached');
END $$;

-- Both capture and expiry lock order, then relevant products, then inventory.
CREATE FUNCTION public.phase1_settle_hold(p_order uuid,p_consume boolean)
RETURNS void LANGUAGE plpgsql SECURITY INVOKER SET search_path='' AS $$
DECLARE r record; s public.inventory_items%ROWTYPE;
BEGIN
 PERFORM 1 FROM public.orders WHERE id=p_order FOR UPDATE;
 PERFORM p.id FROM public.products p WHERE p.id IN (SELECT product_id FROM public.order_items WHERE order_id=p_order) ORDER BY p.id FOR UPDATE;
 FOR r IN SELECT ir.* FROM public.inventory_reservations ir JOIN public.order_items oi ON oi.id=ir.order_item_id
 WHERE oi.order_id=p_order AND ir.status='held' ORDER BY ir.inventory_item_id FOR UPDATE OF ir LOOP
  UPDATE public.inventory_items SET reserved=reserved-r.quantity,on_hand=on_hand-CASE WHEN p_consume THEN r.quantity ELSE 0 END,
    version=version+1,updated_at=now() WHERE id=r.inventory_item_id RETURNING * INTO s;
  UPDATE public.inventory_reservations SET status=CASE WHEN p_consume THEN 'consumed' ELSE 'expired' END WHERE id=r.id;
  INSERT INTO public.inventory_movements(inventory_item_id,movement_type,quantity_delta,reserved_delta,on_hand_after,reserved_after,reference_type,reference_id,reason,idempotency_key)
  VALUES(s.id,CASE WHEN p_consume THEN 'sale' ELSE 'release' END,CASE WHEN p_consume THEN -r.quantity ELSE 0 END,-r.quantity,s.on_hand,s.reserved,
   'order',p_order,CASE WHEN p_consume THEN 'Verified capture' ELSE 'Hold expired' END,'settle:'||r.id::text);
 END LOOP;
 UPDATE public.coupon_redemptions SET status=CASE WHEN p_consume THEN 'redeemed' ELSE 'released' END WHERE order_id=p_order AND status='reserved';
END $$;

CREATE FUNCTION public.phase1_capture_payment(p_event text,p_provider_order text,p_provider_payment text,p_paise bigint)
RETURNS jsonb LANGUAGE plpgsql SECURITY INVOKER SET search_path='' AS $$
DECLARE p public.payments%ROWTYPE; o public.orders%ROWTYPE; eid uuid; outcome text;
BEGIN
 SELECT * INTO p FROM public.payments WHERE provider='razorpay' AND provider_order_id=p_provider_order;
 IF NOT FOUND THEN RAISE EXCEPTION 'ES_PAYMENT_UNAVAILABLE'; END IF;
 SELECT * INTO o FROM public.orders WHERE id=p.order_id FOR UPDATE;
 SELECT pay.* INTO p FROM public.payments pay WHERE pay.id=p.id FOR UPDATE;
 INSERT INTO public.payment_events(payment_id,provider,provider_event_id,event_type,signature_verified,payload)
 VALUES(p.id,'razorpay',p_event,'payment.captured',true,jsonb_build_object('order',p_provider_order,'payment',p_provider_payment,'paise',p_paise))
 ON CONFLICT(provider,provider_event_id) DO NOTHING RETURNING id INTO eid;
 IF eid IS NULL THEN RETURN jsonb_build_object('status','duplicate'); END IF;
 IF p.amount*100<>p_paise OR p.amount<>o.grand_total OR (p.provider_payment_id IS NOT NULL AND p.provider_payment_id<>p_provider_payment) THEN
  UPDATE public.orders SET reconciliation_required=true WHERE id=o.id;
  outcome:='reconciliation_required';
 ELSIF p.status='captured' THEN outcome:='duplicate';
 ELSE
  UPDATE public.payments SET status='captured',captured_amount=p.amount,provider_payment_id=p_provider_payment,updated_at=now() WHERE id=p.id;
  IF o.order_status<>'pending_payment' OR o.reconciliation_required
    OR NOT EXISTS(SELECT 1 FROM public.inventory_reservations r JOIN public.order_items i ON i.id=r.order_item_id WHERE i.order_id=o.id AND r.status='held')
    OR EXISTS(SELECT 1 FROM public.inventory_reservations r JOIN public.order_items i ON i.id=r.order_item_id WHERE i.order_id=o.id AND (r.status<>'held' OR r.expires_at<=clock_timestamp())) THEN
   UPDATE public.orders SET reconciliation_required=true,payment_status='paid',updated_at=now() WHERE id=o.id;
   outcome:='reconciliation_required';
  ELSE
   PERFORM public.phase1_settle_hold(o.id,true);
   UPDATE public.orders SET order_status='confirmed',payment_status='paid',confirmed_at=now(),updated_at=now() WHERE id=o.id;
   INSERT INTO public.order_status_history(order_id,old_status,new_status,source) VALUES(o.id,o.order_status,'confirmed','webhook');
   outcome:='processed';
  END IF;
 END IF;
 INSERT INTO public.payment_event_processing(event_id,status,error_code,processed_at)
 VALUES(eid,CASE WHEN outcome='reconciliation_required' THEN 'failed' WHEN outcome='duplicate' THEN 'ignored' ELSE 'processed' END,
 CASE WHEN outcome='reconciliation_required' THEN outcome ELSE NULL END,now());
 RETURN jsonb_build_object('status',outcome);
END $$;

-- Scheduler not installed or enabled. Invoke only after staging approval.
CREATE FUNCTION public.phase1_expire_order(p_order uuid)
RETURNS boolean LANGUAGE plpgsql SECURITY INVOKER SET search_path='' AS $$
DECLARE o public.orders%ROWTYPE;
BEGIN
 SELECT * INTO o FROM public.orders WHERE id=p_order FOR UPDATE;
 IF NOT FOUND OR o.order_status<>'pending_payment' OR NOT EXISTS(
 SELECT 1 FROM public.inventory_reservations r JOIN public.order_items i ON i.id=r.order_item_id
 WHERE i.order_id=o.id AND r.status='held' AND r.expires_at<=clock_timestamp()) THEN RETURN false; END IF;
 PERFORM public.phase1_settle_hold(o.id,false);
 UPDATE public.orders SET order_status='payment_failed',payment_status=CASE WHEN o.payment_status='paid' THEN 'paid' ELSE 'failed' END,updated_at=now() WHERE id=o.id;
 INSERT INTO public.order_status_history(order_id,old_status,new_status,source) VALUES(o.id,o.order_status,'payment_failed','system');
 RETURN true;
END $$;

DO $$
DECLARE f regprocedure;
BEGIN
 FOR f IN SELECT p.oid::regprocedure FROM pg_proc p JOIN pg_namespace n ON n.oid=p.pronamespace
 WHERE n.nspname='public' AND p.proname IN ('phase1_tax_breakdown','phase1_order_snapshot','phase1_read_order','phase1_list_orders','phase1_begin_order',
 'phase1_claim_payment','phase1_attach_payment','phase1_settle_hold','phase1_capture_payment','phase1_expire_order')
 LOOP
  EXECUTE format('REVOKE ALL ON FUNCTION %s FROM PUBLIC,anon,authenticated',f);
  EXECUTE format('GRANT EXECUTE ON FUNCTION %s TO service_role',f);
 END LOOP;
END $$;
COMMIT;
