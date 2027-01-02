// The sign-in screen, which sign-ins Supabase has switched on, a sign-in that came back with an error,
// and the check for a brand-new account made by mistake. Kept apart from app.js so other screens can change
// without touching sign-in.
import { EMAIL_SIGNIN, APPLE_SIGNIN, GOOGLE_SIGNIN, MORE_WAYS_LINE } from './config.js';

// Which sign-ins Supabase has switched on. A button only shows once its sign-in is on, so the page never offers
// one that fails. If the check can't be read, Apple and email stay (both were on when this was written, Jan 2,
// 2027) and Google stays hidden.
export const providers = { apple: true, google: false, email: true, checked: false };
export function setProviders(external) {
  if (!external || typeof external !== 'object') return providers;
  providers.apple = !!external.apple;
  providers.google = !!external.google;
  providers.email = !!external.email;
  providers.checked = true;
  return providers;
}
export const showApple = () => APPLE_SIGNIN && providers.apple;
export const showGoogle = () => GOOGLE_SIGNIN && providers.google;
export const showEmail = () => EMAIL_SIGNIN && providers.email;

// Google's standard color "G", as in Google's own Sign in with Google button.
// Branding rules: https://developers.google.com/identity/branding-guidelines
// To match Google's files exactly, swap in the SVG from Google's signin-assets.zip.
const G_LOGO = `<svg class="g-logo" viewBox="0 0 48 48" width="20" height="20" aria-hidden="true" focusable="false">
<path fill="#EA4335" d="M24 9.5c3.54 0 6.71 1.22 9.21 3.6l6.85-6.85C35.9 2.38 30.47 0 24 0 14.62 0 6.51 5.38 2.56 13.22l7.98 6.19C12.43 13.72 17.74 9.5 24 9.5z"/>
<path fill="#4285F4" d="M46.98 24.55c0-1.57-.15-3.09-.38-4.55H24v9.02h12.94c-.58 2.96-2.26 5.48-4.78 7.18l7.73 6c4.51-4.18 7.09-10.36 7.09-17.65z"/>
<path fill="#FBBC05" d="M10.53 28.59c-.48-1.45-.76-2.99-.76-4.59s.27-3.14.76-4.59l-7.98-6.19C.92 16.46 0 20.12 0 24c0 3.88.92 7.54 2.56 10.78l7.97-6.19z"/>
<path fill="#34A853" d="M24 48c6.48 0 11.93-2.13 15.89-5.81l-7.73-6c-2.15 1.45-4.92 2.3-8.16 2.3-6.26 0-11.57-4.22-13.47-9.91l-7.98 6.19C6.51 42.62 14.62 48 24 48z"/>
</svg>`;

export function signinHtml({ busy, signin, esc }) {
  const dis = busy ? 'disabled' : '';
  const buttons = [];
  if (showApple()) buttons.push(`<button class="btn-provider btn-apple" data-act="apple" ${dis}><span>Sign in with Apple</span></button>`);
  if (showGoogle()) buttons.push(`<button class="btn-provider btn-google" data-act="google" ${dis}>${G_LOGO}<span>Sign in with Google</span></button>`);
  let email = '';
  if (showEmail()) {
    email = signin.step === 'email'
      ? `<form data-form="email" class="stack">
          <label>Email<input type="email" name="email" autocomplete="email" inputmode="email" required value="${esc(signin.email)}"></label>
          <button class="primary wide" ${dis}>Email me a sign-in code</button>
        </form>`
      : `<form data-form="code" class="stack">
          <p class="small muted">We sent a code to ${esc(signin.email)}. Enter it here, or open the link in that email on this device.</p>
          <label>Code<input name="code" autocomplete="one-time-code" inputmode="numeric" pattern="[0-9]{6,10}" required></label>
          <button class="primary wide" ${dis}>Sign in</button>
          <button type="button" class="link" data-act="resend">Send a new code</button>
          <button type="button" class="link" data-act="back-email">Use a different email</button>
        </form>`;
  }
  const none = !buttons.length && !email;
  return `<div class="signin card stack">
    <img class="logo" src="img/icon-180.png" alt="">
    <h1 class="center">Path to Olympus</h1>
    <p class="center muted small">Web beta · free to try</p>
    <p class="banner">Already play on iPhone? Sign in the same way you did there, so you land on the same account.</p>
    ${email}
    ${email && buttons.length ? '<div class="center muted small">or</div>' : ''}
    ${buttons.length ? `<div class="stack providers">${buttons.join('')}</div>` : ''}
    ${none ? '<p class="center muted">Sign-in isn’t available right now. Please try again later.</p>' : ''}
    ${MORE_WAYS_LINE ? `<p class="center small muted" data-more-ways>${esc(MORE_WAYS_LINE)}</p>` : ''}
    <p class="center small"><a href="/support.html">Help</a> · <a href="/privacy.html">Privacy</a></p>
  </div>`;
}

// A sign-in with Apple or Google that came back with an error, such as someone pressing Cancel at Google.
// Supabase puts error= and error_description= on the return address, in the query or after the #.
// Returns the words to show, or '' when there was no error.
export function returnedError(href) {
  let url; try { url = new URL(href); } catch { return ''; }
  const p = new URLSearchParams(url.search);
  for (const [k, v] of new URLSearchParams(url.hash.replace(/^#/, ''))) if (!p.has(k)) p.set(k, v);
  const code = p.get('error'); if (!code) return '';
  const said = `${code} ${p.get('error_code') || ''} ${p.get('error_description') || ''}`;
  if (/access_denied|cancel|denied/i.test(said)) return 'Sign-in was cancelled. Nothing changed. Try again when you’re ready.';
  return 'That sign-in didn’t work. Try again, or use another way to sign in.';
}
// The return address without the error, so a reload doesn't show it again.
export function withoutError(href) {
  const url = new URL(href);
  for (const k of ['error', 'error_code', 'error_description', 'state']) url.searchParams.delete(k);
  const hash = new URLSearchParams(url.hash.replace(/^#/, ''));
  for (const k of ['error', 'error_code', 'error_description', 'state']) hash.delete(k);
  return url.pathname + url.search + (hash.toString() ? `#${hash}` : '');
}

// A brand-new account, just made by a sign-in, with nothing in it yet. If the player already has progress
// under another sign-in (for example Apple on iPhone with Hide My Email, or a different email), Supabase can't
// link the two, so they'd start over without knowing. The page asks once.
const FRESH_MINUTES = 15;
export function isFreshEmptyAccount(user, view, now = Date.now()) {
  if (!user || !view) return false;
  const created = Date.parse(user.created_at || '');
  if (!Number.isFinite(created) || now - created > FRESH_MINUTES * 60000) return false;
  const ids = Array.isArray(user.identities) ? user.identities : [];
  if (ids.length > 1) return false; // already linked to another sign-in
  return !(view.workouts || []).length && !(view.ledger || []).length;
}
export const providerName = (user) => {
  const p = (user?.app_metadata?.provider) || user?.identities?.[0]?.provider || '';
  return { google: 'Google', apple: 'Apple', email: 'an emailed code' }[p] || 'this sign-in';
};
export const noticeKey = (user) => `p2o.web.fresh-seen.${user?.id || ''}`;
export function freshAccountSheet(user, esc) {
  return `<h2>This is a new account</h2>
    <p>You signed in with ${esc(providerName(user))}, and this account has no workouts yet.</p>
    <p>Already play Path to Olympus? Sign out, then sign in the way you do on iPhone to keep your progress.</p>`;
}
