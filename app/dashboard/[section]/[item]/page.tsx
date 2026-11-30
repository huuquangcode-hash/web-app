import { notFound, redirect } from "next/navigation"
import { Suspense, type ComponentType } from "react"

import { CompanyModule } from "@/features/company/components/company-module"
import { ExtensionModule } from "@/features/extension/components/extension-module"
import { FreelanceModule } from "@/features/freelance/components/freelance-module"
import { canOpenFreelance } from "@/features/freelance/data/freelance-access"
import { freelanceLegacyRoutes } from "@/features/freelance/data/navigation"
import { OverviewModule } from "@/features/overview/components/overview-module"
import { PersonalModule } from "@/features/personal/components/personal-module"
import type { DashboardProfile } from "@/features/shared/components/profile-details"
import { SystemModule } from "@/features/system/components/system-module"
import { can, hasSystemItem } from "@/features/system/data/access"
import { TaskModule } from "@/features/task/components/task-module"
import { taskRecordFilter } from "@/features/task/data/task-access"
import { dashboardHref, dashboardNavigation, type DashboardSectionId } from "@/lib/dashboard-navigation"

import { requireDashboardUser } from "../../session"

const modulePages: Record<Exclude<DashboardSectionId, "task" | "quan-tri" | "tien-ich" | "freelance">, ComponentType<{
  itemId: string
  profile: DashboardProfile
  filters?: Record<string, string | string[] | undefined>
}>> = {
  "tong-quan": OverviewModule,
  personal: PersonalModule,
  company: CompanyModule,
}

const taskShortcuts = new Map([
  ["lich-cong-viec", dashboardHref("task", "lich")],
  ["cong-viec-cua-toi", dashboardHref("task", "tat-ca")],
  ["thong-bao-nhac-viec", `${dashboardHref("task", "tong-quan")}#nhac-viec`],
])

export function generateStaticParams() {
  return dashboardNavigation.flatMap((section) =>
    section.items
      .filter((item) => item.id !== "dashboard")
      .map((item) => ({ section: section.id, item: item.id }))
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
  const taskShortcut = sectionId === "tong-quan" ? taskShortcuts.get(itemId) : undefined
  if (taskShortcut) redirect(taskShortcut)

  const section = dashboardNavigation.find((entry) => entry.id === sectionId)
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
  if (section.id !== "tong-quan" && !can(profile.access, "read", { scope: section.id })) notFound()

  const ModulePage = modulePages[section.id]
  return <ModulePage itemId={itemId} profile={profile} />
}
