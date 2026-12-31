// "Both sides" or "One side": which exercises get the switch, and what the choice means.
// Kept out of rules.mjs on purpose: the choice never changes XP or muscle credit, and rules.mjs must stay an
// exact copy of the server's file. Matched by exercise name, wherever the exercise is listed (Deadlift is in three areas).
export const SIDE_EXERCISES = new Set([
  // Upper body
  'Chest press', 'Incline press', 'Shoulder press', 'Pec fly', 'Bicep curl', 'Tricep extension', 'Tricep pushdown',
  'Dumbbell press', 'Overhead press', 'Curl', 'Lateral raise',
  // Lower body
  'Leg press', 'Leg extension', 'Leg curl', 'Abduction', 'Adduction', 'Calf raise', 'Calf raises', 'Glute kickback',
  'Hip thrust', 'Glute bridges', 'Deadlift',
  // Back
  'Row', 'Lat pulldown', 'Rear delt fly', 'Bent-over row', 'Shrugs',
  // Full body
  'Cable row', 'Kettlebell swing', 'Clean and press', 'Farmer’s carry',
  // Anything typed as "Other" on a set-by-set activity
  'Other',
]);
export const SIDES = [['both', 'Both sides'], ['one', 'One side']];
export const hasSides = (exercise) => SIDE_EXERCISES.has(exercise);
// Workouts from before the switch, or from an app without it, have no side. They count as both sides.
export const sideOf = (w) => (w.side === 'one' ? 'one' : 'both');

// Until the server stores the side, this device remembers which saved workouts were one side: { workoutId: 'one' }.
// What the server says always wins.
export function withSides(workouts, kept = {}) {
  return workouts.map((w) => (w.side === undefined && kept[w.id] ? { ...w, side: kept[w.id] } : w));
}

const sameSets = (a, b) => JSON.stringify((a || []).map((s) => [s.r, s.w || 0])) === JSON.stringify((b || []).map((s) => [s.r, s.w || 0]));
const sameEntry = (w, e) => w.area === e.area && w.activity === e.activity && w.exercise === e.exercise && w.sets === e.sets
  && w.reps === e.reps && (w.weight || 0) === (e.weight || 0) && w.effort === e.effort && sameSets(w.setList, e.setList);

// Which saved workout is which entry, as [entry's place in the list, workout] pairs. The server's reply doesn't say,
// so they're matched by content: workouts that are new since `before` first, then the newest others that day
// (a retry after a dropped connection adds nothing new).
export function matchSaved(before, after, entries, day, live) {
  const had = new Set(before.map((w) => w.id));
  const byAge = (a, b) => (a.t || 0) - (b.t || 0);
  const day1 = after.filter((w) => w.date === day && (!live || w.live === live));
  const pool = [...day1.filter((w) => !had.has(w.id)).sort(byAge), ...day1.filter((w) => had.has(w.id)).sort(byAge).reverse()];
  const out = [];
  entries.forEach((e, i) => {
    const at = pool.findIndex((w) => sameEntry(w, e));
    if (at >= 0) out.push([i, pool.splice(at, 1)[0]]);
  });
  return out;
}
// After a save: the one-side workouts the server didn't store a side for, as { workoutId: 'one' }.
export function unsavedSides(before, after, entries, day, live) {
  const out = {};
  for (const [i, w] of matchSaved(before, after, entries, day, live)) if (entries[i].side === 'one' && w.side === undefined) out[w.id] = 'one';
  return out;
}
