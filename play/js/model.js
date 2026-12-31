// Pure helpers between the server's replies and the screens. No DOM, no network, so they can be tested in Node.
import * as R from './rules.mjs';
import { hasSides, sideOf, withSides } from './sides.js';

// Areas the web offers. "recovery" is left out: the database has no recovery value yet, so the server can't save one.
export const WEB_AREAS = Object.keys(R.AREAS).filter((a) => a !== 'recovery');
export const kindOf = (area) => (area === 'cardio' ? 'cardio' : area === 'mobility' ? 'mobility' : 'strength');
export const activitiesFor = (area) => R.ACTS[kindOf(area)];

// The server sends raw workouts and ledger; the shared rules turn them into what the screens show.
// keptSides: one-side choices this device remembers for workouts the server stored without a side.
export function viewState(reply, keptSides = {}) {
  const { player, today, ledger = [] } = reply;
  const workouts = withSides(reply.workouts || [], keptSides);
  const st = R.computeState({ workouts, ledger, godKey: player.god, today });
  return { player, today, workouts, ledger, st };
}

// A blank activity for the log form.
export function blankEntry(area = 'upper') {
  const activity = activitiesFor(area)[0];
  return normalize({ area, activity, effort: 3 });
}

// Keep an entry consistent after any field changes (area changes the activities, activity the exercises).
export function normalize(e) {
  const out = { ...e };
  if (!WEB_AREAS.includes(out.area)) out.area = 'upper';
  const acts = activitiesFor(out.area);
  if (!acts.includes(out.activity)) out.activity = acts[0];
  if (!R.EFFORT.some((x) => x.k === out.effort)) out.effort = 3;
  if (R.isSetAct(out.activity)) {
    const ex = R.exercisesFor(out.area, out.activity);
    if (!ex.includes(out.exercise)) out.exercise = ex[0];
    if (!Array.isArray(out.setList) || !out.setList.length) out.setList = [{ r: 10, w: 0 }];
    out.setList = out.setList.slice(0, 10).map((s) => ({ r: clamp(+s.r || 1, 1, 100), w: clamp(+s.w || 0, 0, 1000) }));
    if (hasSides(out.exercise)) out.side = sideOf(out); else delete out.side;
    delete out.min;
  } else {
    delete out.exercise; delete out.setList; delete out.side;
    out.min = clamp(Math.round(+out.min || 30), 1, 240);
  }
  return out;
}
const clamp = (v, lo, hi) => Math.min(hi, Math.max(lo, v));

// What the server's `log` action expects for one activity.
export function toServerEntry(e, cid) {
  const n = normalize(e);
  const base = { area: n.area, activity: n.activity, effort: n.effort, cid };
  if (!R.isSetAct(n.activity)) return { ...base, min: n.min };
  const sl = n.setList, bw = n.activity === 'Bodyweight';
  const out = { ...base, exercise: n.exercise, sets: sl.length, reps: sl[0].r };
  if (!bw) out.weight = sl[0].w;
  if (n.side) out.side = n.side;
  const varied = sl.some((s) => s.r !== sl[0].r || (!bw && s.w !== sl[0].w));
  if (varied) out.setList = sl.map((s) => ({ r: s.r, w: bw ? 0 : s.w }));
  return out;
}

// XP preview for a draft session, worked out with the same rules the server will use.
// The server's answer is the one that counts; this is only shown while filling the form.
export function previewXp(drafts, view, day, opts = {}) {
  const entries = drafts.map((d) => toServerEntry(d));
  if (entries.some((e) => R.entryError(e))) return null;
  const banked = R.bankSession(entries, view.workouts, view.player.god, day, view.today, opts);
  return banked.reduce((n, w) => n + w.xp, 0);
}

// Newest first: every time this exercise was logged in sets.
const timesLogged = (workouts, exercise) => workouts.filter((w) => w.exercise === exercise && w.sets)
  .sort((a, b) => (a.date < b.date ? 1 : a.date > b.date ? -1 : (b.t || 0) - (a.t || 0)));

