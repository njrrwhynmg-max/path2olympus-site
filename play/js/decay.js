// Muscle decay, the same as the iPhone app's muscle rotation (build 3): green through day 4, then an even fade
// from day 5 through gold (day 6) and amber (day 8) to solid red on day 10. Same for every muscle.
// A muscle never trained is full red. The four colors are the app's own, one set for dark and one for light.
export const FRESH_THROUGH = 4, FADED_ON = 10;
export const DECAY_COLORS = {
  dark: [[0x4c, 0xc3, 0x8a], [0xe6, 0xc2, 0x6e], [0xf0, 0xa0, 0x4b], [0xe5, 0x60, 0x4f]],
  light: [[0x1e, 0x7a, 0x50], [0x7a, 0x5a, 0x0e], [0xa2, 0x56, 0x0b], [0xb2, 0x3a, 0x2e]],
};
const never = (days) => days === null || days === undefined;
const clamp01 = (x) => Math.min(1, Math.max(0, x));

// days: whole days since the muscle was last worked, or null if never.
// 0 through day 4, up to 1 on day 10.
export const fade = (days) => (never(days) ? 1 : clamp01((days - FRESH_THROUGH) / (FADED_ON - FRESH_THROUGH)));
// How full the bar is: empty on the day it's worked, full on day 10.
export const barFill = (days) => (never(days) ? 1 : clamp01(days / FADED_ON));
export function decayRgb(days, dark = true) {
  const stops = DECAY_COLORS[dark ? 'dark' : 'light'];
  const x = fade(days) * (stops.length - 1), i = Math.min(Math.floor(x), stops.length - 2), k = x - i;
  return stops[i].map((v, j) => Math.round(v + (stops[i + 1][j] - v) * k));
}
export const decayColor = (days, dark) => `rgb(${decayRgb(days, dark).join(',')})`;
export function decayLabel(days) {
  if (never(days)) return 'Not yet trained';
  if (days === 0) return 'Today';
  if (days === 1) return 'Yesterday';
  return `${days} days ago`;
}
// The short form on Walk the Path's "Up next" cards.
export const agoShort = (days) => (never(days) ? 'not yet' : days === 0 ? 'today' : `${days}d ago`);
