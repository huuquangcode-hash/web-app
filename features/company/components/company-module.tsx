import { notFound } from "next/navigation"

import { DashboardModulePage } from "@/features/shared/components/dashboard-module-page"

import { companyNavigation } from "../data/navigation"
import { getCompanyModule } from "../services/company-service"
import { ExpresswaySpecsWorkspace } from "./expressway-specs-workspace"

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

  return (
    <DashboardModulePage section={companyNavigation.title} title={item.title} />
  )
}
