import test from 'node:test';
import assert from 'node:assert/strict';
import {inspectTrading} from '../scripts/check-trading-health.mjs';
const now=Date.parse('2026-12-16T12:00:00Z');
const buying={methodVersion:2,buy:20,sell:10,count:128,asOf:new Date(now).toISOString(),windowStart:new Date(now-86400000).toISOString(),fromBlock:100,toBlock:7300};
test('daily audit fails missing, stale and incomplete trading even with otherwise healthy data',()=>{
  assert.equal(inspectTrading({buying},'24h',now).status,'PASS');
  assert.equal(inspectTrading({buying:null},'24h',now).status,'REPAIR_REQUIRED');
  assert.equal(inspectTrading({buying},'24h',now+3600000).status,'REPAIR_REQUIRED');
  assert.equal(inspectTrading({buying},'1h',now).status,'REPAIR_REQUIRED');
  assert.equal(inspectTrading({buying,delayed:true},'24h',now).status,'REPAIR_REQUIRED');
});
