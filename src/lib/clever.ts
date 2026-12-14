import { DEFAULT_WEBHOOK_AUTH, DEFAULT_WEBHOOK_URL } from "@/lib/defaults";
import type { CleverPayoutRequest, DeskStatus } from "@/lib/types";

const DEFAULT_BASE = "https://api-merchant.helloclever.co";

export function isDryRun(): boolean {
  return process.env.CLEVER_DRY_RUN === "true";
}

export function credentialsConfigured(): boolean {
  return Boolean(process.env.CLEVER_APP_ID && process.env.CLEVER_SECRET_KEY);
}

export function deskStatus(): DeskStatus {
  return {
    configured: credentialsConfigured(),
    dryRun: isDryRun(),
    webhookUrlConfigured: true,
    webhookAuthConfigured: true,
    apiHost: apiHost(),
  };
}

export function resolveWebhook(input: { webhookUrl: string; webhookAuth: string }): {
  webhookUrl: string;
  webhookAuth: string;
} {
  return {
    webhookUrl: input.webhookUrl.trim() || process.env.CLEVER_WEBHOOK_URL?.trim() || DEFAULT_WEBHOOK_URL,
    webhookAuth: input.webhookAuth.trim() || process.env.CLEVER_WEBHOOK_AUTH?.trim() || DEFAULT_WEBHOOK_AUTH,
  };
}

function apiHost(): string {
  try {
    return new URL(baseUrl()).host;
  } catch {
    return "api-merchant.helloclever.co";
  }
}

function baseUrl(): string {
  return (process.env.CLEVER_BASE_URL || DEFAULT_BASE).replace(/\/$/, "");
}

export type MerchantBalance = {
  available: number;
  withdrawable: number;
};

export async function fetchBalance(): Promise<
  { ok: true; balance: MerchantBalance } | { ok: false; error: string }
> {
  const appId = process.env.CLEVER_APP_ID;
  const secret = process.env.CLEVER_SECRET_KEY;
  if (!appId || !secret) {
    return { ok: false, error: "API credentials are not configured." };
  }

  const controller = new AbortController();
  const timeout = setTimeout(() => controller.abort(), 15_000);

  try {
    const response = await fetch(`${baseUrl()}/api/v2/balances/detail?currency=VND`, {
      method: "GET",
      headers: {
        Accept: "application/json",
        "app-id": appId,
        "secret-key": secret,
      },
      signal: controller.signal,
    });
    const data = redactValue(parseBody(await response.text()));
    if (!response.ok) {
      const detail = sanitize(extractError(data, response.status));
      return {
        ok: false,
        error: detail.includes("page instead of JSON") ? "Balance unavailable." : detail,
      };
    }

    const record = unwrap(data);
    const available = asAmount(record.available_balance);
    const withdrawable = asAmount(record.withdrawable_balance);
    if (available === null || withdrawable === null) {
      return { ok: false, error: "Balance response was missing VND amounts." };
    }
    return { ok: true, balance: { available, withdrawable } };
  } catch (error) {
    const message =
      error instanceof Error && error.name === "AbortError"
        ? "The balance request timed out."
        : "Could not reach the payout API.";
    return { ok: false, error: message };
  } finally {
    clearTimeout(timeout);
  }
}

export type SendResult = {
  ok: boolean;
  httpStatus: number | null;
  body: unknown;
  uuid: string;
  status: string;
  error?: string;
};

