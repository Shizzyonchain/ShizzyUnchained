import test from 'node:test';
import assert from 'node:assert/strict';
import {inspectTrading} from '../scripts/check-trading-health.mjs';
const now=Date.parse('2026-12-16T12:00:00Z');
const buying={methodVersion:3,buy:20,sell:10,count:3,netuids:[1,129,144],scope:'all-non-root',asOf:new Date(now).toISOString(),windowStart:new Date(now-86400000).toISOString(),fromBlock:100,toBlock:7300};
test('daily audit fails missing, stale and incomplete trading even with otherwise healthy data',()=>{
  assert.equal(inspectTrading({buying},'24h',now).status,'PASS');
  assert.equal(inspectTrading({buying:null},'24h',now).status,'REPAIR_REQUIRED');
  assert.equal(inspectTrading({buying},'24h',now+3600000).status,'REPAIR_REQUIRED');
  assert.equal(inspectTrading({buying},'1h',now).status,'REPAIR_REQUIRED');
  assert.equal(inspectTrading({buying,delayed:true},'24h',now).status,'REPAIR_REQUIRED');
});
test('health matches the independent live roster and refuses silently dropped or replaced slots',()=>{
  const check=ids=>inspectTrading({buying},'24h',now,ids.map(netuid=>({netuid}))).status;
  assert.equal(check([144,0,1,129]),'PASS');
  for(const ids of [[],[1,129],[1,129,145],[1,129,144,150],[1,1,144]])assert.equal(check(ids),'REPAIR_REQUIRED');
  assert.equal(inspectTrading({buying:{...buying,delayed:true}},'24h',now).status,'REPAIR_REQUIRED');
});
