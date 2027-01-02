// UI checks: the real page code, tapped through in a test DOM against a fake game server.
import assert from 'node:assert/strict';
import * as R from '../../js/rules.mjs';
import { boot } from './boot.mjs';

let passed = 0; const ok = (name) => { passed++; console.log('ok -', name); };
const num = (s) => +s.replace(/[^\d]/g, '');
const daysAgo = (n) => R.kd(R.dn(R.todayIn('America/New_York')) - n);
const past = (o) => ({ id: 'old', date: daysAgo(2), area: 'lower', activity: 'Machines', exercise: 'Leg press', sets: 3, reps: 12, weight: 140, min: 9, effort: 4, god: 'zeus', xp: 20, dev: 0, t: 1, ok: [], ...o });

{ // sign-in: emailed code beside Apple
  globalThis.__otpSent = 0;
  const t = await boot({ signedIn: false });
  assert.ok(t.$('form[data-form=email]'), 'email form shows');
  const apple = t.btn('Sign in with Apple'); assert.ok(apple, 'Apple still shows');
  await t.click(apple);
  assert.equal(globalThis.__oauth.provider, 'apple');
  assert.equal(globalThis.__oauth.options.redirectTo, 'https://path2olympus.com/play/');
  assert.ok(t.w.document.body.classList.contains('out'), 'the sign-in screen keeps its own look');
  t.$('input[name=email]').value = 'tester@example.com';
  t.$('form[data-form=email]').dispatchEvent(new t.w.Event('submit', { bubbles: true, cancelable: true })); await t.tick(); await t.tick();
  assert.equal(globalThis.__otp.email, 'tester@example.com'); assert.equal(globalThis.__otp.options.shouldCreateUser, true);
  assert.equal(globalThis.__otp.options.emailRedirectTo, 'https://path2olympus.com/play/');
  assert.ok(t.$('form[data-form=code]'), 'code screen shows');
  // a wrong or expired code keeps you on the code screen with a message
  t.$('input[name=code]').value = '000000';
  t.$('form[data-form=code]').dispatchEvent(new t.w.Event('submit', { bubbles: true, cancelable: true })); await t.tick(); await t.tick();
  assert.ok(t.$('form[data-form=code]'), 'still on the code screen');
  assert.match(t.$('#toast').textContent, /didn’t work/);
  // ask for a second code
  await t.click(t.btn('Send a new code'));
  assert.equal(globalThis.__otpSent, 2); assert.match(t.$('#toast').textContent, /newest email/);
  // the right code signs in
  t.$('input[name=code]').value = '123456';
  t.$('form[data-form=code]').dispatchEvent(new t.w.Event('submit', { bubbles: true, cancelable: true })); await t.tick(); await t.tick(); await t.tick();
  assert.equal(globalThis.__verify.type, 'email'); assert.equal(globalThis.__verify.email, 'tester@example.com');
  assert.ok(t.srv.calls.some((c) => c.action === 'state'), 'account loads after the code');
  ok('email sign-in: code sent, wrong code refused, new code sent, right code signs in; Apple still offered');
  // signing out starts over: the email step, nothing left in the box, and no new email sent
  await t.tab('settings'); await t.tap('signout'); await t.tick();
  assert.ok(t.$('form[data-form=email]'), 'back on the email step'); assert.ok(!t.$('form[data-form=code]'), 'no old code step');
  assert.equal(t.$('input[name=email]').value, ''); assert.equal(globalThis.__otpSent, 2);
  ok('signing out goes back to the first sign-in screen with an empty email box');
}

