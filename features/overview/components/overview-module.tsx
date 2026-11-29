import { notFound } from "next/navigation"

import { DashboardModulePage } from "@/features/shared/components/dashboard-module-page"

import { getOverviewModule } from "../services/overview-service"

export function OverviewModule({ itemId }: { itemId: string }) {
  const item = getOverviewModule(itemId)
  if (!item) notFound()

  return (
    <DashboardModulePage title={item.title} />
  )
}
