import { Suspense } from "react"

import { DashboardOverview } from "@/features/overview/components/dashboard-overview"

import { requireDashboardUser } from "./session"

export default function DashboardPage() {
  return (
    <Suspense>
      <ProtectedOverview />
    </Suspense>
  )
}

async function ProtectedOverview() {
  await requireDashboardUser()
  return <DashboardOverview />
}
