import type { Metadata } from "next";
import { SetupView } from "@/components/setup-view";

export const metadata: Metadata = {
  title: "Authenticator",
};

export default function SetupPage() {
  return (
    <div className="site-wrap login">
      <h1 className="desk-title">Authenticator</h1>
      <p className="desk-lede">Scan once. Every payout then asks for the 6-digit code.</p>
      <SetupView />
    </div>
  );
}