{ // the five tabs
  const t = await boot({ workouts: [past()] });
  assert.deepEqual(t.$$('.tabs button').map((b) => b.textContent.trim()), ['Profile', 'Shop', 'Log', 'Social', 'Settings']);
  assert.equal(t.$('.tabs [aria-current=page]').dataset.tab, 'log', 'opens on Log');
  assert.match(t.$('#bg').style.backgroundImage, /bg-general-soft-dark/);
  assert.match(t.app(), /Clocking in/); assert.match(t.app(), /Muscle rotation/); assert.match(t.app(), /Workout log1 session/);
  assert.match(t.app(), /Leg press · 3×12 @ 140 lb/); assert.match(t.app(), /Lower body · Difficulty 4 · Zeus/);
  await t.tab('profile'); assert.match(t.app(), /Frankie/); assert.match(t.app(), /LEVEL1/); assert.match(t.app(), /Might.*Endurance.*Agility.*Streak/); assert.match(t.app(), /Devotion/);
  await t.tab('shop'); assert.match(t.app(), /The Ananipsis/); assert.equal(t.$$('.page button:not([data-act=policy-close])').length, 0, 'nothing to buy while the shop is closed');
  await t.tab('social'); assert.match(t.app(), /The Minotaur/); assert.match(t.app(), /Season pass/);
  await t.tab('settings'); assert.match(t.app(), /Rest mode/); assert.match(t.app(), /How it works/);
  assert.equal(t.w.localStorage.getItem('p2o.web.tab'), 'settings');
  const again = await boot({ storage: { 'p2o.web.tab': 'social' } }); assert.equal(again.$('.tabs [aria-current=page]').dataset.tab, 'social');
  const odd = await boot({ storage: { 'p2o.web.tab': 'home' } }); assert.equal(odd.$('.tabs [aria-current=page]').dataset.tab, 'log', 'an old tab name falls back to Log');
  ok('five tabs in the app’s order, opening on Log and remembering the last one');
}

{ // the Log workout sheet
  const t = await boot();
  assert.match(t.app(), /No workouts yet/);
  await t.tap('open-log');
  assert.match(t.sheet(), /Pick an activity to continue/);
  await t.tap('save-log'); assert.match(t.$('#toast').textContent, /Pick an activity first/);
  await t.tap('area', 'lower'); await t.tap('activity', 'Machines');
  await t.tap('save-log'); assert.match(t.$('#toast').textContent, /Pick an exercise first/); assert.ok(!t.last('log'));
  await t.tap('exercise', 'Leg press');
  const weight = t.$('input[data-set=weight][data-j="0"]'); await t.change(weight, '140');
  assert.equal(t.$('input[data-set=weight][data-j="0"]'), weight, 'typing a number does not redraw the sheet');
  await t.tap('add-set'); assert.equal(t.$$('input[data-set=reps]').length, 2); assert.equal(t.$('input[data-set=weight][data-j="1"]').value, '140');
  await t.tap('add-activity'); assert.match(t.sheet(), /This session.*Leg press · 2×10 @ 140 lb/); assert.match(t.sheet(), /Activity 2/);
  await t.tap('area', 'cardio'); await t.tap('activity', 'Run'); await t.change(t.$('[data-dur=m]'), '25');
  assert.match(t.sheet(), /2 activities/); assert.match(t.sheet(), /\+10 clock-in/);
  const preview = num(t.$('#pvXp').textContent); assert.ok(preview > 0);
  await t.click(t.btn('Save 2 activities'));
  const sent = t.last('log'); assert.equal(sent.day, t.today); assert.equal(sent.entries.length, 2);
  assert.match(sent.entries[0].cid, /^[0-9a-f-]{36}$/);
  assert.deepEqual({ ...sent.entries[0], cid: 'x' }, { area: 'lower', activity: 'Machines', effort: 3, cid: 'x', exercise: 'Leg press', sets: 2, reps: 10, weight: 140, side: 'both' });
  assert.deepEqual({ ...sent.entries[1], cid: 'x' }, { area: 'cardio', activity: 'Run', effort: 3, cid: 'x', min: 25 });
  assert.equal(t.srv.workouts.reduce((s, x) => s + x.xp, 0), preview, 'preview equals what the server banked');
  assert.ok(t.$('#modal').hidden); assert.match(t.app(), /Leg press · 2×10 @ 140 lb/);
  ok('+ Log takes several activities, checks them, and its XP preview matches the server');

  await t.tap('open-log'); await t.tap('area', 'lower'); await t.tap('activity', 'Machines'); await t.tap('exercise', 'Leg press');
  assert.equal(t.$$('input[data-set=weight]').length, 2); assert.equal(t.$('input[data-set=weight]').value, '140'); assert.match(t.sheet(), /Last time/);
  await t.change(t.$('#logDate'), daysAgo(5)); assert.match(t.sheet(), /earns 25%/); assert.match(t.sheet(), /Late · 25% rewards/);
  await t.change(t.$('#logDate'), daysAgo(9)); assert.match(t.sheet(), /Record only/); assert.equal(num(t.$('#pvXp').textContent), 0);
  await t.tap('save-log'); assert.equal(t.last('log').day, daysAgo(9));
  ok('an exercise starts from last time, and late dates say what they earn');

  t.srv.offline = ['log']; await t.tap('open-log'); await t.tap('activity', 'Walk'); await t.tap('save-log');
  assert.match(t.$('#toast').textContent, /No connection/); assert.ok(!t.$('#modal').hidden, 'the sheet stays open'); const cid = t.last('log').entries[0].cid;
  t.srv.offline = []; await t.tap('save-log'); assert.equal(t.last('log').entries[0].cid, cid, 'a retry reuses the id, so it can’t log twice');
  ok('a save that fails keeps the form and can be tried again safely');

  const before = t.srv.workouts.length;
  await t.tap('delete'); assert.match(t.sheet(), /Delete this workout\?/); await t.click(t.$('#modal [data-m=no]')); assert.equal(t.srv.workouts.length, before);
  await t.click(t.$$('[data-act=delete]').find((b) => /Leg press/.test(b.ariaLabel || b.getAttribute('aria-label'))));
  assert.match(t.sheet(), /You’ll lose the \+\d+ XP it earned/);
  await t.click(t.$('#modal [data-m=yes]')); await t.tick();
  assert.equal(t.srv.workouts.length, before - 1); assert.equal(t.srv.calls.at(-1).action, 'delete');
  ok('delete shows what it takes back, asks first, then deletes on the server');
}

