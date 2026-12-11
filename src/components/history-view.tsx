"use client";

import { useEffect, useState } from "react";
import { StatusDot } from "@/components/status-dot";
import { formatNumber, formatVnd, formatWhen } from "@/lib/money";
import { jobStatusLabel, jobTone } from "@/lib/presentation";
import type { PayoutJob } from "@/lib/types";

export function HistoryView() {
  const [jobs, setJobs] = useState<PayoutJob[] | null>(null);
  const [error, setError] = useState("");

  useEffect(() => {
    let cancelled = false;
    let timer = 0;

    async function load() {
      try {
        const response = await fetch("/api/payouts");
        const data = (await response.json()) as { jobs?: PayoutJob[]; error?: string };
        if (cancelled) return;
        if (!response.ok || !data.jobs) {
          setError(data.error ?? "Could not read history.");
          return;
        }
        setJobs(data.jobs);
        setError("");
        const live = data.jobs.some((job) => job.status === "queued" || job.status === "sending");
        if (live) timer = window.setTimeout(() => void load(), 1500);
      } catch {
        if (!cancelled) setError("Could not read history.");
      }
    }

    void load();
    return () => {
      cancelled = true;
      window.clearTimeout(timer);
    };
  }, []);

  return (
    <div className="site-wrap history">
      <h1 className="desk-title">History</h1>

      {error ? <p className="field-error">{error}</p> : null}

      {jobs === null ? (
        <p className="empty-line">Loading…</p>
      ) : jobs.length === 0 ? (
        <p className="empty-line">No payouts yet.</p>
      ) : (
        <ul className="history-list">
          {jobs.map((job) => (
            <li className="history-item" key={job.id}>
              <details>
                <summary>
                  <div>
                    <p className="meta">
                      <StatusDot tone={jobTone(job)} />
                      {jobStatusLabel(job)} · {formatWhen(job.createdAt)}
                    </p>
                    <h2>{formatVnd(job.totalAmount)}</h2>
                    <p className="history-sub">
                      {job.legs.length} {job.legs.length === 1 ? "leg" : "legs"} · {job.accountName} ·{" "}
                      {job.batchExternalId}
                    </p>
                  </div>
                </summary>
                <div className="leg-scroll">
                  <ol className="legs">
                    {job.legs.map((leg) => (
                      <li className="leg" key={leg.externalId}>
                        <span>₫</span>
                        <b>{formatNumber(leg.amount)}</b>
                        <span>{leg.externalId}</span>
                      </li>
                    ))}
                  </ol>
                </div>
                <p className="history-sub">
                  {job.payeeName} · {job.email}
                  <br />
                  {job.accountNumber} · {job.swiftCode}
                </p>
                {job.providerUuid ? (
                  <p className="history-sub">HelloClever · {job.providerStatus} · {job.providerUuid}</p>
                ) : null}
                {job.dryRun && job.status === "completed" ? (
                  <p className="field-hint">Dry run finished. Nothing was sent.</p>
                ) : null}
                {job.status === "completed" && !job.dryRun ? (
                  <p className="field-hint">Created. HelloClever still has to process it.</p>
                ) : null}
                {job.error ? <p className="field-error">{job.error}</p> : null}
                {job.apiBody !== undefined ? (
                  <>
                    <p className="meta">{job.apiStatus ? `HTTP ${job.apiStatus}` : "Response"}</p>
                    <pre className="payload">{JSON.stringify(job.apiBody, null, 2)}</pre>
                  </>
                ) : null}
              </details>
            </li>
          ))}
        </ul>
      )}
    </div>
  );
}
