import { legExternalId } from "@/lib/ids";
import { assertLegs } from "@/lib/split";
import type { CleverPayoutRequest, ResolvedPayout } from "@/lib/types";

export function buildPayload(input: ResolvedPayout): CleverPayoutRequest {
  assertLegs(input.amount, input.legs);

  return {
    payout_transaction_details: input.legs.map((amount, index) => {
      const transaction: CleverPayoutRequest["payout_transaction_details"][number] =
        {
          first_name: input.firstName,
          last_name: input.lastName,
          email: input.email,
          amount,
          payout_method_params: {
            account_number: input.accountNumber,
            account_name: input.accountName,
            swift_code: input.swiftCode,
            description: input.transferDescription,
            type: input.type,
            ...(input.branchCode ? { branch_code: input.branchCode } : {}),
          },
          external_id: legExternalId(input.externalId, index),
        };

      if (input.customNote) {
        transaction.metadata = { custom_note: input.customNote };
      }

      return transaction;
    }),
    currency: "VND",
    payout_method_name: "vn_bank_vnd",
    description: input.batchDescription,
    webhook_notification: {
      endpoint_url: input.webhookUrl,
      authorization_header: input.webhookAuth,
    },
    external_id: input.externalId,
  };
}

export function maskPayload(payload: CleverPayoutRequest): CleverPayoutRequest {
  const header = payload.webhook_notification.authorization_header;
  return {
    ...payload,
    webhook_notification: {
      ...payload.webhook_notification,
      authorization_header: header ? "****" : "",
    },
  };
}
