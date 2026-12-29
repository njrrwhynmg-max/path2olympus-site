// Path to Olympus web beta: the screens. All scoring happens on the server; this file only shows
// the server's data (through the shared rules) and sends the player's actions.
import * as R from './rules.mjs';
import * as M from './model.js';
import { SIDES, hasSides, unsavedSides } from './sides.js';
import { decayColor, decayLabel } from './decay.js';
import { EMAIL_SIGNIN, APPLE_SIGNIN } from './config.js';
import { game, sendCode, verifyCode, signInWithApple, signOut, currentSession, onAuth, rulesMismatch, ApiError } from './api.js';

const $app = document.getElementById('app');
const $toast = document.getElementById('toast');
const $modal = document.getElementById('modal');
const LIVE_KEY = 'p2o.web.live';
const BG_KEY = 'p2o.web.bg';
const SIDES_KEY = 'p2o.web.sides';

const S = {
  session: null, view: null, tab: 'home', busy: false, blocked: false,
  signin: { step: 'email', email: '' },
  log: { day: null, drafts: [] },
  live: readLive(), sides: readSides(),
  bg: localStorage.getItem(BG_KEY) === 'banded' ? 'banded' : 'soft',
};

// ---------- small helpers ----------
const esc = (v) => String(v ?? '').replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
const uuid = () => (crypto.randomUUID ? crypto.randomUUID() : 'xxxxxxxx-xxxx-4xxx-yxxx-xxxxxxxxxxxx'.replace(/[xy]/g, (c) => {
  const r = (Math.random() * 16) | 0; return (c === 'x' ? r : (r & 3) | 8).toString(16); }));
const n0 = (v) => Number(v || 0).toLocaleString();
let toastTimer;
function toast(msg) {
  $toast.textContent = msg; $toast.hidden = false;
  clearTimeout(toastTimer); toastTimer = setTimeout(() => { $toast.hidden = true; }, 3800);
}
function readLive() { try { return JSON.parse(localStorage.getItem(LIVE_KEY) || 'null'); } catch { return null; } }
function saveLive() { if (S.live) localStorage.setItem(LIVE_KEY, JSON.stringify(S.live)); else localStorage.removeItem(LIVE_KEY); }
// One-side choices the server didn't store, kept on this device: { workoutId: 'one' }.
function readSides() { try { return JSON.parse(localStorage.getItem(SIDES_KEY) || '{}') || {}; } catch { return {}; } }
function saveSides() { try { localStorage.setItem(SIDES_KEY, JSON.stringify(S.sides)); } catch { /* still right until the page closes */ } }
// After a save: remember any one-side choice the server left out, and say so.
function keepSides(reply, entries, day, live) {
  const left = unsavedSides(S.view.workouts, reply.workouts || [], entries, day, live);
  if (!Object.keys(left).length) return '';
  S.sides = { ...S.sides, ...left }; saveSides();
  return ' · “One side” is saved on this device only for now';
}

async function run(fn) {
  if (S.busy) return;
  S.busy = true; render();
  try { await fn(); } catch (e) {
    if (e instanceof ApiError && e.status === 401) { await signOut(); S.view = null; S.session = null; }
    toast(e.message || 'Something went wrong');
  } finally { S.busy = false; render(); }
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
  document.body.className = dark ? 'theme-dark' : 'theme-light';
  document.getElementById('bg').style.backgroundImage = `url(img/bg-general-${S.bg}-${dark ? 'dark' : 'light'}.jpg)`;
  document.querySelector('meta[name=theme-color]').content = dark ? '#141210' : '#f3eee3';
}
matchMedia('(prefers-color-scheme: dark)').addEventListener?.('change', applyTheme);

// ---------- screens ----------
function render() {
  if (!S.session) { $app.innerHTML = signinScreen(); return; }
  if (!S.view) { $app.innerHTML = `<div class="boot">${S.busy ? 'Loading your climb…' : 'Couldn’t load your account.'}<br><br>${S.busy ? '' : '<button data-act="reload">Try again</button>'}</div>`; return; }
  const scrollTop = $app.querySelector('.scroll')?.scrollTop || 0;
  const body = { home: homeScreen, log: logScreen, walk: walkScreen, body: bodyScreen, me: meScreen }[S.tab]();
  $app.innerHTML = `${body}${tabBar()}`;
  const sc = $app.querySelector('.scroll'); if (sc) sc.scrollTop = scrollTop;
  if (S.tab === 'walk') tickTimer();
}

