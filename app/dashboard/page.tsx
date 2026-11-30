import { Suspense } from "react"

import { DashboardOverview } from "@/features/overview/components/dashboard-overview"
import { DashboardModulePage } from "@/features/shared/components/dashboard-module-page"
import { dashboardLinks } from "@/features/system/services/access-store"

import { requireDashboardUser } from "./session"

export default function DashboardPage() {
  return (
    <Suspense>
      <ProtectedOverview />
    </Suspense>
  )
}

async function ProtectedOverview() {
  const { access } = await requireDashboardUser()
  if (access.state === "pending" || access.state === "revoked") {
    return (
      <DashboardModulePage title="Tài khoản đang chờ được cấp quyền">
        <p className="text-sm text-muted-foreground">Hãy liên hệ quản trị viên để được gán vai trò. Nếu quyền vừa thay đổi, hãy đăng nhập lại.</p>
      </DashboardModulePage>
    )
  }
  return <DashboardOverview links={dashboardLinks(access)} />
}
