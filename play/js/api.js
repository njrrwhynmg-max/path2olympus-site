// Talks to Supabase: sign-in, and the "game" server function that does all scoring.
// The web app keeps no progress of its own; every change goes through the server.
import { createClient } from '../vendor/supabase.js';
import { SUPABASE_URL, SUPABASE_KEY, ALLOW_NEW_ACCOUNTS } from './config.js';
import { RULES_VERSION } from './rules.mjs';

export const sb = createClient(SUPABASE_URL, SUPABASE_KEY, {
  auth: { persistSession: true, autoRefreshToken: true, detectSessionInUrl: true, flowType: 'pkce' },
});

export class ApiError extends Error {
  constructor(message, status) { super(message); this.status = status; }
}

// Emailed sign-in. Supabase sends a link, and a 6-digit code too when the email template includes it.
export async function sendCode(email) {
  const { error } = await sb.auth.signInWithOtp({
    email,
    options: { shouldCreateUser: ALLOW_NEW_ACCOUNTS, emailRedirectTo: location.origin + location.pathname },
  });
  if (error) throw new ApiError(friendlyAuth(error), error.status);
}
export async function verifyCode(email, token) {
  const { error } = await sb.auth.verifyOtp({ email, token, type: 'email' });
  if (error) throw new ApiError(friendlyAuth(error), error.status);
}
// Which sign-ins Supabase has switched on. Public and read-only. null if it can't be read within 4 seconds.
export async function authProviders() {
  try {
    const res = await fetch(`${SUPABASE_URL}/auth/v1/settings`, { headers: { apikey: SUPABASE_KEY }, signal: AbortSignal.timeout?.(4000) });
    if (!res.ok) return null;
    return (await res.json())?.external || null;
  } catch { return null; }
}
// Google is asked only for the basics: who you are (openid), your email and your name (profile). Supabase asks
// for email and profile on its own; openid is named here so the request says exactly that and nothing more.
export async function signInWithGoogle() {
  const { error } = await sb.auth.signInWithOAuth({ provider: 'google', options: { redirectTo: location.origin + location.pathname, scopes: 'openid' } });
  if (error) throw new ApiError(friendlyAuth(error), error.status);
}
export async function signInWithApple() {
  const { error } = await sb.auth.signInWithOAuth({ provider: 'apple', options: { redirectTo: location.origin + location.pathname } });
  if (error) throw new ApiError(friendlyAuth(error), error.status);
}
export const signOut = () => sb.auth.signOut();
export const currentSession = async () => (await sb.auth.getSession()).data.session;
export const currentUser = async () => (await sb.auth.getUser()).data.user;
export const onAuth = (fn) => sb.auth.onAuthStateChange((_e, session) => fn(session));

function friendlyAuth(e) {
  const m = String(e.message || '');
  if (/signups not allowed|user not found/i.test(m)) return 'New accounts are paused right now. Sign in with the email you use on iPhone.';
  if (/not authorized/i.test(m)) return 'We can’t send sign-in emails to that address yet. Try another way to sign in.';
  if (/expired|invalid/i.test(m)) return 'That code didn’t work. Ask for a new one.';
  if (/rate|too many/i.test(m)) return 'Too many tries. Wait a minute and try again.';
  return m || 'Sign-in didn’t work. Try again.';
}

// One call to the game server. Returns its JSON, or throws ApiError with the server's own message.
export async function game(action, body = {}) {
  const session = await currentSession();
  if (!session) throw new ApiError('Please sign in again', 401);
  let res;
  try {
    res = await fetch(`${SUPABASE_URL}/functions/v1/game`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json', apikey: SUPABASE_KEY, Authorization: `Bearer ${session.access_token}` },
      body: JSON.stringify({ action, ...body }),
    });
  } catch {
    throw new ApiError('No connection. Check your internet and try again.', 0);
  }
  let data = {};
  try { data = await res.json(); } catch { /* empty */ }
  if (!res.ok || data.error) throw new ApiError(data.error || data.message || `Server error (${res.status})`, res.status);
  return data;
}

// The rules copy in this app must match the server's. The server doesn't report its version yet;
// once it adds rulesVersion to its replies, a mismatch blocks logging until the page is refreshed.
export function rulesMismatch(reply) {
  return reply && reply.rulesVersion !== undefined && reply.rulesVersion !== RULES_VERSION;
}
