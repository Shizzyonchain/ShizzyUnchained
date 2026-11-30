import assert from "node:assert/strict";
import test from "node:test";
import { recommendationNeedsRefresh } from "../app/lib/recommendation-freshness.ts";
const now = Date.parse("2026-10-19T17:30:00Z");
const fresh = { preparedAt: new Date(now - 60000).toISOString(), candidates: [{ operation: "delegated", operatorIdentities: [{ hotkey: "child", name: "Operator" }] }] };
test("refresh aging prepared snapshots before the two-hour evidence gate, without discarding ready data", () => {
  assert.equal(recommendationNeedsRefresh(fresh, now), false);
  assert.equal(recommendationNeedsRefresh({ ...fresh, preparedAt: new Date(now - 900000).toISOString() }, now), true);
  assert.equal(fresh.preparedAt, "2026-10-19T17:29:00.000Z");
});
test("old schemas and invalid or future preparation timestamps trigger background refresh", () => {
  assert.equal(recommendationNeedsRefresh({ ...fresh, candidates: [{ operation: "delegated" }] }, now), true);
  for (const preparedAt of ["invalid", new Date(now + 3600000).toISOString()]) assert.equal(recommendationNeedsRefresh({ ...fresh, preparedAt }, now), true);
});

test("recent preparation cannot hide expired or incoherent operational evidence", () => {
  const at = minutes => new Date(now - minutes * 60000).toISOString();
  const snapshot = times => ({ preparedAt: at(5), candidates: [{ active: true, permit: true, timestamps: times.map(at) }] });
  assert.equal(recommendationNeedsRefresh(snapshot([10, 20, 25, 15]), now), false);
  assert.equal(recommendationNeedsRefresh(snapshot([121, 20, 25, 15]), now), true);
  assert.equal(recommendationNeedsRefresh(snapshot([10, 80, 10, 15]), now), true);
  assert.equal(recommendationNeedsRefresh({ ...snapshot([121, 20, 25, 15]), preparedAt: at(1) }, now), false);
  assert.equal(recommendationNeedsRefresh({ preparedAt: at(5), candidates: [{ active: true, permit: true, timestamps: ["", at(10), at(15), at(20)] }] }, now), false);
});
