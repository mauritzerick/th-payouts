import assert from "node:assert/strict";
import { createHmac } from "node:crypto";
import test from "node:test";
import { decodeBase32, encodeBase32, hotp, matchingStep, totpAt } from "./totp.ts";

test("matches the RFC 6238 SHA1 vector", () => {
  const secret = Buffer.from("12345678901234567890");
  assert.equal(hotp(secret, Math.floor(59 / 30), 8), "94287082");
  assert.equal(hotp(secret, Math.floor(1111111109 / 30), 8), "07081804");
  assert.equal(hotp(secret, Math.floor(20000000000 / 30), 8), "65353130");
});

test("accepts the current code and the neighbouring 30 second window", () => {
  const secret = encodeBase32(Buffer.from("vnd-payout-desk-key"));
  const now = 1_700_000_000_000;
  const code = totpAt(secret, now);
  assert.equal(matchingStep(secret, code, now), Math.floor(now / 1000 / 30));
  assert.equal(matchingStep(secret, code, now + 30_000), Math.floor(now / 1000 / 30));
  assert.equal(matchingStep(secret, "000000", now), null);
});

test("round-trips a base32 secret", () => {
  const bytes = Buffer.from("hello clever");
  assert.deepEqual(decodeBase32(encodeBase32(bytes)), bytes);
  assert.equal(createHmac("sha1", bytes).update("ok").digest("hex").length, 40);
});
