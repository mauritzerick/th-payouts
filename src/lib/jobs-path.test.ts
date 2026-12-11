import assert from "node:assert/strict";
import test from "node:test";
import { canUseScratchDisk, initialJobPath } from "./job-store.ts";

test("keeps payout history in the project on a normal machine", () => {
  assert.equal(initialJobPath("/Users/mauritz/projects/vnd-bulk-payout"), "/Users/mauritz/projects/vnd-bulk-payout/data/jobs.json");
});

test("keeps payout history in tmp on Vercel", () => {
  assert.equal(initialJobPath("/var/task"), "/tmp/vnd-payout-jobs.json");
});

test("treats a missing read-only directory as a scratch-disk error", () => {
  const error = Object.assign(new Error("mkdir '/var/task/data'"), { code: "ENOENT" });
  assert.equal(canUseScratchDisk(error), true);
  assert.equal(canUseScratchDisk(Object.assign(new Error("full"), { code: "ENOSPC" })), false);
});