{ // Walk the Path
  const t = await boot({ workouts: [past()], storage: { 'p2o.web.efforts': { old: [2, 4, 5] } } });
  t.srv.age = 15;
  await t.tap('walk');
  assert.ok(!t.$('.tabs'), 'full screen'); assert.match(t.app(), /Walking the path/);
  const start = t.last('live_start'); assert.match(start.id, /^[0-9a-f-]{36}$/);
  assert.equal(t.stored('p2o.web.live').id, start.id, 'the session survives a reload');
  assert.match(t.app(), /Includes \+10% live bonus/); assert.match(t.app(), /0 min logged today · full XP until 60/);
  assert.ok(t.btn('Workout Complete!').disabled, 'nothing to bank yet');
  assert.equal(t.$$('[data-act=live-next]').length, 3); assert.ok(!t.act('live-area', 'recovery'));
  await t.tap('live-area', 'lower'); await t.tap('live-activity', 'Machines'); await t.tap('live-exercise', 'Leg press');
  assert.equal(t.$$('.sv')[0].textContent, '12', 'reps start from last time'); assert.equal(t.$$('.sv')[1].textContent, '140');
  assert.match(t.app(), /Do a set, then tap \+ Set\./); assert.match(t.app(), /Last time, set 1: difficulty 2/);
  await t.click(t.$('[data-k=weight][data-by="5"]')); await t.tap('live-effort', 3); await t.tap('live-set');
  assert.match(t.app(), /Set 112 reps × 145 lb/); assert.match(t.app(), /Last time, set 2: difficulty 4/); assert.match(t.app(), /3 min logged today/);
  await t.click(t.$('[data-k=reps][data-by="-1"]')); await t.tap('live-set'); await t.tap('live-set'); await t.tap('live-undo');
  assert.equal(t.$$('.lsets>div').length, 2);
  await t.tap('live-next-ex'); assert.match(t.app(), /Done this session · 1\/10/); assert.match(t.app(), /Leg press · 12×145, 11×145 lb/);
  await t.tap('live-area', 'cardio'); await t.tap('live-activity', 'Bike'); await t.change(t.$('[data-dur=m]'), '20'); await t.click(t.btn('Add Bike'));
  assert.match(t.app(), /Done this session · 2\/10/);
  await t.tap('live-min'); assert.match(t.btn('Resume').textContent, /Resume · \d+ min/); await t.tap('walk');
  await t.click(t.btn('Workout Complete!')); assert.match(t.sheet(), /Finish this workout\?2 exercises/);
  const preview = num(t.$('#modal .xp').textContent), n = t.srv.workouts.length;
  await t.tap('live-bank');
  const sent = t.last('log'); assert.equal(sent.liveSessionId, start.id); assert.equal(sent.day, t.today); assert.equal(sent.entries.length, 2);
  assert.deepEqual(sent.entries[0].setList, [{ r: 12, w: 145 }, { r: 11, w: 145 }]);
  assert.equal(t.srv.workouts.slice(n).reduce((s, x) => s + x.xp, 0), preview, 'the +10% preview matches the server');
  assert.equal(t.w.localStorage.getItem('p2o.web.live'), null); assert.match(t.$('#toast').textContent, /Workout complete!/); assert.match(t.app(), /Live/);
  assert.deepEqual(t.stored('p2o.web.efforts'), { old: [2, 4, 5], w1: [3, 3] }, 'each set’s difficulty is kept for next time');
  ok('Walk the Path runs set by set like the app, and its XP matches the server');

  await t.tap('walk'); await t.tap('live-discard'); assert.ok(t.btn('Tap again to discard')); assert.ok(t.stored('p2o.web.live'));
  await t.tap('live-discard'); assert.equal(t.w.localStorage.getItem('p2o.web.live'), null); assert.equal(t.srv.calls.at(-1).action, 'live_cancel');
  ok('discard takes two taps');
}

