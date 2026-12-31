import type { FxPoint } from "./currency-returns";

// Kraken returns executions in seconds with fractional precision. Keep that
// precision so a trade just after a chain snapshot cannot enter the comparison.
export function krakenFxTrades(raw: unknown, start: number, end: number): FxPoint[] {
  if (!raw || typeof raw !== "object" || !("error" in raw) || !Array.isArray(raw.error) || raw.error.length
    || !("result" in raw) || !raw.result || typeof raw.result !== "object"
    || !("TAOUSD" in raw.result) || !Array.isArray(raw.result.TAOUSD)) return [];
  const ticks = new Map<number, FxPoint>();
  for (const trade of raw.result.TAOUSD) {
    if (!Array.isArray(trade) || typeof trade[0] !== "string" || typeof trade[2] !== "number") continue;
    const time = trade[2], usd = Number(trade[0]);
    if (time >= start && time <= end && Number.isFinite(usd) && usd > 0) ticks.set(time, { time, usd });
  }
  return [...ticks.values()].sort((a,b) => a.time - b.time);
}

// Actual trade timestamps supplement lagging candle publication. No invented
// minute closes, look-ahead, or extension of an old quote into the present.
export function recentFxTrades(raw: unknown, now: number): FxPoint[] {
  if (!Array.isArray(raw)) return [];
  const points = new Map<number, FxPoint>();
  for (const row of [...raw].reverse()) {
    const time = Date.parse(row?.time) / 1000, usd = Number(row?.price);
    if (Number.isFinite(time) && time <= now && time >= now - 10800 && Number.isFinite(usd) && usd > 0) points.set(time, { time, usd });
  }
  return [...points.values()].sort((a,b)=>a.time-b.time);
}
