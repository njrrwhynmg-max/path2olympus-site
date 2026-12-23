// Muscle decay colors, the same scale as the iPhone app (settled Dec 23, 2026):
// green for 0 to 4 days, fading from day 5, gold at day 6, amber at day 8, solid red from day 10.
// A muscle never trained is full red. The scale is the same for every muscle.
export const DECAY_STOPS = [
  { day: 4, rgb: [46, 158, 92] },   // green
  { day: 6, rgb: [217, 184, 102] }, // gold
  { day: 8, rgb: [222, 130, 44] },  // amber
  { day: 10, rgb: [196, 52, 44] },  // red
];
const RED = DECAY_STOPS[DECAY_STOPS.length - 1].rgb;

// days: whole days since the muscle was last worked, or null if never.
export function decayRgb(days) {
  if (days === null || days === undefined) return RED;
  const first = DECAY_STOPS[0], last = DECAY_STOPS[DECAY_STOPS.length - 1];
  if (days <= first.day) return first.rgb;
  if (days >= last.day) return last.rgb;
  for (let i = 1; i < DECAY_STOPS.length; i++) {
    const a = DECAY_STOPS[i - 1], b = DECAY_STOPS[i];
    if (days <= b.day) {
      const t = (days - a.day) / (b.day - a.day);
      return a.rgb.map((v, j) => Math.round(v + (b.rgb[j] - v) * t));
    }
  }
  return RED;
}
export const decayColor = (days) => `rgb(${decayRgb(days).join(',')})`;
export function decayLabel(days) {
  if (days === null || days === undefined) return 'Not yet';
  if (days === 0) return 'Today';
  if (days === 1) return 'Yesterday';
  return `${days} days ago`;
}