{ // no signal, and a session that ran past midnight
  const t = await boot({ offline: ['live_start'] });
  await t.tap('walk'); assert.match(t.app(), /Walking the path/, 'starts with no connection');
  await t.click(t.$$('[data-act=live-next]')[0]); await t.tap('live-set'); assert.ok(!t.btn('Workout Complete!').disabled);
  const L = { ...t.stored('p2o.web.live'), date: daysAgo(1) };
  const u = await boot({ storage: { 'p2o.web.live': L } });
  await u.click(u.btn('Resume')); await u.click(u.btn('Workout Complete!')); await u.tap('live-bank');
  assert.equal(u.last('log').day, daysAgo(1), 'saved to the day it began');
  ok('a session starts without a connection and saves to the day it began');
}

{ // a session begun on the first web beta
  const at = new Date(Date.now() - 20 * 60000).toISOString();
  const old = { id: '11111111-1111-4111-8111-111111111111', startedAt: at, clientStartedAt: at, done: [{ area: 'lower', activity: 'Machines', exercise: 'Leg curl', effort: 4, side: 'one', setList: [{ r: 10, w: 40 }] }],
    current: { area: 'lower', activity: 'Machines', exercise: 'Leg press', effort: 3, side: 'both', typed: false, setList: [{ r: 10, w: 0 }, { r: 8, w: 150 }] } };
  const t = await boot({ storage: { 'p2o.web.live': old } });
  await t.click(t.btn('Resume')); assert.match(t.app(), /Leg curl · 1×10 @ 40 lb each side/); assert.equal(t.$('.lex').textContent, 'Leg press');
  assert.equal(t.$$('.sv')[1].textContent, '150'); assert.equal(t.$$('.lsets>div').length, 0, 'filled-in sets aren’t counted as done'); assert.match(t.app(), /Includes \+10%/);
  ok('a session already running when the page updates carries on');
}

