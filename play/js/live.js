// Walk the Path: a workout in progress, logged one set at a time, the way the iPhone app does it (LiveSession and
// WalkThePathView in build 3). Pure helpers: no DOM, no network, so they can be tested in Node.
// A session: { v: 2, id, startedAt, bonusFrom, date, reps, weight, done: [entry], cur: entry }.
// startedAt is this device's clock. bonusFrom is when the server heard about the session, which is what its live bonus counts from.
// An entry: { area, activity, exercise, effort, sets: [{ r, w, d }], min, side? }. d is the difficulty picked for that set.
import * as R from './rules.mjs';
import * as M from './model.js';
import { hasSides, sideOf } from './sides.js';

export const MAX_SETS = 10;
export const BONUS_ENDS = 360; // the server pays no live bonus on a session older than 6 hours
export const blankCur = (area = null, effort = 3) => ({ area, activity: null, exercise: null, effort, sets: [], min: 30 });
export const newLive = (id, date, now = new Date()) => ({
  v: 2, id, startedAt: now.toISOString(), bonusFrom: null, date, reps: 10, weight: 0, done: [], cur: blankCur(),
});

// A session begun on the first web beta, whose exercises kept a filled-in setList and whose current one could be null.
export function upgradeLive(L, tz) {
  if (!L || L.v === 2) return L;
  const conv = (d, sets) => ({ ...blankCur(d.area, d.effort), activity: d.activity, exercise: d.exercise || null, sets, min: d.min || 30, ...(d.side ? { side: d.side } : {}), ...(d.cid ? { cid: d.cid } : {}) });
  const out = { v: 2, id: L.id, startedAt: L.clientStartedAt || L.startedAt, bonusFrom: L.startedAt,
    date: R.todayIn(tz, new Date(L.startedAt)), reps: 10, weight: 0, done: (L.done || []).map((d) => conv(d, d.setList || [])), cur: blankCur() };
  if (L.current) {
    // Sets the player typed were done. Sets that were only filled in from last time become the starting numbers.
    const list = L.current.setList || [], last = list[list.length - 1];
    out.cur = conv(L.current, L.current.typed ? list : []);
    if (last) { out.reps = last.r; out.weight = last.w || 0; }
  }
  return out;
}

export const isSetBased = (e) => R.isSetAct(e.activity);
export const isLoggable = (e) => !!e.activity && (isSetBased(e) ? !!e.exercise && e.sets.length > 0 : e.min > 0);
// Everything logged so far, including the exercise in progress.
export const entries = (L) => [...L.done, ...(isSetBased(L.cur) && isLoggable(L.cur) ? [L.cur] : [])];
export const isFull = (L) => L.done.length >= R.MAX_ACTS;

// The shape model.js sends to the server and previews XP with.
export const toDraft = (e) => (isSetBased(e)
  ? { area: e.area, activity: e.activity, exercise: e.exercise, effort: e.effort, setList: e.sets.map((s) => ({ r: s.r, w: s.w })), ...(e.side ? { side: e.side } : {}) }
  : { area: e.area, activity: e.activity, effort: e.effort, min: e.min });
// An entry as it reads in lists: "Leg press · 3×10 @ 90 lb".
export function entryLabel(e) {
  const x = M.toServerEntry(toDraft(e));
  return M.workoutLabel(isSetBased(e) ? { ...x, min: x.sets * R.SET_MIN } : x);
}

export const elapsedMin = (L, now = Date.now()) => Math.max(0, (now - Date.parse(L.startedAt)) / 60000);
const bonusMin = (L, now = Date.now()) => (L.bonusFrom ? (now - Date.parse(L.bonusFrom)) / 60000 : 0);
export const earnsBonus = (L, now) => { const m = bonusMin(L, now); return m >= R.LIVE_MIN_MINUTES && m <= BONUS_ENDS; };
export const bonusLine = (L, now) => (earnsBonus(L, now) ? 'Includes +10% live bonus'
  : bonusMin(L, now) > BONUS_ENDS ? 'No live bonus after 6 hours'
    : !L.bonusFrom && elapsedMin(L, now) >= 1 ? 'Live bonus needs a connection' : `Live bonus unlocks at ${R.LIVE_MIN_MINUTES} min`);
export function clock(L, now = Date.now()) {
  const s = Math.floor(elapsedMin(L, now) * 60 + 1e-6), h = Math.floor(s / 3600), m = Math.floor(s / 60) % 60, p = (n) => String(n).padStart(2, '0');
  return (h ? `${h}:${p(m)}` : m) + ':' + p(s % 60);
}
export const previewXp = (L, view, now) => M.previewXp(entries(L).map(toDraft), view, L.date, { live: L.id, liveBonus: earnsBonus(L, now) }) || 0;
// Minutes counted toward the day's recovery rule, including this session.
export const minutesToday = (L, workouts) => workouts.filter((w) => w.date === L.date).reduce((n, w) => n + w.min, 0)
  + entries(L).reduce((n, e) => n + (isSetBased(e) ? e.sets.length * R.SET_MIN : e.min), 0);
