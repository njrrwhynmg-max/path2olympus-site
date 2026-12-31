// UI smoke test: runs the real app code in a test DOM against a fake game server built on the real rules.
import { build } from 'esbuild';
import { JSDOM } from 'jsdom';
import assert from 'node:assert/strict';
import path from 'node:path';
const PLAY = process.argv[2] || path.resolve(path.dirname(new URL(import.meta.url).pathname), '../..');
const R = await import(path.join(PLAY, 'js/rules.mjs'));
const fake = path.resolve(path.dirname(new URL(import.meta.url).pathname), 'fake-supabase.js');
const out = await build({ entryPoints: [path.join(PLAY, 'js/app.js')], bundle: true, write: false, format: 'iife',
  plugins: [{ name: 'fake', setup(b) { b.onResolve({ filter: /vendor\/supabase\.js$/ }, () => ({ path: fake })); } }] });
const code = out.outputFiles[0].text;

// storesSide: false is today's server, which ignores an entry's side. true is the server after the side change.
async function boot({ signedIn = true, storesSide = false, providers = { apple: true, google: false, email: true }, user = null, storage = null } = {}) {
  const html = (await import('node:fs')).readFileSync(path.join(PLAY, 'index.html'), 'utf8').replace(/<script[^>]*><\/script>/, '');
  const dom = new JSDOM(html, { url: 'https://path2olympus.com/play/', runScripts: 'outside-only', pretendToBeVisual: true });
  const w = dom.window;
  w.matchMedia = () => ({ matches: true, addEventListener() {} });
  w.__startSession = signedIn;
  if (user) w.__user = user;
  if (storage) for (const [k, v] of Object.entries(storage)) w.localStorage.setItem(k, v);
  const today = R.todayIn('America/New_York');
  const srv = { player: { id: 'p1', display_name: 'Frankie', god: 'zeus', theme: 'nero', tz: 'America/New_York' }, workouts: [], ledger: [], calls: [], n: 0, live: {} };
  const pub = () => { const st = R.computeState({ workouts: srv.workouts, ledger: srv.ledger, godKey: srv.player.god, today }); srv.ledger.push(...st.fresh);
    return { player: srv.player, today, workouts: srv.workouts, ledger: srv.ledger, tags: [] }; };
  w.fetch = async (url, init) => {
    if (/\/auth\/v1\/settings$/.test(url)) {
      srv.settingsCalls = (srv.settingsCalls || 0) + 1;
      if (providers === null) throw new Error('offline');
      return { ok: true, status: 200, json: async () => ({ external: providers }) };
    }
    const body = JSON.parse(init.body); srv.calls.push(body);
    assert.match(url, /\/functions\/v1\/game$/); assert.equal(init.headers.Authorization, 'Bearer test-token');
    const ok = (o) => ({ ok: true, status: 200, json: async () => o });
    const bad = (m) => ({ ok: false, status: 400, json: async () => ({ error: m }) });
    switch (body.action) {
      case 'state': return ok(pub());
      case 'log': {
        for (const e of body.entries) { const err = R.entryError(e); if (err) return bad(err); }
        const ls = body.liveSessionId && srv.live[body.liveSessionId];
        const liveBonus = !!ls && (Date.now() - Date.parse(ls)) / 60000 >= R.LIVE_MIN_MINUTES;
        const banked = R.bankSession(body.entries, srv.workouts, srv.player.god, body.day, today, { live: body.liveSessionId, liveBonus });
        banked.forEach((x, i) => { x.id = 'w' + (++srv.n); x.t = Date.now() + i; x.ok = []; x.cid = body.entries[i].cid;
          if (storesSide && body.entries[i].side) x.side = body.entries[i].side; });
        srv.workouts.push(...banked);
        return ok({ xp: banked.reduce((s, x) => s + x.xp, 0), ...pub() });
      }
      case 'forfeits': case 'delete': {
        const f = R.forfeits({ workouts: srv.workouts, ledger: srv.ledger, godKey: srv.player.god, today, id: body.id });
        if (!f) return bad('That workout isn\u2019t yours');
        if (body.action === 'forfeits') return ok({ lost: f.lost });
        const keys = new Set(f.lost.map((e) => e.k)); srv.ledger = srv.ledger.filter((e) => !keys.has(e.k));
        srv.workouts = srv.workouts.filter((x) => x.id !== body.id); return ok({ lost: f.lost, ...pub() });
      }
      case 'profile': {
        if (body.name !== undefined) { const e = R.nameError(body.name); if (e) return bad(e); srv.player.display_name = body.name; }
        for (const k of ['god', 'theme', 'tz']) if (body[k] !== undefined) srv.player[k] = body[k];
        return ok(pub());
      }
      case 'live_start': { const startedAt = new Date(Date.now() - 15 * 60000).toISOString(); srv.live[body.id] = startedAt; return ok({ id: body.id, startedAt }); }
      case 'live_cancel': delete srv.live[body.id]; return ok({ cancelled: body.id });
      default: return bad('Unknown action');
    }
  };
  w.eval(code);
  const tick = () => new Promise((r) => setTimeout(r, 20));
  await tick(); await tick();
  const $ = (s) => w.document.querySelector(s), $$ = (s) => [...w.document.querySelectorAll(s)];
  const click = async (el) => { assert.ok(el, 'element to click'); el.dispatchEvent(new w.MouseEvent('click', { bubbles: true })); await tick(); await tick(); };
  const change = async (el, v) => { assert.ok(el, 'element to change'); el.value = v; el.dispatchEvent(new w.Event('change', { bubbles: true })); await tick(); };
  const btn = (txt) => $$('button').find((b) => b.textContent.trim().startsWith(txt));
  const confirmYes = async () => { await tick(); await click($('#modal [data-m=yes]')); };
  return { w, srv, $, $$, click, change, btn, tick, confirmYes, today };
}

