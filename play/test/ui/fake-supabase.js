export function createClient() {
  let session = globalThis.__startSession === false ? null : { access_token: 'test-token' };
  const subs = [];
  return { auth: {
    getSession: async () => ({ data: { session } }),
    getUser: async () => ({ data: { user: session ? (globalThis.__user || { id: 'p1', created_at: '2026-11-05T00:00:00Z', identities: [{ provider: 'apple' }], app_metadata: { provider: 'apple' } }) : null } }),
    signInWithOtp: async (o) => { globalThis.__otp = o; globalThis.__otpSent = (globalThis.__otpSent || 0) + 1; return { error: null }; },
    verifyOtp: async (o) => {
      globalThis.__verify = o;
      if (o.token === '000000') return { error: { message: 'Token has expired or is invalid', status: 403 } };
      session = { access_token: 'test-token' }; subs.forEach((f) => f('SIGNED_IN', session)); return { error: null };
    },
    signInWithOAuth: async (o) => { globalThis.__oauth = o; return { error: null }; },
    signOut: async () => { session = null; subs.forEach((f) => f('SIGNED_OUT', null)); },
    onAuthStateChange: (f) => { subs.push(f); return { data: { subscription: { unsubscribe() {} } } }; },
  } };
}
