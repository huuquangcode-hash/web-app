import type { DeadlineBucket, TaskInput, TaskView } from "./task-schema"

const dayMs = 86_400_000
const vietnamDate = new Intl.DateTimeFormat("sv-SE", { timeZone: "Asia/Ho_Chi_Minh" })

export function vietnamDay(date = new Date()) {
  return vietnamDate.format(date)
}

export function dateFromDay(day: string) {
  return new Date(`${day}T00:00:00Z`)
}

export function addDays(day: string, days: number) {
  return new Date(dateFromDay(day).getTime() + days * dayMs).toISOString().slice(0, 10)
}

export function daysBetween(from: string, to: string) {
  return (dateFromDay(to).getTime() - dateFromDay(from).getTime()) / dayMs
}

export function vietnamInstant(local: string) {
  return new Date(`${local}+07:00`).toISOString()
}

export function deadlineBucket(task: Pick<TaskInput, "deadline" | "status">, today: string): DeadlineBucket {
  if (!task.deadline) return "none"
  if (task.status === "done") return "completed"
  const days = daysBetween(today, task.deadline)
  if (days < 0) return "overdue"
  if (days === 0) return "today"
  if (days <= 3) return "soon"
  return days <= 7 ? "week" : "later"
}

export function isApproaching(task: TaskView, warningDays: number) {
  return task.status !== "done" && task.daysUntilDeadline !== null &&
    task.daysUntilDeadline >= 0 && task.daysUntilDeadline <= warningDays
}

export function monthShift(day: string, months: number) {
  const date = dateFromDay(day)
  const originalDay = date.getUTCDate()
  date.setUTCDate(1)
  date.setUTCMonth(date.getUTCMonth() + months)
  const maximum = new Date(Date.UTC(date.getUTCFullYear(), date.getUTCMonth() + 1, 0)).getUTCDate()
  date.setUTCDate(Math.min(originalDay, maximum))
  return date.toISOString().slice(0, 10)
}

export function latestReminder(task: Pick<TaskInput, "reminderAt" | "repeat">, now: Date) {
  if (!task.reminderAt || vietnamInstant(task.reminderAt) > now.toISOString()) return null
  if (task.repeat === "none") return vietnamInstant(task.reminderAt)

  const [day, time] = task.reminderAt.split("T")
  const today = vietnamDay(now)
  if (task.repeat === "monthly") {
    const start = dateFromDay(day)
    const end = dateFromDay(today)
    let months = (end.getUTCFullYear() - start.getUTCFullYear()) * 12 + end.getUTCMonth() - start.getUTCMonth()
    if (vietnamInstant(`${monthShift(day, months)}T${time}`) > now.toISOString()) months--
    return vietnamInstant(`${monthShift(day, months)}T${time}`)
  }

  const step = task.repeat === "weekly" ? 7 : 1
  let elapsed = Math.floor(daysBetween(day, today) / step) * step
  if (vietnamInstant(`${addDays(day, elapsed)}T${time}`) > now.toISOString()) elapsed -= step
  return vietnamInstant(`${addDays(day, elapsed)}T${time}`)
}

export function formatDay(day: string) {
  return day ? new Intl.DateTimeFormat("vi-VN", { timeZone: "UTC", dateStyle: "short" }).format(dateFromDay(day)) : "—"
}

export function formatInstant(value: string | null) {
  return value ? new Intl.DateTimeFormat("vi-VN", {
    timeZone: "Asia/Ho_Chi_Minh", dateStyle: "short", timeStyle: "short",
  }).format(new Date(value)) : "—"
}
