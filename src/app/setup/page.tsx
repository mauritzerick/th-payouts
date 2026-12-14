import type { Metadata } from "next";
import { SetupView } from "@/components/setup-view";

export const metadata: Metadata = {
  title: "Authenticator",
};

export default function SetupPage() {
  return (
    <div className="site-wrap login">
      <h1 className="desk-title">Authenticator</h1>
      <p className="desk-lede">The code from Google Authenticator is required on every payout.</p>
      <SetupView />
    </div>
  );
}
