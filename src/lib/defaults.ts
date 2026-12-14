import type { Payee } from "@/lib/types";

export const DEFAULT_WEBHOOK_URL = "https://helloclever.co";
export const DEFAULT_WEBHOOK_AUTH = "helloclever";

export const defaultPayee: Payee = {
  firstName: "Thinking",
  lastName: "Horizon",
  email: "settlements@helloclever.co",
  accountNumber: "MB83835309000001543",
  accountName: "THINKING HORIZON INC",
  swiftCode: "MSCBVNVX",
  branchCode: "",
  transferDescription: "Payout to TH",
  type: "PAYMENT",
  batchDescription: "Thinking Horizon settlement",
  webhookUrl: DEFAULT_WEBHOOK_URL,
  customNote: "Priority payee",
};

export const PAYEE_STORAGE_KEY = "vnd-bulk-payout:payee";
export const WEBHOOK_AUTH_STORAGE_KEY = "vnd-bulk-payout:webhook-auth";
