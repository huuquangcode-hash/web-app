import { NextResponse, type NextRequest } from "next/server"

import { dashboardSessionCookie } from "@/lib/dashboard-session-cookie"

export function proxy(request: NextRequest) {
  const isLoginPage = request.nextUrl.pathname === "/login"
  const needsLogin = !isLoginPage && !request.cookies.get(dashboardSessionCookie)?.value
  const loopbackHost = request.headers.get("host")?.match(/^127\.0\.0\.1(?::(\d+))?$/)

  // Firebase authorizes localhost as the local OAuth callback origin.
  if (loopbackHost && (request.method === "GET" || request.method === "HEAD")) {
    const destination = request.nextUrl.clone()
    destination.hostname = "localhost"
    destination.port = loopbackHost[1] ?? ""
    if (needsLogin) destination.pathname = "/login"
    return NextResponse.redirect(destination)
  }

  if (needsLogin) {
    return NextResponse.redirect(new URL("/login", request.url))
  }

  return NextResponse.next()
}

export const config = {
  matcher: ["/login", "/dashboard/:path*"],
}
