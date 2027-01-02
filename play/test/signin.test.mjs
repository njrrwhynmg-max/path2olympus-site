import test from 'node:test';
import assert from 'node:assert/strict';
import { isFreshEmptyAccount, setProviders, providers, showGoogle, showApple, showEmail, providerName, returnedError, withoutError } from '../js/signin.js';

const now = Date.parse('2027-01-02T15:00:00Z');
const view = (n = 0) => ({ workouts: Array.from({ length: n }, () => ({})), ledger: [] });
const user = (over = {}) => ({ id: 'u', created_at: '2027-01-02T14:55:00Z', identities: [{ provider: 'google' }], ...over });

test('a new account with nothing in it gets the warning', () => {
  assert.equal(isFreshEmptyAccount(user(), view(), now), true);
});
test('older accounts, accounts with workouts or linked sign-ins do not', () => {
  assert.equal(isFreshEmptyAccount(user({ created_at: '2027-01-02T14:30:00Z' }), view(), now), false);
  assert.equal(isFreshEmptyAccount(user(), view(1), now), false);
  assert.equal(isFreshEmptyAccount(user(), { workouts: [], ledger: [{ k: 'c:x' }] }, now), false);
  assert.equal(isFreshEmptyAccount(user({ identities: [{ provider: 'apple' }, { provider: 'google' }] }), view(), now), false);
  assert.equal(isFreshEmptyAccount(null, view(), now), false);
});
test('buttons follow what Supabase has switched on, and a failed check changes nothing', () => {
  assert.equal(showApple() && showEmail() && !showGoogle(), true, 'before any check: Apple and email, no Google');
  setProviders({ apple: true, google: true, email: true });
  assert.equal(showGoogle(), true); assert.equal(providers.checked, true);
  setProviders(null);
  assert.equal(showGoogle(), true);
  setProviders({ apple: false, google: true, email: false });
  assert.equal(showApple(), false); assert.equal(showEmail(), false);
});
test('the warning names the sign-in that was used', () => {
  assert.equal(providerName({ app_metadata: { provider: 'google' } }), 'Google');
  assert.equal(providerName({ identities: [{ provider: 'apple' }] }), 'Apple');
});
test('a sign-in that comes back with an error says so in plain words, and the error comes off the address', () => {
  assert.equal(returnedError('https://path2olympus.com/play/'), '');
  assert.match(returnedError('https://path2olympus.com/play/?error=access_denied&error_description=The+user+denied'), /cancelled/);
  assert.match(returnedError('https://path2olympus.com/play/#error=access_denied&error_code=401'), /cancelled/);
  assert.match(returnedError('https://path2olympus.com/play/?error=server_error&error_description=Unable+to+exchange'), /didn’t work/);
  assert.equal(withoutError('https://path2olympus.com/play/?error=access_denied&error_description=x&v=2'), '/play/?v=2');
  assert.equal(withoutError('https://path2olympus.com/play/#error=access_denied&error_code=401'), '/play/');
});
