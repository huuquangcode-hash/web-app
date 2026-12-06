import { isApproaching } from "./task-dates"
import type { TaskView, TaskWorkspace } from "./task-schema"

export const priorityRank = { low: 0, normal: 1, high: 2, urgent: 3 }
const deadlineRank = { overdue: 0, today: 1, soon: 2, later: 3, none: 4, completed: 5 }

export function priorityTasks({ tasks, warningDays }: Pick<TaskWorkspace, "tasks" | "warningDays">) {
  return tasks.filter((task) => task.status !== "done" && (
    isApproaching(task, warningDays) || task.deadlineBucket === "overdue" || priorityRank[task.priority] >= priorityRank.high
  )).sort((a, b) => deadlineRank[a.deadlineBucket] - deadlineRank[b.deadlineBucket] ||
    priorityRank[b.priority] - priorityRank[a.priority] || a.deadline.localeCompare(b.deadline))
}

export function matchesTaskList(task: TaskView, view: string) {
  switch (view) {
    case "cho": return task.status === "todo"
    case "dang-lam": return task.status === "doing"
    case "qua-han": return task.deadlineBucket === "overdue"
    case "hoan-thanh": return task.status === "done"
    default: return true
  }
}
