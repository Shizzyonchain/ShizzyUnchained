import test from "node:test";
import assert from "node:assert/strict";
import {advance, report} from "../app/lib/gamma-ledger.ts";
import {projectEvents, checkBalance, recentEvents, maxRecentBlocks} from "../app/lib/gamma-recent.ts";

const time = Date.parse("2027-01-03T00:00:00Z");
const previous = {block: 100, hash: "before", open: 20, time: time-12000, days: {}};
const head = {block: 101, hash: "after", open: 30, time};
const coldkey = "5".repeat(48);
const event = (type, value, pallet="SubtensorModule") => ({event: {type:pallet, value:{type,value}}});
test("Finney Gamma rows keep block positions and amount sources at the UTC boundary", () => {
  const rows = projectEvents(101,time,[
    event("GammaSpent",{netuid: 51,amount: 1n},"Other"),
    event("GammaMoved",{}),
    event("GammaMinted",{netuid: 51,gamma: 6n,coldkey}),
    event("GammaSpent",{netuid: 51,amount: 4n}),
    event("GammaEmissionMinted",{netuid: 1,target: 51,gamma: 8n,coldkey})
  ]);
  assert.deepEqual(rows.map(row=>row.index),[2,3,4]);
  checkBalance(previous.open,head.open,rows);
  const result=report(advance(previous,head,rows));
  assert.equal(result.today.start,"2027-01-03");
  assert.equal(result.today.events,3);
  assert.equal(result.today.rows.length,1);
  assert.equal(result.today.rows[0].id,51);
  assert.equal(result.today.rows[0].wallets,1);
  assert.equal(result.today.rows[0].emission,8e-9);
  assert.equal(result.today.rows[0].spent,4e-9);
  assert.equal(result.previous.end,"2027-01-02");
  assert.equal(result.previous.events,0);
  assert.throws(()=>checkBalance(previous.open,head.open,rows.slice(1)),/reconcile/);
});

test("Incomplete amounts and invalid recipient data cannot advance the last ledger", () => {
  for(const amount of [-1, 2n**60n, null, undefined, "1"]){
    assert.throws(()=>projectEvents(101,time,[event("GammaSpent",{netuid:1,amount})]));
  }
  assert.throws(()=>projectEvents(101,time,[event("GammaEmissionMinted",{netuid:11,gamma:2,coldkey})]));
  assert.throws(()=>projectEvents(101,time,[event("GammaMinted",{netuid:1,gamma:1})]));
  assert.deepEqual(previous.days,{});
});

test("Recent reads are bounded and refuse a changed starting block or missing runtime",async()=>{
  const reader={hash:async n=>n===100?"before":"after",rpc:async()=>({})};
  await assert.rejects(recentEvents(reader,previous,{...head,block:101+maxRecentBlocks}),/range/);
  await assert.rejects(recentEvents(reader,{...previous,hash:"mismatch"},head),/range/);
  await assert.rejects(recentEvents(reader,previous,head),/runtime/);
  assert.deepEqual(previous.days,{});
});
