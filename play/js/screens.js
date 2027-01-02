// The screens, laid out like the iPhone app (build 3). Each function takes the page's state and returns HTML;
// app.js handles the taps. Panels whose iPhone version hasn't been seen follow the original game page the app was made from.
import * as R from './rules.mjs';
import * as M from './model.js';
import * as L from './live.js';
import { SIDES, hasSides } from './sides.js';
import { barFill, decayColor, decayLabel, agoShort } from './decay.js';
import { esc, ICONS, skinBg, skinLabel, inkOn, godBadge, bossSvg } from './look.js';

export const TABS = [['profile', 'Profile'], ['shop', 'Shop'], ['log', 'Log'], ['social', 'Social'], ['settings', 'Settings']];
export const BACKGROUNDS = [['soft', 'Soft marble'], ['banded', 'Banded stone']];
export const n0 = (v) => Number(v || 0).toLocaleString();
const dis = (off) => (off ? 'disabled' : '');
const opts = (list, cur) => list.map((v) => `<option ${v === cur ? 'selected' : ''}>${v}</option>`).join('');
const range = (n) => Array.from({ length: n }, (_, i) => i);
const label = (text) => `<span class="label">${text}</span>`;
const seg = (list, cur, attrs, name) => `<div class="seg" role="group" aria-label="${name}">${list.map(([v, l]) => `<button ${attrs} data-v="${v}" aria-pressed="${v === cur}">${esc(l)}</button>`).join('')}</div>`;
const chips = (list, cur, attrs, caps) => `<div class="pills ${caps ? 'caps' : ''}">${list.map(([v, l, mark]) =>
  `<button ${attrs} data-v="${esc(v)}" aria-pressed="${v === cur}">${mark ? '<span class="mk" aria-hidden="true">◆</span>' : ''}${esc(l)}</button>`).join('')}</div>`;
const same = (list) => list.map((x) => [x, x]);
const efforts = R.EFFORT.map((e) => [e.k, e.l]);
const pathName = (g) => (g.p === 'neutral' ? 'Neutral' : `Path of ${R.pathOf(g).n}`);
const panel = (name, title, side, body, cls = '') => `<section class="panel ${cls}" aria-label="${esc(name)}">${title ? `<div class="phead"><h2>${esc(title)}</h2>${side || ''}</div>` : ''}${body}</section>`;
const soon = '<span class="soon">Coming soon</span>';

// Muscles the player hid in Settings don't show up as due.
export const shownRotation = (S) => S.view.st.rotation.filter((m) => !S.hidden.includes(m.k));

// The privacy policy promises word here about big changes. For the next one, change the date and the words: it then shows
// once more to everyone, until they close it. It sits in the page, so it covers nothing, and waits while a workout is unfinished.
export const POLICY_DATE = '2027-01-02';
const policyNotice = (S) => (S.policySeen === POLICY_DATE || S.live ? '' : `<section class="banner notice" aria-label="Privacy policy notice">
    <b>Our privacy policy changed on January 2, 2027</b>
    <p>It now covers new ways to sign in, this web version, workout start times, and what other players see on the leaderboard.</p>
    <div class="between"><a href="/privacy.html" target="_blank" rel="noopener">Read the policy</a><button class="small-btn big" data-act="policy-close">Close</button></div></section>`);

export function tabScreen(S) {
  const body = { profile, shop, log, social, settings }[S.tab](S);
  return `<main class="page ${S.tab === 'log' ? 'has-bar' : ''}" data-keep="page-${S.tab}">
    <header class="top"><img src="img/icon-180.png" alt=""><div class="wm"><small>PATH TO</small><b>OLYMPUS</b></div>
      <span class="season">Season 1 ·<br>Coming soon</span></header>
    ${S.blocked ? '<p class="banner">This page is out of date. Refresh it before logging.</p>' : ''}
    ${policyNotice(S)}
    ${body}</main>
    ${S.tab === 'log' ? logBar(S) : ''}
    <nav class="tabs" aria-label="Main">${TABS.map(([k, l]) => `<button data-tab="${k}" ${S.tab === k ? 'aria-current="page"' : ''}>${ICONS[k]}<span>${l}</span></button>`).join('')}</nav>`;
}
export const walkLabel = (live) => (live ? `Resume · ${Math.floor(L.elapsedMin(live))} min` : 'Walk the Path');
const logBar = (S) => `<div class="logbar"><button class="complete" id="walkBtn" data-act="walk" ${dis(S.blocked)}>${walkLabel(S.live)}</button>
  <button class="second" data-act="open-log" ${dis(S.blocked)}>+ Log</button></div>`;

