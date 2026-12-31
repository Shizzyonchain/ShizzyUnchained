import "server-only";
import { rateAt, type FxHistory, type FxPoint } from "./currency-returns";
import { krakenFxTrades, recentFxTrades } from "./recent-fx-trades";
import { completeCandleWindow } from "./candle-history";

async function dailyTradePair(now: number): Promise<FxHistory["dailyFallback"]> {
  const anchor = Math.floor((now - 86400) / 300) * 300;
  const pair = await Promise.all([true, false].map(async historical => {
    const url = new URL("https://api.kraken.com/0/public/Trades?pair=TAOUSD");
    const start = historical ? anchor - 600 : now - 600;
    if (historical) url.searchParams.set("since", String(start) + "000000000");
    const response = await fetch(url, { next: { revalidate: historical ? 300 : 10 }, signal: AbortSignal.timeout(2500) });
    if (!response.ok) throw new Error("TAO/USD trade history unavailable");
    return krakenFxTrades(await response.json(), start, historical ? anchor + 360 : Date.now() / 1000);
  }));
  if (pair.some(window => !window.length)) return undefined;
  return { source: "kraken", data: pair.flat() };
}

export async function getTaoHistory(): Promise<FxHistory> {
  const now = Math.floor(Date.now() / 60_000) * 60;
  // Small, cacheable one-minute windows cover current, 10m, 1h, 24h and 7d
  // comparisons without fetching seven days of minute candles on every request.
  const windows = [[now - 10800, now], ...[86400, 604800].map(offset => {
    const anchor = Math.floor((now - offset) / 300) * 300;
    return [anchor - 1800, anchor + 600];
  })];
  const candleTasks = windows.map(async ([start, end], index) => {
    const url = new URL("https://api.exchange.coinbase.com/products/TAO-USD/candles");
    url.searchParams.set("granularity", "60");
    url.searchParams.set("start", new Date(start * 1000).toISOString());
    url.searchParams.set("end", new Date(end * 1000).toISOString());
    const response = await fetch(url, { next: { revalidate: 60 }, signal: AbortSignal.timeout(6000) });
    if (!response.ok) throw new Error(`History HTTP ${response.status}`);
    const raw: unknown = await response.json();
    if (!Array.isArray(raw)) throw new Error("Invalid history");
    // Historical Coinbase windows can omit several consecutive no-trade minutes.
    // Carry only within a bounded, completed window, never beyond its last tick.
    // Keep the live window's stricter five-minute gap limit unchanged.
    return completeCandleWindow(raw, now, index === 0 ? 300 : 900);
  });
  const tradeTask = (async () => {
    const response = await fetch("https://api.exchange.coinbase.com/products/TAO-USD/trades?limit=100", { next: { revalidate: 10 }, signal: AbortSignal.timeout(6000) });
    if (!response.ok) throw new Error(`Recent FX trades HTTP ${response.status}`);
    return recentFxTrades(await response.json(), Date.now() / 1000);
  })();
  const results = await Promise.allSettled([...candleTasks, tradeTask]);
  const points = new Map<number, FxPoint>();
  for (const result of results) {
    if (result.status === "fulfilled") for (const point of result.value) points.set(point.time, point);
  }
  const data = [...points.values()].sort((a, b) => a.time - b.time);
  // Allow for screener snapshots lagging the request by a few minutes.
  const gap = [0, 60, 120, 180, 240, 300].some(lag => !rateAt(data, now - 86400 - lag));
  if (!gap) return { data };
  const dailyFallback = await dailyTradePair(now).catch(() => undefined);
  return { data, dailyFallback };
}
