import test from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {runInNewContext} from 'node:vm';

const page = readFileSync(new URL('../public/auth-confirm.html', import.meta.url), 'utf8');
const script = page.match(/<script>([\s\S]*?)<\/script>/)[1];
function run(search, hash) {
  let cleaned;
  const nodes = {heading:{textContent:'Email confirmation'},message:{textContent:'Return to sign in'}};
  runInNewContext(script, {
    URLSearchParams,
    window:{location:{search,hash,pathname:'/auth-confirm.html'}},
    history:{replaceState:(_a,_b,path)=>{cleaned=path;}},
    document:{getElementById:key=>nodes[key]}
  });
  return {cleaned,nodes};
}
test('confirmation clears tokens without storing or auto-signing in', () => {
  const result = run('', '#access_token=synthetic&refresh_token=synthetic');
  assert.equal(result.cleaned,'/auth-confirm.html');
  assert.equal(result.nodes.heading.textContent,'Email confirmation');
  assert.match(page,/href="\/account"/);
});
test('expired links display a safe error and clear the URL', () => {
  for (const [search,hash] of [['?error_code=otp_expired',''],['','#error=access_denied&error_description=untrusted']]) {
    const result = run(search,hash);
    assert.equal(result.cleaned,'/auth-confirm.html');
    assert.equal(result.nodes.heading.textContent,'Confirmation link unavailable');
    assert.doesNotMatch(result.nodes.message.textContent,/untrusted/);
  }
});