// ---------- Profile ----------
function profile(S) {
  const { st, player } = S.view, g = st.god, lv = st.lv, bond = st.dev[g.k] || 0, tier = R.tierOf(bond);
  const others = Object.keys(st.dev).filter((k) => k !== g.k && st.dev[k] > 0).sort((a, b) => st.dev[b] - st.dev[a]);
  const stat = (n, v, unit = '') => `<div class="stat"><span>${n}</span><b>${v}${unit && `<small>${unit}</small>`}</b></div>`;
  return `<section class="hero" style="background:${skinBg(player.skin)}" aria-label="Your character">
      <div class="who"><div class="grow"><div class="nm">${esc(player.display_name || 'Your hero')}</div><div class="tt">${esc(player.title || 'Wanderer')}</div></div>
        <button class="godbtn" data-act="open-gods"><small>${esc(pathName(g))}</small>${esc(g.n)}</button></div>
      <div class="lvrow"><div class="lv"><small>LEVEL</small>${lv.L}</div>
        <div class="grow"><div class="between num"><span>${n0(lv.into)} / ${n0(lv.need)} XP</span><span>${n0(st.xp)} total</span></div>
          <div class="bar" role="progressbar" aria-label="XP to the next level" aria-valuemin="0" aria-valuemax="${lv.need}" aria-valuenow="${lv.into}"><i style="width:${((lv.into / lv.need) * 100).toFixed(1)}%"></i></div></div></div>
      <div class="stats">${stat('Might', st.might)}${stat('Endurance', st.endurance)}${stat('Agility', st.agility)}${stat('Streak', st.streak, 'wk')}</div>
      <div class="wallet"><span><i class="coin" aria-hidden="true"></i><b class="num">${n0(st.coins)}</b> Coins</span><span><i class="stone" aria-hidden="true"></i><b class="num">${n0(st.stones)}</b> Pathstones</span></div>
    </section>
    ${panel('Devotion', 'Devotion', '', `
      <div class="bond">${godBadge(g, 52)}<div><div class="bt">${esc(R.DEV_TIERS[tier].n)}</div><div>${esc(R.DEV_LINES[tier].replace('{g}', g.n))}</div>
        <div class="note">${esc(R.ARCHETYPES[g.e])} · ${esc(pathName(g))}</div></div></div>
      ${others.length ? `<div class="bonds">${label('Other bonds')}${others.map((k) => `<div class="ob">${godBadge(R.godOf(k), 26)}<span class="grow">${esc(R.godOf(k).n)}</span><span class="note">${esc(R.DEV_TIERS[R.tierOf(st.dev[k])].n)}</span></div>`).join('')}</div>` : ''}
      <p class="note">Your bond grows each day you train with ${esc(g.n)}, and a little more on ${esc(g.p === 'neutral' ? 'any' : R.pathOf(g).n)} workouts. New tiers grant Pathstones to spend in the Shrine. Devotion never changes your XP, and bonds you’ve built stay if you switch gods.</p>`)}`;
}

// ---------- Shop ----------
const shop = () => panel('The Shrine', 'The Shrine', soon, '<p class="note">Each god’s icons, titles and card palettes, unlocked by your devotion tier and bought with Pathstones.</p>')
  + panel('The Ananipsis', 'The Ananipsis', soon, '<p class="note">A trader’s stall at the foot of the mountain. Coins come from clocking in and quests.</p>');