function tabBar() {
  const t = [['home', '⌂', 'Home'], ['log', '+', 'Log'], ['walk', '⛰', 'Walk'], ['body', '◐', 'Body'], ['me', '☉', 'Me']];
  return `<div class="tabs"><nav aria-label="Main">${t.map(([k, i, l]) =>
    `<button data-tab="${k}" ${S.tab === k ? 'aria-current="page"' : ''}><span aria-hidden="true">${i}</span>${l}${k === 'walk' && S.live ? ' •' : ''}</button>`).join('')}</nav></div>`;
}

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

function header(title) {
  const p = S.view.player, g = R.godOf(p.god);
  return `<div class="top"><h1>${esc(title)}</h1><span class="chip">${esc(g.n)}</span></div>
    ${S.blocked ? '<p class="banner">This page is out of date. Refresh it before logging.</p>' : ''}`;
}

function homeScreen() {
  const { st, player } = S.view, lv = st.lv;
  const pct = Math.min(100, Math.round((lv.into / lv.need) * 100));
  const recent = st.ws.slice().reverse().slice(0, 40);
  return `<section class="screen">
    ${header(player.display_name || 'Wanderer')}
    <div class="card stack">
      <div class="row between"><h2>Level ${lv.L}</h2><span class="muted small">${n0(lv.into)} / ${n0(lv.need)} XP</span></div>
      <div class="bar" role="progressbar" aria-valuenow="${pct}" aria-valuemin="0" aria-valuemax="100"><i style="width:${pct}%"></i></div>
      <div class="chips"><span class="chip">${n0(st.xp)} XP</span><span class="chip">${n0(st.coins)} Coins</span>
        <span class="chip">${n0(st.stones)} Pathstones</span><span class="chip">Streak ${st.streak} wk</span>
        ${st.clockedIn ? '<span class="chip done">Clocked in today</span>' : ''}</div>
    </div>
    <div class="card"><h2>This week</h2>
      ${st.quests.map((q) => `<div class="item"><div class="grow"><div>${esc(q.t)}</div><div class="small muted">${esc(q.s)} · ${q.r} XP</div></div>
        <span class="${q.v >= q.g ? 'done' : 'muted'}">${q.v >= q.g ? 'Done' : `${fmtNum(Math.min(q.v, q.g))}/${q.g}`}</span></div>`).join('')}
    </div>
    <div class="card grow"><h2>Workouts</h2>
      <div class="scroll">${recent.length ? recent.map(workoutRow).join('') : '<p class="muted">No workouts yet. Tap Log to add one.</p>'}</div>
    </div>
  </section>`;
}
const fmtNum = (v) => (Math.round(v * 10) / 10).toString();
function workoutRow(w) {
  const late = R.lateLabel(R.fOf(w));
  return `<div class="item"><div class="grow"><div>${esc(M.workoutLabel(w))}</div>
    <div class="small muted">${esc(M.fmtDay(w.date))} · ${esc(R.AREAS[w.area] || w.area)} · ${w.xp} XP${w.live ? ' · Walk the Path' : ''}${late ? ' · ' + esc(late) : ''}</div></div>
    <button class="link danger" data-act="delete" data-id="${esc(w.id)}" ${S.busy ? 'disabled' : ''}>Delete</button></div>`;
}

