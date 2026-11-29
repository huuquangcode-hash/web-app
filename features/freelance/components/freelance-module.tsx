import { notFound } from "next/navigation"

import { DashboardModulePage } from "@/features/shared/components/dashboard-module-page"

import { freelanceNavigation } from "../data/navigation"
import { getFreelanceModule } from "../services/freelance-service"

export function FreelanceModule({ itemId }: { itemId: string }) {
  const item = getFreelanceModule(itemId)
  if (!item) notFound()

  return (
    <DashboardModulePage section={freelanceNavigation.title} title={item.title} />
  )
}
