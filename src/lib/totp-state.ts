import { promises as fs } from "node:fs";
import path from "node:path";
import { canUseScratchDisk, initialJobPath } from "@/lib/job-store";
import { createLoginLimit } from "@/lib/login-limit";
import { matchingBackup, matchingStep } from "@/lib/totp";

type State = { steps: number[]; backups: string[] };

let statePath = initialJobPath().replace(/jobs\.json$/, "totp-state.json");

function activeStatePath(): string {
  return process.env.TOTP_STATE_PATH || statePath;
}
let chain: Promise<unknown> = Promise.resolve();

export const totpLimit = createLoginLimit(5, 5 * 60 * 1000);

export type TotpResult = "ok" | "missing" | "invalid" | "reused";

function exclusive<T>(task: () => Promise<T>): Promise<T> {
  const run = chain.then(task, task);
  chain = run.then(
    () => undefined,
    () => undefined,
  );
  return run;
}

export function totpSecret(): string {
  return process.env.DESK_TOTP_SECRET?.replace(/\s/g, "").toUpperCase() ?? "";
}

export async function consumeAuthenticatorCode(code: string, now = Date.now()): Promise<TotpResult> {
  const secret = totpSecret();
  if (!secret) return "missing";
  const step = matchingStep(secret, code, now);
  const backup = step === null ? matchingBackup(secret, code) : null;
  if (step === null && !backup) return "invalid";

  return exclusive(async () => {
    const state = await readState();
    if (step !== null) {
      if (state.steps.includes(step)) return "reused";
      state.steps = [...state.steps, step].slice(-20);
    } else if (backup) {
      if (state.backups.includes(backup)) return "reused";
      state.backups = [...state.backups, backup];
    }
    await writeState(state);
    return "ok";
  });
}

export function authenticatorFailureMessage(result: Exclude<TotpResult, "ok">): string {
  if (result === "missing") return "Authenticator is not set up. Open Authenticator and add the secret in Vercel.";
  if (result === "reused") return "That code was already used. Wait for the next Google Authenticator code.";
  return "That code is wrong or expired.";
}

async function readState(): Promise<State> {
  try {
    const parsed = JSON.parse(await fs.readFile(activeStatePath(), "utf8")) as Partial<State>;
    return {
      steps: Array.isArray(parsed.steps) ? parsed.steps.filter((item) => Number.isInteger(item)) : [],
      backups: Array.isArray(parsed.backups) ? parsed.backups.filter((item) => typeof item === "string") : [],
    };
  } catch (error) {
    if ((error as NodeJS.ErrnoException).code === "ENOENT") return { steps: [], backups: [] };
    throw error;
  }
}

async function writeState(state: State): Promise<void> {
  const target = activeStatePath();
  try {
    await writeFile(target, state);
  } catch (error) {
    if (process.env.TOTP_STATE_PATH || !canUseScratchDisk(error) || target.startsWith("/tmp/")) throw error;
    statePath = path.join("/tmp", "vnd-payout-totp-state.json");
    await writeFile(statePath, state);
  }
}

async function writeFile(target: string, state: State): Promise<void> {
  await fs.mkdir(path.dirname(target), { recursive: true });
  const temporary = `${target}.tmp`;
  await fs.writeFile(temporary, JSON.stringify(state));
  await fs.rename(temporary, target);
}
