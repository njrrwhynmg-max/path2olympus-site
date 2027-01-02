// Path to Olympus web beta: state and actions. The screens are in screens.js. All scoring happens on the server;
// this page only shows the server's data (through the shared rules) and sends the player's actions.
import * as R from './rules.mjs';
import * as M from './model.js';
import * as L from './live.js';
import * as V from './screens.js';
import { matchSaved, unsavedSides } from './sides.js';
import { esc } from './look.js';
import { EMAIL_SIGNIN, APPLE_SIGNIN } from './config.js';
import { startUpdates } from './update.js';
import { game, sendCode, verifyCode, signInWithApple, signOut, currentSession, onAuth, rulesMismatch, ApiError } from './api.js';

const $app = document.getElementById('app');
const $toast = document.getElementById('toast');
const $modal = document.getElementById('modal');
const { n0 } = V;

// ---------- kept on this device ----------
const LIVE_KEY = 'p2o.web.live';       // an unfinished Walk the Path session
const BG_KEY = 'p2o.web.bg';           // the background
const TAB_KEY = 'p2o.web.tab';         // the last tab, as the app remembers it
const HIDDEN_KEY = 'p2o.web.hidden';   // muscles hidden from the rotation: ['calves', ...]
const SIDES_KEY = 'p2o.web.sides';     // one-side choices the server didn't store: { workoutId: 'one' }
const EFFORTS_KEY = 'p2o.web.efforts'; // the difficulty of each set in a Walk the Path workout: { workoutId: [3, 4] }
const POLICY_KEY = 'p2o.web.policy-seen'; // the date of the last privacy policy notice closed here
function read(key, fallback) { try { return JSON.parse(localStorage.getItem(key) || 'null') || fallback; } catch { return fallback; } }
function keep(key, value) { try { localStorage.setItem(key, JSON.stringify(value)); } catch { /* still right until the page closes */ } }

const S = {
  session: null, view: null, tab: localStorage.getItem(TAB_KEY) || 'log', busy: false, blocked: false, dark: true,
  signin: { step: 'email', email: '' }, nameDraft: null,
  sheet: null,      // { k: 'log' } | { k: 'gods', path } | { k: 'finish' }
  welcome: null,    // { step, path } while the welcome pages show
  log: null,        // { date, done: [draft], cur: draft } while the Log workout sheet is open
  live: read(LIVE_KEY, null), walking: false, armed: false,
  sides: read(SIDES_KEY, {}), efforts: read(EFFORTS_KEY, {}), hidden: read(HIDDEN_KEY, []),
  policySeen: read(POLICY_KEY, ''),
  bg: localStorage.getItem(BG_KEY) === 'banded' ? 'banded' : 'soft',
};

// ---------- small helpers ----------
const uuid = () => (crypto.randomUUID ? crypto.randomUUID() : 'xxxxxxxx-xxxx-4xxx-yxxx-xxxxxxxxxxxx'.replace(/[xy]/g, (c) => {
  const r = (Math.random() * 16) | 0; return (c === 'x' ? r : (r & 3) | 8).toString(16); }));
let toastTimer;
function toast(msg) {
  $toast.textContent = msg; $toast.hidden = false;
  clearTimeout(toastTimer); toastTimer = setTimeout(() => { $toast.hidden = true; }, Math.max(2200, msg.length * 60));
}
const today = () => R.todayIn(S.view.player.tz);
function setLive(live) { S.live = live; if (live) keep(LIVE_KEY, live); else { localStorage.removeItem(LIVE_KEY); S.walking = false; } }

// After a save: remember what the server leaves out (one-side choices, each set's difficulty), and say so for sides.
function keepExtras(reply, entries, day, live) {
  const before = S.view.workouts, after = reply.workouts || [];
  const left = unsavedSides(before, after, entries, day, live?.id);
  if (live) {
    const sets = Object.fromEntries(matchSaved(before, after, entries, day, live.id).map(([i, w]) => [w.id, live.done[i].sets.map((s) => s.d)]).filter(([, d]) => d.length));
    S.efforts = { ...S.efforts, ...sets }; keep(EFFORTS_KEY, S.efforts);
  }
  if (!Object.keys(left).length) return '';
  S.sides = { ...S.sides, ...left }; keep(SIDES_KEY, S.sides);
  return ' · “One side” is saved on this device only for now';
}
const savedToast = (before, xp, lead = '') => (S.view.st.lv.L > before ? `${lead}You ascend to level ${S.view.st.lv.L}` : `${lead}+${n0(xp)} XP`);

