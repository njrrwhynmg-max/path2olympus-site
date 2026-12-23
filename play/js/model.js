// Pure helpers between the server's replies and the screens. No DOM, no network, so they can be tested in Node.
import * as R from './rules.mjs';

// Areas the web offers. "recovery" is left out: the database has no recovery value yet, so the server can't save one.
export const WEB_AREAS = Object.keys(R.AREAS).filter((a) => a !== 'recovery');
export const kindOf = (area) => (area === 'cardio' ? 'cardio' : area === 'mobility' ? 'mobility' : 'strength');
export const activitiesFor = (area) => R.ACTS[kindOf(area)];

// The server sends raw workouts and ledger; the shared rules turn them into what the screens show.
export function viewState(reply) {
  const { player, today, workouts = [], ledger = [] } = reply;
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
    delete out.min;
  } else {
    delete out.exercise; delete out.setList;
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

// The last time this exercise was logged: its sets, to start a new entry from.
export function lastSetsFor(workouts, exercise) {
  const hits = workouts.filter((w) => w.exercise === exercise && w.sets);
  if (!hits.length) return null;
  hits.sort((a, b) => (a.date < b.date ? 1 : a.date > b.date ? -1 : (b.t || 0) - (a.t || 0)));
  const w = hits[0];
  const setList = w.setList && w.setList.length ? w.setList.map((s) => ({ r: s.r, w: s.w || 0 }))
    : Array.from({ length: w.sets }, () => ({ r: w.reps, w: w.weight || 0 }));
  return { date: w.date, effort: w.effort, setList };
}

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
