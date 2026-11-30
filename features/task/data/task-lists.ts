import { isApproaching } from "./task-dates"
import type { TaskView } from "./task-schema"

export function matchesTaskList(task: TaskView, view: string, warningDays: number) {
  switch (view) {
    case "ke-hoach": return task.status !== "done"
    case "sap-toi": return isApproaching(task, warningDays)
    case "qua-han": return task.deadlineBucket === "overdue"
    case "hoan-thanh": return task.status === "done"
    case "dang-lam": return task.status === "doing"
    default: return true
  }
}
