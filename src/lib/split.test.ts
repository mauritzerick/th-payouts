import assert from "node:assert/strict";
import test from "node:test";
import { splitVndAmount, VND_MAX_PAYOUT, VND_MAX_TOTAL, VND_MIN_PAYOUT } from "./split.ts";

test("keeps a single leg at the cap", () => {
  assert.deepEqual(splitVndAmount(150_000_000), [150_000_000]);
  assert.deepEqual(splitVndAmount(10_000), [10_000]);
  assert.deepEqual(splitVndAmount(149_999_999), [149_999_999]);
});

test("splits anything over 150 million", () => {
  assert.deepEqual(splitVndAmount(299_000_000), [150_000_000, 149_000_000]);
  assert.deepEqual(splitVndAmount(450_000_000), [
    150_000_000, 150_000_000, 150_000_000,
  ]);
  assert.deepEqual(splitVndAmount(600_000_000), [
    150_000_000, 150_000_000, 150_000_000, 150_000_000,
  ]);
});

test("keeps the final leg at or above the minimum", () => {
  assert.deepEqual(splitVndAmount(150_000_001), [149_990_001, 10_000]);
  assert.deepEqual(splitVndAmount(150_009_999), [149_999_999, 10_000]);
  assert.deepEqual(splitVndAmount(150_010_000), [150_000_000, 10_000]);
  const legs = splitVndAmount(400_000_005);
  assert.equal(
    legs.reduce((sum, leg) => sum + leg, 0),
    400_000_005,
  );
  assert.ok(legs.every((leg) => leg >= VND_MIN_PAYOUT && leg <= VND_MAX_PAYOUT));
});

test("rejects amounts outside the desk range", () => {
  assert.throws(() => splitVndAmount(9_999));
  assert.throws(() => splitVndAmount(VND_MAX_TOTAL + 1));
});
