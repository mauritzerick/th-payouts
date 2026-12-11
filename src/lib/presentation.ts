import type { PayoutJob } from "@/lib/types";

export type Tone = "live" | "done" | "bad" | "idle";

export function jobTone(job: PayoutJob): Tone {
  if (job.status === "failed") return "bad";
  if (job.status === "queued" || job.status === "sending") return "live";
  if (job.status === "completed") return "done";
  return "idle";
}

export function jobStatusLabel(job: PayoutJob): string {
  if (job.dryRun && job.status === "completed") return "Dry run";
  if (job.status === "completed") return "Sent";
  if (job.status === "failed") return "Failed";
  if (job.status === "sending") return "Sending";
  return "Queued";
}
