// Starts the real page in a test DOM (happy-dom), signed in to a fake game server built on the real rules.
// Node loads the page's own modules as they are; only the Supabase library is swapped for a stand-in.
import { registerHooks, createRequire } from 'node:module';
import { pathToFileURL } from 'node:url';
import fs from 'node:fs';
import path from 'node:path';
import assert from 'node:assert/strict';
import * as R from '../../js/rules.mjs';
import { VERSION } from '../../js/version.js';

const HERE = import.meta.dirname, PLAY = path.resolve(HERE, '../..');
// HAPPY_DOM can point to a copy installed somewhere else.
const { Window } = await import(process.env.HAPPY_DOM ? pathToFileURL(createRequire(process.env.HAPPY_DOM + '/').resolve('happy-dom')).href : 'happy-dom');

// Every boot gets fresh modules: the ?boot=N on app.js is passed down to everything it imports.
registerHooks({ resolve(spec, ctx, next) {
  const boot = ctx.parentURL?.match(/\?boot=\d+$/)?.[0];
  if (!boot) return next(spec, ctx);
  const r = next(/vendor\/supabase\.js$/.test(spec) ? pathToFileURL(path.join(HERE, 'fake-supabase.js')).href : spec, ctx);
  return { ...r, url: r.url + boot };
} });

let boots = 0, timers = [];
const realInterval = globalThis.setInterval;
globalThis.setInterval = (...a) => { const t = realInterval(...a); timers.push(t); return t; };