let passed = 0; const ok = (name) => { passed++; console.log('ok -', name); };

{ // sign-in while Google is still off in Supabase: Apple only, no email form
  const t = await boot({ signedIn: false });
  assert.ok(!t.$('form[data-form=email]'), 'no email form while email sign-in is off');
  assert.ok(!t.btn('Sign in with Google'), 'no Google button until Google is on');
  assert.equal(t.$('[data-more-ways]').textContent, 'More ways to sign in are on the way.');
  const apple = t.btn('Sign in with Apple'); assert.ok(apple);
  await t.click(apple);
  assert.equal(t.w.__oauth.provider, 'apple');
  assert.equal(t.w.__oauth.options.redirectTo, 'https://path2olympus.com/play/');
  assert.equal(t.srv.calls.length, 0, 'nothing is sent to the game server before sign-in');
  ok('with Google off, the sign-in screen shows Apple only and the more-ways line');
}
{ // Google on: both buttons, same size class, Google hands off to Google
  const t = await boot({ signedIn: false, providers: { apple: true, google: true, email: true } });
  const apple = t.btn('Sign in with Apple'), google = t.btn('Sign in with Google');
  assert.ok(apple && google);
  assert.ok(apple.classList.contains('btn-provider') && google.classList.contains('btn-provider'), 'same size and weight');
  assert.ok(google.querySelector('svg.g-logo'), 'Google button carries the standard G');
  assert.equal(google.textContent.trim(), 'Sign in with Google');
  await t.click(google);
  assert.equal(t.w.__oauth.provider, 'google');
  assert.equal(t.w.__oauth.options.redirectTo, 'https://path2olympus.com/play/');
  assert.ok(!t.$('form[data-form=email]'), 'emailed code stays hidden');
  ok('with Google on, Apple and Google show side by side and Google returns to /play/');
}
{ // settings can't be read: keep Apple, hide Google
  const t = await boot({ signedIn: false, providers: null });
  assert.ok(t.btn('Sign in with Apple')); assert.ok(!t.btn('Sign in with Google'));
  ok('if the provider check fails, only Apple shows');
}
{ // Apple switched off, Google on: only Google
  const t = await boot({ signedIn: false, providers: { apple: false, google: true } });
  assert.ok(!t.btn('Sign in with Apple')); assert.ok(t.btn('Sign in with Google'));
  ok('a provider switched off in Supabase has no button');
}
{ // a brand-new, empty Google account gets one warning
  const fresh = { id: 'g1', created_at: new Date(Date.now() - 60000).toISOString(), identities: [{ provider: 'google' }], app_metadata: { provider: 'google' } };
  const t = await boot({ user: fresh });
  await t.tick(); await t.tick();
  assert.ok(!t.$('#modal').hidden, 'warning shows');
  assert.match(t.$('#modal').textContent, /This is a new account/);
  assert.match(t.$('#modal').textContent, /sign in with Apple/);
  await t.click(t.$('#modal [data-m=yes]')); await t.tick();
  assert.match(t.$('#app').textContent, /Sign in with Apple/, 'Sign out goes back to the sign-in screen');
  assert.equal(t.w.localStorage.getItem('p2o.web.fresh-seen.g1'), '1');
  const again = await boot({ user: fresh, storage: { 'p2o.web.fresh-seen.g1': '1' } });
  await again.tick(); await again.tick();
  assert.ok(again.$('#modal').hidden, 'asked only once');
  ok('a new, empty account made by a sign-in is warned once and can sign out');
}
{ // "Start fresh" keeps the new account
  const fresh = { id: 'g2', created_at: new Date(Date.now() - 60000).toISOString(), identities: [{ provider: 'google' }], app_metadata: { provider: 'google' } };
  const t = await boot({ user: fresh });
  await t.tick(); await t.tick();
  await t.click(t.$('#modal [data-m=no]'));
  assert.ok(t.$('#modal').hidden); assert.match(t.$('#app').textContent, /Level 1/);
  ok('Start fresh keeps playing on the new account');
}