// The last time this exercise was logged: its sets, to start a new entry from.
// With a side, only workouts done that way count, so one-side numbers never mix with both-side ones.
export function lastSetsFor(workouts, exercise, side) {
  const w = timesLogged(workouts, exercise).find((x) => !side || sideOf(x) === side);
  if (!w) return null;
  const setList = w.setList && w.setList.length ? w.setList.map((s) => ({ r: s.r, w: s.w || 0 }))
    : Array.from({ length: w.sets }, () => ({ r: w.reps, w: w.weight || 0 }));
  return { date: w.date, effort: w.effort, setList };
}

// Where the switch starts for an exercise: whatever was used last time, otherwise both sides.
export function lastSideFor(workouts, exercise) {
  const w = timesLogged(workouts, exercise)[0];
  return w ? sideOf(w) : 'both';
}

// A draft that just got this exercise: the switch and the sets start from last time.
export function startExercise(d, workouts) {
  const out = normalize({ ...d, side: lastSideFor(workouts, d.exercise) });
  const last = lastSetsFor(workouts, out.exercise, out.side);
  return last ? normalize({ ...out, setList: last.setList, effort: last.effort, typed: false }) : out;
}

// Flip the switch. Sets the player typed stay. Sets that were only filled in switch to that side's last time,
// and with no last time they lose their weight, because the other side's weight doesn't carry over.
export function switchSide(d, side, workouts) {
  const out = normalize({ ...d, side });
  if (d.typed || out.side === d.side) return out;
  const last = lastSetsFor(workouts, out.exercise, out.side);
  return normalize({ ...out, setList: last ? last.setList : out.setList.map((s) => ({ r: s.r, w: 0 })) });
}

// How a workout reads in lists: the shared label, plus "each side" for one-side work.
export const workoutLabel = (w) => R.actLabel(w) + (w.side === 'one' ? ' each side' : '');

// Days the log form lets you pick: today and the 7 before it, with the late-logging note for each.
export function dayChoices(today, count = 8) {
  const out = [];
  for (let i = 0; i < count; i++) {
    const k = R.kd(R.dn(today) - i);
    const f = R.lateFactor(k, today);
    out.push({ key: k, label: i === 0 ? 'Today' : i === 1 ? 'Yesterday' : fmtDay(k), note: R.lateLabel(f) });
  }
  return out;
}

// "Mon, Dec 21" for a date key.
export const fmtDay = (k) => new Date(R.dn(k) * 864e5).toLocaleDateString(undefined, { weekday: 'short', month: 'short', day: 'numeric', timeZone: 'UTC' });

// Sum of what deleting a workout would take back.
export function forfeitSummary(lost = []) {
  const s = { xp: 0, coins: 0, stones: 0, devotion: 0 };
  for (const e of lost) { s.xp += e.xp || 0; s.coins += e.coin || 0; s.stones += e.ps || 0; s.devotion += e.dev || 0; }
  return s;
}

// Exercises to suggest in Walk the Path: the most overdue muscles not yet worked this session.
export function upNext(rotation, doneExercises = [], n = 3) {
  const doneMuscles = new Set(doneExercises.flatMap((x) => (R.WORKS[x] || []).slice(0, 1)));
  const out = [];
  for (const m of rotation) {
    if (doneMuscles.has(m.k)) continue;
    const ex = R.exercisesForMuscle(m.k);
    if (ex.length) out.push({ muscle: m, exercises: ex });
    if (out.length >= n) break;
  }
  return out;
}

// The area an exercise belongs to, for Walk the Path picks.
export function areaForExercise(exercise) {
  for (const a of WEB_AREAS) for (const act of R.SET_ACTS) if (((R.EXERCISES[a] || {})[act] || []).includes(exercise)) return { area: a, activity: act };
  return null;
}
