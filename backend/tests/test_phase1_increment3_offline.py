"""Contract tests only; no SQL, Supabase, SMS, or real payment request."""
import hashlib
import hmac
import json
import unittest
from decimal import Decimal
from types import SimpleNamespace
from uuid import UUID
from unittest.mock import patch
from pathlib import Path
import httpx
from pydantic import ValidationError

from app.core.config import Settings
from app.schemas.orders import OrderRequest
from app.services.commerce import Owner
from app.services.orders import begin_order, start_payment, captured_event, test_payment_ready, paise, OrderError, read_order

U = UUID("00000000-0000-4000-8000-000000000001")
V = UUID("00000000-0000-4000-8000-000000000002")
O = UUID("00000000-0000-4000-8000-000000000003")
K = UUID("00000000-0000-4000-8000-000000000004")
BODY = dict(items=[dict(variant_id=V, quantity=1)], contact_name="Test Customer",
    contact_phone="+919876543210", address_line="Test Address", pin="500001",
    payment_method="online", expected_total="1080.00")
SUMMARY = dict(id=O,order_number="ES-test",order_status="pending_payment",payment_status="pending",
    payment_method="online",subtotal="1000",discount="0",shipping="80",cod_fee="0",
    tax="0",grand_total="1080",currency="INR",placed_at="2026-12-27T00:00:00Z")
class DB:
    def __init__(self, answers): self.answers=iter(answers); self.calls=[]
    def rpc(self, name, params):
        self.calls.append((name,params))
        answer=next(self.answers)
        if isinstance(answer, Exception): raise answer
        return SimpleNamespace(execute=lambda:SimpleNamespace(data=answer))

def config(**kwargs):
    values=dict(PHASE1_SCHEMA_READY=True,PHASE1_COMMERCE_RPC_READY=True,PHASE1_ORDER_RPC_READY=True,
        PHASE1_PAYMENT_TEST_READY=True,ENVIRONMENT="staging",RAZORPAY_KEY_ID="rzp_test_fake",
        RAZORPAY_KEY_SECRET="mock-secret",RAZORPAY_WEBHOOK_SECRET="mock-webhook",RAZORPAY_TEST_ACCOUNT_ID="acc_mock")
    values.update(kwargs)
    return Settings(_env_file=None,**values)

