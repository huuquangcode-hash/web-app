import { isApproaching } from "./task-dates"
import type { TaskInput, TaskView, TaskWorkspace } from "./task-schema"

export function isUpcomingTask(task: Pick<TaskInput, "status" | "deadline" | "startDate">, today: string) {
  const scheduledDay = task.deadline || task.startDate
  return task.status !== "done" && scheduledDay >= today
}

export function matchesTaskList(task: TaskView, view: string, workspace: Pick<TaskWorkspace, "today" | "warningDays">) {
  switch (view) {
    case "ke-hoach": return isUpcomingTask(task, workspace.today)
    case "sap-toi": return isApproaching(task, workspace.warningDays)
    case "qua-han": return task.deadlineBucket === "overdue"
    case "hoan-thanh": return task.status === "done"
    case "dang-lam": return task.status === "doing"
    default: return true
  }
}
