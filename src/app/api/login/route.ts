import { NextResponse } from "next/server";
import { clientAddress, rejectsCrossSite } from "@/lib/guard";
import { loginLimit } from "@/lib/login-limit";
import { SESSION_COOKIE, passwordsMatch, sessionToken } from "@/lib/session";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

const MAX_AGE = 60 * 60 * 12;

export async function POST(request: Request) {
  if (rejectsCrossSite(request)) {
    return NextResponse.json({ error: "Sign-in was refused." }, { status: 403 });
  }

  const expected = process.env.DESK_PASSWORD ?? "";
  if (!expected) {
    return NextResponse.json({ error: "The desk password is not set." }, { status: 503 });
  }

  const address = clientAddress(request);
  if (loginLimit.blocked(address)) {
    return NextResponse.json({ error: "Too many attempts. Wait a few minutes." }, { status: 429 });
  }

  let password = "";
  try {
    const body = (await request.json()) as { password?: unknown };
    password = typeof body.password === "string" ? body.password : "";
  } catch {
    password = "";
  }

  if (password.length > 200 || !password || !(await passwordsMatch(password, expected))) {
    loginLimit.fail(address);
    return NextResponse.json({ error: "Wrong password." }, { status: 401 });
  }

  loginLimit.clear(address);

  const response = NextResponse.json({ ok: true });
  response.cookies.set(SESSION_COOKIE, await sessionToken(expected), {
    httpOnly: true,
    sameSite: "lax",
    secure: new URL(request.url).protocol === "https:",
    path: "/",
    maxAge: MAX_AGE,
  });
  return response;
}

export function DELETE() {
  const response = NextResponse.json({ ok: true });
  response.cookies.set(SESSION_COOKIE, "", {
    httpOnly: true,
    sameSite: "lax",
    path: "/",
    maxAge: 0,
  });
  return response;
}