// ----- Log -----
function logScreen() {
  const L = S.log, v = S.view;
  if (!L.day) L.day = v.today;
  const days = M.dayChoices(v.today);
  const xp = L.drafts.length ? M.previewXp(L.drafts, v, L.day) : null;
  return `<section class="screen">
    ${header('Log a workout')}
    <div class="card stack">
      <label>Day<select data-log="day">${days.map((d) => `<option value="${d.key}" ${d.key === L.day ? 'selected' : ''}>${esc(d.label)}${d.note ? ' · ' + esc(d.note) : ''}</option>`).join('')}</select></label>
    </div>
    <div class="card grow"><div class="row between"><h2>Activities</h2><span class="small muted">${L.drafts.length}/${R.MAX_ACTS}</span></div>
      <div class="scroll">${L.drafts.map((d, i) => draftEditor(d, i, 'log')).join('') || '<p class="muted">Add what you did. Strength is logged by sets, everything else by minutes.</p>'}</div>
      <div class="stack" style="margin-top:10px">
        <button class="wide" data-act="add-draft" ${L.drafts.length >= R.MAX_ACTS ? 'disabled' : ''}>Add activity</button>
        <button class="primary wide" data-act="save-log" ${!L.drafts.length || S.busy || S.blocked ? 'disabled' : ''}>Save${xp !== null ? ` · about ${n0(xp)} XP` : ''}</button>
      </div>
    </div>
  </section>`;
}

function draftEditor(d, i, where) {
  const setAct = R.isSetAct(d.activity), bw = d.activity === 'Bodyweight';
  const opt = (list, cur, lab = (x) => x) => list.map((x) => `<option value="${esc(x)}" ${x === cur ? 'selected' : ''}>${esc(lab(x))}</option>`).join('');
  const last = setAct ? M.lastSetsFor(S.view.workouts, d.exercise, d.side) : null;
  const k = `data-where="${where}" data-i="${i}"`;
  return `<div class="item" style="display:block">
    <div class="grid2">
      <label>Area<select ${k} data-f="area">${opt(M.WEB_AREAS, d.area, (a) => R.AREAS[a])}</select></label>
      <label>Activity<select ${k} data-f="activity">${opt(M.activitiesFor(d.area), d.activity)}</select></label>
    </div>
    ${setAct ? `<label style="margin-top:8px">Exercise<select ${k} data-f="exercise">${opt(R.exercisesFor(d.area, d.activity), d.exercise)}</select></label>
      ${hasSides(d.exercise) ? `<div class="seg" role="group" aria-label="Sides" style="margin-top:8px">${SIDES.map(([v, l]) =>
        `<button ${k} data-act="side" data-v="${v}" aria-pressed="${d.side === v}">${l}</button>`).join('')}</div>
      ${d.side === 'one' ? '<p class="small muted" style="margin:6px 0 0">Enter what each side does. Doing both sides once is one set.</p>' : ''}` : ''}
      ${last ? `<p class="small muted" style="margin:6px 0 0">Last time (${esc(M.fmtDay(last.date))}): ${last.setList.map((s) => s.r + (bw ? '' : '×' + s.w)).join(', ')}${bw ? ' reps' : ' lb'}${d.side === 'one' ? ' each side' : ''} · difficulty ${last.effort}</p>` : ''}
      ${d.setList.map((s, j) => `<div class="setrow"><span class="n">Set ${j + 1}</span>
        <label class="row" style="flex-direction:row;align-items:center">Reps<input type="number" min="1" max="100" ${k} data-f="reps" data-j="${j}" value="${s.r}"></label>
        ${bw ? '' : `<label class="row" style="flex-direction:row;align-items:center">lb<input type="number" min="0" max="1000" step="2.5" ${k} data-f="weight" data-j="${j}" value="${s.w}"></label>`}
        ${d.setList.length > 1 ? `<button class="link" ${k} data-act="drop-set" data-j="${j}" aria-label="Remove set ${j + 1}">✕</button>` : ''}</div>`).join('')}
      <button class="link" ${k} data-act="add-set" ${d.setList.length >= 10 ? 'disabled' : ''}>+ Add set</button>`
    : `<label style="margin-top:8px">Minutes<input type="number" min="1" max="240" ${k} data-f="min" value="${d.min}"></label>`}
    <div style="margin-top:8px"><span class="small muted">Difficulty</span>
      <div class="seg">${R.EFFORT.map((e) => `<button ${k} data-act="effort" data-v="${e.k}" aria-pressed="${d.effort === e.k}">${e.l}</button>`).join('')}</div></div>
    <div class="row between" style="margin-top:6px"><span class="small muted">${setAct ? `${d.setList.length} sets · counts as ${d.setList.length * R.SET_MIN} min` : ''}</span>
      <button class="link danger" ${k} data-act="drop-draft">Remove</button></div>
  </div>`;
}

