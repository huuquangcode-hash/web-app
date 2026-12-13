import { Suspense } from "react"

import { redirect } from "next/navigation"

import { OverviewCalendar } from "@/features/overview/components/overview-calendar"
import { areaKeys, freelanceOwnShareArea } from "@/features/system/data/areas"
import { canOpenArea } from "@/features/system/data/access"
import { dashboardHref } from "@/lib/dashboard-navigation"
import { DashboardModulePage } from "@/features/shared/components/dashboard-module-page"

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
  // "/dashboard" is Tổng quan → Lịch công việc; roles without it land on their first allowed item.
  if (!canOpenArea(access, "tong-quan", "lich-cong-viec")) {
    const first = areaKeys.find((key) => key !== "tong-quan/lich-cong-viec" && key !== freelanceOwnShareArea && canOpenArea(access, ...key.split("/") as [string, string]))
    if (first) redirect(dashboardHref(...first.split("/") as [string, string]))
    return (
      <DashboardModulePage title="Chưa có mục được cấp quyền">
        <p className="text-sm text-muted-foreground">Vai trò của bạn chưa được chọn nhóm hoặc mục nào. Hãy liên hệ quản trị viên.</p>
      </DashboardModulePage>
    )
  }
  return <OverviewCalendar access={access} />
}
