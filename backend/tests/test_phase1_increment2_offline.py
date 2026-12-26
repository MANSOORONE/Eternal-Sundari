"""No provider, database connection or SQL execution. Standard-library runner."""
import importlib.util
import sys
import unittest
from datetime import datetime, timezone
from pathlib import Path
from types import ModuleType, SimpleNamespace
from unittest.mock import patch, Mock

from fastapi import HTTPException
from pydantic import ValidationError

from app.core.config import Settings
from app.schemas.commerce import CartReplace, WishlistReplace
from app.services.commerce import Owner, issue_guest, token_hash, snapshot, replace_items, merge_guest
from app.services.commerce import GuestInvalid, CommerceConflict, CommerceUnavailable
from app.services.admin_access import evaluate_admin, enforce_permission

P = "00000000-0000-4000-8000-000000000001"
V = "00000000-0000-4000-8000-000000000002"
U = "00000000-0000-4000-8000-000000000003"
R = "00000000-0000-4000-8000-000000000004"
TOKEN = "a" * 43
SNAP = {"cart":{"revision":1,"items":[]},"wishlist":{"revision":0,"items":[]}}


class RPCError(Exception):
    def __init__(self, message):
        self.message = message


class DB:
    def __init__(self):
        self.calls = []; self.inserts = []; self.answer = SNAP; self.failure = None
        self.tables = {
            "admin_memberships": [{"profile_id": U, "role_id": R, "status": "active"}],
            "admin_roles": [{"id": R, "role_key": "operator"}],
            "admin_role_permissions": [{"role_id": R, "permission_key": "catalog.read"}],
        }
    def rpc(self, name, params):
        self.calls.append((name, params))
        if self.failure: raise self.failure
        return SimpleNamespace(execute=lambda: SimpleNamespace(data=self.answer))
    def table(self, name):
        db = self
        class Query:
            def __init__(self): self.predicates = []; self.n = None
            def insert(self, values): db.inserts.append((name,values)); return self
            def select(self, columns): return self
            def eq(self, key, value): self.predicates.append((key,value)); return self
            def limit(self, n): self.n=n; return self
            def execute(self):
                rows=[row for row in db.tables.get(name,[]) if all(row.get(key)==value for key,value in self.predicates)]
                return SimpleNamespace(data=rows[:self.n])
        return Query()


class CommerceTests(unittest.TestCase):
    def setUp(self): self.db=DB()
    def test_flags_default_off(self):
        with patch.dict("os.environ",{},clear=True):
            s=Settings(_env_file=None)
            self.assertFalse(s.PHASE1_COMMERCE_RPC_READY or s.PHASE1_AUTH_PROVIDERS_READY or s.PHASE1_ADMIN_READY)
    def test_guest_256_bit_token_and_hash_only(self):
        data=issue_guest(self.db,now=datetime(2026,12,26,tzinfo=timezone.utc))
        self.assertEqual(len(data["guest_token"]),43)
        table,values=self.db.inserts[0]
        self.assertEqual(table,"commerce_guest_sessions")
        self.assertEqual(values["token_hash"],token_hash(data["guest_token"]))
        self.assertNotIn(data["guest_token"],str(values))
        self.assertEqual(data["expires_at"],"2027-01-25T00:00:00+00:00")
    def test_short_or_bad_token_rejected(self):
        for token in (None,"abc","+"*43):
            with self.assertRaises(GuestInvalid): token_hash(token)
    def test_exactly_one_owner(self):
        with self.assertRaises(GuestInvalid): Owner()
        with self.assertRaises(GuestInvalid): Owner(customer_id=U,guest_hash=token_hash(TOKEN))
    def test_read_guest_hash_never_raw(self):
        snapshot(self.db,Owner(guest_hash=token_hash(TOKEN)))
        self.assertEqual(self.db.calls[0],("phase1_commerce_snapshot",{"p_customer":None,"p_guest_hash":token_hash(TOKEN)}))
    def test_revision_and_identity_sent(self):
        body=CartReplace(revision=2,items=[{"product_id":P,"variant_id":V,"quantity":3}])
        replace_items(self.db,Owner(customer_id=U),"cart",body)
        _,params=self.db.calls[0]
        self.assertEqual(params["p_revision"],2); self.assertEqual(params["p_customer"],U)
        self.assertEqual(params["p_items"],[{"product_id":P,"variant_id":V,"quantity":3}])
    def test_reject_price_owner_and_duplicate(self):
        line={"product_id":P,"variant_id":V,"quantity":1}
        for values in ({"revision":0,"items":[{**line,"price":1}]},{"revision":0,"items":[line,line]},{"revision":0,"items":[line],"customer_id":U}):
            with self.assertRaises(ValidationError): CartReplace(**values)
        with self.assertRaises(ValidationError): WishlistReplace(revision=0,items=[{"product_id":P},{"product_id":P}])
    def test_merge_single_rpc_and_hash(self):
        merge_guest(self.db,U,TOKEN)
        self.assertEqual(self.db.calls,[("phase1_commerce_merge",{"p_customer":U,"p_guest_hash":token_hash(TOKEN)})])
    def test_conflict_not_silently_retried(self):
        self.db.failure=RPCError("ES_REVISION_CONFLICT")
        with self.assertRaises(CommerceConflict): replace_items(self.db,Owner(customer_id=U),"cart",CartReplace(revision=1,items=[]))
        self.assertEqual(len(self.db.calls),1)
    def test_guest_expired_and_unknown_failure(self):
        self.db.failure=RPCError("ES_GUEST_EXPIRED")
        with self.assertRaises(GuestInvalid): merge_guest(self.db,U,TOKEN)
        self.db.failure=RPCError("secret internal error")
        with self.assertRaisesRegex(CommerceUnavailable,"unavailable"): merge_guest(self.db,U,TOKEN)