export async function sendPayout(payload: CleverPayoutRequest): Promise<SendResult> {
  const appId = process.env.CLEVER_APP_ID;
  const secret = process.env.CLEVER_SECRET_KEY;
  if (!appId || !secret) {
    return {
      ok: false,
      httpStatus: null,
      body: { message: "API credentials are not configured." },
      uuid: "",
      status: "",
      error: "API credentials are not configured.",
    };
  }

  const controller = new AbortController();
  const timeout = setTimeout(() => controller.abort(), 60_000);

  try {
    const response = await fetch(`${baseUrl()}/api/v2/payouts`, {
      method: "POST",
      headers: {
        "Content-Type": "application/json",
        "app-id": appId,
        "secret-key": secret,
      },
      body: JSON.stringify(payload),
      signal: controller.signal,
    });

    const text = await response.text();
    const data = redactValue(parseBody(text));
    const record = unwrap(data);

    if (!response.ok) {
      const error = sanitize(extractError(data, response.status));
      return {
        ok: false,
        httpStatus: response.status,
        body: data,
        uuid: "",
        status: "",
        error,
      };
    }

    return {
      ok: true,
      httpStatus: response.status,
      body: data,
      uuid: asString(record.uuid) || asString(record.id),
      status: asString(record.status) || "created",
    };
  } catch (error) {
    const message =
      error instanceof Error && error.name === "AbortError"
        ? "The payout request timed out."
        : "Could not reach the payout API.";
    return {
      ok: false,
      httpStatus: null,
      body: { message },
      uuid: "",
      status: "",
      error: message,
    };
  } finally {
    clearTimeout(timeout);
  }
}

function parseBody(text: string): unknown {
  if (!text) return null;
  try {
    return JSON.parse(text) as unknown;
  } catch {
    if (text.trimStart().startsWith("<")) {
      return { message: "HelloClever returned a page instead of JSON." };
    }
    return { message: text.slice(0, 300) };
  }
}

function unwrap(data: unknown): Record<string, unknown> {
  if (!data || typeof data !== "object") return {};
  const record = data as Record<string, unknown>;
  if (record.record && typeof record.record === "object") {
    return record.record as Record<string, unknown>;
  }
  if (record.data && typeof record.data === "object" && !Array.isArray(record.data)) {
    return record.data as Record<string, unknown>;
  }
  return record;
}

function extractError(data: unknown, status: number): string {
  const record = unwrap(data);
  if (asString(record.message)) return asString(record.message);
  if (asString(record.error)) return asString(record.error);
  if (record.errors && typeof record.errors === "object") {
    const parts: string[] = [];
    for (const [key, value] of Object.entries(record.errors as Record<string, unknown>)) {
      if (Array.isArray(value)) parts.push(`${key}: ${value.map(String).join(", ")}`);
      else if (typeof value === "string") parts.push(`${key}: ${value}`);
    }
    if (parts.length > 0) return parts.join(" ");
  }
  return `Payout API returned ${status}.`;
}

function asString(value: unknown): string {
  return typeof value === "string" ? value.trim() : "";
}

function asAmount(value: unknown): number | null {
  if (typeof value === "number" && Number.isFinite(value)) return value;
  if (typeof value === "string" && value.trim() && Number.isFinite(Number(value))) {
    return Number(value);
  }
  return null;
}

function redactValue(value: unknown, depth = 0): unknown {
  if (depth > 6) return "[truncated]";
  if (typeof value === "string") return redactString(value);
  if (typeof value === "number" || typeof value === "boolean" || value === null) return value;
  if (Array.isArray(value)) {
    return value.slice(0, 40).map((item) => redactValue(item, depth + 1));
  }
  if (value && typeof value === "object") {
    const out: Record<string, unknown> = {};
    for (const [key, item] of Object.entries(value as Record<string, unknown>)) {
      out[key] = redactValue(item, depth + 1);
    }
    return out;
  }
  return value === undefined ? null : String(value);
}

function redactString(value: string): string {
  let out = value;
  const secret = process.env.CLEVER_SECRET_KEY;
  const appId = process.env.CLEVER_APP_ID;
  if (secret) out = out.split(secret).join("[redacted]");
  if (appId) out = out.split(appId).join("[redacted]");
  return out.length > 4000 ? `${out.slice(0, 4000)}…` : out;
}

function sanitize(message: string): string {
  return redactString(message).replace(/\s+/g, " ").trim().slice(0, 400);
}
