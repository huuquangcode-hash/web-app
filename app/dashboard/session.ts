import "server-only"

import { cookies } from "next/headers"
import { redirect } from "next/navigation"
import { connection } from "next/server"
import { cache } from "react"

import { dashboardSessionCookie, getFirebaseUserProfile } from "@/lib/firebase-session"
import { getAccess } from "@/features/system/services/access-store"

export const requireDashboardUser = cache(async () => {
  await connection()
  const token = (await cookies()).get(dashboardSessionCookie)?.value
  const user = await getFirebaseUserProfile(token)
  if (!user) redirect("/login")

  const access = await getAccess(user)
  if (access.state === "locked" || access.state === "deleted") redirect("/login")
  return { ...user, access }
})
