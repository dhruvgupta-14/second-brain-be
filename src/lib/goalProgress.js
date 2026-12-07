/**
 * Progress (0–100) for a measurable goal.
 *  • With a starting value: (current − start) / (target − start). Works for "lose weight" too.
 *  • Without one:           current / target. E.g. savings 3.5L of 10L = 35%.
 * Returns null when the goal isn't measurable.
 */
export function measurableProgress(start, current, target) {
  if (current == null || target == null) return null;
  const base = start ?? 0;
  if (target === base) return current === target ? 100 : 0;
  const pct = ((current - base) / (target - base)) * 100;
  return Math.max(0, Math.min(100, Math.round(pct)));
}