// ---------- Log ----------
function log(S) {
  const { st, workouts } = S.view, rows = st.ws.slice().reverse();
  return `${workouts.length ? '' : `<div class="empty">No workouts yet. Your first activity each day clocks you in for <b class="xp">+${R.CLOCK_XP} XP</b>. A 25-minute elliptical session at difficulty 3 earns about <b class="xp">55 XP</b> with Adonis.</div>`}
    ${quests(st)}${rotationPanel(S)}
    ${panel('Workout log', 'Workout log', label(`${workouts.length} ${workouts.length === 1 ? 'session' : 'sessions'}`),
      rows.length ? `<div class="loglist" data-keep="loglist" tabindex="0" role="region" aria-label="All workouts">${rows.map((w) => workoutRow(w, S.busy)).join('')}</div>` : '<div class="empty">Sessions you log show up here with the XP they earned.</div>')}`;
}
function quests(st) {
  const row = (q, tag, xp) => { const done = q.v >= q.g; return `<div class="q ${done ? 'done' : ''}"><span class="ck" aria-hidden="true">${done ? '✓' : ''}</span><span class="t">${esc(q.t)} ${tag}</span><span class="r num">+${xp} XP</span>
    <span class="pb"><i style="width:${Math.min(100, (q.v / q.g) * 100)}%"></i></span><span class="sub">${esc(q.s)} · <span class="num">${+Math.min(q.v, q.g).toFixed(2)}/${q.g}</span></span></div>`; };
  const tag = (t, cls = '') => `<span class="tag ${cls}">${esc(t)}</span>`;
  return panel('Quests', 'Quests', label('Weekly reset Monday'), `
    ${row({ t: 'Clocking in', s: 'Log any activity today', v: st.clockedIn ? 1 : 0, g: 1 }, tag('Daily'), R.CLOCK_XP)}
    ${st.quests.map((q) => row(q, q.id === 'walk' ? tag('Live') : q.path ? tag(st.god.p === 'neutral' ? 'Adonis' : R.pathOf(st.god).n, 'god') : '', q.r)).join('')}
    <p class="note">Each weekly quest also pays ${R.COIN.quest} Coins. Rewards are banked the moment you earn them.</p>`);
}
function rotationPanel(S) {
  const rot = shownRotation(S);
  return panel('Muscle rotation', 'Muscle rotation', label('Up next'), rot.length ? `${rot.map((m) => `<div class="muscle"><div class="between"><b>${esc(m.n)}</b><span class="${barFill(m.days) >= 1 ? 'late' : 'note'}">${esc(decayLabel(m.days))}</span></div>
      <div class="mbar"><i style="width:${barFill(m.days) * 100}%;background:${decayColor(m.days, S.dark)}"></i></div>
      <span class="sugg">${esc(R.exercisesForMuscle(m.k).join(' · '))}</span></div>`).join('')}
    <p class="note">Each group’s bar fills the longer it’s been since you worked it — green through day 4, then fading through gold and amber to red by day 10. Core and legs move up the list a little sooner. Hide groups you don’t train in Settings.</p>`
    : '<div class="empty">All muscle groups are hidden. Turn some back on in Settings → Muscle rotation.</div>');
}
function workoutRow(w, busy) {
  const late = R.lateLabel(R.fOf(w)), name = M.workoutLabel(w);
  return `<div class="entry"><div class="grow"><b>${esc(name)}</b><div class="note">${esc(M.fmtDay(w.date))} · ${esc(R.AREAS[w.area] || w.area)} · Difficulty ${w.effort} · ${esc(R.godOf(w.god).n)}${w.live ? ' · <span class="xp">Live</span>' : ''}${late ? ` · <span class="late">${esc(late)}</span>` : ''}</div></div>
    <span class="x num">+${w.xp || 0}</span><button class="small-btn" data-act="delete" data-id="${esc(w.id)}" aria-label="Delete ${esc(name)} on ${esc(M.fmtDay(w.date))}" ${dis(busy)}>Delete</button></div>`;
}

// ---------- Social ----------
function social() {
  const b = R.BEASTS[0], hp = R.raidHp(1).toLocaleString();
  return `<section class="panel locked" aria-label="Season 1, ${esc(b.n)}, coming soon"><div class="lockc" aria-hidden="true">
      <div class="phead">${label(esc(R.seasonName(0)))}${label('Week 1 of 6')}</div>
      <div class="bond">${bossSvg(b)}<div><h3>${esc(b.n)}</h3><div class="focus">${esc(b.f)}</div><div class="note">${esc(b.d)}</div></div></div>
      <div class="between"><b>${esc(R.LAIR[0])}</b><span class="note">0 fighting</span></div><div class="hp"></div><span class="num note">${hp} / ${hp} HP</span></div>
    <div class="lockov"><div class="lockbadge">${ICONS.lock}<b>Coming soon</b><span>Season 1 starts at launch</span></div></div></section>
    ${panel('Season pass', 'Season pass', soon, `<p class="note">${R.TIERS} tiers of titles, card designs and Coins, earned with season XP. It opens with Season 1 at launch.</p>`)}`;
}

