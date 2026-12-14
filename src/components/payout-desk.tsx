"use client";

import { useEffect, useMemo, useRef, useState, type FormEvent, type ReactNode } from "react";
import { StatusDot } from "@/components/status-dot";
import {
  DEFAULT_WEBHOOK_AUTH,
  PAYEE_STORAGE_KEY,
  WEBHOOK_AUTH_STORAGE_KEY,
  defaultPayee,
} from "@/lib/defaults";
import { legExternalId, suggestBatchExternalId } from "@/lib/ids";
import { accountTail, formatAmountInput, formatNumber, formatVnd, parseAmountInput } from "@/lib/money";
import { buildPayload, maskPayload } from "@/lib/payload";
import { jobStatusLabel, jobTone } from "@/lib/presentation";
import { VND_MAX_PAYOUT, splitVndAmount } from "@/lib/split";
import {
  type DeskStatus,
  type Payee,
  type PayoutJob,
} from "@/lib/types";
import {
  amountError,
  externalIdError,
  normalizePayee,
  payeeErrors,
  webhookErrors,
  type FieldErrors,
} from "@/lib/validate";

function pickPayee(value: Partial<Payee>): Payee {
  return {
    firstName: value.firstName ?? defaultPayee.firstName,
    lastName: value.lastName ?? defaultPayee.lastName,
    email: value.email ?? defaultPayee.email,
    accountNumber: value.accountNumber ?? defaultPayee.accountNumber,
    accountName: value.accountName ?? defaultPayee.accountName,
    swiftCode: value.swiftCode ?? defaultPayee.swiftCode,
    branchCode: value.branchCode ?? "",
    transferDescription: value.transferDescription ?? defaultPayee.transferDescription,
    type: defaultPayee.type,
    batchDescription: value.batchDescription ?? defaultPayee.batchDescription,
    webhookUrl: value.webhookUrl?.trim() || defaultPayee.webhookUrl,
    customNote: value.customNote ?? defaultPayee.customNote,
  };
}

