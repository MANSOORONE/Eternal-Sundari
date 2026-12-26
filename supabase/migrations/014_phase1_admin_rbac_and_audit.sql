-- REVIEW ONLY. Do not apply until separately approved.
BEGIN;
CREATE TABLE public.admin_roles(id uuid PRIMARY KEY DEFAULT gen_random_uuid(),role_key text NOT NULL UNIQUE,name text NOT NULL,description text,system_role boolean NOT NULL DEFAULT false);
CREATE TABLE public.admin_permissions(permission_key text PRIMARY KEY,description text NOT NULL);
CREATE TABLE public.admin_role_permissions(role_id uuid NOT NULL REFERENCES public.admin_roles(id),permission_key text NOT NULL REFERENCES public.admin_permissions(permission_key),PRIMARY KEY(role_id,permission_key));
CREATE TABLE public.admin_memberships(id uuid PRIMARY KEY DEFAULT gen_random_uuid(),profile_id uuid NOT NULL UNIQUE REFERENCES public.profiles(id),role_id uuid NOT NULL REFERENCES public.admin_roles(id),status text NOT NULL DEFAULT 'invited' CHECK(status IN ('invited','active','suspended','revoked')),created_by uuid REFERENCES public.profiles(id) ON DELETE SET NULL,activated_at timestamptz,created_at timestamptz NOT NULL DEFAULT now());
CREATE FUNCTION public.phase1_admin_membership_validate() RETURNS trigger LANGUAGE plpgsql SET search_path='' AS $$
BEGIN
 IF NOT EXISTS(SELECT 1 FROM public.profiles WHERE id=NEW.profile_id AND role='admin') THEN RAISE EXCEPTION 'Admin profile required'; END IF;
 RETURN NEW;
END $$;
REVOKE ALL ON FUNCTION public.phase1_admin_membership_validate() FROM PUBLIC,anon,authenticated;
GRANT EXECUTE ON FUNCTION public.phase1_admin_membership_validate() TO service_role;
CREATE TRIGGER phase1_admin_membership_validate BEFORE INSERT OR UPDATE ON public.admin_memberships FOR EACH ROW EXECUTE FUNCTION public.phase1_admin_membership_validate();
CREATE TABLE public.admin_audit_logs(id uuid PRIMARY KEY DEFAULT gen_random_uuid(),actor_id uuid REFERENCES public.profiles(id) ON DELETE SET NULL,action text NOT NULL,resource_type text NOT NULL,resource_id text,before_data jsonb,after_data jsonb,reason text,ip_hash text,created_at timestamptz NOT NULL DEFAULT now());
INSERT INTO public.admin_roles(role_key,name,system_role) VALUES('owner_super_admin','Owner / Super Admin',true);
INSERT INTO public.admin_permissions(permission_key,description) SELECT key,key FROM unnest(ARRAY['catalog.read','catalog.write','catalog.publish','inventory.read','inventory.adjust','orders.read','orders.update','orders.cancel','returns.read','returns.review','returns.inspect','refunds.read','refunds.approve','refunds.process','customers.read','customers.export','customers.delete','reports.read','reports.export','settings.read','settings.write','admins.manage','roles.manage','permissions.manage','audit.read','support.manage','cms.manage','promotions.manage','shipping.manage','privacy.manage']) AS p(key);
INSERT INTO public.admin_role_permissions(role_id,permission_key) SELECT r.id,p.permission_key FROM public.admin_roles r CROSS JOIN public.admin_permissions p WHERE r.role_key='owner_super_admin';
-- No membership or owner identity is seeded. Verify identity and MFA (AAL2) in backend.

ALTER TABLE public.admin_roles ENABLE ROW LEVEL SECURITY;
REVOKE ALL ON TABLE public.admin_roles FROM PUBLIC, anon, authenticated, service_role;
GRANT SELECT, INSERT, UPDATE ON TABLE public.admin_roles TO service_role;

ALTER TABLE public.admin_permissions ENABLE ROW LEVEL SECURITY;
REVOKE ALL ON TABLE public.admin_permissions FROM PUBLIC, anon, authenticated, service_role;
GRANT SELECT, INSERT, UPDATE ON TABLE public.admin_permissions TO service_role;

ALTER TABLE public.admin_role_permissions ENABLE ROW LEVEL SECURITY;
REVOKE ALL ON TABLE public.admin_role_permissions FROM PUBLIC, anon, authenticated, service_role;
GRANT SELECT, INSERT, UPDATE, DELETE ON TABLE public.admin_role_permissions TO service_role;

ALTER TABLE public.admin_memberships ENABLE ROW LEVEL SECURITY;
REVOKE ALL ON TABLE public.admin_memberships FROM PUBLIC, anon, authenticated, service_role;
GRANT SELECT, INSERT, UPDATE ON TABLE public.admin_memberships TO service_role;

ALTER TABLE public.admin_audit_logs ENABLE ROW LEVEL SECURITY;
REVOKE ALL ON TABLE public.admin_audit_logs FROM PUBLIC, anon, authenticated, service_role;
GRANT SELECT, INSERT ON TABLE public.admin_audit_logs TO service_role;
COMMIT;
