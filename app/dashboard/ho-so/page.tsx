import { Suspense } from "react"

import { DashboardModulePage } from "@/features/shared/components/dashboard-module-page"
import { ProfileDetails } from "@/features/shared/components/profile-details"

import { requireDashboardUser } from "../session"

export default function ProfilePage() {
  return <Suspense><Profile /></Suspense>
}

async function Profile() {
  const user = await requireDashboardUser()
  return <DashboardModulePage title="Tài khoản của tôi"><ProfileDetails profile={user} /></DashboardModulePage>
}
