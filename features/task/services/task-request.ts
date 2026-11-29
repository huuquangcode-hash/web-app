import "server-only"

import type { NextRequest } from "next/server"

import { dashboardSessionCookie, getFirebaseUserProfile } from "@/lib/firebase-session"

export function taskRequestUser(request: NextRequest) {
  return getFirebaseUserProfile(request.cookies.get(dashboardSessionCookie)?.value)
}

export function taskError(message: string, status: number) {
  return Response.json({ error: message }, { status, headers: { "Cache-Control": "no-store" } })
}
