import test from 'node:test';
import assert from 'node:assert/strict';
import { createOrderClient } from '../src/services/phase1Orders.js';

const response = data => ({ ok: true, json: async () => data });
test('disabled checkout never makes network calls', async () => {
  const c = createOrderClient({ enabled: false, apiBase: 'https://example.test', fetcher: () => assert.fail() });
  await assert.rejects(c.quote([], '500001', 'online'), /disabled/);
});
test('quote sends no client prices or credentials', async () => {
  const c = createOrderClient({ enabled:true, apiBase:'https://example.test', fetcher:async (url, req) => {
    assert.equal(url, 'https://example.test/api/v1/checkout/quote');
    assert.deepEqual(JSON.parse(req.body),{items:[{variant_id:'v',quantity:1}],pin:'500001',payment_method:'cod'});
    assert.equal(req.headers.Authorization,undefined);
    return response({});
  }});
  await c.quote([{variant_id:'v',quantity:1,price:1}], '500001','cod');
});
test('order uses stable idempotency key and authenticated owner only', async () => {
  const c = createOrderClient({ enabled:true, apiBase:'https://example.test',
    storage:{getItem:()=> 'guest'}, fetcher:async (url,req)=>{
      assert.equal(req.headers['Idempotency-Key'],'same-key');
      assert.equal(req.headers.Authorization,'Bearer access');
      assert.equal(req.headers['X-Guest-Token'],undefined);
      assert.equal(JSON.parse(req.body).customer_id,undefined);
      assert.equal(JSON.parse(req.body).items[0].price,undefined);
      return response({id:'order'});
    }});
  await c.create({items:[{variant_id:'v',quantity:1,price:1}],customer_id:'foreign'},'same-key','access');
});
test('missing guest and bearer fail closed', async () => {
  const c = createOrderClient({ enabled:true, apiBase:'https://example.test',storage:{getItem:()=>null},fetcher:()=>assert.fail() });
  await assert.rejects(c.read('order',null),/session/);
});