export function PayoutDesk() {
  const dialogRef = useRef<HTMLDialogElement>(null);
  const optionalRef = useRef<HTMLDetailsElement>(null);
  const sendingRef = useRef(false);
  const [payee, setPayee] = useState<Payee>(defaultPayee);
  const [webhookAuth, setWebhookAuth] = useState(DEFAULT_WEBHOOK_AUTH);
  const [amountDigits, setAmountDigits] = useState("");
  const [externalId, setExternalId] = useState("");
  const [status, setStatus] = useState<DeskStatus | null>(null);
  const [statusError, setStatusError] = useState("");
  const [storageReady, setStorageReady] = useState(false);
  const [attempted, setAttempted] = useState(false);
  const [serverFields, setServerFields] = useState<FieldErrors>({});
  const [submitting, setSubmitting] = useState(false);
  const [sendError, setSendError] = useState("");
  const [copied, setCopied] = useState(false);
  const [activeJob, setActiveJob] = useState<PayoutJob | null>(null);
  const [funds, setFunds] = useState<{ available: number; withdrawable: number } | null>(null);
  const [fundsError, setFundsError] = useState("");
  const [fundsNonce, setFundsNonce] = useState(0);
  const [totpCode, setTotpCode] = useState("");

  useEffect(() => {
    try {
      const raw = localStorage.getItem(PAYEE_STORAGE_KEY);
      if (raw) setPayee(pickPayee(JSON.parse(raw) as Partial<Payee>));
    } catch {
      setPayee(defaultPayee);
    }
    setWebhookAuth(sessionStorage.getItem(WEBHOOK_AUTH_STORAGE_KEY) || DEFAULT_WEBHOOK_AUTH);
    setExternalId(suggestBatchExternalId());
    setStorageReady(true);

    void fetch("/api/payouts")
      .then(async (response) => {
        if (!response.ok) return;
        const data = (await response.json()) as { jobs?: PayoutJob[] };
        const latest = data.jobs?.[0];
        if (latest) setActiveJob((current) => current ?? latest);
      })
      .catch(() => undefined);

    void fetch("/api/status")
      .then(async (response) => {
        if (!response.ok) throw new Error("status");
        setStatus((await response.json()) as DeskStatus);
      })
      .catch(() => setStatusError("Could not read the desk status."));
  }, []);

  useEffect(() => {
    let cancelled = false;
    void fetch("/api/balance")
      .then(async (response) => {
        const data = (await response.json()) as {
          available?: number;
          withdrawable?: number;
          error?: string;
        };
        if (cancelled) return;
        if (!response.ok || typeof data.withdrawable !== "number" || typeof data.available !== "number") {
          setFundsError(data.error ?? "Balance unavailable");
          return;
        }
        setFunds({ available: data.available, withdrawable: data.withdrawable });
        setFundsError("");
      })
      .catch(() => {
        if (!cancelled) setFundsError("Balance unavailable");
      });
    return () => {
      cancelled = true;
    };
  }, [fundsNonce]);

  useEffect(() => {
    const timer = window.setInterval(() => setFundsNonce((current) => current + 1), 20_000);
    return () => window.clearInterval(timer);
  }, []);

  useEffect(() => {
    if (!storageReady) return;
    localStorage.setItem(PAYEE_STORAGE_KEY, JSON.stringify(payee));
  }, [payee, storageReady]);

  useEffect(() => {
    if (!storageReady) return;
    if (webhookAuth) sessionStorage.setItem(WEBHOOK_AUTH_STORAGE_KEY, webhookAuth);
    else sessionStorage.removeItem(WEBHOOK_AUTH_STORAGE_KEY);
  }, [webhookAuth, storageReady]);

  useEffect(() => {
    if (!activeJob) return;
    if (activeJob.status !== "queued" && activeJob.status !== "sending") return;
    let cancelled = false;
    const timer = window.setTimeout(() => {
      void fetch(`/api/payouts/${activeJob.id}`)
        .then(async (response) => {
          const data = (await response.json()) as { job?: PayoutJob; error?: string };
          if (cancelled) return;
          if (response.ok && data.job) setActiveJob(data.job);
        })
        .catch(() => undefined);
    }, 1000);
    return () => {
      cancelled = true;
      window.clearTimeout(timer);
    };
  }, [activeJob]);

  const amount = parseAmountInput(amountDigits);
  const normalized = useMemo(() => normalizePayee(payee), [payee]);
  const webhookUrlConfigured = status?.webhookUrlConfigured ?? false;
  const webhookAuthConfigured = status?.webhookAuthConfigured ?? false;

  const errors = useMemo(() => {
    const next: FieldErrors = {
      ...payeeErrors(normalized),
      ...webhookErrors(normalized.webhookUrl, webhookAuth, {
        webhookUrlConfigured,
        webhookAuthConfigured,
      }),
    };
    const trimmedId = externalId.trim();
    if (!trimmedId) next.externalId = "Add a batch id.";
    else {
      const idError = externalIdError(trimmedId);
      if (idError) next.externalId = idError;
    }
    const amountMessage = amountError(amountDigits ? amount : null);
    if (amountMessage) next.amount = amountMessage;
    return next;
  }, [
    normalized,
    webhookAuth,
    webhookUrlConfigured,
    webhookAuthConfigured,
    externalId,
    amountDigits,
    amount,
  ]);

  const visibleErrors: FieldErrors = { ...serverFields };
  if (amountDigits && errors.amount) visibleErrors.amount = errors.amount;
  if (attempted) Object.assign(visibleErrors, errors, serverFields);
  const optionalError = Boolean(
    visibleErrors.transferDescription ||
      visibleErrors.batchDescription ||
      visibleErrors.externalId ||
      visibleErrors.customNote ||
      visibleErrors.webhookUrl ||
      visibleErrors.webhookAuth,
  );

  useEffect(() => {
    if (optionalError && optionalRef.current) optionalRef.current.open = true;
  }, [optionalError]);

  let legs: number[] | null = null;
  if (amount !== null && !errors.amount) {
    try {
      legs = splitVndAmount(amount);
    } catch {
      legs = null;
    }
  }

  const batchId = externalId.trim();
  const preview = useMemo(() => {
    if (!legs || !batchId || externalIdError(batchId)) return null;
    if (Object.keys(payeeErrors(normalized)).length > 0) return null;
    try {
      return maskPayload(
        buildPayload({
          ...normalized,
          amount: amount ?? 0,
          externalId: batchId,
          webhookAuth:
            webhookAuth.trim() || (status?.webhookAuthConfigured ? "configured" : ""),
          legs,
        }),
      );
    } catch {
      return null;
    }
  }, [legs, batchId, normalized, amount, webhookAuth, status?.webhookAuthConfigured]);

  const canSend = Boolean(status && (status.configured || status.dryRun));
  const bulk = (legs?.length ?? 0) > 1;
  const short =
    Boolean(funds) &&
    amount !== null &&
    !status?.dryRun &&
    amount > (funds?.withdrawable ?? 0);

  function updatePayee<K extends keyof Payee>(key: K, value: Payee[K]) {
    setPayee((current) => ({ ...current, [key]: value }));
  }

  function resetPayee() {
    setPayee(defaultPayee);
    setWebhookAuth(DEFAULT_WEBHOOK_AUTH);
    localStorage.setItem(PAYEE_STORAGE_KEY, JSON.stringify(defaultPayee));
    sessionStorage.setItem(WEBHOOK_AUTH_STORAGE_KEY, DEFAULT_WEBHOOK_AUTH);
  }

  function onSubmit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (!canSend || !storageReady || short || sendingRef.current) return;
    setAttempted(true);
    setServerFields({});
    if (Object.keys(errors).length > 0 || !legs) {
      const first = Object.keys(errors)[0];
      if (first) document.getElementById(first)?.focus();
      return;
    }
    setSendError("");
    if (!dialogRef.current?.open) dialogRef.current?.showModal();
  }

  async function confirmSend() {
    if (sendingRef.current || !legs || amount === null || short) return;
    sendingRef.current = true;
    setSubmitting(true);
    setSendError("");
    try {
      const response = await fetch("/api/payouts", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          ...normalized,
          amount,
          externalId: batchId,
          webhookAuth,
          totp: totpCode,
        }),
      });
      const raw = await response.text();
      let data: { job?: PayoutJob; error?: string; fields?: FieldErrors };
      try {
        data = JSON.parse(raw) as { job?: PayoutJob; error?: string; fields?: FieldErrors };
      } catch {
        setSendError(
          response.ok
            ? "The desk returned an unreadable response. Check History before sending this batch id again."
            : `The desk returned HTTP ${response.status}. Check History before sending this batch id again.`,
        );
        return;
      }
      if (!response.ok || !data.job) {
        if (data.fields) setServerFields(data.fields);
        setSendError(data.error ?? "The payout was not sent.");
        if (response.status === 401) setTotpCode("");
        return;
      }
      setTotpCode("");
      dialogRef.current?.close();
      setActiveJob(data.job);
      setFundsNonce((current) => current + 1);
      if (data.job.status === "completed") {
        setAmountDigits("");
        setExternalId(suggestBatchExternalId());
        setAttempted(false);
        setServerFields({});
      }
    } catch {
      setSendError("Could not reach the desk. Check History before sending this batch id again.");
    } finally {
      sendingRef.current = false;
      setSubmitting(false);
    }
  }

  async function copyPayload() {
    if (!preview) return;
    try {
      await navigator.clipboard.writeText(JSON.stringify(preview, null, 2));
      setCopied(true);
      window.setTimeout(() => setCopied(false), 1600);
    } catch {
      setCopied(false);
    }
  }

  const amountHint = visibleErrors.amount
    ? visibleErrors.amount
    : short && funds
      ? `Withdrawable balance is ${formatVnd(funds.withdrawable)}. Top up before this payout.`
      : !amountDigits
        ? "Over 150,000,000 VND is split into legs."
        : bulk
          ? `${legs?.length} legs in one batch.`
          : "One payout.";

  const buttonLabel = !status
    ? "Checking the desk"
    : status.dryRun
      ? "Send dry run"
      : !status.configured
        ? "Waiting for API key"
        : short
          ? "Balance too low"
          : bulk
            ? "Send bulk payout"
            : "Send payout";

  return (
    <div className="site-wrap desk">
      <form autoComplete="off" onSubmit={onSubmit}>
        <section className="desk-hero">
          <div>
            <h1 className="desk-title">Payout</h1>
            <p className="meta">
              <span className="pip" aria-hidden="true" />
              VND · vn_bank_vnd
            </p>
          </div>
          <div>
            <label className="meta amount-kicker" htmlFor="amount">
              Amount
            </label>
            <div className="amount-shell">
              <span className="amount-prefix">VND</span>
              <input
                id="amount"
                className="amount-input"
                inputMode="numeric"
                autoComplete="off"
                placeholder="299,000,000"
                aria-describedby="amount-hint"
                value={formatAmountInput(amountDigits)}
                onChange={(event) => {
                  const digits = event.target.value.replace(/[^\d]/g, "").slice(0, 15);
                  setAmountDigits(digits);
                }}
              />
            </div>
            <p id="amount-hint" className={visibleErrors.amount || short ? "field-error" : "amount-hint"}>
              {amountHint}
            </p>
          </div>
        </section>

        <section className="spec" aria-label="Batch summary">
          <div>
            <span className="meta">Total</span>
            <strong>{amount ? formatVnd(amount) : "—"}</strong>
          </div>
          <div>
            <span className="meta">Legs</span>
            <strong>{legs ? String(legs.length) : "—"}</strong>
          </div>
          <div>
            <span className="meta">Cap</span>
            <strong>{formatVnd(VND_MAX_PAYOUT)}</strong>
          </div>
          <div>
            <span className="meta">Batch</span>
            <strong>{batchId || "—"}</strong>
          </div>
        </section>

        <section className="work-grid">
          <div className="schedule-panel">
            <h2 className="section-title">Legs</h2>
            {legs && batchId ? (
              <ol className="legs" id="schedule">
                {legs.map((leg, index) => (
                  <li className="leg" key={legExternalId(batchId, index)}>
                    <span>{String(index + 1).padStart(2, "0")}</span>
                    <b>{formatNumber(leg)}</b>
                    <span className="span-id">{legExternalId(batchId, index)}</span>
                  </li>
                ))}
              </ol>
            ) : (
              <p className="empty-line">Enter an amount to see the legs.</p>
            )}
          </div>

          <aside className="action-card">
            <p className="meta" id="credential-status">
              <StatusDot
                tone={
                  status?.dryRun ? "idle" : status?.configured ? "done" : status ? "idle" : "live"
                }
              />
              {statusError
                ? "Status unavailable"
                : !status
                  ? "Reading the desk"
                  : status.dryRun
                    ? "Dry run · nothing is sent"
                    : status.configured
                      ? `Ready · ${status.apiHost}`
                      : "Waiting for the API key"}
            </p>
            <p className="destination">{normalized.accountName || "Account name"}</p>
            <p className="dest-meta">
              {normalized.swiftCode || "SWIFT"} · {accountTail(normalized.accountNumber) || "account"}
            </p>
            <p className={short ? "field-error" : "dest-meta"}>
              {funds
                ? `Withdrawable ${formatVnd(funds.withdrawable)}`
                : fundsError
                  ? fundsError.includes("<")
                    ? "Balance unavailable"
                    : fundsError
                  : "Reading balance"}
            </p>
            <button id="queue-payout" className="home-btn" type="submit" disabled={!canSend || !storageReady || short}>
              {buttonLabel}
            </button>
            {status && !status.configured && !status.dryRun ? (
              <p className="field-hint">
                Preview works now. Add CLEVER_APP_ID and CLEVER_SECRET_KEY to send.
              </p>
            ) : null}
            <button
              className="home-btn-ghost"
              type="button"
              disabled={!preview}
              onClick={() => void copyPayload()}
            >
              {copied ? "Copied" : "Copy payload"}
            </button>
            {activeJob ? <JobCard job={activeJob} /> : null}
          </aside>
        </section>

        <section className="payee">
          <div className="field-row">
            <h2 className="section-title">Payee</h2>
            <button className="text-button" type="button" onClick={resetPayee}>
              Reset
            </button>
          </div>
          <div className="form-grid">
            <Field label="First name" id="firstName" error={visibleErrors.firstName}>
              <input
                id="firstName"
                className="text-input"
                value={payee.firstName}
                onChange={(event) => updatePayee("firstName", event.target.value)}
              />
            </Field>
            <Field label="Last name" id="lastName" error={visibleErrors.lastName}>
              <input
                id="lastName"
                className="text-input"
                value={payee.lastName}
                onChange={(event) => updatePayee("lastName", event.target.value)}
              />
            </Field>
            <Field label="Email" id="email" error={visibleErrors.email} className="span-2">
              <input
                id="email"
                name="payee-email"
                className="text-input"
                inputMode="email"
                autoComplete="off"
                value={payee.email}
                onChange={(event) => updatePayee("email", event.target.value)}
              />
            </Field>
            <Field label="Account name" id="accountName" error={visibleErrors.accountName}>
              <input
                id="accountName"
                className="text-input"
                value={payee.accountName}
                onChange={(event) => updatePayee("accountName", event.target.value)}
              />
            </Field>
            <Field label="Account number" id="accountNumber" error={visibleErrors.accountNumber}>
              <input
                id="accountNumber"
                className="text-input"
                spellCheck={false}
                value={payee.accountNumber}
                onChange={(event) => updatePayee("accountNumber", event.target.value)}
              />
            </Field>
            <Field label="SWIFT" id="swiftCode" error={visibleErrors.swiftCode}>
              <input
                id="swiftCode"
                className="text-input"
                spellCheck={false}
                value={payee.swiftCode}
                onChange={(event) => updatePayee("swiftCode", event.target.value)}
              />
            </Field>
            <Field label="Branch code" id="branchCode" error={visibleErrors.branchCode} hint="Optional under 150 million.">
              <input
                id="branchCode"
                className="text-input"
                spellCheck={false}
                value={payee.branchCode}
                onChange={(event) => updatePayee("branchCode", event.target.value)}
              />
            </Field>
          </div>
          <details className="optional-block" ref={optionalRef}>
            <summary>Optional</summary>
            <div className="form-grid">
              <Field label="Transfer description" id="transferDescription" error={visibleErrors.transferDescription}>
                <input
                  id="transferDescription"
                  className="text-input"
                  value={payee.transferDescription}
                  onChange={(event) => updatePayee("transferDescription", event.target.value)}
                />
              </Field>
              <Field label="Batch description" id="batchDescription" error={visibleErrors.batchDescription} className="span-2">
                <input
                  id="batchDescription"
                  className="text-input"
                  value={payee.batchDescription}
                  onChange={(event) => updatePayee("batchDescription", event.target.value)}
                />
              </Field>
              <Field label="Batch external id" id="externalId" error={visibleErrors.externalId}>
                <input
                  id="externalId"
                  className="text-input"
                  spellCheck={false}
                  value={externalId}
                  onChange={(event) => setExternalId(event.target.value)}
                />
              </Field>
              <Field label="Custom note" id="customNote" error={visibleErrors.customNote}>
                <input
                  id="customNote"
                  className="text-input"
                  value={payee.customNote}
                  onChange={(event) => updatePayee("customNote", event.target.value)}
                />
              </Field>
              <Field
                label="Webhook URL"
                id="webhookUrl"
                error={visibleErrors.webhookUrl}
                hint="Filled in. Change it only if HelloClever gave you another URL."
              >
                <input
                  id="webhookUrl"
                  className="text-input"
                  inputMode="url"
                  placeholder="https://helloclever.co"
                  spellCheck={false}
                  value={payee.webhookUrl}
                  onChange={(event) => updatePayee("webhookUrl", event.target.value)}
                />
              </Field>
              <Field
                label="Webhook authorization"
                id="webhookAuth"
                error={visibleErrors.webhookAuth}
                hint="Filled in. Leave it unless HelloClever issued a different header."
              >
                <input
                  id="webhookAuth"
                  name="webhook-authorization"
                  className="text-input"
                  type="text"
                  autoComplete="off"
                  spellCheck={false}
                  value={webhookAuth}
                  onChange={(event) => setWebhookAuth(event.target.value)}
                />
              </Field>
            </div>
          </details>
        </section>

        <details className="payload-block">
          <summary>Payload preview</summary>
          {preview ? (
            <>
              <pre className="payload">{JSON.stringify(preview, null, 2)}</pre>
              <p className="field-hint">The authorization header is masked in this preview.</p>
            </>
          ) : (
            <p className="field-hint">Enter a valid amount and payee to preview the request.</p>
          )}
        </details>
      </form>

      <ApiResponse job={activeJob} />

      <dialog
        ref={dialogRef}
        className="confirm"
        aria-labelledby="confirm-title"
        onCancel={(event) => {
          if (submitting) event.preventDefault();
        }}
      >
        <p className="meta">Confirm batch</p>
        <h2 id="confirm-title">
          {amount ? formatVnd(amount) : "Send payout"}
        </h2>
        <p>
          {bulk
            ? `${legs?.length ?? 0} legs to ${normalized.accountName}. HelloClever receives one batch.`
            : `One payout to ${normalized.accountName}.`}
        </p>
        <p className="dest-meta">
          {normalized.accountNumber} · {normalized.swiftCode}
        </p>
        {legs && batchId ? (
          <ol className="legs leg-scroll">
            {legs.map((leg, index) => (
              <li className="leg" key={legExternalId(batchId, index)}>
                <span>{String(index + 1).padStart(2, "0")}</span>
                <b>{formatNumber(leg)}</b>
                <span>{legExternalId(batchId, index)}</span>
              </li>
            ))}
          </ol>
        ) : null}
        <label className="field" htmlFor="totp">
          <span className="meta">Authenticator code</span>
          <input
            id="totp"
            name="authenticator-code"
            className="text-input"
            inputMode="numeric"
            autoComplete="off"
            autoCorrect="off"
            spellCheck={false}
            value={totpCode}
            onChange={(event) => setTotpCode(event.target.value)}
          />
          <span className="field-hint">6 digits from Google Authenticator, or a backup code.</span>
        </label>
        <p className="field-hint">
          {status?.dryRun
            ? "Dry run is on. HelloClever is not called."
            : funds
              ? `Withdrawable ${formatVnd(funds.withdrawable)}. This cannot be recalled.`
              : "This cannot be recalled."}
        </p>
        {sendError ? <p className="field-error">{sendError}</p> : null}
        <div className="confirm-actions">
          <button className="home-btn-ghost" type="button" onClick={() => dialogRef.current?.close()} disabled={submitting}>
            Back
          </button>
          <button
            className="home-btn"
            type="button"
            onClick={() => void confirmSend()}
            disabled={submitting || short || !totpCode.trim()}
          >
            {submitting ? "Sending" : "Send payout"}
          </button>
        </div>
      </dialog>
    </div>
  );
}