// Signed out, by choice or by the server: forget the account and any code step, so sign-in starts over with an empty email box.
function forgetSession() { S.view = null; S.session = null; S.signin = { step: 'email', email: '' }; }

async function run(fn) {
  if (S.busy) return;
  S.busy = true; render();
  try { await fn(); } catch (e) {
    if (e instanceof ApiError && e.status === 401) { await signOut(); forgetSession(); }
    toast(e.message || 'Something went wrong');
  } finally { S.busy = false; render(); updates?.settle(); }
}
function take(reply) {
  if (rulesMismatch(reply)) S.blocked = true;
  if (reply.player) S.view = M.viewState(reply, S.sides);
  applyTheme();
}

// ---------- theme and background ----------
function isDark() {
  const t = S.view?.player?.theme || 'nero';
  if (t === 'light') return false;
  if (t === 'auto') return matchMedia('(prefers-color-scheme: dark)').matches;
  return true;
}
function applyTheme() {
  const dark = isDark();
  S.dark = dark;
  document.body.className = dark ? 'theme-dark' : 'theme-light';
  document.getElementById('bg').style.backgroundImage = `url(img/bg-general-${S.bg}-${dark ? 'dark' : 'light'}.jpg)`;
  document.querySelector('meta[name=theme-color]').content = dark ? '#111113' : '#f2eee6';
}
matchMedia('(prefers-color-scheme: dark)').addEventListener?.('change', () => { applyTheme(); render(); });

