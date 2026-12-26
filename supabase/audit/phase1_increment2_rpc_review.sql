-- PROPOSED MIGRATION 020 — REVIEW ONLY. Not in supabase/migrations.
-- Do not execute until 001–019 are separately approved and verified on staging.
BEGIN;
ALTER TABLE public.carts ADD COLUMN revision bigint NOT NULL DEFAULT 0 CHECK(revision>=0);
ALTER TABLE public.wishlists ADD COLUMN revision bigint NOT NULL DEFAULT 0 CHECK(revision>=0);
CREATE TABLE public.commerce_guest_sessions(
 token_hash text PRIMARY KEY CHECK(token_hash~'^[0-9a-f]{64}$'),
 expires_at timestamptz NOT NULL,
 merged_into uuid REFERENCES public.profiles(id) ON DELETE SET NULL,
 merged_at timestamptz,
 created_at timestamptz NOT NULL DEFAULT now(),
 CHECK(expires_at>created_at)
);
ALTER TABLE public.commerce_guest_sessions ENABLE ROW LEVEL SECURITY;
REVOKE ALL ON public.commerce_guest_sessions FROM PUBLIC,anon,authenticated,service_role;
GRANT SELECT,INSERT,UPDATE ON public.commerce_guest_sessions TO service_role;

-- All callers are trusted backend only; never expose these functions to browser roles.
-- Consistent lock order: customer/profile first, then guest/session for merge.
CREATE FUNCTION public.phase1_commerce_lock(p_customer uuid,p_guest_hash text)
RETURNS void LANGUAGE plpgsql SECURITY INVOKER SET search_path='' AS $$
BEGIN
 IF (p_customer IS NULL)=(p_guest_hash IS NULL) THEN RAISE EXCEPTION 'ES_OWNER_INVALID'; END IF;
 IF p_customer IS NOT NULL THEN
  PERFORM 1 FROM public.profiles WHERE id=p_customer AND role='customer' AND account_status='active' FOR UPDATE;
  IF NOT FOUND THEN RAISE EXCEPTION 'ES_OWNER_INVALID'; END IF;
 ELSE
  PERFORM 1 FROM public.commerce_guest_sessions WHERE token_hash=p_guest_hash AND expires_at>now() AND merged_at IS NULL FOR UPDATE;
  IF NOT FOUND THEN RAISE EXCEPTION 'ES_GUEST_EXPIRED'; END IF;
 END IF;
END $$;

CREATE FUNCTION public.phase1_commerce_snapshot(p_customer uuid,p_guest_hash text)
RETURNS jsonb LANGUAGE plpgsql SECURITY INVOKER SET search_path='' AS $$
DECLARE cid uuid; wid uuid; cr bigint:=0; wr bigint:=0; ci jsonb; wi jsonb;
BEGIN
 PERFORM public.phase1_commerce_lock(p_customer,p_guest_hash);
 SELECT id,revision INTO cid,cr FROM public.carts WHERE status='active' AND
   (customer_id=p_customer OR guest_token_hash=p_guest_hash);
 SELECT id,revision INTO wid,wr FROM public.wishlists WHERE customer_id=p_customer OR guest_token_hash=p_guest_hash;
 SELECT coalesce(jsonb_agg(jsonb_build_object('product_id',product_id,'variant_id',variant_id,'quantity',quantity) ORDER BY product_id,variant_id),'[]'::jsonb) INTO ci FROM public.cart_items WHERE cart_id=cid;
 SELECT coalesce(jsonb_agg(jsonb_build_object('product_id',product_id,'variant_id',variant_id) ORDER BY product_id,variant_id),'[]'::jsonb) INTO wi FROM public.wishlist_items WHERE wishlist_id=wid;
 RETURN jsonb_build_object('cart',jsonb_build_object('revision',coalesce(cr,0),'items',ci),'wishlist',jsonb_build_object('revision',coalesce(wr,0),'items',wi));
END $$;

