// Drawings and colors shared by the screens, matching the iPhone app: god badges, card colors, icons and the season beast.
import * as R from './rules.mjs';

export const esc = (v) => String(v ?? '').replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));

// Darkens (negative t) or lightens (positive t) a hex color.
export function shade(hex, t) {
  const n = parseInt(hex.slice(1), 16), f = (x) => Math.round(t < 0 ? x * (1 + t) : x + (255 - x) * t);
  return '#' + [n >> 16, (n >> 8) & 255, n & 255].map((x) => f(x).toString(16).padStart(2, '0')).join('');
}
// Text on a god's color: white unless that's under about 4.5:1 contrast (Apollo's gold), then near-black.
export function inkOn(hex) {
  const n = parseInt(hex.slice(1), 16), f = (c) => { c /= 255; return c <= 0.03928 ? c / 12.92 : ((c + 0.055) / 1.055) ** 2.4; };
  const l = 0.2126 * f(n >> 16) + 0.7152 * f((n >> 8) & 255) + 0.0722 * f(n & 255);
  return 1.05 / (l + 0.05) >= 4.45 ? '#fff' : '#17140c';
}
const SKINS = { chalk: ['#0b0b0d', '#2b2b31', 'Night card'], cobalt: ['#0e4c8a', '#1f7fc2', 'Aegean card'], ember: ['#7a3e14', '#b36a2c', 'Bronze card'],
  forest: ['#2f5a24', '#5c8a3a', 'Laurel card'], gold: ['#6e5300', '#b98b0c', 'Golden card'] };
// A card's color by id: "chalk", or "<god>:1|2|3" for a Shrine palette.
export function skinBg(id) {
  const [k, v] = String(id || 'chalk').split(':');
  if (!v) { const s = SKINS[k] || SKINS.chalk; return `linear-gradient(135deg,${s[0]},${s[1]})`; }
  const c = R.godOf(k).c;
  return v === '3' ? `linear-gradient(135deg,#0b1020,${c},#f6e2a0,#fff)`
    : v === '2' ? `linear-gradient(135deg,${shade(c, -0.35)},${c},#c9a23a)` : `linear-gradient(135deg,${shade(c, -0.55)},${c})`;
}
export const skinLabel = (id) => { const [k, v] = id.split(':'); return v ? `${R.godOf(k).n} palette ${v}` : (SKINS[k] || SKINS.chalk)[2]; };

// A god's badge: their initial in a ring.
export const godBadge = (g, size) => `<svg class="badge" width="${size}" height="${size}" viewBox="0 0 64 64" aria-hidden="true"><circle cx="32" cy="32" r="31" fill="${g.c}"/>
  <circle cx="32" cy="32" r="26" fill="none" stroke="rgba(255,255,255,.35)" stroke-width="2"/><text x="32" y="42" text-anchor="middle" class="ini" font-size="28" fill="#fff">${esc(g.n[0])}</text></svg>`;

export const bossSvg = (b) => `<svg width="64" height="64" viewBox="0 0 64 64" aria-hidden="true"><polygon points="32,2 40,12 54,10 52,24 62,32 52,40 54,54 40,52 32,62 24,52 10,54 12,40 2,32 12,24 10,10 24,12" fill="${b.c}"/>
  <text x="32" y="40" text-anchor="middle" class="ini" font-size="20" fill="#fff">${esc(b.ini)}</text></svg>`;

const svg = (body, size = 24) => `<svg width="${size}" height="${size}" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">${body}</svg>`;
export const ICONS = {
  profile: svg('<circle cx="12" cy="8" r="4"/><path d="M4 21c1.5-4 4.5-6 8-6s6.5 2 8 6"/>'),
  shop: svg('<path d="M5 8h14l-1 12H6L5 8Z"/><path d="M9 8V6a3 3 0 0 1 6 0v2"/>'),
  log: svg('<path d="M6 7v10M3 9v6M18 7v10M21 9v6M6 12h12"/>'),
  social: svg('<circle cx="9" cy="8" r="3.5"/><path d="M2.5 20c1-3.5 3.5-5 6.5-5s5.5 1.5 6.5 5"/><path d="M16 4.5a3.5 3.5 0 0 1 0 7M18.5 15c1.6.7 2.6 2.4 3 5"/>'),
  settings: svg('<circle cx="12" cy="12" r="3"/><path d="M12 2v3M12 19v3M4.9 4.9l2.1 2.1M17 17l2.1 2.1M2 12h3M19 12h3M4.9 19.1 7 17M17 7l2.1-2.1"/>'),
  lock: svg('<rect x="5" y="11" width="14" height="10" rx="2"/><path d="M8 11V7a4 4 0 0 1 8 0v4"/>', 34),
};
