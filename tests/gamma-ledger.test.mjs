import { test } from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { collect, advance, report } from "../app/lib/gamma-ledger.ts";
import { gammaBalance } from "../app/lib/gamma-chain.ts";

const seed=JSON.parse(readFileSync(new URL("../app/data/gamma-checkpoint.json",import.meta.url)));
const entry={pallet:"SubtensorModule",block_number:seed.block+1,index:0,finalized:true,name:"GammaEmissionMinted",
  timestamp:new Date(seed.time+12000).toISOString(),args:{netuid:1,target:53,coldkey:"5".repeat(48),gamma:5e9}};
const load=rows=>async name=>{
  const data=rows.filter(x=>x.name===name);
  return {data,pagination:{current_page:1,total_items:data.length,next_page:null}};
};

test("Dec 13 through 19 UTC matches all ten reported ranks, credits and unique minting wallets",()=>{
  const data=report(seed), week=data.previous;
  assert.equal(week.start,"2026-12-13");
  assert.equal(week.end,"2026-12-19");
  assert.equal(week.events,7078);
  assert.equal(week.rows.length,21);
  assert.equal(week.minted,230460.210048899);
  assert.equal(week.spent,203160.082760851);
  assert.equal(data.open,95300.552565893);
  assert.deepEqual(week.rows.slice(0,10).map(x=>[x.id,+x.minted.toFixed(2),x.wallets]),[
    [53,116158.39,8],[51,55017.80,54],[135,27017.50,2],[64,18247.39,89],[24,8288.16,31],
    [28,3295.06,8],[80,1638.69,14],[90,370.06,6],[75,150.28,5],[22,132.36,5]]);
  assert.ok(!JSON.stringify(data).includes('"keys"'));
});

test("emission credits count for recipients, deduplicate owners and carry no spending until a spend",async()=>{
  const events=await collect(seed.block+1,seed.block+1,load([entry,{...entry,index:1}]));
  const after=advance(seed,{block:seed.block+1,hash:"check",time:seed.time+12000,open:0},events);
  const prev=report(seed).today, next=report(after).today;
  assert.equal(next.wallets,prev.wallets+1);
  assert.equal(next.spent,prev.spent);
  assert.equal(next.minted,prev.minted+10);
  assert.equal(next.rows.find(r=>r.id===53).wallets,prev.rows.find(r=>r.id===53).wallets+1);
  assert.throws(()=>advance(after,seed,events));
});
test("incomplete, duplicated, unfinalized and out of range evidence fails closed",async()=>{
  for(const items of [[entry,entry],[{...entry,finalized:false}],[{...entry,block_number:seed.block}]]){
    await assert.rejects(collect(seed.block+1,seed.block+1,load(items)));
  }
  await assert.rejects(collect(1,2,async()=>({data:[],pagination:{current_page:1,next_page:null,total_items:1}})));
});
test("SCALE deposit, capped deposit and free balances, unsupported changes fail",()=>{
  for(const size of [8,41,65]){
    const data=Buffer.alloc(size);
    data.writeBigUInt64LE(BigInt(715),size===8?0:32);
    if(size===65)data[40]=1;
    assert.equal(gammaBalance("0x"+data.toString("hex"),size!==8),BigInt(715));
  }
  assert.throws(()=>gammaBalance("0x1234",true));
});
