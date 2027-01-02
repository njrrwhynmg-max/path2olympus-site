// Preview only: made-up player, made-up workouts, no real server.
import * as R from './js/rules.mjs';
import { VERSION } from './js/version.js';
const today = R.todayIn('America/New_York'), ago = (n) => R.kd(R.dn(today) - n);
const q = new URLSearchParams(location.search);
if (q.has('out')) window.__startSession = false;
if (q.has('reset')) localStorage.removeItem('p2o.web.policy-seen');
const player = { id: 'p1', display_name: 'Test Hero', god: 'zeus', title: '', skin: 'chalk', theme: q.get('theme') || 'nero', tz: 'America/New_York', welcomed: true };
const w = (o) => ({ id: 'w' + Math.random(), area: 'lower', activity: 'Machines', exercise: 'Leg press', sets: 3, reps: 12, weight: 140, min: 9, effort: 4, god: 'zeus', xp: 20, dev: 0, t: 1, ok: [], ...o });
const workouts = [w({ date: ago(2) }), w({ date: ago(5) })], ledger = [];
const reply = () => { const st = R.computeState({ workouts, ledger, godKey: player.god, today }); ledger.push(...st.fresh); return structuredClone({ player, today, workouts, ledger, tags: [] }); };
window.fetch = async (url, init) => {
  const ok = (o) => ({ ok: true, status: 200, json: async () => o });
  if (String(url).startsWith('version.json')) return ok({ version: VERSION });
  const b = JSON.parse(init.body);
  if (b.action === 'live_start') return ok({ startedAt: new Date().toISOString() });
  return ok(reply());
};
await import('./js/app.js');
