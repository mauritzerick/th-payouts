"use client";

import { useEffect, useState } from "react";

export function SetupView() {
  const [configured, setConfigured] = useState<boolean | null>(null);
  const [error, setError] = useState("");

  useEffect(() => {
    void fetch("/api/totp")
      .then(async (response) => {
        if (!response.ok) throw new Error("status");
        const body = (await response.json()) as { configured?: boolean };
        setConfigured(Boolean(body.configured));
      })
      .catch(() => setError("Could not read the authenticator setup."));
  }, []);

  if (error) return <p className="field-error">{error}</p>;
  if (configured === null) return <p className="empty-line">Reading the authenticator.</p>;
  if (!configured) {
    return (
      <p className="section-copy">
        Payouts stay blocked until <code>DESK_TOTP_SECRET</code> is set on the server.
      </p>
    );
  }

  return (
    <p className="section-copy">
      Authenticator is on. Enter the 6-digit code from Google Authenticator when you confirm a payout.
    </p>
  );
}
