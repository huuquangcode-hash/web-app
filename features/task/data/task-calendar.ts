import { addDays, dateFromDay, deadlineBucket, monthShift, vietnamDay } from "./task-dates"
import type { TaskStatus, TaskView } from "./task-schema"

export type CalendarMode = "day" | "week" | "month"

export function calendarDates(day: string, mode: CalendarMode) {
  if (mode === "day") return [day]
  const first = mode === "month" ? `${day.slice(0, 7)}-01` : day
  const offset = (dateFromDay(first).getUTCDay() + 6) % 7
  const start = addDays(first, -offset)
  const daysInMonth = dateFromDay(addDays(monthShift(first, 1), -1)).getUTCDate()
  const length = mode === "week" ? 7 : Math.ceil((offset + daysInMonth) / 7) * 7
  return Array.from({ length }, (_, index) => addDays(start, index))
}

export type CalendarDayTask = {
  task: TaskView
  anchor: "deadline" | "startDate"
  tone: TaskStatus | "overdue" | "today" | "soon" | "later"
  order: number
}

export function calendarDayTasks(tasks: TaskView[], date: string, today: string) {
  return tasks.flatMap<CalendarDayTask>((task) => {
    if (task.deadline === date) {
      const bucket = deadlineBucket(task, today)
      const tone = bucket === "overdue" || bucket === "today" || bucket === "soon" || bucket === "later"
        ? bucket : task.status
      return [{ task, anchor: "deadline", tone, order: bucket === "overdue" ? 0 : 1 }]
    }
    if (task.startDate === date) {
      return [{ task, anchor: "startDate", tone: task.status === "todo" ? "doing" : task.status, order: 2 }]
    }
    return []
  }).sort((a, b) => a.order - b.order || a.task.title.localeCompare(b.task.title, "vi") || a.task.id.localeCompare(b.task.id))
}

export const calendarPreviewLimit = 2

export function calendarOngoingTasks(tasks: TaskView[], date: string) {
  return tasks.filter((task) => task.status !== "done" && task.startDate && task.startDate < date && date < task.deadline)
}

export function calendarStatistics(tasks: TaskView[], today: string, month: string) {
  const counts = { today: 0, overdue: 0, doing: 0, completed: 0, unknownCompletion: 0 }
  for (const task of tasks) {
    if (task.status === "done") {
      const stamp = task.completedAt ? Date.parse(task.completedAt) : NaN
      if (!Number.isFinite(stamp)) counts.unknownCompletion++
      else if (vietnamDay(new Date(stamp)).slice(0, 7) === month) counts.completed++
    } else {
      if (task.deadline === today) counts.today++
      else if (task.deadline && task.deadline < today) counts.overdue++
      if (task.status === "doing") counts.doing++
    }
  }
  return counts
}
