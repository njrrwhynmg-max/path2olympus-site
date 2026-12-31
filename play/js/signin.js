// The sign-in screen and the check for a brand-new account made by mistake.
// Kept apart from app.js so other screens can change without touching sign-in.
import { EMAIL_SIGNIN, APPLE_SIGNIN, GOOGLE_SIGNIN, MORE_WAYS_LINE } from './config.js';

// Which providers Supabase has switched on. A button only shows once its provider is on,
// so the page never offers a sign-in that fails. Apple is assumed on if the check can't run,
// because it was on when this page went live (Dec 31, 2026); Google is assumed off.
export const providers = { apple: true, google: false, email: false, checked: false };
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

// Google's standard color "G", as used in Google's own Sign in with Google button.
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
          <button type="button" class="link" data-act="back-email">Use a different email</button>
        </form>`;
  }
  const none = !buttons.length && !email;
  return `<div class="signin card stack">
    <img class="logo" src="img/icon-180.png" alt="">
    <h1 class="center">Path to Olympus</h1>
    <p class="center muted small">Web beta · free to try</p>
    <p class="banner">Already play on iPhone? Sign in the same way you do there, so you land on the same account.</p>
    ${buttons.length ? `<div class="stack providers">${buttons.join('')}</div>` : ''}
    ${email ? `${buttons.length ? '<div class="center muted small">or</div>' : ''}${email}` : ''}
    ${none ? '<p class="center muted">Sign-in isn’t available right now. Please try again later.</p>' : ''}
    ${MORE_WAYS_LINE ? `<p class="center small muted" data-more-ways>${esc(MORE_WAYS_LINE)}</p>` : ''}
    <p class="center small"><a href="/support.html">Help</a> · <a href="/privacy.html">Privacy</a></p>
  </div>`;
}

// A brand-new account, just made by a sign-in, with nothing in it yet. If the player already has
// progress under another sign-in (for example Apple on iPhone, with a different email or Hide My Email),
// Supabase can't link the two, so they'd start over without knowing. The page asks once.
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
  return { google: 'Google', apple: 'Apple', email: 'email' }[p] || 'this sign-in';
};
export const noticeKey = (user) => `p2o.web.fresh-seen.${user?.id || ''}`;
export function freshAccountSheet(user, esc) {
  const via = providerName(user);
  const other = via === 'Apple' ? 'Google' : 'Apple';
  return `<h2>This is a new account</h2>
    <p>You signed in with ${esc(via)}, and this account has no workouts yet.</p>
    <p>Already play Path to Olympus? Sign out and sign in with ${esc(other)}, or whichever way you use on iPhone, to keep your progress.</p>`;
}
