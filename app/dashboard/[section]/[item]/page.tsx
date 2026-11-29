import { notFound, redirect } from "next/navigation"
import { Suspense, type ComponentType } from "react"

import { CompanyModule } from "@/features/company/components/company-module"
import { FreelanceModule } from "@/features/freelance/components/freelance-module"
import { OverviewModule } from "@/features/overview/components/overview-module"
import { PersonalModule } from "@/features/personal/components/personal-module"
import type { DashboardProfile } from "@/features/shared/components/profile-details"
import { SystemModule } from "@/features/system/components/system-module"
import { TaskModule } from "@/features/task/components/task-module"
import { dashboardHref, dashboardNavigation, type DashboardSectionId } from "@/lib/dashboard-navigation"

import { requireDashboardUser } from "../../session"

const modulePages: Record<DashboardSectionId, ComponentType<{
  itemId: string
  profile: DashboardProfile
}>> = {
  "tong-quan": OverviewModule,
  personal: PersonalModule,
  task: TaskModule,
  company: CompanyModule,
  freelance: FreelanceModule,
  "quan-tri": SystemModule,
}

export function generateStaticParams() {
  return dashboardNavigation.flatMap((section) =>
    section.items
      .filter((item) => item.id !== "dashboard")
      .map((item) => ({ section: section.id, item: item.id }))
  )
}

export default function DashboardSectionPage({
  params,
}: PageProps<"/dashboard/[section]/[item]">) {
  return (
    <Suspense>
      <DashboardSection params={params} />
    </Suspense>
  )
}

async function DashboardSection({
  params,
}: Pick<PageProps<"/dashboard/[section]/[item]">, "params">) {
  const profile = await requireDashboardUser()
  const { section: sectionId, item: itemId } = await params
  if (sectionId === "personal" && itemId === "task") {
    redirect(dashboardHref("task", "sap-toi"))
  }

  const section = dashboardNavigation.find((entry) => entry.id === sectionId)
  if (!section) notFound()

  const ModulePage = modulePages[section.id]
  return <ModulePage itemId={itemId} profile={profile} />
}