{ // Profile and Settings
  const t = await boot({ workouts: [past()], storage: { 'p2o.web.tab': 'profile' } });
  await t.tap('open-gods'); assert.match(t.sheet(), /Choose Your Path/); await t.tap('path', 'finesse'); await t.tap('god', 'hermes');
  assert.equal(t.srv.player.god, 'hermes'); assert.ok(t.$('#modal').hidden); assert.match(t.app(), /Path of Finesse/); assert.match(t.$('#toast').textContent, /You walk with Hermes/);
  await t.tab('settings');
  await t.tap('theme', 'light'); assert.equal(t.srv.player.theme, 'light'); assert.equal(t.w.document.body.className, 'theme-light');
  await t.change(t.$('#bgSel'), 'banded'); assert.match(t.$('#bg').style.backgroundImage, /bg-general-banded-light/);
  await t.change(t.$('[data-k=calves]'), false); await t.tab('log');
  assert.ok(!t.$$('.muscle').some((m) => /^Calves/.test(m.textContent))); assert.equal(t.$$('.muscle').length, R.MUSCLES.length - 1);
  await t.tab('settings'); await t.change(t.$('[data-k=calves]'), true); await t.tab('log'); assert.equal(t.$$('.muscle').length, R.MUSCLES.length);
  await t.tab('settings'); t.$('input[name=name]').value = 'x'; await t.change(t.$('input[name=name]'), 'x');
  t.$('form[data-form=name]').dispatchEvent(new t.w.Event('submit', { bubbles: true, cancelable: true })); await t.tick();
  assert.match(t.$('#toast').textContent, /2 to 20/); assert.equal(t.srv.player.display_name, 'Frankie');
  ok('god, theme, background, hidden muscles and name checks work');

  const all = await boot({ storage: { 'p2o.web.hidden': R.MUSCLES.map((m) => m.k) } });
  assert.match(all.app(), /All muscle groups are hidden/); await all.tap('walk'); assert.equal(all.$$('[data-act=live-next]').length, 0);
  ok('hiding every muscle leaves a note instead of an empty panel');
}

{ // welcome
  const t = await boot({ player: { welcomed: false } });
  assert.match(t.app(), /Every workout you log earns XP/); assert.match(t.app(), /A note on money/);
  await t.click(t.btn('Next')); await t.tap('path', 'might'); await t.tap('god', 'athena'); assert.equal(t.srv.player.god, 'athena'); assert.match(t.app(), /Choose Your Path/, 'stays on the page');
  await t.click(t.btn('Next')); await t.click(t.btn('Begin the climb')); await t.tick();
  assert.equal(t.srv.player.welcomed, true); assert.ok(t.$('.tabs'));
  const seen = await boot({ player: { welcomed: false }, workouts: [past()] }); assert.ok(seen.$('.tabs'), 'someone who already plays goes straight in');
  ok('new players get the three welcome pages once');
}

{ // everything from the server is shown as text
  const evil = '<img src=x onerror=alert(1)>';
  const t = await boot({ player: { display_name: evil, title: evil, tz: evil && 'America/New_York' }, workouts: [past({ exercise: evil })] });
  for (const k of ['log', 'profile', 'settings']) { await t.tab(k); assert.ok(!t.$('img[src=x]'), k); }
  ok('names from the server are shown as text, not HTML');
}

