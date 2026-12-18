import { test } from "node:test";
import assert from "node:assert/strict";
import { decodeLong, validPosition } from "../app/lib/subnet-shorts.ts";

for (const [runtime, offset] of [[507, 162], [508, 161]]) {
  test("Lending position layout " + runtime, () => {
    const none = Buffer.alloc(offset + 1);
    const some = Buffer.alloc(offset + 9);
    some[offset] = 1;
    assert.ok(validPosition(none, runtime));
    assert.ok(validPosition(some, runtime));
    assert.equal(validPosition(some, 509), false);
    assert.equal(validPosition(some.subarray(1), runtime), false);
    some[offset] = 0;
    assert.equal(validPosition(some, runtime), false);
  });
}

test("long principal and collateral use separate fields from lifted alpha",()=>{
  const buf=Buffer.alloc(112);
  buf.writeBigUInt64LE(12000000000n);
  buf.writeBigUInt64LE(796720776568n,8);
  buf.writeBigUInt64LE(7858009501040n,16);
  assert.deepEqual(decodeLong(buf,508),{borrowed:12,locked:7858.00950104});
  assert.throws(()=>decodeLong(buf,509));
  assert.throws(()=>decodeLong(buf.subarray(1),508));
});
