import { NextResponse } from "next/server";
import { totpSecret } from "@/lib/totp-state";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

export async function GET() {
  return NextResponse.json({ configured: Boolean(totpSecret()) });
}
