import { NextResponse } from "next/server";
import QRCode from "qrcode";
import { backupCodes, otpauthUrl } from "@/lib/totp";
import { totpSecret } from "@/lib/totp-state";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

export async function GET() {
  const secret = totpSecret();
  if (!secret) {
    return NextResponse.json({ configured: false });
  }

  const url = otpauthUrl(secret);
  const qrSvg = await QRCode.toString(url, {
    type: "svg",
    margin: 1,
    width: 196,
    color: { dark: "#10213e", light: "#ffffff" },
  });

  return NextResponse.json({
    configured: true,
    secret,
    backupCodes: backupCodes(secret),
    qrSvg,
  });
}