// ----- Walk the Path -----
function walkScreen() {
  const v = S.view, L = S.live;
  if (!L) {
    const next = M.upNext(v.st.rotation);
    return `<section class="screen">${header('Walk the Path')}
      <div class="card stack"><p>Log live at the gym, set by set. Sessions of ${R.LIVE_MIN_MINUTES} minutes or more earn +${Math.round(R.LIVE_BONUS * 100)}% XP and count toward the weekly Walk the Path quest.</p>
        <button class="primary wide" data-act="live-start" ${S.busy || S.blocked ? 'disabled' : ''}>Start a session</button></div>
      <div class="card grow"><h2>Up next</h2><div class="scroll">${next.map(upNextRow).join('')}</div></div>
    </section>`;
  }
  const done = L.done || [];
  const next = M.upNext(v.st.rotation, done.map((d) => d.exercise).filter(Boolean));
  const mins = minsSince(L.startedAt);
  const xp = done.length ? M.previewXp(done, v, v.today, { live: L.id, liveBonus: mins >= R.LIVE_MIN_MINUTES }) : null;
  return `<section class="screen">${header('Walk the Path')}
    <div class="card row between"><div><div class="timer" id="timer">${fmtClock(L.startedAt)}</div>
      <div class="small muted">${mins >= R.LIVE_MIN_MINUTES ? 'Live bonus earned' : `Live bonus after ${R.LIVE_MIN_MINUTES} min`}</div></div>
      <button class="danger" data-act="live-cancel" ${S.busy ? 'disabled' : ''}>Cancel</button></div>
    <div class="card grow"><div class="row between"><h2>This session</h2><span class="small muted">${done.length}/${R.MAX_ACTS}</span></div>
      <div class="scroll">
        ${L.current ? draftEditor(L.current, 0, 'live') + '<button class="primary wide" data-act="live-done-ex" style="margin:8px 0">Done with this exercise</button>' : ''}
        ${done.map((d, i) => `<div class="item"><div class="grow">${esc(M.workoutLabel(fromDraft(d)))}<div class="small muted">Difficulty ${d.effort}</div></div>
          <button class="link danger" data-act="live-drop" data-i="${i}">Remove</button></div>`).join('')}
        ${!L.current ? `<h3 style="margin:10px 0 4px">Up next</h3>${next.map(upNextRow).join('')}
          <button class="wide" data-act="live-add" style="margin-top:8px" ${done.length >= R.MAX_ACTS ? 'disabled' : ''}>Pick another exercise</button>` : ''}
      </div>
      <button class="primary wide" style="margin-top:10px" data-act="live-finish" ${!done.length || S.busy || S.blocked || L.current ? 'disabled' : ''}>Finish and save${xp !== null ? ` · about ${n0(xp)} XP` : ''}</button>
    </div>
  </section>`;
}
function upNextRow(x) {
  return `<div class="item"><span class="dot" style="background:${decayColor(x.muscle.days)}"></span>
    <div class="grow"><div>${esc(x.muscle.n)}</div><div class="small muted">${esc(decayLabel(x.muscle.days))}</div></div>
    ${S.live && !S.live.current ? `<select data-act="live-pick" aria-label="Exercise for ${esc(x.muscle.n)}"><option value="">Pick</option>${x.exercises.map((e) => `<option>${esc(e)}</option>`).join('')}</select>`
      : `<span class="small muted">${esc(x.exercises.join(', '))}</span>`}</div>`;
}
// A draft shaped like a workout, for actLabel.
function fromDraft(d) {
  const e = M.toServerEntry(d);
  return R.isSetAct(e.activity) ? { ...e, min: e.sets * R.SET_MIN } : e;
}
const minsSince = (iso) => Math.max(0, (Date.now() - Date.parse(iso)) / 60000);
function fmtClock(iso) {
  const s = Math.floor(minsSince(iso) * 60), h = Math.floor(s / 3600), m = Math.floor((s % 3600) / 60), ss = s % 60;
  return (h ? h + ':' + String(m).padStart(2, '0') : m) + ':' + String(ss).padStart(2, '0');
}
let timer;
function tickTimer() {
  clearInterval(timer);
  if (!S.live) return;
  timer = setInterval(() => { const el = document.getElementById('timer'); if (el && S.live) el.textContent = fmtClock(S.live.startedAt); else clearInterval(timer); }, 1000);
}

