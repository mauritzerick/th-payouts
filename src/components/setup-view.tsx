"use client";

import { useEffect, useState } from "react";

type Setup = {
  configured: boolean;
  secret?: string;
  backupCodes?: string[];
  qrSvg?: string;
};

export function SetupView() {
  const [setup, setSetup] = useState<Setup | null>(null);
  const [error, setError] = useState("");

  useEffect(() => {
    void fetch("/api/totp")
      .then(async (response) => {
        if (!response.ok) throw new Error("status");
        setSetup((await response.json()) as Setup);
      })
      .catch(() => setError("Could not read the authenticator setup."));
  }, []);

  if (error) return <p className="field-error">{error}</p>;
  if (!setup) return <p className="empty-line">Reading the authenticator.</p>;
  if (!setup.configured) {
    return (
      <p className="section-copy">
        Payouts stay blocked until <code>DESK_TOTP_SECRET</code> is set on the server. Add it in
        Vercel, redeploy, then reload this page and scan the code.
      </p>
    );
  }

  return (
    <div className="setup-panel">
      {setup.qrSvg ? (
        <img
          className="qr"
          alt="Google Authenticator QR code"
          src={`data:image/svg+xml;charset=utf-8,${encodeURIComponent(setup.qrSvg)}`}
        />
      ) : null}
      <p className="field-hint">
        In Google Authenticator, choose Add, then scan. The entry is named VND payouts.
      </p>
      <p className="meta">Secret for Vercel</p>
      <p className="secret">{setup.secret}</p>
      <p className="meta">Backup codes</p>
      <ul className="backup-codes">
        {setup.backupCodes?.map((code) => (
          <li key={code}>{code}</li>
        ))}
      </ul>
      <p className="field-hint">Each backup code works once if the phone is unavailable.</p>
    </div>
  );
}
