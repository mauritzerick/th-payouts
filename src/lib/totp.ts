import { createHmac, randomBytes } from "node:crypto";

const ALPHABET = "ABCDEFGHIJKLMNOPQRSTUVWXYZ234567";

export function encodeBase32(bytes: Uint8Array): string {
  let value = 0;
  let bits = 0;
  let output = "";
  for (const byte of bytes) {
    value = (value << 8) | byte;
    bits += 8;
    while (bits >= 5) {
      output += ALPHABET[(value >>> (bits - 5)) & 31];
      bits -= 5;
    }
  }
  if (bits > 0) output += ALPHABET[(value << (5 - bits)) & 31];
  return output;
}

export function decodeBase32(input: string): Buffer {
  const clean = input.replace(/=+$/g, "").replace(/\s/g, "").toUpperCase();
  let value = 0;
  let bits = 0;
  const bytes: number[] = [];
  for (const char of clean) {
    const index = ALPHABET.indexOf(char);
    if (index < 0) throw new Error("Authenticator secret is not valid base32.");
    value = (value << 5) | index;
    bits += 5;
    if (bits >= 8) {
      bytes.push((value >>> (bits - 8)) & 255);
      bits -= 8;
    }
  }
  return Buffer.from(bytes);
}

export function generateTotpSecret(): string {
  return encodeBase32(randomBytes(20));
}

export function hotp(secret: Buffer, counter: number, digits = 6): string {
  const message = Buffer.alloc(8);
  message.writeBigUInt64BE(BigInt(counter));
  const hmac = createHmac("sha1", secret).update(message).digest();
  const offset = hmac[hmac.length - 1] & 0x0f;
  const binary =
    ((hmac[offset] & 0x7f) << 24) |
    (hmac[offset + 1] << 16) |
    (hmac[offset + 2] << 8) |
    hmac[offset + 3];
  return String(binary % 10 ** digits).padStart(digits, "0");
}

export function totpAt(secret: string, timeMs: number, digits = 6): string {
  const counter = Math.floor(timeMs / 1000 / 30);
  return hotp(decodeBase32(secret), counter, digits);
}

export function matchingStep(secret: string, code: string, timeMs: number): number | null {
  const normalized = code.replace(/\s/g, "");
  if (!/^\d{6}$/.test(normalized)) return null;
  const counter = Math.floor(timeMs / 1000 / 30);
  const key = decodeBase32(secret);
  for (const offset of [-1, 0, 1]) {
    if (hotp(key, counter + offset) === normalized) return counter + offset;
  }
  return null;
}

export function backupCodes(secret: string): string[] {
  const key = decodeBase32(secret);
  return Array.from({ length: 8 }, (_, index) => {
    const mac = createHmac("sha1", key).update(`backup-${index + 1}`).digest();
    const raw = encodeBase32(mac.subarray(0, 5)).toLowerCase();
    return `${raw.slice(0, 4)}-${raw.slice(4, 8)}`;
  });
}

export function normalizeBackupCode(code: string): string {
  return code.replace(/[\s-]/g, "").toLowerCase();
}

export function matchingBackup(secret: string, code: string): string | null {
  const normalized = normalizeBackupCode(code);
  if (!/^[a-z2-7]{8}$/.test(normalized)) return null;
  const found = backupCodes(secret).find((item) => normalizeBackupCode(item) === normalized);
  return found ? normalizeBackupCode(found) : null;
}

export function otpauthUrl(secret: string): string {
  const label = encodeURIComponent("VND payouts:desk");
  const issuer = encodeURIComponent("VND payouts");
  return `otpauth://totp/${label}?secret=${secret}&issuer=${issuer}&algorithm=SHA1&digits=6&period=30`;
}
