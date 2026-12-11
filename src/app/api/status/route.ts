import { NextResponse } from "next/server";
import { deskStatus } from "@/lib/clever";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

export function GET() {
  return NextResponse.json(deskStatus());
}
