import test from 'node:test';
import assert from 'node:assert/strict';
import { createCommerceClient, cartIdentities } from '../src/services/phase1Commerce.js';
const TOKEN='a'.repeat(43);
function harness(enabled=true) {
  const map=new Map(), calls=[];
  const storage={getItem:k=>map.get(k)||null,setItem:(k,v)=>map.set(k,v),removeItem:k=>map.delete(k)};
  let status=200, payload={cart:{revision:1,items:[]},wishlist:{revision:0,items:[]}};
  const fetcher=async(url,options)=>{ calls.push({url,options});return {ok:status<400,status,json:async()=>payload}; };
  const client=createCommerceClient({apiBase:'http://localhost:8000',enabled,storage,fetcher});
  return {client,calls,map,setResponse:(s,p)=>{status=s;payload=p;}};
}
test('default-off gate sends no request',async()=>{
  const h=harness(false);
  await assert.rejects(h.client.createGuest(),/not enabled/);
  assert.equal(h.calls.length,0);
});
test('guest token session-scoped, not URL',async()=>{
  const h=harness();
  h.setResponse(201,{guest_token:TOKEN,expires_at:'future'});
  await h.client.createGuest();
  h.setResponse(200,{cart:{revision:0,items:[]},wishlist:{revision:0,items:[]}});
  await h.client.read();
  assert.equal(h.calls[1].options.headers['X-Guest-Token'],TOKEN);
  assert.ok(!h.calls[1].url.includes(TOKEN));
});
test('authenticated calls never attach guest token',async()=>{
  const h=harness();h.setResponse(201,{guest_token:TOKEN,expires_at:'future'});await h.client.createGuest();
  await h.client.replaceCart(3,[{product_id:'p',variant_id:'v',quantity:2,price:1,customer_id:'evil'}],'bearer');
  const {options}=h.calls[1];
  assert.equal(options.headers.Authorization,'Bearer bearer');
  assert.equal(options.headers['X-Guest-Token'],undefined);
  assert.deepEqual(JSON.parse(options.body),{revision:3,items:[{product_id:'p',variant_id:'v',quantity:2}]});
});
test('merge failure preserves guest; success consumes local token',async()=>{
  const h=harness();h.setResponse(201,{guest_token:TOKEN,expires_at:'future'});await h.client.createGuest();
  h.setResponse(409,{detail:'Conflict'});
  await assert.rejects(h.client.merge('bearer'),/Conflict/);
  assert.equal(h.client.hasGuest(),true);
  h.setResponse(200,{cart:{revision:1,items:[]},wishlist:{revision:1,items:[]}});
  await h.client.merge('bearer');assert.equal(h.client.hasGuest(),false);
  assert.equal(h.calls[2].options.headers['X-Guest-Token'],TOKEN);
});
test('old cart resolves stable variant and sums without loss',async()=>{
  const product={id:'p',variants:[{id:'v',color_code:'RED',size:'FS'}]};
  const items=[{productId:'p',color:{code:'RED'},size:'FS',quantity:2},{productId:'p',variantId:'v',quantity:3}];
  const lines=await cartIdentities(items,async()=>product,(vs,c,s)=>vs.find(v=>v.color_code===c&&v.size===s));
  assert.deepEqual(lines,[{product_id:'p',variant_id:'v',quantity:5}]);
});
test('missing variant rejects rather than deleting saved item',async()=>{
  await assert.rejects(cartIdentities([{productId:'p',variantId:'missing',quantity:1}],async()=>({id:'p',variants:[]}),()=>null),/could not be resolved/);
});
