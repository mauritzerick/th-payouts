import { NextResponse } from "next/server";
import { credentialsConfigured, isDryRun, resolveWebhook } from "@/lib/clever";
import { clientAddress, publicPayoutError, rejectsCrossSite } from "@/lib/guard";
import { suggestBatchExternalId } from "@/lib/ids";
import { createJob, deliverJob, listJobs } from "@/lib/jobs";
import { buildPayload } from "@/lib/payload";
import { authenticatorFailureMessage, consumeAuthenticatorCode, totpLimit } from "@/lib/totp-state";
import { validatePayout } from "@/lib/validate";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";
export const maxDuration = 60;

export async function GET() {
  const jobs = await listJobs();
  return NextResponse.json({ jobs });
}

export async function POST(request: Request) {
  if (rejectsCrossSite(request)) {
    return NextResponse.json({ error: "The payout was refused." }, { status: 403 });
  }

  let body: unknown;
  try {
    body = await request.json();
  } catch {
    return NextResponse.json({ error: "Invalid JSON." }, { status: 400 });
  }

  if (!body || typeof body !== "object") {
    return NextResponse.json({ error: "Request body is missing." }, { status: 400 });
  }

  const incoming = body as {
    webhookUrl?: unknown;
    webhookAuth?: unknown;
    externalId?: unknown;
    totp?: unknown;
  };
  const address = clientAddress(request);
  if (totpLimit.blocked(address)) {
    return NextResponse.json({ error: "Too many wrong codes. Wait a few minutes." }, { status: 429 });
  }
  const webhook = resolveWebhook({
    webhookUrl: typeof incoming.webhookUrl === "string" ? incoming.webhookUrl : "",
    webhookAuth: typeof incoming.webhookAuth === "string" ? incoming.webhookAuth : "",
  });
  const externalId =
    typeof incoming.externalId === "string" && incoming.externalId.trim()
      ? incoming.externalId
      : suggestBatchExternalId();

  const parsed = validatePayout(
    {
      ...incoming,
      webhookUrl: webhook.webhookUrl,
      webhookAuth: webhook.webhookAuth,
      externalId,
    },
    { webhookUrlConfigured: false, webhookAuthConfigured: false },
  );

  if (!parsed.ok) {
    return NextResponse.json(
      { error: "Check the highlighted fields.", fields: parsed.errors },
      { status: 400 },
    );
  }

  if (!credentialsConfigured() && !isDryRun()) {
    return NextResponse.json(
      {
        error:
          "Preview is ready. Sending starts once CLEVER_APP_ID and CLEVER_SECRET_KEY are set.",
        code: "missing_credentials",
      },
      { status: 409 },
    );
  }

  const totp = typeof incoming.totp === "string" ? incoming.totp : "";
  const authenticator = await consumeAuthenticatorCode(totp);
  if (authenticator !== "ok") {
    if (authenticator !== "missing") totpLimit.fail(address);
    return NextResponse.json({ error: authenticatorFailureMessage(authenticator) }, { status: 401 });
  }
  totpLimit.clear(address);

  try {
    const payload = buildPayload(parsed.value);
    const created = await createJob(parsed.value);
    if (!created.ok) {
      return NextResponse.json({ error: created.error, job: created.job }, { status: 409 });
    }

    const job = await deliverJob(created.job.id, payload, isDryRun());
    return NextResponse.json({ job });
  } catch (error) {
    return NextResponse.json({ error: publicPayoutError(error) }, { status: 500 });
  }
}
