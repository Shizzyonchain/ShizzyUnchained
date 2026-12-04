import test from 'node:test';
import assert from 'node:assert/strict';
import {burnHistoryCheck} from '../scripts/check-burn-history.mjs';
test('fresh check timestamp cannot conceal stale chain coverage',()=>{
 const now=Date.parse('2026-12-04T08:00:00Z');
 assert.equal(burnHistoryCheck({checkedAt:new Date(now).toISOString(),throughTime:'2026-11-15T17:26:00Z',toBlock:9513318},now).status,'REPAIR_REQUIRED');
 assert.equal(burnHistoryCheck({throughTime:'2026-12-04T07:00:00Z',toBlock:9640000},now).status,'RECENTLY_REVIEWED');
 for(const throughTime of [undefined,'bad','2026-12-05T00:00:00Z'])assert.equal(burnHistoryCheck({throughTime,toBlock:9640000},now).status,'REPAIR_REQUIRED');
});
