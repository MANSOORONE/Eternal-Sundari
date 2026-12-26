-- REVIEW ONLY. Do not apply until separately approved.
BEGIN;
CREATE TABLE public.notification_preferences(customer_id uuid PRIMARY KEY REFERENCES public.profiles(id) ON DELETE CASCADE,transactional_email boolean NOT NULL DEFAULT true,transactional_sms boolean NOT NULL DEFAULT true,transactional_whatsapp boolean NOT NULL DEFAULT false,marketing_email boolean NOT NULL DEFAULT false,marketing_sms boolean NOT NULL DEFAULT false,marketing_whatsapp boolean NOT NULL DEFAULT false,updated_at timestamptz NOT NULL DEFAULT now());
CREATE TABLE public.notification_outbox(id uuid PRIMARY KEY DEFAULT gen_random_uuid(),channel text NOT NULL CHECK(channel IN ('email','sms','whatsapp')),recipient text NOT NULL,template_key text NOT NULL,payload jsonb NOT NULL DEFAULT '{}',purpose text NOT NULL CHECK(purpose IN ('transactional','marketing')),entity_type text,entity_id uuid,idempotency_key text NOT NULL UNIQUE,status text NOT NULL DEFAULT 'pending' CHECK(status IN ('pending','processing','sent','retry','dead_letter','cancelled')),attempt_count integer NOT NULL DEFAULT 0 CHECK(attempt_count>=0),next_attempt_at timestamptz NOT NULL DEFAULT now(),sent_at timestamptz,last_error text,created_at timestamptz NOT NULL DEFAULT now());
CREATE INDEX phase1_outbox_ready ON public.notification_outbox(next_attempt_at) WHERE status IN ('pending','retry');
CREATE TABLE public.notification_delivery_attempts(id uuid PRIMARY KEY DEFAULT gen_random_uuid(),notification_id uuid NOT NULL REFERENCES public.notification_outbox(id),provider text NOT NULL,provider_message_id text,status text NOT NULL,error_code text,created_at timestamptz NOT NULL DEFAULT now());
CREATE TABLE public.customer_consent_history(id uuid PRIMARY KEY DEFAULT gen_random_uuid(),customer_id uuid REFERENCES public.profiles(id) ON DELETE SET NULL,consent_type text NOT NULL,granted boolean NOT NULL,source text NOT NULL,policy_version text NOT NULL,created_at timestamptz NOT NULL DEFAULT now());
CREATE TABLE public.privacy_requests(id uuid PRIMARY KEY DEFAULT gen_random_uuid(),customer_id uuid REFERENCES public.profiles(id) ON DELETE SET NULL,request_type text NOT NULL CHECK(request_type IN ('export','deletion')),identity_verified_at timestamptz,status text NOT NULL DEFAULT 'submitted' CHECK(status IN ('submitted','verified','processing','completed','rejected','on_hold')),handled_by uuid REFERENCES public.profiles(id) ON DELETE SET NULL,retention_reason text,completed_at timestamptz,created_at timestamptz NOT NULL DEFAULT now(),CHECK(status NOT IN ('verified','processing','completed') OR identity_verified_at IS NOT NULL));
CREATE TABLE public.guest_order_access(id uuid PRIMARY KEY DEFAULT gen_random_uuid(),order_id uuid NOT NULL REFERENCES public.orders(id),token_hash text NOT NULL UNIQUE,otp_hash text,expires_at timestamptz NOT NULL,attempts integer NOT NULL DEFAULT 0 CHECK(attempts>=0),verified_at timestamptz,used_at timestamptz,created_at timestamptz NOT NULL DEFAULT now(),CHECK(expires_at>created_at));
CREATE TABLE public.restock_subscriptions(id uuid PRIMARY KEY DEFAULT gen_random_uuid(),inventory_item_id uuid NOT NULL REFERENCES public.inventory_items(id),customer_id uuid REFERENCES public.profiles(id) ON DELETE CASCADE,contact_hash text NOT NULL,channel text NOT NULL CHECK(channel IN ('email','sms','whatsapp')),contact text NOT NULL,verified_at timestamptz,notified_at timestamptz,unsubscribed_at timestamptz,created_at timestamptz NOT NULL DEFAULT now());
CREATE UNIQUE INDEX phase1_active_restock ON public.restock_subscriptions(inventory_item_id,contact_hash,channel) WHERE notified_at IS NULL AND unsubscribed_at IS NULL;

ALTER TABLE public.notification_preferences ENABLE ROW LEVEL SECURITY;
REVOKE ALL ON TABLE public.notification_preferences FROM PUBLIC, anon, authenticated, service_role;
GRANT SELECT, INSERT, UPDATE, DELETE ON TABLE public.notification_preferences TO service_role;

ALTER TABLE public.notification_outbox ENABLE ROW LEVEL SECURITY;
REVOKE ALL ON TABLE public.notification_outbox FROM PUBLIC, anon, authenticated, service_role;
GRANT SELECT, INSERT, UPDATE ON TABLE public.notification_outbox TO service_role;

ALTER TABLE public.notification_delivery_attempts ENABLE ROW LEVEL SECURITY;
REVOKE ALL ON TABLE public.notification_delivery_attempts FROM PUBLIC, anon, authenticated, service_role;
GRANT SELECT, INSERT ON TABLE public.notification_delivery_attempts TO service_role;

ALTER TABLE public.customer_consent_history ENABLE ROW LEVEL SECURITY;
REVOKE ALL ON TABLE public.customer_consent_history FROM PUBLIC, anon, authenticated, service_role;
GRANT SELECT, INSERT ON TABLE public.customer_consent_history TO service_role;

ALTER TABLE public.privacy_requests ENABLE ROW LEVEL SECURITY;
REVOKE ALL ON TABLE public.privacy_requests FROM PUBLIC, anon, authenticated, service_role;
GRANT SELECT, INSERT, UPDATE ON TABLE public.privacy_requests TO service_role;

ALTER TABLE public.guest_order_access ENABLE ROW LEVEL SECURITY;
REVOKE ALL ON TABLE public.guest_order_access FROM PUBLIC, anon, authenticated, service_role;
GRANT SELECT, INSERT, UPDATE ON TABLE public.guest_order_access TO service_role;

ALTER TABLE public.restock_subscriptions ENABLE ROW LEVEL SECURITY;
REVOKE ALL ON TABLE public.restock_subscriptions FROM PUBLIC, anon, authenticated, service_role;
GRANT SELECT, INSERT, UPDATE, DELETE ON TABLE public.restock_subscriptions TO service_role;
COMMIT;