const t = await boot();
assert.match(t.$('#app').textContent, /Frankie/); assert.match(t.$('#app').textContent, /Level 1/);
assert.match(t.w.document.getElementById('bg').style.backgroundImage, /bg-general-soft-dark/);
assert.equal(t.$$('.tabs button').length, 5);
ok('home shows the player, level and the dark soft marble background');

// Log two activities
await t.click(t.$('[data-tab=log]'));
await t.click(t.btn('Add activity'));
await t.change(t.$('select[data-f=exercise]'), 'Leg press');
await t.change(t.$('select[data-f=area]'), 'lower');
assert.equal(t.$('select[data-f=activity]').value, 'Machines');
await t.change(t.$('select[data-f=exercise]'), 'Leg press');
await t.change(t.$('input[data-f=weight][data-j="0"]'), '140');
await t.click(t.btn('+ Add set'));
assert.equal(t.$$('input[data-f=reps]').length, 2);
await t.click(t.btn('Add activity'));
const sels = t.$$('select[data-f=area]'); await t.change(sels[1], 'cardio');
await t.change(t.$$('input[data-f=min]')[0], '25');
const saveBtn = t.btn('Save'); assert.match(saveBtn.textContent, /about \d+ XP/);
const preview = +saveBtn.textContent.match(/about (\d+)/)[1];
await t.click(saveBtn); await t.tick();
const log = t.srv.calls.find((c) => c.action === 'log');
assert.equal(log.day, t.today); assert.equal(log.entries.length, 2);
assert.deepEqual(JSON.parse(JSON.stringify({ ...log.entries[0], cid: "x" })), { area: 'lower', activity: 'Machines', effort: 3, cid: 'x', exercise: 'Leg press', sets: 2, reps: 10, weight: 140, side: 'both' });
assert.match(log.entries[0].cid, /^[0-9a-f-]{36}$/);
assert.equal(t.srv.workouts.length, 2);
assert.equal(t.srv.workouts.reduce((s, x) => s + x.xp, 0), preview, 'preview equals what the server banked');
assert.match(t.$('#app').textContent, /Leg press · 2×10 @ 140 lb/);
ok('logging two activities sends server-valid entries and the preview matches the banked XP');

