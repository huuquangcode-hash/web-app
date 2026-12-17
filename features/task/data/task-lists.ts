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

/** Display groups: in progress, not started (incl. paused), then completed. */
export const taskGroupLabels = { doing: "Công việc đang thực hiện", todo: "Công việc chưa thực hiện", done: "Công việc đã hoàn thành" } as const
export type TaskGroup = keyof typeof taskGroupLabels
const groupRank: Record<TaskGroup, number> = { doing: 0, todo: 1, done: 2 }

export function taskGroup(task: Pick<TaskView, "status">): TaskGroup {
  return task.status === "done" ? "done" : task.status === "doing" ? "doing" : "todo"
}

/** Dashboard board columns; an overdue task shows only under "Quá hạn" and paused tasks count as not started. */
export type KanbanColumn = TaskGroup | "overdue"

export function kanbanColumn(task: Pick<TaskView, "status" | "deadlineBucket">): KanbanColumn {
  return task.deadlineBucket === "overdue" ? "overdue" : taskGroup(task)
}

/**
 * Doing and not-started tasks: earliest deadline (fewest days left, overdue first) on top, no deadline last.
 * Completed tasks: most recently completed on top.
 */
export function compareTaskGroups(a: TaskView, b: TaskView) {
  const group = taskGroup(a)
  const order = groupRank[group] - groupRank[taskGroup(b)]
  if (order) return order
  if (group === "done") {
    return (b.completedAt ?? b.updatedAt).localeCompare(a.completedAt ?? a.updatedAt) || a.title.localeCompare(b.title, "vi")
  }
  return (a.deadline || "9999-12-31").localeCompare(b.deadline || "9999-12-31") ||
    priorityRank[b.priority] - priorityRank[a.priority] || a.title.localeCompare(b.title, "vi")
}
