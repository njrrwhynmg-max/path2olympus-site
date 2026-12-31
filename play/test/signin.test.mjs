import test from 'node:test';
import assert from 'node:assert/strict';
import { isFreshEmptyAccount, setProviders, providers, showGoogle, showApple, providerName } from '../js/signin.js';

const now = Date.parse('2026-12-31T15:00:00Z');
const view = (n = 0) => ({ workouts: Array.from({ length: n }, () => ({})), ledger: [] });
const user = (over = {}) => ({ id: 'u', created_at: '2026-12-31T14:55:00Z', identities: [{ provider: 'google' }], ...over });

test('a new account with nothing in it gets the warning', () => {
  assert.equal(isFreshEmptyAccount(user(), view(), now), true);
});
test('older accounts, accounts with workouts or linked sign-ins do not', () => {
  assert.equal(isFreshEmptyAccount(user({ created_at: '2026-12-31T14:30:00Z' }), view(), now), false);
  assert.equal(isFreshEmptyAccount(user(), view(1), now), false);
  assert.equal(isFreshEmptyAccount(user(), { workouts: [], ledger: [{ k: 'c:x' }] }, now), false);
  assert.equal(isFreshEmptyAccount(user({ identities: [{ provider: 'apple' }, { provider: 'google' }] }), view(), now), false);
  assert.equal(isFreshEmptyAccount(null, view(), now), false);
});
test('buttons follow what Supabase has switched on', () => {
  setProviders({ apple: true, google: false });
  assert.equal(showApple(), true); assert.equal(showGoogle(), false);
  setProviders({ apple: true, google: true });
  assert.equal(showGoogle(), true); assert.equal(providers.checked, true);
  setProviders(null); // a failed check changes nothing
  assert.equal(showGoogle(), true);
});
test('the warning names the sign-in that was used', () => {
  assert.equal(providerName({ app_metadata: { provider: 'google' } }), 'Google');
  assert.equal(providerName({ identities: [{ provider: 'apple' }] }), 'Apple');
});
