// Run with: node --test play/test/
import test from 'node:test';
import assert from 'node:assert/strict';
import * as R from '../js/rules.mjs';
import * as M from '../js/model.js';
import { SIDE_EXERCISES, hasSides, withSides, unsavedSides } from '../js/sides.js';
import { decayRgb, DECAY_STOPS, decayLabel } from '../js/decay.js';

const today = '2026-12-23';
const player = { god: 'zeus', tz: 'America/New_York', theme: 'nero' };
const ws = [
  { id: 'a', date: '2026-12-21', area: 'upper', activity: 'Machines', exercise: 'Chest press', sets: 3, reps: 10, weight: 80, min: 9, effort: 3, god: 'zeus', xp: 25, dev: 0, t: 1 },
  { id: 'b', date: '2026-12-22', area: 'cardio', activity: 'Run', min: 30, effort: 4, god: 'zeus', xp: 75, dev: 0, t: 2 },
  { id: 'c', date: '2026-12-22', area: 'upper', activity: 'Machines', exercise: 'Chest press', sets: 2, reps: 8, weight: 90, min: 6, effort: 4, god: 'zeus', xp: 20, dev: 0, t: 3,
    setList: [{ r: 8, w: 90 }, { r: 6, w: 95 }] },
];

test('decay colors follow the settled scale', () => {
  const [green, gold, amber, red] = DECAY_STOPS.map((s) => s.rgb);
  for (const d of [0, 1, 4]) assert.deepEqual(decayRgb(d), green);
  assert.notDeepEqual(decayRgb(5), green, 'fade starts on day 5');
  assert.deepEqual(decayRgb(6), gold);
  assert.deepEqual(decayRgb(8), amber);
  for (const d of [10, 11, 40]) assert.deepEqual(decayRgb(d), red);
  assert.deepEqual(decayRgb(null), red, 'never trained is full red');
  assert.equal(decayLabel(0), 'Today'); assert.equal(decayLabel(null), 'Not yet'); assert.equal(decayLabel(3), '3 days ago');
});

test('the web leaves out the recovery area the database cannot store', () => {
  assert.ok(!M.WEB_AREAS.includes('recovery'));
  assert.ok(M.WEB_AREAS.includes('upper') && M.WEB_AREAS.includes('cardio'));
});

test('entries the web sends pass the server checks', () => {
  const strength = M.toServerEntry(M.normalize({ area: 'upper', activity: 'Machines', exercise: 'Chest press', effort: 3, setList: [{ r: 10, w: 80 }, { r: 10, w: 80 }] }), 'id1');
  assert.equal(R.entryError(strength), '');
  assert.deepEqual(strength, { area: 'upper', activity: 'Machines', effort: 3, cid: 'id1', exercise: 'Chest press', sets: 2, reps: 10, weight: 80, side: 'both' });
  const varied = M.toServerEntry(M.normalize({ area: 'upper', activity: 'Free weights', exercise: 'Curl', effort: 2, setList: [{ r: 10, w: 20 }, { r: 8, w: 25 }] }));
  assert.equal(R.entryError(varied), '');
  assert.equal(varied.setList.length, varied.sets);
  const bw = M.toServerEntry(M.normalize({ area: 'upper', activity: 'Bodyweight', exercise: 'Push-ups', effort: 3, setList: [{ r: 15, w: 0 }] }));
  assert.equal(R.entryError(bw), ''); assert.ok(!('weight' in bw));
  const cardio = M.toServerEntry(M.normalize({ area: 'cardio', activity: 'Run', min: 25, effort: 4 }));
  assert.deepEqual(cardio, { area: 'cardio', activity: 'Run', effort: 4, cid: undefined, min: 25 });
  assert.equal(R.entryError(cardio), '');
});

test('normalize keeps fields in range and fixes the activity when the area changes', () => {
  const d = M.normalize({ area: 'cardio', activity: 'Machines', exercise: 'Chest press', effort: 9, min: 999 });
  assert.equal(d.activity, R.ACTS.cardio[0]); assert.equal(d.effort, 3); assert.equal(d.min, 240); assert.ok(!('exercise' in d));
  const s = M.normalize({ area: 'lower', activity: 'Machines', setList: Array.from({ length: 12 }, () => ({ r: 500, w: -5 })) });
  assert.equal(s.setList.length, 10); assert.deepEqual(s.setList[0], { r: 100, w: 0 }); assert.equal(s.exercise, 'Leg press');
});

