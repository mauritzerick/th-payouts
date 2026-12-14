import assert from "node:assert/strict";
import { mkdtemp, rm } from "node:fs/promises";
import { tmpdir } from "node:os";
import path from "node:path";
import test from "node:test";
import { backupCodes, encodeBase32, totpAt } from "./totp.ts";
import { consumeAuthenticatorCode } from "./totp-state.ts";

const secret = encodeBase32(Buffer.from("desk-authenticator-test"));
const now = 1_700_000_000_000;

test("accepts the current authenticator code once and a backup code once", async (t) => {
  const dir = await mkdtemp(path.join(tmpdir(), "vnd-totp-"));
  const previousPath = process.env.TOTP_STATE_PATH;
  const previousSecret = process.env.DESK_TOTP_SECRET;
  t.after(async () => {
    if (previousPath === undefined) delete process.env.TOTP_STATE_PATH;
    else process.env.TOTP_STATE_PATH = previousPath;
    if (previousSecret === undefined) delete process.env.DESK_TOTP_SECRET;
    else process.env.DESK_TOTP_SECRET = previousSecret;
    await rm(dir, { recursive: true, force: true });
  });
  process.env.TOTP_STATE_PATH = path.join(dir, "state.json");
  process.env.DESK_TOTP_SECRET = secret;

  const code = totpAt(secret, now);
  const wrong = code === "000000" ? "111111" : "000000";
  assert.equal(await consumeAuthenticatorCode(code, now), "ok");
  assert.equal(await consumeAuthenticatorCode(code, now), "reused");
  assert.equal(await consumeAuthenticatorCode(wrong, now), "invalid");

  const backup = backupCodes(secret)[0];
  assert.equal(await consumeAuthenticatorCode(backup, now), "ok");
  assert.equal(await consumeAuthenticatorCode(backup.replace("-", ""), now), "reused");
});