// storesSide: false is today's server, which ignores an entry's side. true is the server after the side change.
// storage: what this browser already kept. player, workouts: what the server already has. offline: calls that fail.
// site: the version.json the host serves ({ version } or 'down' when it can't be read); session: what sessionStorage already holds.
export async function boot({ signedIn = true, storesSide = false, storage = {}, player = {}, workouts = [], offline = [], site = { version: VERSION }, session = {}, url = 'https://path2olympus.com/play/', providers = { apple: true, google: false, email: true }, user = null } = {}) {
  globalThis.__user = user;
  timers.forEach(clearInterval); timers = [];
  const w = new Window({ url, width: 390, height: 844 });
  w.document.write(fs.readFileSync(path.join(PLAY, 'index.html'), 'utf8').replace(/<script[^>]*><\/script>/g, '').replace(/<link[^>]*>/g, ''));
  for (const [k, v] of Object.entries(storage)) w.localStorage.setItem(k, typeof v === 'string' ? v : JSON.stringify(v));
  for (const [k, v] of Object.entries(session)) w.sessionStorage.setItem(k, v);
  Object.assign(globalThis, { window: w, document: w.document, localStorage: w.localStorage, sessionStorage: w.sessionStorage, history: w.history, location: w.location, FormData: w.FormData, CSS: w.CSS,
    matchMedia: () => ({ matches: true, addEventListener() {} }), __startSession: signedIn, __oauth: undefined });

  const today = R.todayIn('America/New_York');
  const reloads = []; globalThis.__p2oReload = (u) => reloads.push(u);
  const srv = { site, providers, settingsCalls: 0, versionChecks: 0, player: { id: 'p1', display_name: 'Frankie', god: 'zeus', title: '', skin: 'chalk', theme: 'nero', tz: 'America/New_York', welcomed: true, ...player }, workouts: [...workouts], ledger: [], calls: [], n: 0, live: {}, offline };
  const pub = () => { const st = R.computeState({ workouts: srv.workouts, ledger: srv.ledger, godKey: srv.player.god, today }); srv.ledger.push(...st.fresh);
    return structuredClone({ player: srv.player, today, workouts: srv.workouts, ledger: srv.ledger, tags: [] }); };
  globalThis.fetch = async (url, init) => {
    if (/\/auth\/v1\/settings$/.test(url)) { // which sign-ins Supabase has on; providers: null means it can't be read
      srv.settingsCalls++; if (srv.providers === null) throw new Error('offline');
      return { ok: true, status: 200, json: async () => ({ external: srv.providers }) };
    }
    if (String(url).startsWith('version.json?t=')) {
      srv.versionChecks++; assert.equal(init?.cache, 'no-store');
      if (srv.site === 'down') throw new Error('offline');
      return { ok: true, status: 200, json: async () => structuredClone(srv.site) };
    }
    const body = JSON.parse(init.body); srv.calls.push(body);
    assert.match(url, /\/functions\/v1\/game$/); assert.equal(init.headers.Authorization, 'Bearer test-token');
    if (srv.offline.includes(body.action)) throw new Error('offline');
    const ok = (o) => ({ ok: true, status: 200, json: async () => o });
    const bad = (m) => ({ ok: false, status: 400, json: async () => ({ error: m }) });
    switch (body.action) {
      case 'state': return ok(pub());
      case 'log': {
        for (const e of body.entries) { const err = R.entryError(e); if (err) return bad(err); }
        if (body.liveSessionId) srv.live[body.liveSessionId] ??= new Date().toISOString();
        const mins = body.liveSessionId ? (Date.now() - Date.parse(srv.live[body.liveSessionId])) / 60000 : 0;
        const banked = R.bankSession(body.entries, srv.workouts, srv.player.god, body.day, today, { live: body.liveSessionId, liveBonus: mins >= R.LIVE_MIN_MINUTES && mins <= 360 });
        banked.forEach((x, i) => { x.id = 'w' + (++srv.n); x.t = Date.now() + i; x.ok = []; x.cid = body.entries[i].cid;
          if (storesSide && body.entries[i].side) x.side = body.entries[i].side; });
        srv.workouts.push(...banked.filter((x) => !srv.workouts.some((y) => y.cid && y.cid === x.cid)));
        return ok({ xp: banked.reduce((s, x) => s + x.xp, 0), ...pub(), workouts: structuredClone(srv.workouts) });
      }
      case 'forfeits': case 'delete': {
        const f = R.forfeits({ workouts: srv.workouts, ledger: srv.ledger, godKey: srv.player.god, today, id: body.id });
        if (!f) return bad('That workout isn’t yours');
        if (body.action === 'forfeits') return ok({ lost: f.lost });
        const keys = new Set(f.lost.map((e) => e.k)); srv.ledger = srv.ledger.filter((e) => !keys.has(e.k));
        srv.workouts = srv.workouts.filter((x) => x.id !== body.id); return ok({ lost: f.lost, ...pub() });
      }
      case 'profile': {
        if (body.name !== undefined) { const e = R.nameError(body.name); if (e) return bad(e); srv.player.display_name = body.name; }
        for (const k of ['god', 'theme', 'tz', 'title', 'skin', 'welcomed']) if (body[k] !== undefined) srv.player[k] = body[k];
        return ok(pub());
      }
      case 'live_start': srv.live[body.id] ??= new Date(Date.now() - (srv.age || 0) * 60000).toISOString(); return ok({ id: body.id, startedAt: srv.live[body.id] });
      case 'live_cancel': delete srv.live[body.id]; return ok({ cancelled: body.id });
      default: return bad('Unknown action');
    }
  };
  await import(`${pathToFileURL(path.join(PLAY, 'js/app.js')).href}?boot=${++boots}`);
  const tick = (ms = 15) => new Promise((r) => setTimeout(r, ms));
  await tick(); await tick();
  const $ = (s) => w.document.querySelector(s), $$ = (s) => [...w.document.querySelectorAll(s)];
  const click = async (el) => { assert.ok(el, 'element to click'); assert.ok(!el.disabled, 'enabled'); el.dispatchEvent(new w.MouseEvent('click', { bubbles: true })); await tick(); };
  const change = async (el, v) => { assert.ok(el, 'element to change'); if (typeof v === 'boolean') el.checked = v; else el.value = v; el.dispatchEvent(new w.Event('change', { bubbles: true })); await tick(); };
  const btn = (txt) => $$('button').find((b) => b.textContent.trim().startsWith(txt));
  const act = (name, v) => $(`[data-act="${name}"]${v === undefined ? '' : `[data-v="${v}"]`}`);
  return { w, srv, reloads, $, $$, click, change, btn, act, tick, today, tap: (name, v) => click(act(name, v)), tab: (k) => click($(`[data-tab=${k}]`)),
    app: () => $('#app').textContent, sheet: () => $('#modal').textContent, stored: (k) => JSON.parse(w.localStorage.getItem(k) || 'null'), last: (a) => srv.calls.filter((c) => c.action === a).pop() };
}