export const recoveryLine = (used) => (used >= 120 ? ['stop', 'XP has stopped for today. Time to recover.']
  : used >= 60 ? ['half', `${used} min logged today · half XP until 120`] : ['', `${used} min logged today · full XP until 60`]);

// Where an exercise lives: machines first, like the app.
export function locate(exercise) {
  for (const activity of R.SET_ACTS) for (const area of M.WEB_AREAS) if (((R.EXERCISES[area] || {})[activity] || []).includes(exercise)) return { area, activity };
  return null;
}
// The most overdue muscles not yet worked this session, each with one suggested exercise.
export function upNext(L, rotation) {
  return M.upNext(rotation, entries(L).map((e) => e.exercise).filter(Boolean)).map((x) => ({ muscle: x.muscle, exercise: x.exercises[0], ...locate(x.exercises[0]) }));
}

// Reps, weight and difficulty from this exercise's last set: this session first, then history.
function lastSettings(L, exercise, side, workouts) {
  const mine = L.done.filter((e) => e.exercise === exercise && e.sets.length && (!side || sideOf(e) === side)).pop();
  if (mine) return { ...mine.sets[mine.sets.length - 1], effort: mine.effort };
  const last = M.lastSetsFor(workouts, exercise, side);
  return last ? { ...last.setList[last.setList.length - 1], effort: last.effort } : null;
}

// ---------- changes: each returns a new session ----------
export const pickArea = (L, area) => ({ ...L, cur: blankCur(area, L.cur.effort) });
export const pickActivity = (L, activity) => ({ ...L, cur: { ...L.cur, activity, exercise: null, sets: [] } });
export function pickExercise(L, area, activity, exercise, workouts) {
  const cur = { ...blankCur(area, L.cur.effort), activity, exercise };
  L = { ...L, touched: false };
  if (hasSides(exercise)) {
    const mine = L.done.filter((e) => e.exercise === exercise).pop();
    cur.side = mine ? sideOf(mine) : M.lastSideFor(workouts, exercise);
  }
  const pf = lastSettings(L, exercise, cur.side, workouts);
  return pf ? { ...L, reps: pf.r, weight: pf.w || 0, cur: { ...cur, effort: pf.effort } } : { ...L, cur };
}
// Flip the one side / both sides switch. With no sets logged yet, the numbers follow that side's last time;
// with no last time they lose the weight, because the other side's weight doesn't carry over.
export function pickSide(L, side, workouts) {
  if (L.cur.side === side) return L;
  const out = { ...L, cur: { ...L.cur, side } };
  if (L.cur.sets.length || L.touched) return out;
  const pf = lastSettings(L, L.cur.exercise, side, workouts);
  return pf ? { ...out, reps: pf.r, weight: pf.w || 0 } : { ...out, weight: 0 };
}
export const step = (L, key, by) => ({ ...L, touched: true, [key]: Math.min(key === 'reps' ? 100 : 1000, Math.max(key === 'reps' ? 1 : 0, L[key] + by)) });
export const setEffort = (L, effort) => ({ ...L, cur: { ...L.cur, effort } });
export const setMinutes = (L, min) => ({ ...L, cur: { ...L.cur, min: Math.min(240, Math.max(0, min)) } });
export const addSet = (L) => (L.cur.sets.length >= MAX_SETS ? L
  : { ...L, cur: { ...L.cur, sets: [...L.cur.sets, { r: L.reps, w: L.cur.activity === 'Bodyweight' ? 0 : L.weight, d: L.cur.effort }] } });
export const undoSet = (L) => ({ ...L, cur: { ...L.cur, sets: L.cur.sets.slice(0, -1) } });
// Close the exercise in progress. One with no sets is dropped, and so is a timed activity that was never added.
export const finishCur = (L) => ({ ...L, touched: false, done: isSetBased(L.cur) && isLoggable(L.cur) ? [...L.done, L.cur] : L.done, cur: blankCur(L.cur.area, L.cur.effort) });
export const addTimed = (L) => (isSetBased(L.cur) || !isLoggable(L.cur) ? L : { ...L, done: [...L.done, L.cur], cur: blankCur(L.cur.area, L.cur.effort) });
export const removeDone = (L, i) => ({ ...L, done: L.done.filter((_, x) => x !== i) });

// The difficulty of the set you're about to do, from the previous workout of this exercise.
// efforts: { workoutId: [difficulty of each set] }, kept on this device, as the app keeps it on the phone.
export function lastDifficulty(L, workouts, efforts = {}) {
  const next = L.cur.sets.length;
  if (next >= MAX_SETS || !L.cur.exercise) return '';
  const last = M.lastWorkoutFor(workouts, L.cur.exercise, L.cur.side);
  if (!last) return '';
  const n = last.setList && last.setList.length ? last.setList.length : last.sets;
  if (next >= n) return `Last time you stopped at ${n} ${n === 1 ? 'set' : 'sets'}`;
  const own = (efforts[last.id] || [])[next];
  return own ? `Last time, set ${next + 1}: difficulty ${own}` : `Last time: difficulty ${last.effort} for the whole exercise`;
}
