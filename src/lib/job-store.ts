import path from "node:path";

export function initialJobPath(cwd = process.cwd()): string {
  const onVercel = cwd === "/var/task" || cwd.startsWith("/var/task/");
  if (onVercel) return path.join("/tmp", "vnd-payout-jobs.json");
  return path.join(cwd, "data", "jobs.json");
}

export function canUseScratchDisk(error: unknown): boolean {
  const code = (error as NodeJS.ErrnoException).code;
  return code === "ENOENT" || code === "EROFS" || code === "EPERM" || code === "EACCES";
}