class AdminTests(unittest.TestCase):
    def setUp(self):
        self.db=DB();self.profile={"id":U,"role":"admin","account_status":"active"}
        self.claims={"sub":U,"aal":"aal2"}
    def test_active_role_and_aal2_permission(self):
        access=evaluate_admin(self.db,self.profile,self.claims)
        self.assertEqual(access["permissions"],["catalog.read"])
        self.assertEqual(enforce_permission(access,"catalog.read"),access)
        with self.assertRaises(HTTPException): enforce_permission(access,"refunds.approve")
    def test_unverified_aal_or_subject(self):
        for c in ({"sub":U,"aal":"aal1"},{"sub":P,"aal":"aal2"}):
            with self.assertRaises(HTTPException): evaluate_admin(self.db,self.profile,c)
    def test_suspended_missing_or_customer_denied(self):
        for p in ({**self.profile,"account_status":"suspended"},{**self.profile,"role":"customer"}):
            with self.assertRaises(HTTPException): evaluate_admin(self.db,p,self.claims)
        self.db.tables["admin_memberships"]=[]
        with self.assertRaises(HTTPException): evaluate_admin(self.db,self.profile,self.claims)


class AuthOfflineTests(unittest.TestCase):
    @classmethod
    def setUpClass(cls):
        stub=ModuleType("app.services.auth");stub.AuthService=Mock()
        spec=importlib.util.spec_from_file_location("phase1_auth_offline",Path(__file__).parents[1]/"app/services/phase1_auth.py")
        cls.module=importlib.util.module_from_spec(spec)
        with patch.dict(sys.modules,{"app.services.auth":stub}): spec.loader.exec_module(cls.module)
    def setUp(self):
        self.a=self.module.AuthService
        self.a.reset_mock()
        self.client=Mock();self.a._auth_client.return_value=self.client
        self.client.auth.get_user.return_value=SimpleNamespace(user=SimpleNamespace(id=U,email="test@example.invalid",email_confirmed_at="2026-12-01"))
        self.response=SimpleNamespace(session=SimpleNamespace(access_token="test-access",refresh_token="test-refresh",expires_in=300))
        self.a._create_profile.return_value="Cust_001";self.a._get_profile.return_value={"role":"customer","account_status":"active"}
    def test_email_and_linked_phone_otp(self):
        self.module.start_otp(SimpleNamespace(email="test@example.invalid",phone=None))
        self.client.auth.sign_in_with_otp.assert_called_with({"email":"test@example.invalid","options":{"should_create_user":True}})
        self.module.start_otp(SimpleNamespace(email=None,phone="+919876543210"))
        self.client.auth.sign_in_with_otp.assert_called_with({"phone":"+919876543210","options":{"should_create_user":False}})
    def test_verified_identity_before_profile(self):
        self.client.auth.verify_otp.return_value=self.response
        payload=SimpleNamespace(email="test@example.invalid",phone=None,token=SimpleNamespace(get_secret_value=lambda:"123456"))
        result=self.module.verify_otp(payload)
        self.client.auth.get_user.assert_called_once_with("test-access")
        self.a._create_profile.assert_called_once_with(U,None,None)
        self.assertEqual(result["user"]["role"],"customer")
    def test_phone_only_no_fake_email(self):
        self.client.auth.get_user.return_value=SimpleNamespace(user=SimpleNamespace(id=U,email=None,email_confirmed_at=None))
        with self.assertRaises(HTTPException): self.module.finish_customer(self.client,self.response)
        self.a._create_profile.assert_not_called()
    def test_google_nonce_replay_rejected(self):
        db=DB();db.answer=False
        payload=SimpleNamespace(nonce=SimpleNamespace(get_secret_value=lambda:TOKEN),id_token=SimpleNamespace(get_secret_value=lambda:"test-id-token"))
        with self.assertRaises(HTTPException): self.module.google_sign_in(db,payload)
        self.client.auth.sign_in_with_id_token.assert_not_called()
        self.assertEqual(db.calls,[("phase1_consume_google_nonce",{"p_nonce_hash":token_hash(TOKEN)})])
    def test_google_verified_provider_and_nonce(self):
        db=DB();db.answer=True
        self.client.auth.sign_in_with_id_token.return_value=self.response
        payload=SimpleNamespace(nonce=SimpleNamespace(get_secret_value=lambda:TOKEN),id_token=SimpleNamespace(get_secret_value=lambda:"test-id-token"))
        self.module.google_sign_in(db,payload)
        self.client.auth.sign_in_with_id_token.assert_called_once_with({"provider":"google","token":"test-id-token","nonce":TOKEN})


