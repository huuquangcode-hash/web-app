import { notFound } from "next/navigation"

import { DashboardModulePage } from "@/features/shared/components/dashboard-module-page"

import { taskNavigation } from "../data/navigation"
import { getTaskModule } from "../services/task-service"

export function TaskModule({ itemId }: { itemId: string }) {
  const item = getTaskModule(itemId)
  if (!item) notFound()

  return (
    <DashboardModulePage section={taskNavigation.title} title={item.title} />
  )
}