CREATE FUNCTION public.phase1_commerce_replace(p_customer uuid,p_guest_hash text,p_kind text,p_revision bigint,p_items jsonb)
RETURNS jsonb LANGUAGE plpgsql SECURITY INVOKER SET search_path='' AS $$
DECLARE snap jsonb; target uuid; current_rev bigint; expires timestamptz;
BEGIN
 IF p_kind IS NULL OR p_kind NOT IN ('cart','wishlist') OR p_revision IS NULL OR p_revision<0 OR p_items IS NULL OR jsonb_typeof(p_items)<>'array' OR jsonb_array_length(p_items)>100 THEN RAISE EXCEPTION 'ES_INVALID_ITEMS'; END IF;
 snap:=public.phase1_commerce_snapshot(p_customer,p_guest_hash);
 current_rev:=(snap->p_kind->>'revision')::bigint;
 IF current_rev<>p_revision THEN RAISE EXCEPTION 'ES_REVISION_CONFLICT'; END IF;
 IF EXISTS(SELECT 1 FROM jsonb_to_recordset(p_items) AS i(product_id uuid,variant_id uuid,quantity integer)
           WHERE i.product_id IS NULL OR (p_kind='cart' AND (i.variant_id IS NULL OR i.quantity IS NULL OR i.quantity NOT BETWEEN 1 AND 99))
           OR NOT EXISTS(SELECT 1 FROM public.products p WHERE p.id=i.product_id)
           OR (i.variant_id IS NOT NULL AND NOT EXISTS(SELECT 1 FROM public.product_variants v WHERE v.id=i.variant_id AND v.product_id=i.product_id)))
 OR EXISTS(SELECT 1 FROM jsonb_to_recordset(p_items) AS i(product_id uuid,variant_id uuid) GROUP BY i.product_id,i.variant_id HAVING count(*)>1)
 THEN RAISE EXCEPTION 'ES_INVALID_ITEMS'; END IF;
 IF p_kind='cart' THEN
  SELECT id INTO target FROM public.carts WHERE status='active' AND (customer_id=p_customer OR guest_token_hash=p_guest_hash);
  IF target IS NULL THEN
   SELECT expires_at INTO expires FROM public.commerce_guest_sessions WHERE token_hash=p_guest_hash;
   INSERT INTO public.carts(customer_id,guest_token_hash,expires_at) VALUES(p_customer,p_guest_hash,expires) RETURNING id INTO target;
  END IF;
  DELETE FROM public.cart_items WHERE cart_id=target;
  INSERT INTO public.cart_items(cart_id,product_id,variant_id,quantity)
   SELECT target,product_id,variant_id,quantity FROM jsonb_to_recordset(p_items) AS i(product_id uuid,variant_id uuid,quantity integer);
  UPDATE public.carts SET revision=revision+1,updated_at=now() WHERE id=target;
 ELSE
  SELECT id INTO target FROM public.wishlists WHERE customer_id=p_customer OR guest_token_hash=p_guest_hash;
  IF target IS NULL THEN
   INSERT INTO public.wishlists(customer_id,guest_token_hash) VALUES(p_customer,p_guest_hash) RETURNING id INTO target;
  END IF;
  DELETE FROM public.wishlist_items WHERE wishlist_id=target;
  INSERT INTO public.wishlist_items(wishlist_id,product_id,variant_id)
   SELECT target,product_id,variant_id FROM jsonb_to_recordset(p_items) AS i(product_id uuid,variant_id uuid);
  UPDATE public.wishlists SET revision=revision+1 WHERE id=target;
 END IF;
 RETURN public.phase1_commerce_snapshot(p_customer,p_guest_hash);
END $$;

