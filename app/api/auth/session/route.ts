import { NextResponse, type NextRequest } from "next/server"

import { getAccess, updatePresence } from "@/features/system/services/access-store"
import { dashboardSessionCookie, getFirebaseUserProfile, invalidateFirebaseUserCache } from "@/lib/firebase-session"

export async function POST(request: Request) {
  const authorization = request.headers.get("authorization")
  const idToken = authorization?.startsWith("Bearer ")
    ? authorization.slice("Bearer ".length)
    : undefined

  if (!idToken) return new Response(null, { status: 401 })
  const user = await getFirebaseUserProfile(idToken, { fresh: true })
  if (!user) {
    return new Response(null, { status: 401 })
  }
  const { state } = await getAccess(user)
  if (state === "locked" || state === "deleted") return new Response(null, { status: 403 })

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

export async function DELETE(request: NextRequest) {
  if (request.headers.get("x-session-request") !== "1") return new Response(null, { status: 403 })
  const user = await getFirebaseUserProfile(request.cookies.get(dashboardSessionCookie)?.value)
  if (user) {
    invalidateFirebaseUserCache(user.uid)
    await updatePresence(user, false).catch(console.error)
  }
  const response = new NextResponse(null, { status: 204 })
  response.cookies.delete(dashboardSessionCookie)
  return response
}
