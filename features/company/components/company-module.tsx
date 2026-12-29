import { notFound } from "next/navigation"

import { DashboardModulePage } from "@/features/shared/components/dashboard-module-page"

import { companyNavigation } from "../data/navigation"
import { reportItemId } from "../data/report-access"
import { getCompanyModule } from "../services/company-service"
import { ExpresswaySpecsWorkspace } from "./expressway-specs-workspace"
import { ReportWorkspace } from "./report-workspace"

export function CompanyModule({ itemId }: { itemId: string }) {
  const item = getCompanyModule(itemId)
  if (!item) notFound()

  if (item.id === "duong-cao-toc-thong-so-ky-thuat") {
    return (
      <DashboardModulePage section={companyNavigation.title} title={item.title} unframed>
        <ExpresswaySpecsWorkspace />
      </DashboardModulePage>
    )
  }

  if (item.id === reportItemId) {
    return (
      <DashboardModulePage section={companyNavigation.title} title={item.title} unframed>
        <ReportWorkspace />
      </DashboardModulePage>
    )
  }

  return (
    <DashboardModulePage section={companyNavigation.title} title={item.title} />
  )
}
