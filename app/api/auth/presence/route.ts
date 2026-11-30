import type { NextRequest } from "next/server"

import { getAccess, updatePresence } from "@/features/system/services/access-store"
import { dashboardSessionCookie, getFirebaseUserProfile } from "@/lib/firebase-session"

export async function POST(request: NextRequest) {
  if (request.headers.get("x-presence-request") !== "1") return new Response(null, { status: 403 })
  const user = await getFirebaseUserProfile(request.cookies.get(dashboardSessionCookie)?.value)
  if (!user) return new Response(null, { status: 401 })
  const { state } = await getAccess(user)
  if (state === "locked" || state === "deleted") return new Response(null, { status: 403 })
  await updatePresence(user, true)
  return new Response(null, { status: 204, headers: { "Cache-Control": "no-store", "x-account-state": state } })
}
