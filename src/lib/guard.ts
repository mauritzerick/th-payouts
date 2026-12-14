const NEXT_PATHS = new Set(["/", "/history", "/setup"]);

export function safeNextPath(value: string | null): string {
  if (value && NEXT_PATHS.has(value)) return value;
  return "/";
}

export function rejectsCrossSite(request: Request): boolean {
  const origin = request.headers.get("origin");
  if (!origin) return false;
  try {
    return new URL(origin).host !== new URL(request.url).host;
  } catch {
    return true;
  }
}

export function clientAddress(request: Request): string {
  const real = request.headers.get("x-real-ip")?.trim();
  if (real) return real.slice(0, 80);
  const forwarded = request.headers.get("x-forwarded-for");
  if (forwarded) {
    const parts = forwarded.split(",").map((part) => part.trim()).filter(Boolean);
    const last = parts.at(-1);
    if (last) return last.slice(0, 80);
  }
  return "unknown";
}

export function publicPayoutError(error: unknown): string {
  const message = error instanceof Error ? error.message : "";
  if (!message || /ENOENT|EACCES|EROFS|EPERM|\/var\/task|\/tmp\/|node:|stack/i.test(message)) {
    return "The payout could not be saved. Nothing was confirmed.";
  }
  return message.replace(/\s+/g, " ").slice(0, 200);
}