// ---------- Settings ----------
const MONEY = `<div class="moneynote"><b>A note on money</b><span>Path to Olympus is free during the beta, and free to download at launch. After launch, we plan to offer optional cosmetic purchases, like marble skins and god art, and possibly an optional subscription for extras. We will never sell XP, progress or Pantheon rankings. Everything that affects the game is earned by training.</span></div>`;
function settings(S) {
  const p = S.view.player, st = S.view.st, here = Intl.DateTimeFormat().resolvedOptions().timeZone;
  return panel('Your look', 'Your look', '', `
      <div class="equip"><label class="label" for="titleSel">Title</label><select id="titleSel" data-set="title" ${dis(S.busy)}><option value="">Wanderer</option>${st.titles.map((t) => `<option ${t === p.title ? 'selected' : ''}>${esc(t)}</option>`).join('')}</select></div>
      <div class="equip">${label('Card')}${st.skins.map((s) => `<button class="sw" data-act="skin" data-v="${esc(s)}" aria-label="${esc(skinLabel(s))}" aria-pressed="${s === (p.skin || 'chalk')}" style="background:${skinBg(s)}" ${dis(S.busy)}></button>`).join('')}</div>`)
    + panel('Appearance', 'Appearance', '', `
      <div class="equip">${label('Theme')}<div class="grow">${seg([['nero', 'Nero'], ['light', 'Light'], ['auto', 'Match device']], p.theme || 'nero', `data-act="theme" ${dis(S.busy)}`, 'Theme')}</div></div>
      <div class="equip between"><label class="label" for="bgSel">Background</label><select id="bgSel" class="plain" data-set="bg">${BACKGROUNDS.map(([k, l]) => `<option value="${k}" ${S.bg === k ? 'selected' : ''}>${l}</option>`).join('')}</select></div>`)
    + panel('Muscle rotation', 'Muscle rotation', '', `<p class="note">Hide groups you don’t train so they stop showing up as due. Saved on this device.</p>
      <div class="toggles">${R.MUSCLES.map((m) => `<label class="toggle"><span>${esc(m.n)}</span><input type="checkbox" role="switch" data-set="muscle" data-k="${m.k}" ${S.hidden.includes(m.k) ? '' : 'checked'}><i aria-hidden="true"></i></label>`).join('')}</div>`)
    + panel('Rest mode', 'Rest mode', soon, '<p class="note">For illness, injury or anything that keeps you off your feet: pause the game without losing streaks or progress. Free, always.</p>')
    + panel('About the beta', 'About the beta', '', MONEY)
    + panel('How it works', 'How it works', '<button class="small-btn" data-act="welcome">How to play</button>', rules())
    + panel('Account', 'Account', '', `
      <form data-form="name" class="field"><label class="label" for="nameIn">Name</label><div class="row"><input id="nameIn" name="name" maxlength="20" value="${esc(S.nameDraft ?? p.display_name ?? '')}" placeholder="Pick a name"><button class="small-btn big" ${dis(S.busy)}>Save</button></div>
        <span class="note">You can change it once every 30 days.</span></form>
      <div class="note">Time zone: ${esc(p.tz || 'not set')}${here && p.tz !== here ? ` <button class="textbtn" data-act="tz" data-v="${esc(here)}" ${dis(S.busy)}>Use ${esc(here)}</button> (once a day)` : ''}</div>
      <div class="note"><a href="/support.html">Report a bug or get help</a> · <a href="/privacy.html">Privacy</a><br>Web beta · rules version ${R.RULES_VERSION}</div>
      <button class="second" data-act="signout">Sign out</button>`);
}
const rules = () => `<ul class="rules">${[
  'XP per minute by difficulty: 1 earns 1, 2 earns 1.5, 3 earns 2, 4 earns 2.5, 5 earns 3. Machines, free weights and bodyweight work is logged in sets, and each set counts as 3 minutes.',
  'Your path adds +20% XP on its areas. Might: upper body, lower body, back. Endurance: cardio. Finesse: mobility, core. Toning: full body, core, cardio. Adonis adds +10% on everything.',
  'XP is banked the moment you log. Switching gods later never changes what you’ve earned. Deleting a workout removes its XP and takes back any bonuses that no longer qualify without it, like that day’s clock-in or a quest it completed.',
  `Clocking in: your first activity each day earns +${R.CLOCK_XP} XP and a Coin.`,
  'Walk the Path: log your workout live at the gym, set by set, and tap Workout Complete when you’re done. Live sessions of 10 minutes or more earn +10% XP and count toward the weekly Walk the Path quest.',
  'Log within 3 days for full rewards. Workouts logged 4–7 days after the fact earn 25% (XP, clock-in, devotion and quest progress). After 7 days you can still record them, but they earn nothing.',
  'Recovery rule: after 60 minutes in a day, XP halves. After 120, it stops. Rest days never cost you anything.',
  'Devotion is your bond with your god. It grows as you train, grants Pathstones at each new tier and unlocks cosmetics. It never changes XP or damage.',
  'Seasons are coming soon. Season 1 starts at launch: a six-week beast hunt with a weekly fight, a beast quest and a season pass.',
].map((t) => `<li>${t}</li>`).join('')}</ul>`;