// Next time, the exercise starts from last time
await t.click(t.$('[data-tab=log]'));
await t.click(t.btn('Add activity'));
await t.change(t.$('select[data-f=area]'), 'lower');
await t.change(t.$('select[data-f=exercise]'), 'Leg curl');
await t.change(t.$('select[data-f=exercise]'), 'Leg press');
assert.equal(t.$('input[data-f=weight][data-j="0"]').value, '140');
assert.match(t.$('#app').textContent, /Last time/);
await t.click(t.btn('Remove'));
ok('a logged exercise starts from last time’s sets');

// Delete with the confirm sheet
await t.click(t.$('[data-tab=home]'));
const before = t.srv.workouts.length;
await t.click(t.$('[data-act=delete]'));
assert.ok(!t.$('#modal').hidden); assert.match(t.$('#modal').textContent, /Delete this workout\?/);
await t.confirmYes(); await t.tick();
assert.equal(t.srv.workouts.length, before - 1);
assert.deepEqual(t.srv.calls.slice(-2).map((c) => c.action), ['forfeits', 'delete']);
ok('delete asks first, shows what it takes back, then deletes on the server');

// Walk the Path
await t.click(t.$('[data-tab=walk]'));
await t.click(t.btn('Start a session'));
const start = t.srv.calls.find((c) => c.action === 'live_start');
assert.match(start.id, /^[0-9a-f-]{36}$/);
assert.ok(JSON.parse(t.w.localStorage.getItem('p2o.web.live')).id === start.id, 'session survives a reload');
assert.match(t.$('#app').textContent, /Live bonus earned/);
await t.change(t.$('select[data-act=live-pick]'), t.$('select[data-act=live-pick] option:nth-child(2)').value);
await t.click(t.$$('[data-act=effort]')[3]);
await t.click(t.btn('Done with this exercise'));
const fin = t.btn('Finish and save'); assert.ok(!fin.disabled);
const livePreview = +fin.textContent.match(/about (\d+)/)[1];
const n = t.srv.workouts.length;
await t.click(fin); await t.tick();
const liveLog = t.srv.calls.filter((c) => c.action === 'log').pop();
assert.equal(liveLog.liveSessionId, start.id); assert.equal(liveLog.entries[0].effort, 4);
assert.equal(t.srv.workouts.length, n + 1); assert.equal(t.srv.workouts[n].xp, livePreview);
assert.equal(t.w.localStorage.getItem('p2o.web.live'), null);
assert.match(t.$('#app').textContent, /Walk the Path/);
ok('Walk the Path starts on the server, logs with the live session and the +10% matches');

// Cancel a session
await t.click(t.$('[data-tab=walk]'));
await t.click(t.btn('Start a session'));
await t.click(t.btn('Cancel')); await t.confirmYes(); await t.tick();
assert.equal(t.srv.calls.filter((c) => c.action === 'live_cancel').length, 1);
assert.equal(t.w.localStorage.getItem('p2o.web.live'), null);
ok('cancelling a session asks first and drops it on the server');

// Body: decay colors
await t.click(t.$('[data-tab=body]'));
const dots = t.$$('.scroll .dot'); assert.equal(dots.length, R.MUSCLES.length);
assert.match(t.$('#app').textContent, /Not yet/); assert.match(t.$('#app').textContent, /Today/);
const colors = new Set(dots.map((d) => d.style.background)); assert.ok(colors.size >= 2, 'worked and untrained muscles differ');
ok('muscle rotation shows every muscle with its decay color');

// Me: theme, background, god, name
await t.click(t.$('[data-tab=me]'));
await t.click(t.$('[data-act=theme][data-v=light]'));
assert.equal(t.srv.player.theme, 'light'); assert.equal(t.w.document.body.className, 'theme-light');
await t.click(t.$('[data-act=bg][data-v=banded]'));
assert.match(t.w.document.getElementById('bg').style.backgroundImage, /bg-general-banded-light/);
await t.change(t.$('select[data-me=god]'), 'hermes'); await t.tick();
assert.equal(t.srv.player.god, 'hermes');
t.$('input[name=name]').value = 'x';
t.$('form[data-form=name]').dispatchEvent(new t.w.Event('submit', { bubbles: true, cancelable: true })); await t.tick();
assert.match(t.$('#toast').textContent, /2 to 20/); assert.equal(t.srv.player.display_name, 'Frankie');
ok('theme, background, god and name checks work');

