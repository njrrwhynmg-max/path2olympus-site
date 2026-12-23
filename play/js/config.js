// Public client settings. The publishable key is meant to be in client apps: it only lets a browser
// talk to Supabase, and every game action still needs a signed-in player's token checked by the server.
export const SUPABASE_URL = 'https://xwgmiupzxsdutftlhfej.supabase.co';
export const SUPABASE_KEY = 'sb_publishable_FfSww3IW-mypdvZYrJx2zA_I8pgXgEI';
// The web beta signs in existing accounts only, until the server's tester list exists.
export const ALLOW_NEW_ACCOUNTS = false;
