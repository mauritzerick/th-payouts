export const PAYOUT_TYPES = ["PAYMENT", "WITHDRAW", "SALARY"] as const;

export type PayoutType = (typeof PAYOUT_TYPES)[number];

export type Payee = {
  firstName: string;
  lastName: string;
  email: string;
  accountNumber: string;
  accountName: string;
  swiftCode: string;
  branchCode: string;
  transferDescription: string;
  type: PayoutType;
  batchDescription: string;
  webhookUrl: string;
  customNote: string;
};

export type PayoutMethodParams = {
  account_number: string;
  account_name: string;
  swift_code: string;
  description: string;
  type: PayoutType;
  branch_code?: string;
};

export type PayoutTransaction = {
  first_name: string;
  last_name: string;
  email: string;
  amount: number;
  payout_method_params: PayoutMethodParams;
  external_id: string;
  metadata?: { custom_note: string };
};

export type CleverPayoutRequest = {
  payout_transaction_details: PayoutTransaction[];
  currency: "VND";
  payout_method_name: "vn_bank_vnd";
  description: string;
  webhook_notification: {
    endpoint_url: string;
    authorization_header: string;
  };
  external_id: string;
};

export type JobStatus = "queued" | "sending" | "completed" | "failed";

export type PayoutLeg = {
  amount: number;
  externalId: string;
};

export type PayoutJob = {
  id: string;
  createdAt: string;
  updatedAt: string;
  status: JobStatus;
  totalAmount: number;
  currency: "VND";
  batchExternalId: string;
  batchDescription: string;
  payeeName: string;
  accountName: string;
  accountNumber: string;
  swiftCode: string;
  email: string;
  legs: PayoutLeg[];
  providerUuid?: string;
  providerStatus?: string;
  error?: string;
  apiStatus?: number | null;
  apiBody?: unknown;
  ambiguous?: boolean;
  dryRun: boolean;
};

export type DeskStatus = {
  configured: boolean;
  dryRun: boolean;
  webhookUrlConfigured: boolean;
  webhookAuthConfigured: boolean;
  apiHost: string;
};

export type ResolvedPayout = Payee & {
  amount: number;
  externalId: string;
  webhookAuth: string;
  legs: number[];
};
