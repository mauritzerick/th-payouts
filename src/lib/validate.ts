import { splitVndAmount } from "@/lib/split";
import { PAYOUT_TYPES, type Payee, type PayoutType, type ResolvedPayout } from "@/lib/types";

export type FieldErrors = Partial<Record<string, string>>;

const NAME = /^[\p{L}\p{N}]+(?: [\p{L}\p{N}]+)*$/u;
const EMAIL = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;
const ACCOUNT = /^[A-Za-z0-9]{6,34}$/;
const SWIFT = /^[A-Za-z0-9]{8}(?:[A-Za-z0-9]{3})?$/;
const BRANCH = /^[A-Za-z0-9]{1,20}$/;
const EXTERNAL_ID = /^[A-Za-z0-9][A-Za-z0-9_-]{0,46}$/;

function cleanSpaces(value: string): string {
  return value.trim().replace(/\s+/g, " ");
}

export function normalizePayee(input: Payee): Payee {
  return {
    firstName: cleanSpaces(input.firstName),
    lastName: cleanSpaces(input.lastName),
    email: input.email.trim().toLowerCase(),
    accountNumber: input.accountNumber.replace(/\s/g, ""),
    accountName: cleanSpaces(input.accountName),
    swiftCode: input.swiftCode.trim().toUpperCase(),
    branchCode: input.branchCode.trim(),
    transferDescription: cleanSpaces(input.transferDescription),
    type: input.type,
    batchDescription: cleanSpaces(input.batchDescription),
    webhookUrl: input.webhookUrl.trim(),
    customNote: cleanSpaces(input.customNote),
  };
}

export function payeeErrors(payee: Payee): FieldErrors {
  const errors: FieldErrors = {};

  if (!NAME.test(payee.firstName)) {
    errors.firstName = "Use letters or numbers, with single spaces.";
  }
  if (!NAME.test(payee.lastName)) {
    errors.lastName = "Use letters or numbers, with single spaces.";
  }
  if (!EMAIL.test(payee.email)) {
    errors.email = "Enter a valid email.";
  }
  if (!ACCOUNT.test(payee.accountNumber)) {
    errors.accountNumber = "Use 6–34 letters or digits.";
  }
  if (payee.accountName.length < 2 || payee.accountName.length > 80) {
    errors.accountName = "Enter the account name.";
  }
  if (!SWIFT.test(payee.swiftCode)) {
    errors.swiftCode = "Use an 8 or 11 character SWIFT code.";
  }
  if (payee.branchCode && !BRANCH.test(payee.branchCode)) {
    errors.branchCode = "Branch code should be letters or digits.";
  }
  if (
    payee.transferDescription.length < 1 ||
    payee.transferDescription.length > 140
  ) {
    errors.transferDescription = "Add the transfer description.";
  }
  if (!PAYOUT_TYPES.includes(payee.type)) {
    errors.type = "Choose PAYMENT, WITHDRAW, or SALARY.";
  }
  if (payee.batchDescription.length < 5 || payee.batchDescription.length > 180) {
    errors.batchDescription = "Batch description needs at least 5 characters.";
  }
  if (payee.customNote.length > 200) {
    errors.customNote = "Keep the note under 200 characters.";
  }

  return errors;
}

export function externalIdError(externalId: string): string | null {
  if (!externalId) return null;
  if (!EXTERNAL_ID.test(externalId)) {
    return "Use letters, numbers, hyphens, up to 47 characters.";
  }
  return null;
}

export function webhookErrors(
  webhookUrl: string,
  webhookAuth: string,
  fallback: { webhookUrlConfigured: boolean; webhookAuthConfigured: boolean },
): FieldErrors {
  const errors: FieldErrors = {};
  const url = webhookUrl.trim();
  const auth = webhookAuth.trim();

  if (!url && !fallback.webhookUrlConfigured) {
    errors.webhookUrl = "Add an https webhook URL.";
  } else if (url && !isHttps(url)) {
    errors.webhookUrl = "Webhook URL needs to start with https://.";
  }

  if (!auth && !fallback.webhookAuthConfigured) {
    errors.webhookAuth = "Add the webhook authorization header.";
  }

  return errors;
}

function isHttps(value: string): boolean {
  try {
    return new URL(value).protocol === "https:";
  } catch {
    return false;
  }
}

export function resolveAmount(value: unknown): number | null {
  if (typeof value === "number" && Number.isSafeInteger(value)) return value;
  if (typeof value === "string" && /^\d+$/.test(value)) {
    const amount = Number(value);
    return Number.isSafeInteger(amount) ? amount : null;
  }
  return null;
}

export function amountError(amount: number | null): string | null {
  if (amount === null) return "Enter the payout amount in dong.";
  try {
    splitVndAmount(amount);
    return null;
  } catch (error) {
    return error instanceof Error ? error.message : "Amount cannot be split.";
  }
}

type Incoming = Partial<Payee> & {
  amount?: unknown;
  externalId?: unknown;
  webhookAuth?: unknown;
};

function readString(value: unknown): string {
  return typeof value === "string" ? value : "";
}

export function validatePayout(
  body: unknown,
  fallback: { webhookUrlConfigured: boolean; webhookAuthConfigured: boolean },
): { ok: true; value: ResolvedPayout } | { ok: false; errors: FieldErrors } {
  if (!body || typeof body !== "object") {
    return { ok: false, errors: { form: "Request body is missing." } };
  }

  const incoming = body as Incoming;
  const type = readString(incoming.type).toUpperCase();
  const payee = normalizePayee({
    firstName: readString(incoming.firstName),
    lastName: readString(incoming.lastName),
    email: readString(incoming.email),
    accountNumber: readString(incoming.accountNumber),
    accountName: readString(incoming.accountName),
    swiftCode: readString(incoming.swiftCode),
    branchCode: readString(incoming.branchCode),
    transferDescription: readString(incoming.transferDescription),
    type: (PAYOUT_TYPES.includes(type as PayoutType) ? type : "PAYMENT") as PayoutType,
    batchDescription: readString(incoming.batchDescription),
    webhookUrl: readString(incoming.webhookUrl),
    customNote: readString(incoming.customNote),
  });

  if (!PAYOUT_TYPES.includes(type as PayoutType)) {
    payee.type = "PAYMENT";
  }

  const externalId = readString(incoming.externalId).trim();
  const webhookAuth = readString(incoming.webhookAuth).trim();
  const amount = resolveAmount(incoming.amount);
  const errors: FieldErrors = {
    ...payeeErrors(payee),
    ...webhookErrors(payee.webhookUrl, webhookAuth, fallback),
  };

  if (!PAYOUT_TYPES.includes(type as PayoutType)) {
    errors.type = "Choose PAYMENT, WITHDRAW, or SALARY.";
  }

  const idError = externalIdError(externalId);
  if (idError) errors.externalId = idError;

  const amountMessage = amountError(amount);
  if (amountMessage) errors.amount = amountMessage;

  if (Object.keys(errors).length > 0 || amount === null) {
    return { ok: false, errors };
  }

  return {
    ok: true,
    value: {
      ...payee,
      amount,
      externalId,
      webhookAuth,
      legs: splitVndAmount(amount),
    },
  };
}
