import type { Metadata } from "next";
import { Suspense } from "react";
import { LoginForm } from "@/components/login-form";

export const metadata: Metadata = {
  title: "Sign in",
};

export default function LoginPage() {
  return (
    <div className="site-wrap login">
      <h1 className="desk-title">Sign in</h1>
      <p className="desk-lede">The payout desk is locked.</p>
      <Suspense>
        <LoginForm />
      </Suspense>
    </div>
  );
}