class AddressRpcTests(unittest.TestCase):
    def test_owner_bound_atomic_operations(self):
        deps=ModuleType("app.api.dependencies");deps.get_current_user=lambda:None
        stub=ModuleType("app.db.supabase")
        fake=DB();fake.answer={"id":P,"customer_id":U,"is_default":True}
        stub.get_supabase_client=lambda:fake
        spec=importlib.util.spec_from_file_location("addresses_offline",Path(__file__).parents[1]/"app/api/v1/customer_addresses.py")
        route=importlib.util.module_from_spec(spec)
        with patch.dict(sys.modules,{"app.api.dependencies":deps,"app.db.supabase":stub}): spec.loader.exec_module(route)
        customer={"id":U,"role":"customer"}
        with patch.object(route.settings,"PHASE1_SCHEMA_READY",True), patch.object(route.settings,"PHASE1_COMMERCE_RPC_READY",True):
            route._atomic_write(customer,"create",payload={"label":"Home"})
            route._atomic_write(customer,"update",P,{"city":"Hyderabad"})
            route._atomic_write(customer,"default",P)
            route._atomic_write(customer,"delete",P)
            self.assertEqual([params["p_operation"] for _,params in fake.calls],["create","update","default","delete"])
            self.assertTrue(all(params["p_customer"]==U for _,params in fake.calls))
            with self.assertRaises(HTTPException): route._atomic_write({"id":U,"role":"admin"},"delete",P)
            fake.failure=RPCError("ES_ADDRESS_NOT_FOUND")
            with self.assertRaises(HTTPException) as ctx: route._atomic_write(customer,"delete",P)
            self.assertEqual(ctx.exception.status_code,404)


class DraftChecks(unittest.TestCase):
    def test_sql_review_draft_boundary(self):
        p=Path(__file__).parents[2]/"supabase/audit/phase1_increment2_rpc_review.sql"
        s=p.read_text()
        self.assertTrue(s.startswith("-- PROPOSED MIGRATION 020"))
        self.assertTrue(s.rstrip().endswith("COMMIT;"))
        self.assertEqual(s.count("$$")%2,0)
        self.assertNotIn("SECURITY DEFINER",s)
        self.assertIn("REVOKE ALL ON FUNCTION public.phase1_commerce_lock",s)
        self.assertIn("ES_REVISION_CONFLICT",s)
        self.assertIn("merged_at IS NOT NULL",s)
        self.assertIn("AND used_at IS NULL",s)

if __name__=="__main__": unittest.main()