// ----- Body (muscle rotation) -----
function bodyScreen() {
  const rot = S.view.st.rotation;
  return `<section class="screen">${header('Muscle rotation')}
    <div class="card small muted">Green is fresh. From day 5 it fades to gold, then amber, and turns red at day 10. Nothing has to be trained weekly.</div>
    <div class="card grow"><div class="scroll">${rot.map((m) => `<div class="item"><span class="dot" style="background:${decayColor(m.days)}"></span>
      <div class="grow">${esc(m.n)}</div><span class="small muted">${esc(decayLabel(m.days))}</span></div>`).join('')}</div></div>
  </section>`;
}

// ----- Me -----
function meScreen() {
  const p = S.view.player, st = S.view.st;
  const here = Intl.DateTimeFormat().resolvedOptions().timeZone;
  const gods = R.PATH_ORDER.concat('neutral').map((pk) => `<optgroup label="${esc(R.PATHS[pk].n)}">${R.GODS.filter((g) => g.p === pk)
    .map((g) => `<option value="${g.k}" ${g.k === p.god ? 'selected' : ''}>${esc(g.n)}: ${esc(g.d)}</option>`).join('')}</optgroup>`).join('');
  const theme = p.theme || 'nero';
  return `<section class="screen">${header('Me')}
    <div class="card grow"><div class="scroll stack">
      <form data-form="name" class="stack"><label>Name<input name="name" maxlength="20" value="${esc(p.display_name || '')}" placeholder="Pick a name"></label>
        <button ${S.busy ? 'disabled' : ''}>Save name</button><span class="small muted">You can change it once every 30 days.</span></form>
      <label>God<select data-me="god">${gods}</select></label>
      <div><span class="small muted">Theme</span><div class="seg">${[['nero', 'Dark'], ['light', 'Light'], ['auto', 'Auto']].map(([k, l]) =>
        `<button data-act="theme" data-v="${k}" aria-pressed="${theme === k}">${l}</button>`).join('')}</div></div>
      <div><span class="small muted">Background (saved on this device)</span><div class="seg">${[['soft', 'Soft marble'], ['banded', 'Banded marble']].map(([k, l]) =>
        `<button data-act="bg" data-v="${k}" aria-pressed="${S.bg === k}">${l}</button>`).join('')}</div>
        <span class="small muted">God backgrounds come to the web later.</span></div>
      <div class="small"><div>Time zone: ${esc(p.tz || 'not set')}</div>
        ${p.tz !== here ? `<button class="link" data-act="tz" data-v="${esc(here)}">Use ${esc(here)}</button><span class="muted"> (once a day)</span>` : ''}</div>
      <div class="small muted">Might ${st.might} · Endurance ${st.endurance} · Agility ${st.agility}</div>
      <div class="small"><a href="/support.html">Report a bug or get help</a> · <a href="/privacy.html">Privacy</a></div>
      <div class="small muted">Web beta · rules version ${R.RULES_VERSION}</div>
      <button data-act="signout">Sign out</button>
    </div></div>
  </section>`;
}

// ---------- modal ----------
function confirmSheet(html, okLabel, danger) {
  return new Promise((resolve) => {
    $modal.innerHTML = `<div class="sheet">${html}<div class="grid2"><button data-m="no">Keep it</button>
      <button class="${danger ? 'danger' : 'primary'}" data-m="yes">${esc(okLabel)}</button></div></div>`;
    $modal.hidden = false;
    $modal.onclick = (e) => {
      const b = e.target.closest('[data-m]');
      if (!b && e.target !== $modal) return;
      $modal.hidden = true; $modal.onclick = null; resolve(b?.dataset.m === 'yes');
    };
  });
}