function ApiResponse({ job }: { job: PayoutJob | null }) {
  const waiting = job?.status === "queued" || job?.status === "sending";
  const body = job?.apiBody !== undefined ? JSON.stringify(job.apiBody, null, 2) : null;

  return (
    <section className="response-block" aria-live="polite">
      <h2 className="section-title">API response</h2>
      {!job ? (
        <p className="empty-line">No response yet.</p>
      ) : waiting ? (
        <p className="empty-line">Waiting for HelloClever.</p>
      ) : (
        <>
          <p className="field-hint">
            {job.apiStatus ? `HTTP ${job.apiStatus}` : jobStatusLabel(job)}
            {job.batchExternalId ? ` · ${job.batchExternalId}` : ""}
          </p>
          <pre className="payload">{body ?? job.error ?? "No response body."}</pre>
        </>
      )}
    </section>
  );
}

function JobCard({ job }: { job: PayoutJob }) {
  const detail =
    job.status === "failed"
      ? job.error
      : job.dryRun && job.status === "completed"
        ? "Dry run finished. Nothing was sent."
        : job.status === "completed"
          ? `HelloClever accepted the batch${job.providerStatus ? ` · ${job.providerStatus}` : ""}${job.providerUuid ? ` · ${job.providerUuid}` : ""}. Funds move after processing.`
          : "HelloClever has the batch and has not answered yet.";

  return (
    <article className="job-card" aria-live="polite">
      <p className="meta">
        <StatusDot tone={jobTone(job)} />
        {jobStatusLabel(job)}
      </p>
      <p>
        {formatVnd(job.totalAmount)} · {job.legs.length} {job.legs.length === 1 ? "leg" : "legs"}
      </p>
      <p className="field-hint">{detail}</p>
      <a href="/history">Open history</a>
    </article>
  );
}

function Field({
  id,
  label,
  error,
  hint,
  className,
  children,
}: {
  id: string;
  label: string;
  error?: string;
  hint?: string;
  className?: string;
  children: ReactNode;
}) {
  return (
    <label className={className ? `field ${className}` : "field"} htmlFor={id}>
      <span className="meta">{label}</span>
      {children}
      {error ? <span className="field-error">{error}</span> : hint ? <span className="field-hint">{hint}</span> : null}
    </label>
  );
}