// ---------- drawing ----------
// Redraws keep each scroll position and the focused control.
function draw(root, html) {
  const at = {}, f = document.activeElement;
  root.querySelectorAll('[data-keep]').forEach((el) => { at[el.dataset.keep] = [el.scrollTop, el.scrollLeft]; });
  const focus = root.contains(f) && f !== root ? (f.id ? `#${f.id}` : f.tagName.toLowerCase() + Object.entries(f.dataset).map(([k, v]) => `[data-${k}="${CSS.escape(v)}"]`).join('')) : '';
  root.innerHTML = html;
  root.querySelectorAll('[data-keep]').forEach((el) => { const p = at[el.dataset.keep]; if (p) [el.scrollTop, el.scrollLeft] = p; });
  if (focus && /[#[]/.test(focus)) root.querySelector(focus)?.focus({ preventScroll: true });
}
function render() {
  document.body.classList.toggle('out', !S.session);
  if (!S.session) { S.sheet = S.welcome = null; renderSheet(); $app.innerHTML = signinScreen(); return; }
  if (!S.view) { $app.innerHTML = `<div class="boot">${S.busy ? 'Loading your climb…' : 'Couldn’t load your account.'}<br><br>${S.busy ? '' : '<button class="second" data-act="reload">Try again</button>'}</div>`; return; }
  if (!V.TABS.some(([k]) => k === S.tab)) S.tab = 'log';
  draw($app, S.welcome ? V.welcomeScreen(S) : S.live && S.walking ? V.walkScreen(S) : V.tabScreen(S));
  renderSheet();
}
function renderSheet() {
  if ($modal.onclick) return; // a question is up (confirmSheet)
  const html = S.sheet && { log: V.logSheet, gods: V.godsSheet, finish: V.finishSheet }[S.sheet.k](S);
  if (!html) { $app.inert = false; if (!$modal.hidden) { $modal.hidden = true; $modal.innerHTML = ''; } return; }
  const opening = $modal.hidden;
  $modal.hidden = false; $app.inert = true;
  draw($modal, `<div class="sheet" tabindex="-1" data-keep="${S.sheet.k}-${S.sheet.path || ''}">${html}</div>`);
  if (opening) $modal.firstElementChild.focus({ preventScroll: true });
}
const closeSheet = () => { S.sheet = null; S.log = null; render(); };

function signinScreen() {
  const si = S.signin;
  const form = si.step === 'email'
    ? `<form data-form="email" class="stack">
        <label>Email<input type="email" name="email" autocomplete="email" inputmode="email" required value="${esc(si.email)}"></label>
        <button class="primary wide" ${S.busy ? 'disabled' : ''}>Email me a sign-in code</button>
      </form>`
    : `<form data-form="code" class="stack">
        <p class="small muted">We sent a code to ${esc(si.email)}. Enter it here, or open the link in that email on this device.</p>
        <label>Code<input name="code" autocomplete="one-time-code" inputmode="numeric" pattern="[0-9]{6,10}" required></label>
        <button class="primary wide" ${S.busy ? 'disabled' : ''}>Sign in</button>
        <button type="button" class="link" data-act="resend">Send a new code</button>
        <button type="button" class="link" data-act="back-email">Use a different email</button>
      </form>`;
  const apple = `<button class="${EMAIL_SIGNIN ? '' : 'primary '}wide" data-act="apple" ${S.busy ? 'disabled' : ''}>Sign in with Apple</button>`;
  return `<div class="signin card stack">
    <img class="logo" src="img/icon-180.png" alt="">
    <h1 class="center">Path to Olympus</h1>
    <p class="center muted small">Web beta · free to try</p>
    ${EMAIL_SIGNIN ? `<p class="banner">Already play on iPhone? Sign in the same way you did there, so you land on the same account.</p>
    ${form}${APPLE_SIGNIN ? `<div class="center muted small">or</div>${apple}` : ''}`
    : `<p class="banner">Sign in with your Apple account. Already play on iPhone with Apple? You'll land on the same account.</p>${apple}
    <p class="center small muted">No Apple account? Sign-in by email is coming later.</p>`}
    <p class="center small"><a href="/support.html">Help</a> · <a href="/privacy.html">Privacy</a></p>
  </div>`;
}

// ---------- a yes-or-no question ----------
function confirmSheet(html, okLabel, danger, noLabel = 'Keep it') {
  return new Promise((resolve) => {
    $modal.innerHTML = `<div class="sheet">${html}<div class="grid2"><button data-m="no">${esc(noLabel)}</button>
      <button class="${danger ? 'danger' : 'primary'}" data-m="yes">${esc(okLabel)}</button></div></div>`;
    $modal.hidden = false;
    $modal.onclick = (e) => {
      const b = e.target.closest('[data-m]');
      if (!b && e.target !== $modal) return;
      $modal.hidden = true; $modal.onclick = null; resolve(b?.dataset.m === 'yes');
    };
  });
}

// ---------- loading ----------
async function loadState() {
  take(await game('state'));
  const here = Intl.DateTimeFormat().resolvedOptions().timeZone;
  S.live = L.upgradeLive(S.live, S.view?.player.tz || here);
  maybeWelcome();
  if (S.view && !S.view.player.tz && here) {
    try { take(await game('profile', { tz: here })); } catch { /* Settings still offers it */ }
  }
}

// Welcome shows once, to a player who hasn't seen it and has nothing logged. The server remembers.
function maybeWelcome() {
  if (!S.view || S.view.player.welcomed || S.view.workouts.length || S.live) return;
  S.welcome = { step: 0, path: '' };
}

// Every second while a session runs: the clock, and the bonus once it unlocks.
let hadBonus = false, lastTry = 0;
function tick() {
  const s = S.live; if (!s || !S.view) return;
  if (!s.bonusFrom && Date.now() - lastTry > 20000) registerLive();
  const btn = document.getElementById('walkBtn'); if (btn) btn.textContent = V.walkLabel(s);
  const el = document.getElementById('clock'); if (!el) return;
  el.textContent = L.clock(s); document.getElementById('bonus').textContent = L.bonusLine(s);
  if (L.earnsBonus(s) !== hadBonus) { hadBonus = !hadBonus; document.getElementById('liveXp').textContent = `+${n0(L.previewXp(s, S.view))} XP`; }
}
setInterval(tick, 1000);

// Tell the server a session began, so its +10% clock starts. With no signal the session still runs, and this is tried again.
async function registerLive() {
  const { id, startedAt } = S.live;
  lastTry = Date.now();
  try {
    const r = await game('live_start', { id, clientStartedAt: startedAt });
    if (S.live?.id === id) { setLive({ ...S.live, bonusFrom: r.startedAt }); tick(); } else dropLive(id);
  } catch { /* tick tries again */ }
}
const dropLive = (id) => game('live_cancel', { id }).catch(() => { /* an empty session on the server does no harm */ });

// A page left open past midnight still thinks it's yesterday.
document.addEventListener('visibilitychange', () => { if (!document.hidden && S.view && !S.busy && today() !== S.view.today) run(loadState); });

// ---------- the Log workout sheet ----------
const blankLog = (area = 'cardio', effort = 3) => ({ area, activity: null, exercise: null, effort, min: 30 });
const cur = () => S.log.cur;
const setCur = (d) => { S.log.cur = d; render(); };
function pickLogActivity(activity) {
  const { area, effort } = cur();
  setCur(R.isSetAct(activity) ? { area, activity, exercise: null, effort } : M.normalize({ area, activity, effort, min: 30 }));
}
function showPreview() {
  const p = V.logPreview(S);
  document.getElementById('pvXp').textContent = `+${n0(p.xp)} XP`; document.getElementById('pvNote').textContent = p.note;
}
const logError = () => (!cur().activity ? 'Pick an activity first' : !V.isPicked(cur()) ? 'Pick an exercise first' : R.entryError(M.toServerEntry(cur())));
async function saveLog() {
  // An empty form after "+ Add another activity" doesn't stop the save.
  const err = logError(); if (err && (cur().activity || !S.log.done.length)) return toast(err);
  await run(async () => {
    const drafts = V.sheetEntries(S.log), day = S.log.date, before = S.view.st.lv.L;
    const entries = drafts.map((d) => M.toServerEntry(d, d.cid || (d.cid = uuid())));
    const reply = await game('log', { day, entries });
    const kept = keepExtras(reply, entries, day);
    take(reply); S.sheet = null; S.log = null;
    toast(savedToast(before, reply.xp) + kept);
  });
}

// ---------- Walk the Path ----------
async function bankLive() {
  await run(async () => {
    const s = L.finishCur(S.live), before = S.view.st.lv.L;
    s.done = s.done.map((d) => ({ ...d, cid: d.cid || uuid() }));
    setLive(s); // keep the ids, so a retry after a dropped connection can't log twice
    const entries = s.done.map((d) => M.toServerEntry(L.toDraft(d), d.cid));
    const reply = await game('log', { day: s.date, entries, liveSessionId: s.id, clientStartedAt: s.startedAt });
    const kept = keepExtras(reply, entries, s.date, s);
    take(reply); setLive(null); S.sheet = null;
    toast(savedToast(before, reply.xp, 'Workout complete! ') + kept);
  });
}

async function deleteWorkout(id) {
  const w = S.view.workouts.find((x) => x.id === id); if (!w) return;
  let lost;
  try { lost = (await game('forfeits', { id })).lost || []; } catch (e) { return toast(e.message); }
  if (!await confirmSheet(V.deleteSheet(w, lost), 'Delete and forfeit', true, 'Keep workout')) return;
  run(async () => {
    take(await game('delete', { id }));
    if (S.sides[id]) { delete S.sides[id]; keep(SIDES_KEY, S.sides); }
    if (S.efforts[id]) { delete S.efforts[id]; keep(EFFORTS_KEY, S.efforts); }
    toast(lost.length ? 'Workout deleted · bonuses forfeited' : 'Workout deleted');
  });
}
async function pickGod(god) {
  if (god === S.view.player.god) { if (S.sheet) closeSheet(); return; }
  await run(async () => { take(await game('profile', { god })); if (S.sheet) S.sheet = null; toast(`You walk with ${R.godOf(god).n}`); });
}
function finishWelcome() {
  S.welcome = null; render();
  if (!S.view.player.welcomed) game('profile', { welcomed: true }).then(take).catch(() => { /* it shows again next time */ });
}

// ---------- taps ----------
const live = (s) => { setLive(s); render(); };
const profile = (patch) => run(async () => { take(await game('profile', patch)); });
const ACTIONS = {
  reload: () => run(loadState),
  'back-email': () => { S.signin.step = 'email'; render(); },
  resend: () => run(async () => { await sendCode(S.signin.email); toast('A new code is on its way. Use the newest email.'); }),
  apple: () => run(signInWithApple),
  signout: async () => { await signOut(); forgetSession(); render(); },
  close: closeSheet,
  'policy-close': () => { S.policySeen = V.POLICY_DATE; keep(POLICY_KEY, S.policySeen); render(); },
  // Profile and Settings
  'open-gods': () => { S.sheet = { k: 'gods', path: '' }; render(); },
  path: (b) => { (S.welcome || S.sheet).path = b.dataset.v; render(); },
  god: (b) => pickGod(b.dataset.v),
  skin: (b) => profile({ skin: b.dataset.v }),
  theme: (b) => profile({ theme: b.dataset.v }),
  tz: (b) => run(async () => { take(await game('profile', { tz: b.dataset.v })); toast('Time zone saved'); }),
  welcome: () => { S.welcome = { step: 0, path: '' }; render(); },
  'welcome-step': (b) => { S.welcome = { step: S.welcome.step + +b.dataset.v, path: '' }; render(); },
  'welcome-done': finishWelcome,
  // Log
  delete: (b) => deleteWorkout(b.dataset.id),
  'open-log': () => { S.log = { date: today(), done: [], cur: blankLog() }; S.sheet = { k: 'log' }; render(); },
  area: (b) => { const d = cur(), a = b.dataset.v; setCur({ ...blankLog(a, d.effort) }); if (M.kindOf(a) === M.kindOf(d.area) && d.activity) pickLogActivity(d.activity); },
  activity: (b) => pickLogActivity(b.dataset.v),
  exercise: (b) => setCur(M.startExercise(M.normalize({ ...cur(), exercise: b.dataset.v }), S.view.workouts)),
  side: (b) => setCur(M.switchSide(cur(), b.dataset.v, S.view.workouts)),
  effort: (b) => setCur({ ...cur(), effort: +b.dataset.v }),
  'add-set': () => { const d = cur(); setCur(M.normalize({ ...d, typed: true, setList: [...d.setList, { ...d.setList[d.setList.length - 1] }] })); },
  'drop-set': (b) => { const d = cur(); setCur(M.normalize({ ...d, typed: true, setList: d.setList.filter((_, j) => j !== +b.dataset.j) })); },
  undraft: (b) => { S.log.done.splice(+b.dataset.i, 1); render(); },
  'add-activity': () => { const err = logError(); if (err) return toast(err); S.log.done.push(cur()); setCur(blankLog(cur().area)); $modal.firstElementChild.scrollTop = 0; },
  'save-log': saveLog,
  // Walk the Path
  walk: () => { S.walking = true; S.armed = false; if (!S.live) { hadBonus = false; setLive(L.newLive(uuid(), today())); registerLive(); } render(); },
  'live-min': () => { S.walking = false; render(); },
  'live-discard': () => {
    if (!S.armed) { S.armed = true; render(); return; }
    dropLive(S.live.id); setLive(null); render(); toast('Session discarded');
  },
  'live-next': (b) => { const at = L.locate(b.dataset.v); live(L.pickExercise(S.live, at.area, at.activity, b.dataset.v, S.view.workouts)); },
  'live-area': (b) => live(L.pickArea(S.live, b.dataset.v)),
  'live-activity': (b) => live(L.pickActivity(S.live, b.dataset.v)),
  'live-exercise': (b) => live(L.pickExercise(S.live, S.live.cur.area, S.live.cur.activity, b.dataset.v, S.view.workouts)),
  'live-side': (b) => live(L.pickSide(S.live, b.dataset.v, S.view.workouts)),
  'live-effort': (b) => live(L.setEffort(S.live, +b.dataset.v)),
  'live-step': (b) => live(L.step(S.live, b.dataset.k, +b.dataset.by)),
  'live-set': () => { if (S.live.cur.sets.length >= L.MAX_SETS) return toast(`${L.MAX_SETS} sets is the most for one exercise`); live(L.addSet(S.live)); toast(`Set ${S.live.cur.sets.length} logged`); },
  'live-undo': () => live(L.undoSet(S.live)),
  'live-change': () => live(L.finishCur(S.live)),
  'live-next-ex': () => live(L.finishCur(S.live)),
  'live-timed': () => { if (!(S.live.cur.min > 0)) return toast('Set how long it lasted first'); live(L.addTimed(S.live)); },
  'live-drop': (b) => live(L.removeDone(S.live, +b.dataset.i)),
  'live-complete': () => { S.sheet = { k: 'finish' }; render(); },
  'live-bank': bankLive,
};
function onClick(e) {
  if ($modal.onclick) { setTimeout(render, 0); return; } // confirmSheet has its own buttons; put any sheet back after it
  if (e.target === $modal && S.sheet) return S.busy || closeSheet();
  const b = e.target.closest('button'); if (!b || b.disabled) return;
  if (b.dataset.tab) { S.tab = b.dataset.tab; localStorage.setItem(TAB_KEY, S.tab); S.nameDraft = null; $app.innerHTML = ''; render(); return; }
  const act = b.dataset.act; if (!act || !ACTIONS[act]) return;
  if (act !== 'live-discard') S.armed = false;
  ACTIONS[act](b);
}

// Pickers and fields. Reps and weight don't redraw, so a tap on the next button right after typing still lands.
const FIELDS = {
  title: (el) => profile({ title: el.value }),
  bg: (el) => { S.bg = el.value; localStorage.setItem(BG_KEY, S.bg); applyTheme(); render(); },
  muscle: (el) => { S.hidden = el.checked ? S.hidden.filter((k) => k !== el.dataset.k) : [...S.hidden, el.dataset.k]; keep(HIDDEN_KEY, S.hidden); },
  date: (el) => { if (el.value && el.value <= today()) S.log.date = el.value; render(); },
  reps: (el) => typeSet(el, 'r'),
  weight: (el) => typeSet(el, 'w'),
};
function typeSet(el, key) {
  const j = +el.dataset.j, d = cur();
  S.log.cur = M.normalize({ ...d, typed: true, setList: d.setList.map((s, i) => (i === j ? { ...s, [key]: +el.value } : s)) });
  el.value = cur().setList[j][key]; showPreview();
}
function onChange(e) {
  const el = e.target;
  if (el.name === 'name') { S.nameDraft = el.value; return; }
  if (el.dataset.dur) {
    const pick = (k) => +el.closest('.dur').querySelector(`[data-dur=${k}]`).value, min = Math.min(240, pick('h') * 60 + pick('m'));
    if (el.dataset.for === 'live') setLive(L.setMinutes(S.live, min)); else { S.log.cur = { ...cur(), min: min || 1 }; render(); }
    return;
  }
  FIELDS[el.dataset.set]?.(el);
}
for (const root of [$app, $modal]) { root.addEventListener('click', onClick); root.addEventListener('change', onChange); }
document.addEventListener('keydown', (e) => { if (e.key === 'Escape' && S.sheet && !S.busy && !$modal.onclick) closeSheet(); });

$app.addEventListener('submit', (e) => {
  e.preventDefault();
  const f = e.target, kind = f.dataset.form, data = new FormData(f);
  if (kind === 'email') {
    const email = String(data.get('email') || '').trim();
    return run(async () => { await sendCode(email); S.signin = { step: 'code', email }; });
  }
  if (kind === 'code') {
    const code = String(data.get('code') || '').trim();
    return run(async () => { await verifyCode(S.signin.email, code); S.session = await currentSession(); await loadState(); });
  }
  if (kind === 'name') {
    const name = String(data.get('name') || '').trim();
    const err = R.nameError(name); if (err) return toast(err);
    S.nameDraft = name;
    return run(async () => { take(await game('profile', { name })); S.nameDraft = null; toast('Name saved'); });
  }
});

// ---------- new versions ----------
// The page reloads for a new version only when nothing on screen would be lost (see js/update.js).
// Walk the Path in progress is kept in this browser, but its screen isn't, so a reload waits until it's closed.
function isQuiet() {
  if (S.busy || S.sheet || S.log || S.welcome || S.walking || $modal.onclick || !$modal.hidden) return false;
  if (S.signin.step !== 'email' || S.nameDraft !== null) return false; // a code to enter, a name being changed
  // anything typed, and on the sign-in screen any email in the box, even one the page filled back in
  const typed = [...document.querySelectorAll('#app input, #app textarea')].some((el) => !/checkbox|radio/.test(el.type) && (S.session ? el.value !== el.defaultValue : el.value !== ''));
  if (typed) return false;
  return !/[?&](code|error)=/.test(location.search); // a sign-in on its way back
}
let updates = null;

// ---------- start ----------
async function start() {
  applyTheme();
  S.session = await currentSession();
  onAuth((session) => {
    const was = !!S.session; S.session = session;
    if (session && !was && !S.view && !S.busy) run(loadState);
    if (!session) { if (was) forgetSession(); S.view = null; render(); }
  });
  updates = startUpdates({ isQuiet });
  if (S.session) await run(loadState); else { render(); updates.settle(); }
}
start();