// ---------- Choose Your Path ----------
function godPicker(S, path) {
  const cur = S.view.st.god, areas = (P) => P.areas.map((a) => R.AREAS[a].toLowerCase()).join(', ');
  const row = (g) => `<button class="godrow" data-act="god" data-v="${g.k}" aria-pressed="${g.k === cur.k}" ${dis(S.busy)}>${godBadge(g, 40)}<span><b>${esc(g.n)}</b> <span class="el">${esc(R.ARCHETYPES[g.e])}</span><span class="note">${esc(g.d)}</span></span></button>`;
  if (path) {
    const P = R.PATHS[path];
    return `<button class="textbtn" data-act="path" data-v="">‹ All paths</button>
      <div class="pathh"><b>Path of ${esc(P.n)}</b><span class="note">${esc(P.d)} · +20% XP on ${areas(P)}</span></div>
      <div class="godlist">${R.GODS.filter((g) => g.p === path).map(row).join('')}</div>`;
  }
  return `<div class="pathgrid">${R.PATH_ORDER.map((k) => { const P = R.PATHS[k]; return `<button class="pathcard" data-act="path" data-v="${k}" aria-pressed="${cur.p === k}"><b>${esc(P.n)}</b><span>${esc(P.d)}</span><span class="note">+20% XP: ${areas(P)}</span>
      <span class="pg">${R.GODS.filter((g) => g.p === k).map((g) => `<span style="background:${g.c};color:${inkOn(g.c)}">${esc(g.n)}</span>`).join('')}</span></button>`; }).join('')}</div>
    <div class="pathh"><b>Or stay neutral</b><span class="note">${esc(R.PATHS.neutral.d)} · +10% XP on everything</span></div><div class="godlist">${row(R.godOf('adonis'))}</div>`;
}
export const godsSheet = (S) => `<div class="phead"><h2>Choose Your Path</h2><button class="small-btn" data-act="close">Close</button></div>
  <p class="note">Your path is the body you’re training toward: +20% XP on its areas and a weekly path quest. Your god is who you build a bond with. Switch anytime; XP you’ve earned stays banked, and every bond you’ve built is kept.</p>
  ${godPicker(S, S.sheet.path)}`;

// ---------- Welcome ----------
export function welcomeScreen(S) {
  const { step, path } = S.welcome;
  const body = [
    () => `<img class="wlogo" src="img/icon-180.png" alt=""><h1>Path to Olympus</h1><p>Every workout you log earns XP. Level up and rise from Wanderer to Olympian.</p>
      <ul class="wl"><li><b>Clock in</b> with any activity each day for bonus XP.</li><li><b>Walk the Path</b> at the gym: log set by set as you go for bonus XP.</li><li><b>Quests</b> reset every Monday and pay XP and Coins.</li>
        <li><b>Devotion</b> grows your bond with your god and earns Pathstones for cosmetics.</li><li><b>The Pantheon</b> ranks everyone playing (coming with accounts).</li></ul>${MONEY}`,
    () => `<h1>Choose Your Path</h1><p>Pick the body you’re training toward, then a god to walk that path with. The path gives +20% XP on its areas and a weekly quest. Adonis is the balanced default. You can switch anytime, and XP you’ve earned stays yours.</p>${godPicker(S, path)}`,
    () => `<h1>Seasons: coming soon</h1><p>At launch, seasons begin: six-week hunts for a beast, each standing for a body area. Everyone fights the same beast each week, with a beast quest and a season pass to climb. Until then, everything else is ready to play.</p>
      <p class="note">Rest days never cost you anything. After 60 minutes in a day XP halves, and after 120 it stops, so recovery is part of the game.</p>`,
  ][step]();
  return `<main class="page welcome" data-keep="welcome-${step}-${path || ''}"><div class="between">${step ? '<button class="textbtn" data-act="welcome-step" data-v="-1">Back</button>' : '<span></span>'}<button class="textbtn" data-act="welcome-done">Skip</button></div>${body}</main>
    <div class="wfoot"><div class="wdots" role="img" aria-label="Page ${step + 1} of 3">${[0, 1, 2].map((i) => `<i class="${i === step ? 'on' : ''}"></i>`).join('')}</div>
      <button class="go" data-act="${step < 2 ? 'welcome-step' : 'welcome-done'}" data-v="1">${step < 2 ? 'Next' : 'Begin the climb'}</button></div>`;
}

