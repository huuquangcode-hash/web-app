import { notFound, redirect } from "next/navigation"
import { Suspense, type ComponentType } from "react"

import { CompanyModule } from "@/features/company/components/company-module"
import { ExtensionModule } from "@/features/extension/components/extension-module"
import { FreelanceModule } from "@/features/freelance/components/freelance-module"
import { canOpenFreelance } from "@/features/freelance/data/freelance-access"
import { freelanceLegacyRoutes } from "@/features/freelance/data/navigation"
import { PersonalModule } from "@/features/personal/components/personal-module"
import type { DashboardProfile } from "@/features/shared/components/profile-details"
import { SystemModule } from "@/features/system/components/system-module"
import { can, hasSystemItem } from "@/features/system/data/access"
import { TaskModule } from "@/features/task/components/task-module"
import { taskRecordFilter } from "@/features/task/data/task-access"
import { dashboardHref, dashboardNavigation, type DashboardSectionId } from "@/lib/dashboard-navigation"

import { requireDashboardUser } from "../../session"

const modulePages: Record<Exclude<DashboardSectionId, "task" | "quan-tri" | "tien-ich" | "freelance" | "tong-quan">, ComponentType<{
  itemId: string
  profile: DashboardProfile
  filters?: Record<string, string | string[] | undefined>
}>> = {
  personal: PersonalModule,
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
  if (sectionId === "personal" && itemId === "task") {
    redirect(dashboardHref("task", "sap-toi"))
  }
  const section = dashboardNavigation.find((entry) => entry.id === sectionId)
  if (section?.id === "tong-quan") {
    if (itemId === "dashboard" || itemId === "lich-cong-viec") redirect("/dashboard")
    if (taskRecordFilter(profile.access, "read")?.length === 0) notFound()
    if (itemId === "cong-viec-cua-toi") redirect(dashboardHref("task", "tat-ca"))
    if (itemId === "thong-bao-nhac-viec") return <TaskModule itemId="nhac-viec" access={profile.access} section="Tổng quan" />
    notFound()
  }
  if (section?.id === "freelance") {
    if (!canOpenFreelance(profile.access)) notFound()
    const replacement = freelanceLegacyRoutes.get(itemId)
    if (replacement) redirect(dashboardHref("freelance", replacement))
    const project = (await searchParams).duAn
    return <FreelanceModule itemId={itemId} projectId={typeof project === "string" ? project : undefined} />
  }
  if (!section || !section.items.some(({ id }) => id === itemId)) notFound()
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

  const ModulePage = modulePages[section.id]
  return <ModulePage itemId={itemId} profile={profile} />
}
