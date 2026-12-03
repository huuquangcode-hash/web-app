import { notFound } from "next/navigation"
import { can, type Access } from "@/features/system/data/access"
import { taskRecordFilter } from "../data/task-access"

import { statuses } from "../data/task-schema"
import { getTaskModule } from "../services/task-service"
import { TaskWorkspace } from "./task-workspace"

export function TaskModule({ itemId, filters, access, section }: {
  itemId: string; access: Access; section?: string; filters?: Record<string, string | string[] | undefined>
}) {
  const item = getTaskModule(itemId)
  if (!item) notFound()
  const status = filters?.["trang-thai"]
  const statusFilter = typeof status === "string" && Object.hasOwn(statuses, status) ? status : ""
  const deadlineFilter = filters?.han === "today" || filters?.han === "upcoming" ? filters.han : ""
  const searchFilter = typeof filters?.tim === "string" ? filters.tim.slice(0, 160) : ""

  return (
    <TaskWorkspace key={itemId} view={item.id} title={item.title} section={section} statusFilter={statusFilter} deadlineFilter={deadlineFilter} searchFilter={searchFilter}
      permissions={{
        create: can(access, "create", { scope: "personal" }),
        settings: can(access, "settings.manage", { scope: "personal" }),
        members: can(access, "members.manage", { scope: "personal" }),
        export: can(access, "export", { scope: "personal" }),
        removeFile: can(access, "delete.permanent", { scope: "personal" }),
        update: can(access, "update", { scope: "personal" }),
        delete: can(access, "delete", { scope: "personal" }),
        updateRecords: taskRecordFilter(access, "update") ?? [],
        deleteRecords: taskRecordFilter(access, "delete") ?? [],
        exportRecords: taskRecordFilter(access, "export") ?? [],
        removeFileRecords: taskRecordFilter(access, "delete.permanent") ?? [],
      }}
    />
  )
}