// ---------- the "Log workout" sheet ----------
export const isPicked = (d) => !!d.activity && (!R.isSetAct(d.activity) || !!d.exercise);
export const sheetEntries = (lg) => [...lg.done, ...(isPicked(lg.cur) ? [lg.cur] : [])];
export function logPreview(S) {
  const { view, log: lg } = S, all = sheetEntries(lg), f = R.lateFactor(lg.date, view.today);
  const xp = all.length ? M.previewXp(all, view, lg.date) || 0 : 0;
  const clock = view.workouts.some((w) => w.date === lg.date && R.fOf(w) > 0) ? '' : `+${Math.round(R.CLOCK_XP * f)} clock-in`;
  const mins = view.workouts.filter((w) => w.date === lg.date).reduce((n, w) => n + w.min, 0) + all.reduce((n, d) => n + R.entryMin(M.toServerEntry(d)), 0);
  const note = f === 0 ? 'Record only · logged more than 7 days late'
    : [f < 1 && 'Late · 25% rewards', lg.done.length && `${all.length} activities`, mins > 60 && 'Recovery rule applied', clock].filter(Boolean).join(' · ') || 'Banked when you save';
  return { xp, note };
}
const durPicker = (min, act) => `<div class="dur"><label><select data-dur="h" data-for="${act}" aria-label="Hours">${opts(range(4), Math.floor(min / 60))}</select><span>h</span></label><label><select data-dur="m" data-for="${act}" aria-label="Minutes">${opts(range(60), min % 60)}</select><span>min</span></label></div>`;
const sideSwitch = (d) => (hasSides(d.exercise) ? `${seg(SIDES, d.side, 'data-act="side"', 'Sides')}${d.side === 'one' ? '<p class="note">Enter what each side does. Doing both sides once is one set.</p>' : ''}` : '');
const areaChips = (S, cur, act) => { const P = R.pathOf(S.view.st.god); return chips(M.WEB_AREAS.map((a) => [a, R.AREAS[a].toUpperCase(), act === 'area' && P.areas.length < 7 && P.areas.includes(a)]), cur, `data-act="${act}"`, true); };

export function logSheet(S) {
  const lg = S.log, d = lg.cur, P = R.pathOf(S.view.st.god), late = R.lateFactor(lg.date, S.view.today), pv = logPreview(S), full = lg.done.length + 1 >= R.MAX_ACTS;
  const sets = d.activity && R.isSetAct(d.activity), bw = d.activity === 'Bodyweight';
  const last = sets && d.exercise ? M.lastSetsFor(S.view.workouts, d.exercise, d.side) : null;
  const setRows = () => `${sideSwitch(d)}
    ${last ? `<p class="note">Last time (${esc(M.fmtDay(last.date))}): ${last.setList.map((s) => s.r + (bw ? '' : '×' + s.w)).join(', ')}${bw ? ' reps' : ' lb'}${d.side === 'one' ? ' each side' : ''} · difficulty ${last.effort}</p>` : ''}
    <div class="field">${label(`Sets, reps${bw ? '' : ' and weight'}`)}${d.setList.map((s, j) => `<div class="setrow"><span>Set ${j + 1}</span>
      <label><input type="number" inputmode="numeric" min="1" max="100" data-set="reps" data-j="${j}" value="${s.r}" aria-label="Set ${j + 1} reps"> reps</label>
      ${bw ? '' : `<label><input type="number" inputmode="decimal" min="0" max="1000" step="2.5" data-set="weight" data-j="${j}" value="${s.w}" aria-label="Set ${j + 1} weight in pounds"> lb</label>`}
      ${d.setList.length > 1 ? `<button class="small-btn" data-act="drop-set" data-j="${j}" aria-label="Remove set ${j + 1}">✕</button>` : ''}</div>`).join('')}
      ${d.setList.length < L.MAX_SETS ? '<button class="textbtn" data-act="add-set">+ Add set</button>' : ''}<p class="note">Each set counts as ${R.SET_MIN} minutes of training.</p></div>`;
  return `<div class="phead"><h2>Log workout</h2><button class="small-btn" data-act="close">Close</button></div>
    ${lg.done.length ? `<div class="field">${label('This session')}${lg.done.map((x, i) => `<div class="dr"><div class="grow"><b>${esc(M.workoutLabel(asWorkout(x)))}</b><div class="note">${esc(R.AREAS[x.area])} · Difficulty ${x.effort}</div></div><button class="small-btn" data-act="undraft" data-i="${i}" aria-label="Remove ${esc(x.exercise || x.activity)}">✕</button></div>`).join('')}</div>${label(`Activity ${lg.done.length + 1}`)}` : ''}
    <div class="field">${label('Focus')}${areaChips(S, d.area, 'area')}${P.areas.length < 7 ? `<span class="note"><span class="mk">◆</span> Path of ${esc(P.n)}: +20% XP</span>` : ''}</div>
    <div class="field">${label('Activity')}${chips(same(M.activitiesFor(d.area)), d.activity, 'data-act="activity"')}</div>
    ${!d.activity ? '<div class="empty">Pick an activity to continue.</div>' : `
    ${sets ? `<div class="field">${label('Exercise')}${chips(same(R.exercisesFor(d.area, d.activity)), d.exercise, 'data-act="exercise"')}</div>${d.exercise ? setRows() : ''}`
      : `<div class="field">${label('Duration')}${durPicker(d.min, 'log')}</div>`}
    ${sets && !d.exercise ? '' : `<div class="field">${label('Difficulty')}${seg(efforts, d.effort, 'data-act="effort"', 'Difficulty')}<span class="note">1 is easy, 5 is the hardest.</span></div>`}`}
    <div class="field"><label class="label" for="logDate">Date</label><input id="logDate" type="date" data-set="date" max="${S.view.today}" value="${lg.date}">
      ${late < 1 ? `<span class="late">${late > 0 ? 'More than 3 days ago: this workout earns 25% of its usual rewards.' : 'More than 7 days ago: this workout is saved to your log but earns no rewards.'}</span>` : '<span class="note">Log within 3 days for full rewards.</span>'}</div>
    <div class="preview"><div>${label('You’ll earn')}<div class="note" id="pvNote">${esc(pv.note)}</div></div><b id="pvXp">+${n0(pv.xp)} XP</b></div>
    ${full ? `<p class="note center">${R.MAX_ACTS} activities is the most one workout can hold. Save this one and start another for more.</p>` : '<button class="second" data-act="add-activity">+ Add another activity</button>'}
    <button class="go" data-act="save-log" ${dis(S.busy || S.blocked)}>${sheetEntries(lg).length > 1 ? `Save ${sheetEntries(lg).length} activities` : 'Save workout'}</button>`;
}
export function asWorkout(d) { const e = M.toServerEntry(d); return R.isSetAct(e.activity) ? { ...e, min: e.sets * R.SET_MIN } : e; }