CREATE FUNCTION public.phase1_commerce_merge(p_customer uuid,p_guest_hash text)
RETURNS jsonb LANGUAGE plpgsql SECURITY INVOKER SET search_path='' AS $$
DECLARE g public.commerce_guest_sessions%ROWTYPE; cs jsonb; gs jsonb; merged_cart jsonb; merged_wishlist jsonb;
BEGIN
 IF p_customer IS NULL OR p_guest_hash IS NULL THEN RAISE EXCEPTION 'ES_OWNER_INVALID'; END IF;
 PERFORM public.phase1_commerce_lock(p_customer,NULL);
 SELECT * INTO g FROM public.commerce_guest_sessions WHERE token_hash=p_guest_hash FOR UPDATE;
 IF NOT FOUND OR g.expires_at<=now() THEN RAISE EXCEPTION 'ES_GUEST_EXPIRED'; END IF;
 IF g.merged_at IS NOT NULL THEN
  IF g.merged_into IS DISTINCT FROM p_customer THEN RAISE EXCEPTION 'ES_GUEST_EXPIRED'; END IF;
  RETURN public.phase1_commerce_snapshot(p_customer,NULL);
 END IF;
 cs:=public.phase1_commerce_snapshot(p_customer,NULL);
 gs:=public.phase1_commerce_snapshot(NULL,p_guest_hash);
 SELECT coalesce(jsonb_agg(jsonb_build_object('product_id',product_id,'variant_id',variant_id,'quantity',qty)),'[]'::jsonb) INTO merged_cart
 FROM (SELECT product_id,variant_id,sum(quantity) qty FROM jsonb_to_recordset((cs->'cart'->'items')||(gs->'cart'->'items')) AS i(product_id uuid,variant_id uuid,quantity integer) GROUP BY product_id,variant_id) q;
 SELECT coalesce(jsonb_agg(jsonb_build_object('product_id',product_id,'variant_id',variant_id)),'[]'::jsonb) INTO merged_wishlist
 FROM (SELECT DISTINCT product_id,variant_id FROM jsonb_to_recordset((cs->'wishlist'->'items')||(gs->'wishlist'->'items')) AS i(product_id uuid,variant_id uuid)) q;
 -- Both replacements and guest consumption are in this single transaction. If
 -- any merged quantity/size exceeds limits, the whole merge fails unchanged.
 PERFORM public.phase1_commerce_replace(p_customer,NULL,'cart',(cs->'cart'->>'revision')::bigint,merged_cart);
 PERFORM public.phase1_commerce_replace(p_customer,NULL,'wishlist',(cs->'wishlist'->>'revision')::bigint,merged_wishlist);
 UPDATE public.carts SET status='merged',revision=revision+1,updated_at=now() WHERE guest_token_hash=p_guest_hash AND status='active';
 DELETE FROM public.wishlists WHERE guest_token_hash=p_guest_hash;
 UPDATE public.commerce_guest_sessions SET merged_into=p_customer,merged_at=now() WHERE token_hash=p_guest_hash;
 RETURN public.phase1_commerce_snapshot(p_customer,NULL);
END $$;