// Every value from the server is escaped
t.srv.player.display_name = '<img src=x onerror=alert(1)>';
await t.click(t.$('[data-tab=home]'));
await t.click(t.$('[data-tab=me]'));
assert.ok(!t.$('#app img[src=x]'), 'no injected element');
ok('names from the server are shown as text, not HTML');

// Both sides / One side, against today's server and the server after the side change
for (const storesSide of [false, true]) {
  const t = await boot({ storesSide });
  const sideBtn = (v) => t.$(`[data-act=side][data-v=${v}]`);
  const pressed = (v) => sideBtn(v).getAttribute('aria-pressed') === 'true';
  const text = () => t.$('#app').textContent;
  await t.click(t.$('[data-tab=log]'));
  await t.click(t.btn('Add activity'));
  await t.change(t.$('select[data-f=area]'), 'lower');
  await t.change(t.$('select[data-f=exercise]'), 'Leg press');
  assert.ok(pressed('both'), 'starts on both sides');
  await t.change(t.$('select[data-f=activity]'), 'Free weights'); // Squat
  assert.ok(!sideBtn('one'), 'no switch on exercises that need both sides');
  await t.change(t.$('select[data-f=activity]'), 'Machines');
  await t.click(sideBtn('one'));
  assert.ok(pressed('one') && !pressed('both')); assert.match(text(), /each side does/);
  await t.change(t.$('input[data-f=weight][data-j="0"]'), '70');
  assert.ok(pressed('one'), 'the choice survives editing a set');
  await t.click(t.btn('Save')); await t.tick();
  const sent = t.srv.calls.filter((c) => c.action === 'log').pop();
  assert.equal(sent.entries[0].side, 'one');
  assert.match(text(), /Leg press · 1×10 @ 70 lb each side/);
  const note = /saved on this device only/.test(t.$('#toast').textContent);
  const kept = JSON.parse(t.w.localStorage.getItem('p2o.web.sides') || '{}');
  assert.equal(note, !storesSide); assert.deepEqual(Object.values(kept), storesSide ? [] : ['one']);

  // Walk the Path starts on one side now, and flipping goes back to both sides without the one-side weight
  await t.click(t.$('[data-tab=walk]'));
  await t.click(t.btn('Start a session'));
  await t.click(t.btn('Pick another exercise'));
  await t.change(t.$('select[data-f=area]'), 'lower');
  assert.equal(t.$('select[data-f=exercise]').value, 'Leg press');
  assert.ok(pressed('one')); assert.equal(t.$('input[data-f=weight]').value, '70');
  await t.click(sideBtn('both'));
  assert.equal(t.$('input[data-f=weight]').value, '0');
  await t.click(sideBtn('one'));
  assert.equal(t.$('input[data-f=weight]').value, '70'); assert.match(text(), /Last time .*70 lb each side/);
  await t.click(t.btn('Done with this exercise'));
  assert.match(text(), /1×10 @ 70 lb each side/);
  await t.click(t.btn('Finish and save')); await t.tick();
  assert.equal(t.srv.calls.filter((c) => c.action === 'log').pop().entries[0].side, 'one');
  assert.equal((text().match(/each side/g) || []).length, 2, 'both workouts read "each side" on Home');

  // Deleting forgets what this device kept
  const n = Object.keys(JSON.parse(t.w.localStorage.getItem('p2o.web.sides') || '{}')).length;
  await t.click(t.$('[data-act=delete]')); assert.match(t.$('#modal').textContent, /each side/); await t.confirmYes(); await t.tick();
  assert.equal(Object.keys(JSON.parse(t.w.localStorage.getItem('p2o.web.sides') || '{}')).length, storesSide ? 0 : n - 1);
  ok(`the one-side switch works in the log and Walk the Path (server ${storesSide ? 'stores' : 'ignores'} the side)`);
}

console.log(`\n${passed} UI checks passed`);
