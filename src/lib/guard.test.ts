import assert from "node:assert/strict";
import test from "node:test";
import { publicPayoutError, rejectsCrossSite, safeNextPath } from "./guard.ts";
import { createLoginLimit } from "./login-limit.ts";

test("only returns to the desk or history after sign-in", () => {
  assert.equal(safeNextPath("/history"), "/history");
  assert.equal(safeNextPath("/setup"), "/setup");
  assert.equal(safeNextPath("/"), "/");
  assert.equal(safeNextPath("//evil.example"), "/");
  assert.equal(safeNextPath("/\\evil.example"), "/");
  assert.equal(safeNextPath("https://evil.example"), "/");
});

test("rejects a payout posted from another site", () => {
  const request = new Request("https://desk.example/api/payouts", {
    headers: { origin: "https://evil.example" },
  });
  assert.equal(rejectsCrossSite(request), true);
  const same = new Request("https://desk.example/api/payouts", {
    headers: { origin: "https://desk.example" },
  });
  assert.equal(rejectsCrossSite(same), false);
});

test("hides server paths from the payout screen", () => {
  const error = Object.assign(new Error("ENOENT: mkdir '/var/task/data'"), { code: "ENOENT" });
  assert.equal(publicPayoutError(error), "The payout could not be saved. Nothing was confirmed.");
});

test("slows repeated wrong passwords without blocking the next correct one forever", () => {
  const limit = createLoginLimit(2, 1_000);
  assert.equal(limit.blocked("1.1.1.1", 0), false);
  limit.fail("1.1.1.1", 0);
  limit.fail("1.1.1.1", 10);
  assert.equal(limit.blocked("1.1.1.1", 20), true);
  assert.equal(limit.blocked("1.1.1.1", 1_001), false);
  limit.fail("8.8.8.8", 0);
  limit.clear("8.8.8.8");
  assert.equal(limit.blocked("8.8.8.8", 10), false);
});
