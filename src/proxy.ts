import { NextResponse, type NextRequest } from "next/server";
import { SESSION_COOKIE, safeEqual, sessionToken } from "@/lib/session";

export async function proxy(request: NextRequest) {
  const { pathname } = request.nextUrl;
  if (pathname === "/login" || pathname === "/api/login") {
    return withApiCache(pathname, NextResponse.next());
  }

  const password = process.env.DESK_PASSWORD ?? "";
  const cookie = request.cookies.get(SESSION_COOKIE)?.value ?? "";
  const expected = password ? await sessionToken(password) : "";
  if (expected && safeEqual(cookie, expected)) {
    return withApiCache(pathname, NextResponse.next());
  }

  if (pathname.startsWith("/api/")) {
    return withApiCache(pathname, NextResponse.json({ error: "Sign in required." }, { status: 401 }));
  }

  const login = request.nextUrl.clone();
  login.pathname = "/login";
  login.search = "";
  if (pathname !== "/") login.searchParams.set("next", pathname);
  return NextResponse.redirect(login);
}

function withApiCache(pathname: string, response: NextResponse): NextResponse {
  if (pathname.startsWith("/api/")) {
    response.headers.set("Cache-Control", "no-store");
  }
  return response;
}

export const config = {
  matcher: ["/((?!_next/static|_next/image|favicon.ico).*)"],
};
