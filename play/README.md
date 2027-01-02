# Path to Olympus web beta (`/play`)

A web version of the game, open to anyone with the link. It's a static page: no build step, no server of its own.
Every action goes to the Supabase `game` function, the same one the iPhone app uses, so one account
shows on the web what the server has. The page keeps no progress itself. The browser only stores the sign-in session,
an unfinished Walk the Path session, and the things the server has no place for yet: the background, hidden muscles,
one-side choices, the difficulty of each set and whether the privacy policy notice was closed (the list is at the top of `js/app.js`).

## Files

| Path | What it is |
| --- | --- |
| `index.html`, `css/app.css` | The page and its look, with the iPhone app's colors, type and spacing for dark and light |
| `js/app.js` | State, actions and the sign-in screen |
| `js/screens.js` | Every other screen, as HTML |
| `js/live.js` | Walk the Path: a session in progress, set by set (tested) |
| `js/look.js` | God badges, card colors and icons |
| `js/model.js` | Pure helpers between the server's replies and the screens (tested) |
| `js/sides.js` | The Both sides / One side switch: which exercises have it, and keeping the choice until the server stores it |
| `js/decay.js` | Muscle decay colors, one set for dark and one for light: green 0 to 4 days, fade from 5, gold 6, amber 8, red 10, never trained red |
| `js/api.js`, `js/config.js` | Sign-in and calls to the game function. The key in `config.js` is Supabase's publishable key, meant for client apps |
| `js/rules.mjs` | An exact copy of the server's `rules.mjs` (RULES_VERSION 2). Never edit it here |
| `vendor/supabase.js` | `@supabase/supabase-js` 2.121.0, bundled with esbuild 0.28.2 |
| `img/` | App icon sizes and the four free general marble backgrounds |
| `test/` | Logic tests: `npm test` (Node 22). Screen checks: `npm install`, then `npm run test:ui` |
| `tools/check-rules.mjs` | Checks that `js/rules.mjs` matches a copy of the server's file |
| `js/update.js`, `js/version.js`, `version.json`, `tools/stamp-version.mjs` | Loading new versions by themselves (see New versions) |

## Matching the iPhone app

The iPhone app (build 3) is the model: five tabs (Profile, Shop, Log, Social, Settings) that open on Log, a pinned
Walk the Path button with + Log beside it, and Walk the Path as a full screen with one set at a time. Its colors, type,
wording and steps come from the app. These panels follow the original game page instead, because their iPhone screens
haven't been compared yet: the character card, Devotion, Shop, the season cards, Your look, Choose Your Path, the
+ Log sheet, Quests, Delete, and the second and third welcome pages.

On purpose, the web differs here: the Both sides / One side switch (the app doesn't have it yet), "Match device"
instead of "Match phone", brighter blue text buttons on the dark theme, the workout log scrolling inside its own box,
and the name, time zone and sign-out controls in Settings.

Walk the Path starts on this device and tells the server right after, trying again if there is no signal. The +10% live
bonus counts from when the server heard. A finished session is saved to the day it began.

## New versions

**Every publish needs a new stamp:** run `node tools/stamp-version.mjs` in `play/`, then commit `index.html`, `version.json` and `js/version.js` with the change. Without a new stamp, open pages never notice the update. It gives the page a new version and writes it to
`js/version.js`, `version.json` and `index.html`, where every script (through the import map) and the stylesheet get
`?v=<version>` on their address, so a reload can never mix files from two versions.

An open page looks at `version.json` when it opens, when it comes back into view, and every 10 minutes
(`js/update.js`). When a new version is online it reloads at `?v=<new version>`, but only when nothing would be lost:
not during a save, with a sheet or question open, with Walk the Path on screen, on the code step, with something
typed, or while a sign-in is coming back from Apple. Right after opening it reloads at once if nothing has been
tapped yet; otherwise it waits until the page comes back into view. It tries once per version, so it can't loop, and
does nothing offline. A page opened before this was added has no check, so it needs to be reopened once.

## Keeping the rules in step

When the server's rules change, copy the deployed `rules.mjs` over `js/rules.mjs`, then run
`node tools/check-rules.mjs path/to/server/rules.mjs`. The iPhone app, the server and this page
must all carry the same `RULES_VERSION`. Once the server adds `rulesVersion` to its replies, the page
stops logging and asks for a refresh when the numbers differ.

## Both sides / One side

Exercises that can be done one side at a time show a switch in + Log and in Walk the Path.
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

From the iPhone app: the progress chart, the Pantheon, friends and Phalanx cards, training with someone, weight
tracking, export, Apple Watch and Health data. Recovery activities (the database has no recovery area). God
backgrounds and the shop (closed, and the server has no background items yet). Working offline, apart from a Walk the
Path session in progress.