test('XP preview matches the server rules', () => {
  const view = M.viewState({ player, today, workouts: ws, ledger: [] });
  const drafts = [M.normalize({ area: 'cardio', activity: 'Run', min: 30, effort: 3 })];
  const expect = R.bankSession(drafts.map((d) => M.toServerEntry(d)), ws, 'zeus', today, today).reduce((n, w) => n + w.xp, 0);
  assert.equal(M.previewXp(drafts, view, today), expect);
  assert.ok(expect > 0);
  const live = M.previewXp(drafts, view, today, { live: 'x', liveBonus: true });
  assert.equal(live, Math.round(expect * (1 + R.LIVE_BONUS)));
});

test('last time for an exercise uses the newest workout and its exact sets', () => {
  const last = M.lastSetsFor(ws, 'Chest press');
  assert.equal(last.date, '2026-12-22');
  assert.deepEqual(last.setList, [{ r: 8, w: 90 }, { r: 6, w: 95 }]);
  assert.equal(last.effort, 4);
  assert.equal(M.lastSetsFor(ws, 'Squat'), null);
  const plain = M.lastSetsFor([ws[0]], 'Chest press');
  assert.deepEqual(plain.setList, [{ r: 10, w: 80 }, { r: 10, w: 80 }, { r: 10, w: 80 }]);
});

test('day choices carry the late-logging note', () => {
  const days = M.dayChoices(today);
  assert.equal(days[0].key, today); assert.equal(days[0].label, 'Today'); assert.equal(days[0].note, '');
  assert.equal(days[4].key, '2026-12-19'); assert.equal(days[4].note, 'Late · 25% rewards');
});

test('forfeit summary adds up what deleting takes back', () => {
  assert.deepEqual(M.forfeitSummary([{ k: 'c:x', xp: 10, coin: 1 }, { k: 'q:y', xp: 75, coin: 5 }, { k: 'ps:z', ps: 3 }]),
    { xp: 85, coins: 6, stones: 3, devotion: 0 });
});

test('up next skips muscles already worked this session', () => {
  const view = M.viewState({ player, today, workouts: ws, ledger: [] });
  const first = M.upNext(view.st.rotation);
  assert.equal(first.length, 3);
  const ex = first[0].exercises[0];
  const after = M.upNext(view.st.rotation, [ex]);
  assert.ok(!after.some((x) => x.muscle.k === first[0].muscle.k));
  assert.deepEqual(M.areaForExercise('Leg press'), { area: 'lower', activity: 'Machines' });
});

test('the rules copy is the server file, version 2', () => {
  assert.equal(R.RULES_VERSION, 2);
});

// ---------- both sides / one side ----------
const entry = (o) => M.normalize({ area: 'lower', activity: 'Machines', exercise: 'Leg press', effort: 3, setList: [{ r: 10, w: 70 }], ...o });
const done = (id, date, side, w, t, exercise = 'Leg press') => ({ id, date, area: 'lower', activity: 'Machines', exercise, sets: 2, reps: 10, weight: w, min: 6, effort: 3, xp: 12, dev: 0, t, ...(side ? { side } : {}) });

test('the switch is offered only where it makes sense, and every name on the list is a real exercise', () => {
  const all = new Set(Object.values(R.EXERCISES).flatMap((a) => Object.values(a).flat()));
  for (const x of SIDE_EXERCISES) assert.ok(x === 'Other' || all.has(x), x);
  for (const x of ['Leg press', 'Curl', 'Row', 'Deadlift', 'Farmer’s carry', 'Other']) assert.ok(hasSides(x), x);
  for (const x of ['Bench press', 'Squat', 'Push-ups', 'One-arm row', 'Lunges', 'Side bend', undefined]) assert.ok(!hasSides(x), String(x));
});

test('normalize keeps a side only on exercises with the switch', () => {
  assert.equal(entry().side, 'both');
  assert.equal(entry({ side: 'one' }).side, 'one');
  assert.equal(entry({ side: 'left' }).side, 'both');
  assert.ok(!('side' in M.normalize({ area: 'upper', activity: 'Free weights', exercise: 'Bench press', side: 'one' })));
  assert.ok(!('side' in M.normalize({ area: 'cardio', activity: 'Run', min: 20, side: 'one' })));
});

