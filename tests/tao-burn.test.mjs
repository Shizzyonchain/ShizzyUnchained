import test from "node:test";
import assert from "node:assert/strict";
import { supplyStats, poolDelta } from "../app/lib/tao-burn.ts";

test("Finney burn counters reconcile exactly at the two independently observed heights",()=>{
  const swarm=supplyStats(11853024558664507n,11848513058647091n,4511500017416n); // 9,768,189
  assert.equal(swarm.total.toFixed(2),"4511.50");
  const hourglass=supplyStats(11853590558664507n,11848914653651151n,4675905013356n); // 9,769,321
  assert.equal(hourglass.total.toFixed(4),"4675.9050");
  assert.equal(hourglass.ceiling.toFixed(4),"20995324.0950");
  assert.equal(hourglass.remaining.toFixed(2),"9146409.44");
  assert.throws(()=>supplyStats(11853590558664507n,11848914653651151n,4675905013357n));
});

test("pool tax separates recycled alpha, handles epoch resets and rejects gaps",()=>{
  const bytes=(block,tao,alpha)=>{
    const b=Buffer.alloc(24);
    [block,tao,alpha].forEach((x,i)=>b.writeBigUInt64LE(BigInt(x),i*8));
    return "0x"+b.toString("hex");
  };
  assert.equal(poolDelta(bytes(20,340,10000),bytes(20,300,50),23),40n);
  assert.equal(poolDelta(bytes(23,25,60),bytes(20,300,50),23),25n);
  assert.equal(poolDelta(bytes(23,25,60),null,23),25n);
  assert.throws(()=>poolDelta(bytes(21,25,60),bytes(20,300,50),23));
  assert.throws(()=>poolDelta(bytes(20,25,60),bytes(20,300,50),23));
  assert.throws(()=>poolDelta(null,null,23));
});
