export function suggestBatchExternalId(now = new Date()): string {
  const parts = new Intl.DateTimeFormat("en-GB", {
    timeZone: "Australia/Melbourne",
    day: "2-digit",
    month: "2-digit",
    year: "numeric",
    hour: "2-digit",
    minute: "2-digit",
    second: "2-digit",
    hourCycle: "h23",
  }).formatToParts(now);
  const read = (type: Intl.DateTimeFormatPartTypes) =>
    parts.find((part) => part.type === type)?.value ?? "";
  return `${read("day")}${read("month")}${read("year")}-${read("hour")}${read("minute")}${read("second")}`;
}

export function legExternalId(batchId: string, index: number): string {
  return `${batchId}-${String(index + 1).padStart(2, "0")}`;
}
