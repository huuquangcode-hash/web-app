import "server-only"

import { cookies } from "next/headers"
import { redirect } from "next/navigation"
import { cache } from "react"

import { dashboardSessionCookie, getFirebaseUserProfile } from "@/lib/firebase-session"

export const requireDashboardUser = cache(async () => {
  const token = (await cookies()).get(dashboardSessionCookie)?.value
  const user = await getFirebaseUserProfile(token)
  if (!user) redirect("/login")

  return user
})