// ---------- Walk the Path ----------
export function walkScreen(S) {
  const s = S.live, c = s.cur, [cls, line] = L.recoveryLine(L.minutesToday(s, S.view.workouts));
  return `<main class="page walk" data-keep="walk"><div class="between"><button class="glass" data-act="live-min">Minimize</button><button class="glass red" data-act="live-discard">${S.armed ? 'Tap again to discard' : 'Discard'}</button></div>
      <div>${label('Walking the path')}<div class="clock" id="clock">${L.clock(s)}</div><div class="rec ${cls}">${esc(line)}</div></div>
      <div class="between earned"><div>${label('Earned so far')}<div class="note" id="bonus">${esc(L.bonusLine(s))}</div></div><b id="liveXp">+${n0(L.previewXp(s, S.view))} XP</b></div>
      ${L.isFull(s) ? `<section class="panel"><b>That’s ${R.MAX_ACTS} exercises.</b><span class="note">One workout holds up to ${R.MAX_ACTS}. Tap Workout Complete to bank it, then start another session if you’re still going.</span></section>`
        : c.exercise ? exerciseCard(S) : pickCard(S)}
      ${s.done.length ? `<section class="donelist">${label(`Done this session · ${s.done.length}/${R.MAX_ACTS}`)}${s.done.map((e, i) => `<div class="dr"><div class="grow"><b>${esc(L.entryLabel(e))}</b><div class="note">${esc(R.AREAS[e.area])} · Difficulty ${e.effort}</div></div><button class="small-btn" data-act="live-drop" data-i="${i}" aria-label="Remove ${esc(e.exercise || e.activity)}">✕</button></div>`).join('')}</section>` : ''}</main>
    <div class="walkfoot"><button class="complete" data-act="live-complete" ${dis(!L.entries(s).length || S.busy || S.blocked)}>Workout Complete!</button></div>`;
}
function pickCard(S) {
  const c = S.live.cur, next = L.upNext(S.live, shownRotation(S)), timed = c.activity && !R.isSetAct(c.activity);
  return `<section class="panel" aria-label="Pick an exercise">${next.length ? `${label('Up next')}<div class="nextup" data-keep="nextup">${next.map((n) => `<button data-act="live-next" data-v="${esc(n.exercise)}"><b>${esc(n.exercise)}</b><span class="note">${esc(n.muscle.n)} · ${agoShort(n.muscle.days)}</span></button>`).join('')}</div>` : ''}
    ${label('Or pick')}${areaChips(S, c.area, 'live-area')}
    ${c.area ? chips(same(M.activitiesFor(c.area)), c.activity, 'data-act="live-activity"') : ''}
    ${c.activity && !timed ? chips(same(R.exercisesFor(c.area, c.activity)), null, 'data-act="live-exercise"') : ''}
    ${timed ? `${label('How long')}${durPicker(c.min, 'live')}${label('Difficulty')}${seg(efforts, c.effort, 'data-act="live-effort"', 'Difficulty')}<button class="addset" data-act="live-timed">Add ${esc(c.activity)}</button>` : ''}</section>`;
}
function exerciseCard(S) {
  const s = S.live, c = s.cur, bw = c.activity === 'Bodyweight', hint = L.lastDifficulty(s, S.view.workouts, S.efforts);
  const stepper = (name, key, by, one) => `<div class="step">${label(name)}<span class="sv">${s[key]}</span><div class="sb"><button data-act="live-step" data-k="${key}" data-by="${-by}" aria-label="Less ${one}">−</button><button data-act="live-step" data-k="${key}" data-by="${by}" aria-label="More ${one}">+</button></div></div>`;
  return `<section class="panel" aria-label="${esc(c.exercise)}"><div class="between"><h2 class="lex">${esc(c.exercise)}</h2><button class="bluebtn" data-act="live-change">Change</button></div>
    ${c.sets.length ? `<div class="lsets">${c.sets.map((x, i) => `<div><span>Set ${i + 1}</span><span class="num">${x.r} reps${x.w ? ` × ${x.w} lb` : ''}</span></div>`).join('')}</div>` : '<span class="note">Do a set, then tap + Set.</span>'}
    ${sideSwitch(c).replaceAll('data-act="side"', 'data-act="live-side"')}
    <div class="steps">${stepper('Reps', 'reps', 1, 'reps')}${bw ? `<div class="step">${label('Weight')}<span class="sv">BW</span><span class="note">Bodyweight</span></div>` : stepper('Weight (lb)', 'weight', 5, 'weight')}</div>
    <div class="field">${label('Difficulty')}${seg(efforts, c.effort, 'data-act="live-effort"', 'Difficulty')}${hint ? `<span class="note">${esc(hint)}</span>` : ''}</div>
    <button class="addset" data-act="live-set">+ Set</button>
    ${c.sets.length ? '<div class="between"><button class="bluebtn" data-act="live-undo">Undo last set</button><button class="bluebtn" data-act="live-next-ex">Next exercise →</button></div>' : ''}</section>`;
}
export function finishSheet(S) {
  const n = L.entries(S.live).length;
  return `<h2>Finish this workout?</h2><p>${n} ${n === 1 ? 'exercise' : 'exercises'} · ${L.clock(S.live)} · <b class="xp">+${n0(L.previewXp(S.live, S.view))} XP</b></p>
    <div class="two"><button class="second" data-act="close">Keep going</button><button class="go" data-act="live-bank" ${dis(S.busy)}>Bank it</button></div>`;
}

