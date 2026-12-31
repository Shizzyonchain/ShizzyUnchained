import assert from "node:assert/strict";
import test from "node:test";
import { currencyReturns } from "../app/lib/currency-returns.ts";
import { krakenFxTrades } from "../app/lib/recent-fx-trades.ts";

const end = 1_800_000_000, start = end - 86400;
const iso = stamp => new Date(stamp * 1000).toISOString();
const row = { price_tao: "1", price_24h_tao: "1", time: iso(end), time_24h: iso(start),
  price_1h_tao: "1", time_1h: iso(end - 3600) };
const daily = { source: "kraken", data: [
  { time: start - 1, usd: 100 }, { time: end - 3600, usd: 105 }, { time: end - 1, usd: 110 },
] };
const primary = [{ time: end, usd: 77 }];

test("fills only the daily USD comparison using two executions from the same exchange", () => {
  const r = currencyReturns(row, "usd", primary, daily);
  assert.equal(r.dailyFxSource, "kraken");
  assert.ok(Math.abs(Number(r.change_24h) - 10) < 1e-9);
  assert.equal(r.change_1h, undefined);
  const tao = currencyReturns(r, "tao", primary, daily);
  assert.equal(tao.change_24h, "0");
  assert.equal(tao.dailyFxSource, undefined);
  const restored = currencyReturns(r, "usd", [{ time: start, usd: 77 }, ...primary], daily);
  assert.equal(restored.change_24h, "0");
  assert.equal(restored.dailyFxSource, undefined);
});

test("never mixes venues, looks ahead, relaxes freshness or invents a comparison", () => {
  for (const data of [daily.data.slice(0, 1), daily.data.slice(1),
    [{ time: start - 121, usd: 99 }, daily.data[2]],
    [daily.data[0], { time: end + 0.01, usd: 101 }]]) {
    const r = currencyReturns(row, "usd", primary, { ...daily, data });
    assert.equal(r.change_24h, undefined);
    assert.equal(r.dailyFxSource, undefined);
  }
  assert.equal(currencyReturns({ ...row, price_24h_tao: undefined }, "usd", primary, daily).change_24h, undefined);
  assert.equal(currencyReturns({ ...row, time_24h: iso(end - 3600) }, "usd", primary, daily).change_24h, undefined);
});

test("parses only TAOUSD spot trades inside the requested interval, preserving sub-second timing", () => {
  const payload = { error: [], result: { TAOUSD: [["102", "1", 12.1], ["100", "1", 10.1],
    ["-9", "1", 11], ["200", "1", 9], ["101", "1", 11.9], ["broken"], null] } };
  assert.deepEqual(krakenFxTrades(payload, 10, 12), [{ time: 10.1, usd: 100 }, { time: 11.9, usd: 101 }]);
  for (const invalid of [null, [], { ...payload, error: ["throttled"] }, { error: [], result: { TAOUSDT: payload.result.TAOUSD } }]) {
    assert.deepEqual(krakenFxTrades(invalid, 10, 12), []);
  }
});