-- Address mutations serialize on the same owner row as the existing 008 default RPC.
CREATE FUNCTION public.phase1_address_write(p_customer uuid,p_address uuid,p_operation text,p_payload jsonb)
RETURNS jsonb LANGUAGE plpgsql SECURITY INVOKER SET search_path='' AS $$
DECLARE old_addr public.customer_addresses%ROWTYPE; proposed public.customer_addresses%ROWTYPE; result public.customer_addresses%ROWTYPE; default_id uuid; make_default boolean;
BEGIN
 PERFORM public.phase1_commerce_lock(p_customer,NULL);
 IF p_operation IS NULL OR p_operation NOT IN ('create','update','delete','default') OR p_payload IS NULL OR jsonb_typeof(p_payload)<>'object' OR
 EXISTS(SELECT 1 FROM jsonb_object_keys(p_payload) k WHERE k NOT IN ('label','full_name','phone','address_line1','address_line2','locality','landmark','city','state','postal_code','is_default'))
 THEN RAISE EXCEPTION 'ES_INVALID_ADDRESS'; END IF;
 IF p_operation='create' THEN
  IF p_address IS NOT NULL THEN RAISE EXCEPTION 'ES_INVALID_ADDRESS'; END IF;
  proposed:=jsonb_populate_record(NULL::public.customer_addresses,p_payload);
  make_default:=coalesce(proposed.is_default,false) OR NOT EXISTS(SELECT 1 FROM public.customer_addresses WHERE customer_id=p_customer AND is_default);
  IF make_default THEN UPDATE public.customer_addresses SET is_default=false WHERE customer_id=p_customer AND is_default; END IF;
  INSERT INTO public.customer_addresses(customer_id,label,full_name,phone,address_line1,address_line2,locality,landmark,city,state,postal_code,is_default)
  VALUES(p_customer,proposed.label,proposed.full_name,proposed.phone,proposed.address_line1,proposed.address_line2,proposed.locality,proposed.landmark,proposed.city,proposed.state,proposed.postal_code,make_default) RETURNING * INTO result;
 ELSE
  SELECT * INTO old_addr FROM public.customer_addresses WHERE id=p_address AND customer_id=p_customer FOR UPDATE;
  IF NOT FOUND THEN RAISE EXCEPTION 'ES_ADDRESS_NOT_FOUND'; END IF;
  IF p_operation='delete' THEN
   DELETE FROM public.customer_addresses WHERE id=p_address AND customer_id=p_customer;
   IF NOT EXISTS(SELECT 1 FROM public.customer_addresses WHERE customer_id=p_customer AND is_default) THEN
    SELECT id INTO default_id FROM public.customer_addresses WHERE customer_id=p_customer ORDER BY created_at,id LIMIT 1;
    UPDATE public.customer_addresses SET is_default=true WHERE id=default_id AND customer_id=p_customer;
   END IF;
   RETURN jsonb_build_object('deleted',true);
  END IF;
  proposed:=jsonb_populate_record(old_addr,p_payload);
  make_default:=CASE WHEN p_operation='default' THEN true ELSE proposed.is_default END;
  -- An address list cannot be left without a default. Explicitly choose another
  -- address with the default endpoint instead of unsetting the only default.
  IF old_addr.is_default AND NOT coalesce(make_default,false) THEN RAISE EXCEPTION 'ES_DEFAULT_REQUIRED'; END IF;
  IF make_default THEN UPDATE public.customer_addresses SET is_default=false WHERE customer_id=p_customer AND is_default AND id<>p_address; END IF;
  UPDATE public.customer_addresses SET label=proposed.label,full_name=proposed.full_name,phone=proposed.phone,address_line1=proposed.address_line1,address_line2=proposed.address_line2,locality=proposed.locality,landmark=proposed.landmark,city=proposed.city,state=proposed.state,postal_code=proposed.postal_code,is_default=make_default
   WHERE id=p_address AND customer_id=p_customer RETURNING * INTO result;
  IF NOT EXISTS(SELECT 1 FROM public.customer_addresses WHERE customer_id=p_customer AND is_default) THEN
   UPDATE public.customer_addresses SET is_default=true WHERE id=p_address AND customer_id=p_customer RETURNING * INTO result;
  END IF;
 END IF;
 RETURN to_jsonb(result);
END $$;

REVOKE ALL ON FUNCTION public.phase1_commerce_lock(uuid,text), public.phase1_commerce_snapshot(uuid,text), public.phase1_commerce_replace(uuid,text,text,bigint,jsonb), public.phase1_commerce_merge(uuid,text), public.phase1_address_write(uuid,uuid,text,jsonb) FROM PUBLIC,anon,authenticated;
GRANT EXECUTE ON FUNCTION public.phase1_commerce_lock(uuid,text), public.phase1_commerce_snapshot(uuid,text), public.phase1_commerce_replace(uuid,text,text,bigint,jsonb), public.phase1_commerce_merge(uuid,text), public.phase1_address_write(uuid,uuid,text,jsonb) TO service_role;
-- Google one-time challenge. Store only a hash, not the raw nonce.
CREATE TABLE public.google_login_challenges(
 nonce_hash text PRIMARY KEY CHECK(nonce_hash~'^[0-9a-f]{64}$'),
 expires_at timestamptz NOT NULL,
 used_at timestamptz,
 created_at timestamptz NOT NULL DEFAULT now(),
 CHECK(expires_at>created_at)
);
ALTER TABLE public.google_login_challenges ENABLE ROW LEVEL SECURITY;
REVOKE ALL ON public.google_login_challenges FROM PUBLIC,anon,authenticated,service_role;
GRANT SELECT,INSERT,UPDATE ON public.google_login_challenges TO service_role;
CREATE FUNCTION public.phase1_consume_google_nonce(p_nonce_hash text)
RETURNS boolean LANGUAGE plpgsql SECURITY INVOKER SET search_path='' AS $$
BEGIN
 UPDATE public.google_login_challenges SET used_at=now()
 WHERE nonce_hash=p_nonce_hash AND expires_at>now() AND used_at IS NULL;
 RETURN FOUND;
END $$;
REVOKE ALL ON FUNCTION public.phase1_consume_google_nonce(text) FROM PUBLIC,anon,authenticated;
GRANT EXECUTE ON FUNCTION public.phase1_consume_google_nonce(text) TO service_role;
COMMIT;