// Both sides / One side, against today's server and the server after the side change
for (const storesSide of [false, true]) {
  const t = await boot({ storesSide });
  const pressed = (act, v) => t.act(act, v).getAttribute('aria-pressed') === 'true';
  await t.tap('open-log'); await t.tap('area', 'lower'); await t.tap('activity', 'Free weights'); await t.tap('exercise', 'Squat');
  assert.ok(!t.act('side', 'one'), 'no switch on exercises that need both sides');
  await t.tap('activity', 'Machines'); await t.tap('exercise', 'Leg press'); assert.ok(pressed('side', 'both'));
  await t.tap('side', 'one'); assert.match(t.sheet(), /each side does/);
  await t.change(t.$('input[data-set=weight]'), '70'); await t.tap('save-log');
  assert.equal(t.last('log').entries[0].side, 'one'); assert.match(t.app(), /Leg press · 1×10 @ 70 lb each side/);
  assert.equal(/saved on this device only/.test(t.$('#toast').textContent), !storesSide);
  assert.deepEqual(Object.values(t.stored('p2o.web.sides') || {}), storesSide ? [] : ['one']);

  await t.tap('walk'); await t.tap('live-area', 'lower'); await t.tap('live-activity', 'Machines'); await t.tap('live-exercise', 'Leg press');
  assert.ok(pressed('live-side', 'one')); assert.equal(t.$$('.sv')[1].textContent, '70');
  await t.tap('live-side', 'both'); assert.equal(t.$$('.sv')[1].textContent, '0', 'the one-side weight doesn’t carry over');
  await t.tap('live-side', 'one'); assert.equal(t.$$('.sv')[1].textContent, '70');
  await t.tap('live-set'); await t.click(t.btn('Workout Complete!')); await t.tap('live-bank');
  assert.equal(t.last('log').entries[0].side, 'one'); assert.equal((t.app().match(/each side/g) || []).length, 2);
  const n = Object.keys(t.stored('p2o.web.sides') || {}).length;
  await t.tap('delete'); assert.match(t.sheet(), /each side/); await t.click(t.$('#modal [data-m=yes]')); await t.tick();
  assert.equal(Object.keys(t.stored('p2o.web.sides') || {}).length, storesSide ? 0 : n - 1);
  ok(`the one-side switch works in + Log and Walk the Path (server ${storesSide ? 'stores' : 'ignores'} the side)`);
}

{ // new versions: the page reloads by itself, but only when nothing would be lost
  const NEW = 'next-version', AT = '/play/?v=next-version';
  const view = async (t) => { // the player leaves the page and comes back a minute later
    const real = Date.now; Date.now = () => real() + 61_000;
    for (const h of [true, false]) { Object.defineProperty(t.w.document, 'hidden', { configurable: true, get: () => h }); t.w.document.dispatchEvent(new t.w.Event('visibilitychange')); }
    await t.tick(); await t.tick(); Date.now = real;
  };
  const touch = (t) => t.w.document.dispatchEvent(new t.w.Event('pointerdown'));

  let t = await boot();
  assert.equal(t.srv.versionChecks, 1, 'looks once on opening'); assert.deepEqual(t.reloads, []);
  ok('same version online: the page stays as it is');

  t = await boot({ site: { version: NEW } });
  assert.deepEqual(t.reloads, [AT], 'just opened and untouched: reloads at once, at the new version’s own address');
  assert.equal(t.w.sessionStorage.getItem('p2o.web.update-tried'), NEW);
  ok('new version found right after opening: reloads straight away');

  t = await boot(); touch(t); t.srv.site = { version: NEW }; await view(t);
  assert.deepEqual(t.reloads, [AT], 'after taps, it waits for the page to come back into view');
  ok('new version found while idle: reloads when the page comes back into view');

  t = await boot(); await t.tap('walk'); touch(t); t.srv.site = { version: NEW }; await view(t);
  assert.deepEqual(t.reloads, [], 'not while Walk the Path is on screen'); assert.ok(t.stored('p2o.web.live'));
  await t.tap('live-min'); await view(t);
  assert.deepEqual(t.reloads, [AT], 'once Walk the Path is put away; the session is kept in this browser'); assert.ok(t.stored('p2o.web.live'));
  ok('new version found during Walk the Path: waits until it’s put away, and the session is kept');

  t = await boot(); await t.tap('open-log'); await t.tap('activity', 'Walk'); touch(t); t.srv.site = { version: NEW }; await view(t);
  assert.deepEqual(t.reloads, [], 'not with + Log open'); assert.ok(!t.$('#modal').hidden);
  await t.tap('close'); await view(t); assert.deepEqual(t.reloads, [AT]);
  ok('new version found with + Log open: waits until it’s closed');

  t = await boot({ signedIn: false }); t.$('input[name=email]').value = 'tester@example.com'; await t.click(t.btn('Email me a sign-in code'));
  assert.ok(t.$('form[data-form=code]')); t.srv.site = { version: NEW }; await view(t);
  assert.deepEqual(t.reloads, [], 'not on the code step'); assert.ok(t.$('form[data-form=code]'), 'the code step is still there');
  await t.tap('back-email'); await view(t); assert.deepEqual(t.reloads, [], 'not with an email typed in the box');
  t.$('input[name=email]').value = ''; await view(t); assert.deepEqual(t.reloads, [AT]);
  ok('new version found on the code step or with an email typed: waits');

  t = await boot({ signedIn: false, url: 'https://path2olympus.com/play/?code=abc', site: { version: NEW } });
  assert.deepEqual(t.reloads, [], 'not while an Apple sign-in is on its way back');
  ok('new version found during a sign-in coming back from Apple: waits');

  t = await boot({ site: 'down' }); await view(t);
  assert.deepEqual(t.reloads, []); assert.ok(t.srv.versionChecks >= 2); assert.match(t.app(), /Walk the Path/, 'the page still works');
  ok('offline, or version.json can’t be read: nothing happens');

  t = await boot({ url: `https://path2olympus.com${AT}`, session: { 'p2o.web.update-tried': NEW }, site: { version: NEW } });
  await view(t); assert.deepEqual(t.reloads, [], 'one try per version: an old copy from the host can’t cause a reload loop');
  assert.equal(t.w.location.search, '', 'the ?v= comes off the address');
  ok('no reload loop when the host still serves the old page');
}

