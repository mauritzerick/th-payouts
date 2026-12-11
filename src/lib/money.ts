const whole = new Intl.NumberFormat("en-AU", { maximumFractionDigits: 0 });

export function formatNumber(amount: number): string {
  return whole.format(amount);
}

export function formatVnd(amount: number): string {
  return `VND ${whole.format(amount)}`;
}

export function parseAmountInput(raw: string): number | null {
  const digits = raw.replace(/[^\d]/g, "");
  if (!digits) return null;
  const value = Number(digits);
  if (!Number.isSafeInteger(value)) return null;
  return value;
}

export function formatAmountInput(digits: string): string {
  if (!digits) return "";
  const value = Number(digits);
  if (!Number.isSafeInteger(value)) return digits;
  return whole.format(value);
}

export function accountTail(accountNumber: string): string {
  const clean = accountNumber.replace(/\s/g, "");
  if (clean.length <= 4) return clean;
  return `···${clean.slice(-4)}`;
}

export function formatWhen(iso: string): string {
  const date = new Date(iso);
  if (Number.isNaN(date.getTime())) return iso;
  return new Intl.DateTimeFormat("en-AU", {
    timeZone: "Australia/Melbourne",
    day: "2-digit",
    month: "short",
    year: "numeric",
    hour: "2-digit",
    minute: "2-digit",
    hourCycle: "h23",
  }).format(date);
}