test('one side is sent to the server, passes its checks and earns the same XP', () => {
  const one = M.toServerEntry(entry({ side: 'one' })), both = M.toServerEntry(entry());
  assert.equal(one.side, 'one'); assert.equal(both.side, 'both'); assert.equal(R.entryError(one), '');
  const xp = (e) => R.bankSession([e], [], 'zeus', today, today)[0].xp;
  assert.equal(xp(one), xp(both));
  assert.ok(!('typed' in M.toServerEntry(entry({ typed: true }))));
});

test('last time and the starting side: old workouts count as both sides, and sides never mix', () => {
  const hist = [done('a', '2026-12-01', undefined, 140, 1), done('b', '2026-12-10', 'one', 70, 2), done('c', '2026-12-12', 'both', 150, 3)];
  assert.equal(M.lastSetsFor(hist, 'Leg press', 'one').setList[0].w, 70);
  assert.equal(M.lastSetsFor(hist, 'Leg press', 'both').setList[0].w, 150);
  assert.equal(M.lastSetsFor(hist.slice(0, 1), 'Leg press', 'both').setList[0].w, 140);
  assert.equal(M.lastSetsFor(hist.slice(0, 1), 'Leg press', 'one'), null);
  assert.equal(M.lastSideFor(hist, 'Leg press'), 'both');
  assert.equal(M.lastSideFor(hist.slice(0, 2), 'Leg press'), 'one');
  assert.equal(M.lastSideFor([], 'Leg press'), 'both');
  const d = M.startExercise(entry({ setList: [{ r: 5, w: 5 }] }), hist.slice(0, 2));
  assert.equal(d.side, 'one'); assert.equal(d.setList[0].w, 70);
});

test('flipping the switch swaps filled-in sets but never sets the player typed', () => {
  const hist = [done('a', '2026-12-01', 'one', 70, 1), done('b', '2026-12-10', 'both', 140, 2)];
  const d = M.startExercise(entry(), hist);
  assert.equal(d.setList[0].w, 140);
  const one = M.switchSide(d, 'one', hist);
  assert.equal(one.side, 'one'); assert.equal(one.setList[0].w, 70);
  assert.equal(M.switchSide(one, 'both', hist).setList[0].w, 140);
  assert.deepEqual(M.switchSide(d, 'one', hist.slice(1)).setList, [{ r: 10, w: 0 }, { r: 10, w: 0 }], 'no one-side history: the both-side weight is dropped');
  const typed = M.switchSide({ ...d, typed: true, setList: [{ r: 12, w: 65 }] }, 'one', hist);
  assert.equal(typed.side, 'one'); assert.deepEqual(typed.setList, [{ r: 12, w: 65 }]);
});

test('history says "each side" for one-side work only', () => {
  assert.equal(M.workoutLabel(done('a', today, 'one', 70, 1)), 'Leg press · 2×10 @ 70 lb each side');
  assert.equal(M.workoutLabel(done('a', today, 'both', 70, 1)), R.actLabel(done('a', today, 'both', 70, 1)));
  assert.equal(M.workoutLabel(done('a', today, undefined, 70, 1)), 'Leg press · 2×10 @ 70 lb');
});

test('a side the server did not store is remembered for the right workout, and the server wins once it stores it', () => {
  const e = (o) => M.toServerEntry(entry({ setList: [{ r: 10, w: 70 }, { r: 10, w: 70 }], ...o }));
  const old = done('old', today, undefined, 70, 1);
  const entries = [e(), e({ side: 'one', setList: [{ r: 10, w: 40 }, { r: 10, w: 40 }] })];
  const after = [done('n2', today, undefined, 40, 5), done('n1', today, undefined, 70, 5), old];
  assert.deepEqual(unsavedSides([old], after, entries, today), { n2: 'one' });
  assert.deepEqual(unsavedSides([old], after.map((w) => ({ ...w, side: 'one' })), entries, today), {}, 'nothing to keep once the server stores it');
  // A retry after a dropped connection: the workouts were already there before this save.
  assert.deepEqual(unsavedSides(after, after, entries, today), { n2: 'one' });
  // Walk the Path only looks inside its own session.
  assert.deepEqual(unsavedSides([], [{ ...after[0], live: 'other' }], entries, today, 'mine'), {});
  const kept = { n2: 'one', old: 'one' };
  assert.equal(withSides(after, kept)[0].side, 'one');
  assert.equal(withSides([{ ...old, side: 'both' }], kept)[0].side, 'both');
  assert.equal(M.viewState({ player, today, workouts: after, ledger: [] }, kept).st.ws.find((w) => w.id === 'n2').side, 'one');
});