{ // the privacy policy notice
  const K = 'p2o.web.policy-seen', shown = (t) => !!t.$('.notice');
  let t = await boot({ signedIn: false }); assert.ok(!shown(t), 'not on the sign-in screen');
  t = await boot({ player: { welcomed: false } }); assert.ok(!shown(t), 'not over the welcome pages');
  t = await boot({ storage: { 'p2o.web.live': { id: 'x', date: R.todayIn('America/New_York'), startedAt: new Date().toISOString(), done: [], cur: null } } });
  assert.ok(!shown(t), 'not while a workout is unfinished');
  t = await boot(); assert.ok(shown(t), 'shows on the Log tab');
  const a = t.$('.notice a'); assert.equal(a.getAttribute('href'), '/privacy.html'); assert.equal(a.getAttribute('target'), '_blank');
  assert.doesNotMatch(t.$('.notice').textContent, /agree|accept|consent|google/i);
  await t.tap('walk'); assert.ok(!shown(t), 'gone while Walk the Path is on screen');
  await t.tap('live-min'); assert.ok(!shown(t), 'still gone with the workout waiting');
  t = await boot(); await t.tab('profile'); assert.ok(shown(t), 'it stays until closed');
  await t.tap('open-gods'); assert.ok(t.$('#modal .sheet')); await t.tap('close');
  await t.tap('policy-close'); assert.ok(!shown(t)); await t.tab('log'); assert.ok(!shown(t));
  const kept = t.w.localStorage.getItem(K); assert.ok(kept);
  t = await boot({ storage: { [K]: kept } }); assert.ok(!shown(t), 'closed for good in this browser');
  t = await boot({ storage: { [K]: JSON.stringify('2026-01-01') } }); assert.ok(shown(t), 'a newer policy shows again');
  t = await boot({ site: { version: 'next' } }); assert.equal(t.reloads.length, 1, 'an open notice doesn’t hold back an update');
  ok('policy notice: shows once to signed-in players, stays out of workouts, and stays closed');
}

