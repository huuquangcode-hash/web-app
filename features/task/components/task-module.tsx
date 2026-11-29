import { notFound } from "next/navigation"

import { statuses } from "../data/task-schema"
import { getTaskModule } from "../services/task-service"
import { TaskWorkspace } from "./task-workspace"

export function TaskModule({ itemId, filters }: { itemId: string; filters?: Record<string, string | string[] | undefined> }) {
  const item = getTaskModule(itemId)
  if (!item) notFound()
  const status = filters?.["trang-thai"]
  const statusFilter = typeof status === "string" && Object.hasOwn(statuses, status) ? status : ""
  const deadlineFilter = filters?.han === "today" || filters?.han === "upcoming" ? filters.han : ""

  return (
    <TaskWorkspace key={itemId} view={item.id} title={item.title} statusFilter={statusFilter} deadlineFilter={deadlineFilter} />
  )
}
