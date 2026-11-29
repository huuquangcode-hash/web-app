import { notFound } from "next/navigation"

import { DashboardModulePage } from "@/features/shared/components/dashboard-module-page"

import { companyNavigation } from "../data/navigation"
import { getCompanyModule } from "../services/company-service"

export function CompanyModule({ itemId }: { itemId: string }) {
  const item = getCompanyModule(itemId)
  if (!item) notFound()

  return (
    <DashboardModulePage section={companyNavigation.title} title={item.title} />
  )
}