// ---------- actions ----------
async function loadState() {
  take(await game('state'));
  const here = Intl.DateTimeFormat().resolvedOptions().timeZone;
  if (S.view && !S.view.player.tz && here) {
    try { take(await game('profile', { tz: here })); } catch { /* the Me tab still offers it */ }
  }
}

function draftAt(where, i) { return where === 'live' ? S.live.current : S.log.drafts[i]; }
function setDraft(where, i, d) { if (where === 'live') { S.live.current = d; saveLive(); } else S.log.drafts[i] = d; }

// A blank activity whose switch starts on what was used last time.
function newDraft(area) {
  const d = M.blankEntry(area);
  return d.side ? M.normalize({ ...d, side: M.lastSideFor(S.view.workouts, d.exercise) }) : d;
}

function changeDraft(el) {
  const where = el.dataset.where, i = +el.dataset.i, f = el.dataset.f;
  let d = { ...draftAt(where, i) };
  const prevEx = d.exercise;
  if (f === 'reps' || f === 'weight') {
    const j = +el.dataset.j; d.setList = d.setList.map((s, x) => (x === j ? { ...s, [f === 'reps' ? 'r' : 'w']: +el.value } : s)); d.typed = true;
  } else if (f === 'min') d.min = +el.value;
  else d[f] = el.value;
  d = M.normalize(d);
  if (R.isSetAct(d.activity) && d.exercise !== prevEx) d = M.startExercise(d, S.view.workouts);
  setDraft(where, i, d); render();
}

$app.addEventListener('change', (e) => {
  const el = e.target;
  if (el.dataset.f) return changeDraft(el);
  if (el.dataset.log === 'day') { S.log.day = el.value; render(); return; }
  if (el.dataset.me === 'god') return run(async () => { take(await game('profile', { god: el.value })); toast('God changed'); });
  if (el.dataset.act === 'live-pick' && el.value) {
    const at = M.areaForExercise(el.value);
    if (!at) return;
    S.live.current = M.startExercise(M.normalize({ area: at.area, activity: at.activity, exercise: el.value, effort: 3 }), S.view.workouts);
    saveLive(); render();
  }
});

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
    return run(async () => { take(await game('profile', { name })); toast('Name saved'); });
  }
});

