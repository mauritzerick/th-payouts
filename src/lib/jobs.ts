import { promises as fs } from "node:fs";
import path from "node:path";
import { isDryRun, sendPayout } from "@/lib/clever";
import { legExternalId } from "@/lib/ids";
import type { CleverPayoutRequest, PayoutJob, ResolvedPayout } from "@/lib/types";

let filePath = path.join(process.cwd(), "data", "jobs.json");
const inflight = new Set<string>();
const STALE_MS = 90_000;

let chain: Promise<unknown> = Promise.resolve();
let slot: string | null = null;

export type CreateJobResult =
  | { ok: true; job: PayoutJob }
  | { ok: false; error: string; job?: PayoutJob };

function exclusive<T>(task: () => Promise<T>): Promise<T> {
  const run = chain.then(task, task);
  chain = run.then(
    () => undefined,
    () => undefined,
  );
  return run;
}

export async function createJob(input: ResolvedPayout): Promise<CreateJobResult> {
  const now = new Date().toISOString();
  const job: PayoutJob = {
    id: crypto.randomUUID(),
    createdAt: now,
    updatedAt: now,
    status: "queued",
    totalAmount: input.amount,
    currency: "VND",
    batchExternalId: input.externalId,
    batchDescription: input.batchDescription,
    payeeName: `${input.firstName} ${input.lastName}`,
    accountName: input.accountName,
    accountNumber: input.accountNumber,
    swiftCode: input.swiftCode,
    email: input.email,
    legs: input.legs.map((amount, index) => ({
      amount,
      externalId: legExternalId(input.externalId, index),
    })),
    dryRun: isDryRun(),
  };

  return exclusive(async () => {
    const jobs = await reconcile(await readJobs());
    releaseSlot(jobs);

    const clash = jobs.find(
      (existing) => existing.batchExternalId === input.externalId && blocksReuse(existing),
    );
    if (clash) {
      await writeJobs(jobs);
      return {
        ok: false,
        job: clash,
        error: clash.ambiguous
          ? `Batch ${input.externalId} may already have reached HelloClever. Check the merchant portal, then use a new batch id.`
          : `Batch ${input.externalId} was already sent. Use a new batch id.`,
      };
    }

    const busy = jobs.find((existing) => existing.status === "queued" || existing.status === "sending");
    if (slot || busy) {
      await writeJobs(jobs);
      return {
        ok: false,
        job: busy,
        error: "A payout is already being sent. Wait until HelloClever answers.",
      };
    }

    jobs.unshift(job);
    slot = job.id;
    await writeJobs(jobs.slice(0, 200));
    return { ok: true, job };
  });
}

export async function deliverJob(
  jobId: string,
  payload: CleverPayoutRequest,
  dryRun: boolean,
): Promise<PayoutJob> {
  inflight.add(jobId);
  try {
    await runSend(jobId, payload, dryRun);
  } finally {
    inflight.delete(jobId);
    if (slot === jobId) slot = null;
  }

  const stored = await getJob(jobId);
  if (!stored) {
    throw new Error("The payout record disappeared.");
  }
  return stored;
}

export async function listJobs(): Promise<PayoutJob[]> {
  return exclusive(async () => {
    const jobs = await reconcile(await readJobs());
    await writeJobs(jobs);
    return jobs;
  });
}

export async function getJob(id: string): Promise<PayoutJob | null> {
  const jobs = await listJobs();
  return jobs.find((job) => job.id === id) ?? null;
}

async function runSend(
  jobId: string,
  payload: CleverPayoutRequest,
  dryRun: boolean,
): Promise<void> {
  try {
    await patch(jobId, { status: "sending", error: undefined });
    console.log(
      `[payout] ${jobId} sending legs=${payload.payout_transaction_details.length}`,
    );

    if (dryRun) {
      await patch(jobId, {
        status: "completed",
        providerStatus: "dry_run",
        error: undefined,
        apiStatus: null,
        apiBody: { message: "Dry run. HelloClever was not called." },
      });
      console.log(`[payout] ${jobId} dry_run`);
      return;
    }

    const result = await sendPayout(payload);
    if (result.ok) {
      await patch(jobId, {
        status: "completed",
        providerStatus: result.status,
        providerUuid: result.uuid || undefined,
        error: undefined,
        ambiguous: false,
        apiStatus: result.httpStatus,
        apiBody: result.body,
      });
      console.log(`[payout] ${jobId} completed`);
      return;
    }

    const ambiguous = result.httpStatus === null || result.httpStatus >= 500;
    await patch(jobId, {
      status: "failed",
      ambiguous,
      error: ambiguous
        ? `${result.error ?? "HelloClever did not answer."} Check the merchant portal before sending this batch id again.`
        : result.error,
      apiStatus: result.httpStatus,
      apiBody: result.body,
    });
    console.log(`[payout] ${jobId} failed status=${result.httpStatus ?? "none"}`);
  } catch {
    await patch(jobId, {
      status: "failed",
      ambiguous: true,
      error:
        "The batch stopped unexpectedly. Check the merchant portal before sending this batch id again.",
    });
  }
}

async function patch(id: string, changes: Partial<PayoutJob>): Promise<void> {
  await exclusive(async () => {
    const jobs = await readJobs();
    const next = jobs.map((job) =>
      job.id === id
        ? { ...job, ...changes, updatedAt: new Date().toISOString() }
        : job,
    );
    await writeJobs(next);
  });
}

async function reconcile(jobs: PayoutJob[]): Promise<PayoutJob[]> {
  const now = Date.now();
  return jobs.map((job) => {
    if (job.status !== "queued" && job.status !== "sending") return job;
    if (inflight.has(job.id)) return job;
    if (now - Date.parse(job.updatedAt) < STALE_MS) return job;
    return {
      ...job,
      status: "failed",
      ambiguous: true,
      updatedAt: new Date().toISOString(),
      error:
        "The desk restarted before HelloClever answered. Check the merchant portal before sending this batch id again.",
    };
  });
}

function blocksReuse(job: PayoutJob): boolean {
  if (job.dryRun) return false;
  if (job.status === "completed" || job.status === "queued" || job.status === "sending") return true;
  return Boolean(job.ambiguous);
}

function releaseSlot(jobs: PayoutJob[]): void {
  if (!slot) return;
  const holder = jobs.find((job) => job.id === slot);
  if (!holder || (holder.status !== "queued" && holder.status !== "sending")) {
    slot = null;
  }
}

async function readJobs(): Promise<PayoutJob[]> {
  try {
    const raw = await fs.readFile(filePath, "utf8");
    const parsed = JSON.parse(raw) as unknown;
    return Array.isArray(parsed) ? (parsed as PayoutJob[]) : [];
  } catch (error) {
    if ((error as NodeJS.ErrnoException).code === "ENOENT") return [];
    throw error;
  }
}

async function writeJobs(jobs: PayoutJob[]): Promise<void> {
  try {
    await writeJobFile(filePath, jobs);
  } catch (error) {
    const code = (error as NodeJS.ErrnoException).code;
    if (code !== "EROFS" && code !== "EPERM" && code !== "EACCES") throw error;
    filePath = path.join("/tmp", "vnd-payout-jobs.json");
    await writeJobFile(filePath, jobs);
  }
}

async function writeJobFile(target: string, jobs: PayoutJob[]): Promise<void> {
  await fs.mkdir(path.dirname(target), { recursive: true });
  const temporary = `${target}.tmp`;
  await fs.writeFile(temporary, JSON.stringify(jobs, null, 2));
  await fs.rename(temporary, target);
}