{ // Sign in with Google: shows only while Supabase has Google on, beside Apple and the emailed code
  let t = await boot({ signedIn: false });
  assert.ok(t.$('form[data-form=email]') && t.btn('Sign in with Apple'), 'Apple and email as today');
  assert.ok(!t.btn('Sign in with Google'), 'no Google button while Google is off');
  assert.equal(t.$('[data-more-ways]').textContent, 'More ways to sign in are on the way.');
  ok('with Google off in Supabase: email and Apple only, and the more-ways line');

  t = await boot({ signedIn: false, providers: { apple: true, google: true, email: true } });
  const apple = t.btn('Sign in with Apple'), google = t.btn('Sign in with Google');
  assert.ok(apple && google && t.$('form[data-form=email]'), 'all three ways');
  assert.ok(apple.classList.contains('btn-provider') && google.classList.contains('btn-provider'), 'Apple and Google the same size');
  assert.ok(google.querySelector('svg.g-logo')); assert.equal(google.textContent.trim(), 'Sign in with Google');
  await t.click(google);
  assert.equal(globalThis.__oauth.provider, 'google'); assert.equal(globalThis.__oauth.options.redirectTo, 'https://path2olympus.com/play/');
  assert.equal(globalThis.__oauth.options.scopes, 'openid', 'asks only for openid on top of Supabase’s email and profile');
  assert.equal(t.srv.calls.length, 0, 'nothing goes to the game server before sign-in');
  ok('with Google on: email, Apple and Google, and Google returns to /play/');

  t = await boot({ signedIn: false, providers: null });
  assert.ok(t.btn('Sign in with Apple') && t.$('form[data-form=email]') && !t.btn('Sign in with Google'));
  ok('if Supabase’s sign-in settings can’t be read: Apple and email stay, Google stays hidden');

  t = await boot({ signedIn: false, providers: { apple: false, google: true, email: false } });
  assert.ok(!t.btn('Sign in with Apple') && !t.$('form[data-form=email]') && t.btn('Sign in with Google'));
  ok('a sign-in switched off in Supabase has no button');

  t = await boot({ signedIn: false, providers: { apple: true, google: true, email: true }, url: 'https://path2olympus.com/play/?error=access_denied&error_description=The+user+denied+access' });
  await t.tick();
  assert.match(t.$('#toast').textContent, /Sign-in was cancelled/); assert.equal(t.w.location.search, '', 'the error comes off the address');
  assert.ok(t.btn('Sign in with Google'), 'back on the sign-in screen, ready to try again');
  t = await boot({ signedIn: false, providers: { apple: true, google: true, email: true }, url: 'https://path2olympus.com/play/?error=server_error&error_description=Unable+to+exchange+external+code' });
  await t.tick(); assert.match(t.$('#toast').textContent, /That sign-in didn’t work/);
  ok('someone cancelling at Google, or Google refusing: a plain message and the sign-in screen');

  const fresh = { id: 'g1', created_at: new Date(Date.now() - 60000).toISOString(), identities: [{ provider: 'google' }], app_metadata: { provider: 'google' } };
  t = await boot({ user: fresh, player: { welcomed: true } }); await t.tick(); await t.tick();
  assert.match(t.$('#modal').textContent, /This is a new account/); assert.match(t.$('#modal').textContent, /signed in with Google/);
  await t.click(t.$('#modal [data-m=yes]')); await t.tick();
  assert.ok(t.$('form[data-form=email]') && t.btn('Sign in with Apple'), 'Sign out goes back to the sign-in screen');
  assert.equal(t.w.localStorage.getItem('p2o.web.fresh-seen.g1'), '1');
  t = await boot({ user: fresh, player: { welcomed: true }, storage: { 'p2o.web.fresh-seen.g1': '1' } }); await t.tick(); await t.tick();
  assert.ok(!/This is a new account/.test(t.$('#modal').textContent || ''), 'asked only once');
  const g2 = { ...fresh, id: 'g2' };
  t = await boot({ user: g2, player: { welcomed: true } }); await t.tick(); await t.tick();
  await t.click(t.$('#modal [data-m=no]')); await t.tick();
  assert.ok(t.$('#modal').hidden); assert.match(t.app(), /Walk the Path/, 'Start fresh keeps playing on the new account');
  ok('a new, empty account made by a sign-in is asked once: Sign out or Start fresh');
}

console.log(`\n${passed} UI checks passed`);
process.exit(0);
