# Path to Olympus web beta (`/play`)

A web version of the game, open to anyone with the link. It's a static page: no build step, no server of its own.
Every action goes to the Supabase `game` function, the same one the iPhone app uses, so one account
shows the same progress on the web and on iPhone. The page keeps no progress itself; it only stores the
sign-in session, an unfinished Walk the Path session and the background choice in the browser.

## Files

| Path | What it is |
| --- | --- |
| `index.html`, `css/app.css` | The page and its look: one screen per tab, only lists scroll |
| `js/app.js` | The screens and actions |
| `js/model.js` | Pure helpers between the server's replies and the screens (tested) |
| `js/sides.js` | The Both sides / One side switch: which exercises have it, and keeping the choice until the server stores it |
| `js/decay.js` | Muscle decay colors: green 0 to 4 days, fade from 5, gold 6, amber 8, red 10, never trained red |
| `js/api.js`, `js/config.js` | Sign-in and calls to the game function. The key in `config.js` is Supabase's publishable key, meant for client apps |
| `js/rules.mjs` | An exact copy of the server's `rules.mjs` (RULES_VERSION 2). Never edit it here |
| `vendor/supabase.js` | `@supabase/supabase-js` 2.121.0, bundled with esbuild 0.28.2 |
| `img/` | App icon sizes and the four free general marble backgrounds |
| `test/` | Logic tests: `npm test` (Node 22) |
| `tools/check-rules.mjs` | Checks that `js/rules.mjs` matches a copy of the server's file |

## Keeping the rules in step

When the server's rules change, copy the deployed `rules.mjs` over `js/rules.mjs`, then run
`node tools/check-rules.mjs path/to/server/rules.mjs`. The iPhone app, the server and this page
must all carry the same `RULES_VERSION`. Once the server adds `rulesVersion` to its replies, the page
stops logging and asks for a refresh when the numbers differ.

## Both sides / One side

Exercises that can be done one side at a time show a switch under the exercise picker, in Log and in Walk the Path.
One side means the reps and weight are what each side did, and doing both sides once is one set. XP doesn't change.
The list lives in `js/sides.js`, not `rules.mjs`, so the rules copy still matches the server's.

The page sends `side: "both"` or `"one"` with each of those exercises. A server without the side change ignores it.
The page then remembers one-side workouts in this browser (`p2o.web.sides`), says so after saving, and still shows
"each side". Other devices show those workouts as both sides. Once the server returns a side, that is what counts.

## Supabase settings this page needs (not done yet)

1. **Redirect URL:** add `https://path2olympus.com/play/` to Authentication > URL Configuration > Redirect URLs,
   so the emailed link and Sign in with Apple can come back to the page.
2. **Emailed code (off for now, `EMAIL_SIGNIN = false`):** the Magic Link email template needs `{{ .Token }}` in it for a 6-digit code to appear.
   Without it, testers can still use the link in the email, on the same device.
3. **New accounts:** open (`ALLOW_NEW_ACCOUNTS = true` in `config.js`). Supabase's built-in email service only
   sends to the project's team and only 2 emails an hour, so public email sign-in needs a custom SMTP provider
   (https://supabase.com/docs/guides/auth/auth-smtp). Turning on Supabase's CAPTCHA protection helps against
   fake sign-ups (https://supabase.com/docs/guides/auth/auth-captcha); the page would then need the CAPTCHA widget.
4. **Sign in with Apple on the web:** needs a Services ID, a signing key and a client secret made in the
   Apple Developer account, renewed every six months. See
   https://supabase.com/docs/guides/auth/social-login/auth-apple

## Not in this version

God backgrounds and the shop (the server has no background items yet), the last set's difficulty
(the server stores one difficulty per exercise), recovery activities (the database has no recovery area),
group workouts, Apple Watch and Health data, and working offline.

## Sign in with Google (branch sign-in-google)

- The Google button shows only when Supabase reports Google as switched on (`/auth/v1/settings`), so it never
  fails. Apple shows when Apple is on, or when that check can't be read.
- Button rules followed: https://developers.google.com/identity/branding-guidelines and
  https://developer.apple.com/design/human-interface-guidelines/sign-in-with-apple. Both buttons are white and the
  same size. The Google "G" is the standard color mark; swap in the SVG from Google's signin-assets.zip to match
  Google's file exactly. The Apple button has no Apple logo yet: Apple asks for its own artwork from
  https://developer.apple.com/design/resources/ and that file isn't in this repo.
- Accounts: Supabase links a Google sign-in to an existing account with the same email
  (https://supabase.com/docs/guides/auth/identities). A different email, or Apple's Hide My Email, makes a new
  account. A new, empty account made by a sign-in gets a one-time warning with Sign out or Start fresh.
- `MORE_WAYS_LINE` in `config.js` holds the line under the buttons.
