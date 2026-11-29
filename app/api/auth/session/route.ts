import { NextResponse } from "next/server"

import { dashboardSessionCookie, getFirebaseUserProfile } from "@/lib/firebase-session"

export async function POST(request: Request) {
  const authorization = request.headers.get("authorization")
  const idToken = authorization?.startsWith("Bearer ")
    ? authorization.slice("Bearer ".length)
    : undefined

  if (!idToken || !(await getFirebaseUserProfile(idToken))) {
    return new Response(null, { status: 401 })
  }

  const response = new NextResponse(null, { status: 204 })
  response.cookies.set(dashboardSessionCookie, idToken, {
    httpOnly: true,
    sameSite: "lax",
    secure: process.env.NODE_ENV === "production",
    path: "/",
    maxAge: 60 * 60,
  })
  return response
}

export function DELETE() {
  const response = new NextResponse(null, { status: 204 })
  response.cookies.delete(dashboardSessionCookie)
  return response
}
