import { isApproaching } from "./task-dates"
import type { TaskInput, TaskView, TaskWorkspace } from "./task-schema"

export const priorityRank = { low: 0, normal: 1, high: 2, urgent: 3 }
const deadlineRank = { overdue: 0, today: 1, soon: 2, week: 3, later: 4, none: 5, completed: 6 }

export function priorityTasks({ tasks, warningDays }: Pick<TaskWorkspace, "tasks" | "warningDays">) {
  return tasks.filter((task) => task.status !== "done" && (
    isApproaching(task, warningDays) || task.deadlineBucket === "overdue" || priorityRank[task.priority] >= priorityRank.high
  )).sort((a, b) => deadlineRank[a.deadlineBucket] - deadlineRank[b.deadlineBucket] ||
    priorityRank[b.priority] - priorityRank[a.priority] || a.deadline.localeCompare(b.deadline))
}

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
