// Public client settings. The publishable key is meant to be in client apps: it only lets a browser
// talk to Supabase, and every game action still needs a signed-in player's token checked by the server.
export const SUPABASE_URL = 'https://xwgmiupzxsdutftlhfej.supabase.co';
export const SUPABASE_KEY = 'sb_publishable_FfSww3IW-mypdvZYrJx2zA_I8pgXgEI';
// The web beta is open: anyone with the link can make an account (Frank, Dec 24, 2026).
export const ALLOW_NEW_ACCOUNTS = true;
// Sign-in methods shown on the page. Apple only for now (Frank, Dec 24, 2026): Supabase's built-in email
// can't send to the public. Turn EMAIL_SIGNIN on once a custom email provider is set up in Supabase.
export const EMAIL_SIGNIN = false;
export const APPLE_SIGNIN = true;
// Sign in with Google, so people without an Apple account can play (Frank, Dec 31, 2026).
// The button shows only once Google is switched on in Supabase, so it never fails.
export const GOOGLE_SIGNIN = true;
// The line under the sign-in buttons. Wording suggested to Frank on Dec 31; change it here.
export const MORE_WAYS_LINE = 'More ways to sign in are on the way.';