// ---------- the "Delete this workout?" sheet ----------
const QUEST = { walk: 'Walk the Path', pilgrimage: 'Pilgrimage', beast: 'Beast quest', path: 'Path quest', phalanx: 'Phalanx' };
function forfeitLabel(e) {
  const [t, a, b] = e.k.split(':');
  return t === 'c' ? 'Clocking in' : t === 'dv' ? `Daily devotion with ${R.godOf(e.god).n}` : t === 'q' ? QUEST[b] || 'Quest'
    : t === 'ps' ? `${R.godOf(a).n} bond: ${R.DEV_TIERS[+b].n}` : t === 'pass' ? `Season pass tier ${b}` : 'Bonus';
}
function forfeitAmt(e) {
  const p = [e.xp && `−${e.xp} XP`, e.coin && `−${e.coin} ${e.coin === 1 ? 'Coin' : 'Coins'}`, e.ps && `−${e.ps} Pathstones`].filter(Boolean);
  return p.join(', ') || (e.dev ? 'devotion' : '');
}
export function deleteSheet(w, lost) {
  const xp = M.forfeitSummary(lost).xp;
  return `<h2>Delete this workout?</h2><p><b>${esc(M.workoutLabel(w))}</b> <span class="note">· ${esc(M.fmtDay(w.date))}</span></p>
    <p>You’ll lose the <b class="num">+${n0(w.xp)} XP</b> it earned${lost.length ? ', and you’ll forfeit the bonuses it granted:' : '. It didn’t grant any bonuses.'}</p>
    ${lost.length ? `<div class="lost" tabindex="0">${lost.map((e) => `<div class="between"><b>${esc(forfeitLabel(e))}</b><span class="note num">${esc(forfeitAmt(e))}</span></div>`).join('')}</div>
    <p class="note">Total: −${n0((w.xp || 0) + xp)} XP. Cosmetics you’ve already bought stay yours, even if your Pathstone balance drops below zero.</p>` : ''}`;
}