$app.addEventListener('click', async (e) => {
  const b = e.target.closest('button'); if (!b || b.disabled) return;
  const tab = b.dataset.tab; if (tab) { S.tab = tab; render(); return; }
  const act = b.dataset.act; if (!act) return;
  const where = b.dataset.where, i = +b.dataset.i;
  switch (act) {
    case 'reload': return run(loadState);
    case 'back-email': S.signin.step = 'email'; return render();
    case 'apple': return run(signInWithApple);
    case 'signout': await signOut(); S.view = null; S.session = null; S.tab = 'home'; return render();
    case 'add-draft': {
      const prev = S.log.drafts[S.log.drafts.length - 1];
      S.log.drafts.push(newDraft(prev ? prev.area : 'upper')); return render();
    }
    case 'drop-draft':
      if (where === 'live') { S.live.current = null; saveLive(); } else S.log.drafts.splice(i, 1);
      return render();
    case 'add-set': { const d = draftAt(where, i); const l = d.setList[d.setList.length - 1];
      setDraft(where, i, M.normalize({ ...d, typed: true, setList: [...d.setList, { ...l }] })); return render(); }
    case 'drop-set': { const d = draftAt(where, i), j = +b.dataset.j;
      setDraft(where, i, M.normalize({ ...d, typed: true, setList: d.setList.filter((_, x) => x !== j) })); return render(); }
    case 'side': setDraft(where, i, M.switchSide(draftAt(where, i), b.dataset.v, S.view.workouts)); return render();
    case 'effort': setDraft(where, i, M.normalize({ ...draftAt(where, i), effort: +b.dataset.v })); return render();
    case 'save-log': return run(async () => {
      const entries = S.log.drafts.map((d) => M.toServerEntry(d, d.cid || (d.cid = uuid())));
      const bad = entries.map(R.entryError).find(Boolean); if (bad) throw new ApiError(bad);
      const reply = await game('log', { day: S.log.day, entries });
      const kept = keepSides(reply, entries, S.log.day);
      take(reply); S.log = { day: null, drafts: [] }; S.tab = 'home';
      toast(`Saved · ${n0(reply.xp)} XP${kept}`);
    });
    case 'delete': return deleteWorkout(b.dataset.id);
    case 'theme': return run(async () => { take(await game('profile', { theme: b.dataset.v })); });
    case 'bg': S.bg = b.dataset.v; localStorage.setItem(BG_KEY, S.bg); applyTheme(); return render();
    case 'tz': return run(async () => { take(await game('profile', { tz: b.dataset.v })); toast('Time zone saved'); });
    case 'live-start': return run(async () => {
      const id = uuid(), clientStartedAt = new Date().toISOString();
      const r = await game('live_start', { id, clientStartedAt });
      S.live = { id: r.id, startedAt: r.startedAt, clientStartedAt, done: [], current: null }; saveLive();
    });
    case 'live-add': S.live.current = newDraft('upper'); saveLive(); return render();
    case 'live-done-ex': {
      const d = S.live.current, err = R.entryError(M.toServerEntry(d)); if (err) return toast(err);
      S.live.done.push(d); S.live.current = null; saveLive(); return render();
    }
    case 'live-drop': S.live.done.splice(i, 1); saveLive(); return render();
    case 'live-cancel': {
      const ok = await confirmSheet('<h2>Cancel this session?</h2><p>The exercises you added here won’t be saved.</p>', 'Cancel session', true);
      if (!ok) return;
      return run(async () => {
        try { await game('live_cancel', { id: S.live.id }); } catch (err) { if (!(err instanceof ApiError) || err.status === 0) throw err; }
        S.live = null; saveLive();
      });
    }
    case 'live-finish': return run(async () => {
      const L = S.live;
      const entries = L.done.map((d) => M.toServerEntry(d, d.cid || (d.cid = uuid())));
      saveLive(); // keep the ids, so a retry after a dropped connection can't log twice
      const reply = await game('log', { day: S.view.today, entries, liveSessionId: L.id, clientStartedAt: L.clientStartedAt });
      const kept = keepSides(reply, entries, S.view.today, L.id);
      take(reply); S.live = null; saveLive(); S.tab = 'home';
      toast(`Session saved · ${n0(reply.xp)} XP${kept}`);
    });
  }
});

async function deleteWorkout(id) {
  let lost = [];
  try { lost = (await game('forfeits', { id })).lost || []; } catch (e) { return toast(e.message); }
  const s = M.forfeitSummary(lost);
  const w = S.view.workouts.find((x) => x.id === id);
  const parts = [s.xp && `${n0(s.xp)} bonus XP`, s.coins && `${n0(s.coins)} Coins`, s.stones && `${n0(s.stones)} Pathstones`, s.devotion && `${n0(s.devotion)} Devotion`].filter(Boolean);
  const ok = await confirmSheet(`<h2>Delete this workout?</h2><p>${esc(w ? M.workoutLabel(w) : 'This workout')} and its ${n0(w?.xp || 0)} XP.</p>
    <p>${parts.length ? 'It also takes back ' + esc(parts.join(', ')) + ' that no longer qualify.' : 'No other rewards are affected.'}</p>`, 'Delete', true);
  if (!ok) return;
  run(async () => { take(await game('delete', { id })); if (S.sides[id]) { delete S.sides[id]; saveSides(); } toast('Workout deleted'); });
}

// ---------- start ----------
async function start() {
  applyTheme();
  S.session = await currentSession();
  onAuth((session) => {
    const was = !!S.session; S.session = session;
    if (session && !was && !S.view && !S.busy) run(loadState);
    if (!session) { S.view = null; render(); }
  });
  if (S.session) await run(loadState); else render();
}
start();
