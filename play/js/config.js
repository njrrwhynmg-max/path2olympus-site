// Public client settings. The publishable key is meant to be in client apps: it only lets a browser
// talk to Supabase, and every game action still needs a signed-in player's token checked by the server.
export const SUPABASE_URL = 'https://xwgmiupzxsdutftlhfej.supabase.co';
export const SUPABASE_KEY = 'sb_publishable_FfSww3IW-mypdvZYrJx2zA_I8pgXgEI';
// The web beta is open: anyone with the link can make an account (Frank, Dec 24, 2026).
export const ALLOW_NEW_ACCOUNTS = true;
// Sign-in methods shown on the page. Emailed code beside Apple (Frank, Dec 31, 2026). Supabase sends the
// email through the project's own email sending (from admin@path2olympus.com), so it reaches any address.
export const EMAIL_SIGNIN = true;
export const APPLE_SIGNIN = true;