class OrderTests(unittest.TestCase):
    def test_flags_disabled(self):
        with patch.dict("os.environ",{},clear=True):
            s=Settings(_env_file=None)
            self.assertFalse(s.PHASE1_ORDER_RPC_READY or s.PHASE1_PAYMENT_TEST_READY)
    def test_test_only(self):
        self.assertTrue(test_payment_ready(config()))
        for opts in (dict(ENVIRONMENT="production"),dict(RAZORPAY_KEY_ID="rzp_live_fake"),dict(PHASE1_PAYMENT_TEST_READY=False),
                     dict(RAZORPAY_TEST_ACCOUNT_ID=""),dict(PHASE1_COMMERCE_RPC_READY=False)):
            self.assertFalse(test_payment_ready(config(**opts)))
    def test_strict_request(self):
        for change in (dict(customer_id=U),dict(price=1),dict(payment_status="paid"),
                       dict(items=BODY["items"]*2),dict(expected_total="1.001"),
                       dict(contact_phone="123"),dict(pin="abc")):
            with self.assertRaises(ValidationError): OrderRequest(**{**BODY,**change})
    def test_stable_idempotency(self):
        db=DB([SUMMARY,SUMMARY])
        for total in ("1080","1080.00"):
            result=begin_order(db,Owner(customer_id=str(U)),OrderRequest(**{**BODY,"expected_total":total}),K)
            self.assertEqual(result.id,O)
        self.assertEqual(db.calls[0],db.calls[1])
        self.assertEqual(db.calls[0][1]["p_customer"],str(U))
    def test_read_owner(self):
        db=DB([SUMMARY]); read_order(db,Owner(guest_hash="a"*64),O)
        self.assertEqual(db.calls[0][1],dict(p_customer=None,p_guest_hash="a"*64,p_order=str(O)))
    def test_paise(self):
        self.assertEqual(paise(Decimal("1080.01")),108001)
        for amount in ("0","1.001","NaN"):
            with self.assertRaises(OrderError): paise(amount)
    def test_payment_claim_attach_mock(self):
        db=DB([dict(amount="1080",should_create=True),{"status":"attached"}])
        def handler(request):
            body=json.loads(request.content)
            self.assertEqual(body,dict(amount=108000,currency="INR",receipt=str(O),partial_payment=False))
            return httpx.Response(200,json={**body,"id":"order_mock"})
        result=start_payment(db,Owner(customer_id=str(U)),O,config(),transport=httpx.MockTransport(handler))
        self.assertEqual(result["mode"],"test")
        self.assertEqual(result["provider_order_id"],"order_mock")
        self.assertEqual([x[0] for x in db.calls],["phase1_claim_payment","phase1_attach_payment"])
    def test_claimed_payment_no_duplicate_network(self):
        db=DB([dict(amount="1080",should_create=False)])
        with self.assertRaises(OrderError):
            start_payment(db,Owner(customer_id=str(U)),O,config(),transport=httpx.MockTransport(lambda r: self.fail("network called")))
    def test_existing_payment_no_network(self):
        db=DB([dict(amount="1080",should_create=False,provider_order_id="order_mock")])
        result=start_payment(db,Owner(customer_id=str(U)),O,config(),transport=httpx.MockTransport(lambda r: self.fail("network called")))
        self.assertEqual(result["provider_order_id"],"order_mock")
    def test_ambiguous_payment_no_retry(self):
        db=DB([dict(amount="1080",should_create=True)])
        def timeout(request): raise httpx.ReadTimeout("mock")
        with self.assertRaises(OrderError): start_payment(db,Owner(customer_id=str(U)),O,config(),transport=httpx.MockTransport(timeout))
        self.assertEqual(len(db.calls),1)
    def test_live_key_rejected_before_rpc(self):
        db=DB([])
        with self.assertRaises(OrderError): start_payment(db,Owner(customer_id=str(U)),O,config(RAZORPAY_KEY_ID="rzp_live_fake"))
        self.assertEqual(db.calls,[])
    def event(self, **changes):
        payload=dict(account_id="acc_mock",event="payment.captured",payload={"payment":{"entity":{
            "id":"pay_mock","order_id":"order_mock","amount":108000,"currency":"INR","status":"captured","captured":True}}})
        payload.update(changes)
        raw=json.dumps(payload).encode()
        sig=hmac.new(b"mock-webhook",raw,hashlib.sha256).hexdigest()
        return raw,sig
    def test_webhook_signed_raw_bytes(self):
        raw,sig=self.event()
        self.assertEqual(captured_event(raw,sig,"evt_123",config()),dict(p_event="evt_123",p_provider_order="order_mock",p_provider_payment="pay_mock",p_paise=108000))
        with self.assertRaises(OrderError): captured_event(raw+b" ",sig,"evt_123",config())
    def test_webhook_reject_wrong_account_and_missing_event(self):
        raw,sig=self.event(account_id="acc_other")
        with self.assertRaises(OrderError): captured_event(raw,sig,"evt_123",config())
        raw,sig=self.event()
        with self.assertRaises(OrderError): captured_event(raw,sig,None,config())
    def test_non_capture_ignored(self):
        raw,sig=self.event(event="payment.authorized")
        self.assertIsNone(captured_event(raw,sig,"evt_123",config()))
    def test_sql_review_only(self):
        root=Path(__file__).resolve().parents[2]
        path=root/"supabase/audit/phase1_increment3_rpc_review.sql"
        sql=path.read_text()
        for marker in ("REVIEW ONLY","FOR UPDATE","phase1_expire_order","SECURITY INVOKER","reconciliation_required","ES_PRICE_CHANGED"):
            self.assertIn(marker,sql)
        self.assertFalse((root/"supabase/migrations/021_phase1_increment3_rpc_review.sql").exists())

if __name__=="__main__": unittest.main()
