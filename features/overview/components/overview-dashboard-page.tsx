import { canOpenFreelance } from "@/features/freelance/data/freelance-access"
import { getFreelanceWorkspace } from "@/features/freelance/services/freelance-service"
import { DashboardModulePage } from "@/features/shared/components/dashboard-module-page"
import { can, type Access } from "@/features/system/data/access"
import { superAdminEmail } from "@/features/system/services/access-store"
import { taskRecordFilter } from "@/features/task/data/task-access"
import { dashboardHref } from "@/lib/dashboard-navigation"

import { OverviewDashboard, type OverviewFreelance } from "./overview-dashboard"

async function loadFreelanceOverview(access: Access): Promise<OverviewFreelance | null> {
  try {
    const { today, projects } = await getFreelanceWorkspace(access)
    return {
      today,
      submissions: projects.flatMap((project) => project.submissions.filter(({ status }) => status === "planned")
        .map(({ id, name, due }) => ({ id: `${project.id}:${id}`, name, due, projectId: project.id, projectName: project.name })))
        .sort((a, b) => a.due.localeCompare(b.due) || a.name.localeCompare(b.name, "vi"))
        .slice(0, 6),
      activity: projects.map((project) => ({
        id: project.id, title: project.name, at: project.updatedAt || project.createdAt,
        description: project.updatedAt === project.createdAt ? "Tạo dự án thiết kế" : "Cập nhật dự án thiết kế",
        href: `${dashboardHref("freelance", "tien-do-thiet-ke")}?${new URLSearchParams({ duAn: project.id })}`,
      })),
    }
  } catch (error) {
    console.error("[Dashboard] Không tải được dữ liệu FREELANCE", error)
    return null
  }
}

export async function OverviewDashboardPage({ access, name, email }: { access: Access; name: string | null; email: string | null }) {
  const canReadFreelance = canOpenFreelance(access)
  const greetingName = access.superAdmin && email?.toLowerCase() === superAdminEmail ? "Hữu Quang" : name || email?.split("@")[0] || "bạn"
  const freelance = canReadFreelance ? await loadFreelanceOverview(access) : null

  return <DashboardModulePage section="Tổng quan" title={`Xin chào, ${greetingName}!`} unframed>
    <OverviewDashboard
      canReadTasks={taskRecordFilter(access, "read")?.length !== 0}
      canReadFreelance={canReadFreelance}
      canReadPersonal={can(access, "read", { scope: "personal" })}
      freelance={freelance}
    />
  </DashboardModulePage>
}
