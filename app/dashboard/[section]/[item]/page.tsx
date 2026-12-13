import { notFound, redirect } from "next/navigation"
import { Suspense, type ComponentType } from "react"

import { CompanyModule } from "@/features/company/components/company-module"
import { ExtensionModule } from "@/features/extension/components/extension-module"
import { FreelanceModule } from "@/features/freelance/components/freelance-module"
import { canOpenFreelance } from "@/features/freelance/data/freelance-access"
import { freelanceDetailHref, freelanceLegacyRoutes, isFreelanceDetailTab } from "@/features/freelance/data/navigation"
import { OverviewDashboardPage } from "@/features/overview/components/overview-dashboard-page"
import { PersonalModule } from "@/features/personal/components/personal-module"
import type { DashboardProfile } from "@/features/shared/components/profile-details"
import { SystemModule } from "@/features/system/components/system-module"
import { can, canOpenArea, hasSystemItem } from "@/features/system/data/access"
import { TaskModule } from "@/features/task/components/task-module"
import { taskRecordFilter } from "@/features/task/data/task-access"
import { dashboardHref, dashboardNavigation, type DashboardSectionId } from "@/lib/dashboard-navigation"

import { requireDashboardUser } from "../../session"

const modulePages: Record<Exclude<DashboardSectionId, "task" | "quan-tri" | "tien-ich" | "freelance" | "tong-quan" | "personal">, ComponentType<{
  itemId: string
  profile: DashboardProfile
  filters?: Record<string, string | string[] | undefined>
}>> = {
  company: CompanyModule,
}

export function generateStaticParams() {
  return dashboardNavigation.flatMap((section) =>
    section.items.map((item) => ({ section: section.id, item: item.id }))
  )
}

export default function DashboardSectionPage({
  params,
  searchParams,
}: PageProps<"/dashboard/[section]/[item]">) {
  return (
    <Suspense>
      <DashboardSection params={params} searchParams={searchParams} />
    </Suspense>
  )
}

async function DashboardSection({
  params,
  searchParams,
}: PageProps<"/dashboard/[section]/[item]">) {
  const profile = await requireDashboardUser()
  const { section: sectionId, item: itemId } = await params
  if (sectionId === "task" && itemId === "ke-hoach") redirect(dashboardHref("task", "dang-lam"))
  if (sectionId === "task" && itemId === "sap-toi") redirect(dashboardHref("task", "tat-ca"))
  if (sectionId === "personal" && itemId === "ho-so-ca-nhan") redirect("/dashboard/ho-so")
  if (sectionId === "quan-tri" && itemId === "thanh-vien-khong-gian") redirect(dashboardHref("quan-tri", "tai-khoan"))
  if (sectionId === "personal" && (itemId === "giay-to-tuy-than" || itemId === "bao-hiem")) {
    redirect(dashboardHref("personal", "tai-lieu-ca-nhan"))
  }
  const section = dashboardNavigation.find((entry) => entry.id === sectionId)
  if (section?.id === "tong-quan") {
    if (itemId === "lich-cong-viec") redirect("/dashboard")
    if (!canOpenArea(profile.access, "tong-quan", itemId)) notFound()
    if (itemId === "dashboard") {
      if (profile.access.state !== "active") redirect("/dashboard")
      return <OverviewDashboardPage access={profile.access} name={profile.name} email={profile.email} />
    }
    if (taskRecordFilter(profile.access, "read")?.length === 0) notFound()
    if (itemId === "cong-viec-cua-toi") redirect(dashboardHref("task", "tat-ca"))
    if (itemId === "thong-bao-nhac-viec") return <TaskModule itemId="nhac-viec" access={profile.access} section="Tổng quan" />
    notFound()
  }
  if (section?.id === "freelance") {
    if (!canOpenFreelance(profile.access)) notFound()
    const query = await searchParams
    const project = typeof query.duAn === "string" ? query.duAn : undefined
    const replacement = freelanceLegacyRoutes.get(itemId) ?? itemId
    // The four detail sections were merged into one "Nội dung chi tiết" item; old links open the matching tab.
    if (isFreelanceDetailTab(replacement)) redirect(freelanceDetailHref(replacement, project))
    if (replacement !== itemId) redirect(dashboardHref("freelance", replacement))
    if (!canOpenArea(profile.access, "freelance", itemId)) notFound()
    const tab = isFreelanceDetailTab(query.muc) ? query.muc : undefined
    return <FreelanceModule itemId={itemId} projectId={project} tab={tab} />
  }
  if (!section || !section.items.some(({ id }) => id === itemId)) notFound()
  // Roles limited by "Phạm vi áp dụng" only open their checked items.
  if (!canOpenArea(profile.access, section.id, itemId)) notFound()
  if (section.id === "quan-tri") {
    if (!hasSystemItem(profile.access, itemId)) notFound()
    return <SystemModule itemId={itemId} access={profile.access} />
  }
  if (section.id === "task") {
    if (taskRecordFilter(profile.access, "read")?.length === 0) notFound()
    return <TaskModule itemId={itemId} filters={await searchParams} access={profile.access} />
  }
  if (section.id === "tien-ich") {
    if (!can(profile.access, "read", { scope: "personal" })) notFound()
    return <ExtensionModule itemId={itemId} access={profile.access} filters={await searchParams} />
  }
  if (!can(profile.access, "read", { scope: section.id })) notFound()
  if (section.id === "personal") return <PersonalModule itemId={itemId} access={profile.access} />

  const ModulePage = modulePages[section.id]
  return <ModulePage itemId={itemId} profile={profile} />
}
