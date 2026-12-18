import { test } from "node:test";
import assert from "node:assert/strict";
import { decodeLong, validPosition } from "../app/lib/subnet-shorts.ts";

for (const [runtime, offset] of [[507, 162], [508, 161], [509, 161]]) {
  test("Lending position layout " + runtime, () => {
    const none = Buffer.alloc(offset + 1);
    const some = Buffer.alloc(offset + 9);
    some[offset] = 1;
    assert.ok(validPosition(none, runtime));
    assert.ok(validPosition(some, runtime));
    assert.equal(validPosition(some, 510), false);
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
  assert.deepEqual(decodeLong(buf,509),decodeLong(buf,508));
  assert.throws(()=>decodeLong(buf,510));
  assert.throws(()=>decodeLong(buf.subarray(1),508));
});

test("new runtimes need both exact leading lending field sets",async()=>{
  const {compatibleLending}=await import("../app/lib/subnet-shorts.ts");
  const field=name=>"\x01"+String.fromCharCode(name.length*4)+name+"\x1c\x01\x0cu64\x00";
  const type=(title,fields)=>"pallet_lending\x14types"+title+"\x04,BlockNumber\x01\x10\x00\x24"+fields.map(field).join("");
  const short=type(" Position",["q","proceeds","collateral"]);
  const long=type("0LongPosition",["lifted_tao","lifted_alpha","collateral"]);
  assert.ok(compatibleLending(Buffer.from(short+long)));
  assert.equal(compatibleLending(Buffer.from(short)),false);
  assert.equal(compatibleLending(Buffer.from((short+long).replace("u64","u32"))),false);
  assert.equal(compatibleLending(Buffer.from(short+long.replace("lifted_tao","lifted_xyz"))),false);
});
