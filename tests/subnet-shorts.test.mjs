import { test } from "node:test";
import assert from "node:assert/strict";
import { validPosition } from "../app/lib/subnet-shorts.ts";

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
