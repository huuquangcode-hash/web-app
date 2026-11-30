import { AlarmClockIcon, CalendarDaysIcon, CircleAlertIcon, CircleCheckIcon, CircleIcon, CirclePauseIcon, CirclePlayIcon, ClockIcon, ListTodoIcon } from "lucide-react"

import { Badge } from "@/components/ui/badge"
import { cn } from "@/lib/utils"

import { priorities, statuses, type DeadlineBucket, type TaskPriority, type TaskStatus } from "../data/task-schema"

export const priorityRank = { low: 0, normal: 1, high: 2, urgent: 3 }
const priorityColors = {
  low: "bg-slate-100 text-slate-700 dark:bg-slate-800 dark:text-slate-200",
  normal: "bg-blue-100 text-blue-800 dark:bg-blue-950 dark:text-blue-200",
  high: "bg-amber-100 text-amber-900 dark:bg-amber-950 dark:text-amber-200",
  urgent: "bg-red-100 text-red-800 dark:bg-red-950 dark:text-red-200",
}

export const deadlineLabels: Record<DeadlineBucket, string> = {
  overdue: "Quá hạn", today: "Đến hạn hôm nay", soon: "Trong 1–3 ngày",
  week: "Trong 4–7 ngày", later: "Sau 7 ngày", none: "Chưa có deadline", completed: "Đã hoàn thành",
}

const neutral = { background: "bg-muted", foreground: "text-muted-foreground" }
const planned = {
  icon: CalendarDaysIcon,
  background: "bg-teal-100 dark:bg-teal-950",
  foreground: "text-teal-800 dark:text-teal-200",
}

export const taskAppearance = {
  total: { ...neutral, icon: ListTodoIcon, foreground: "text-foreground" },
  todo: { ...neutral, icon: CircleIcon },
  doing: { icon: CirclePlayIcon, background: "bg-blue-100 dark:bg-blue-950", foreground: "text-blue-800 dark:text-blue-200" },
  paused: { icon: CirclePauseIcon, background: "bg-violet-100 dark:bg-violet-950", foreground: "text-violet-800 dark:text-violet-200" },
  done: { icon: CircleCheckIcon, background: "bg-emerald-100 dark:bg-emerald-950", foreground: "text-emerald-800 dark:text-emerald-200" },
  overdue: { icon: CircleAlertIcon, background: "bg-red-100 dark:bg-red-950", foreground: "text-red-800 dark:text-red-200" },
  today: { icon: AlarmClockIcon, background: "bg-orange-100 dark:bg-orange-950", foreground: "text-orange-800 dark:text-orange-200" },
  soon: { icon: ClockIcon, background: "bg-amber-100 dark:bg-amber-950", foreground: "text-amber-900 dark:text-amber-200" },
  week: planned,
  later: planned,
  none: { ...neutral, icon: CalendarDaysIcon },
}

export type TaskAppearance = keyof typeof taskAppearance

function StateBadge({ tone, label }: { tone: TaskAppearance; label: string }) {
  const { icon: Icon, background, foreground } = taskAppearance[tone]
  return (
    <Badge variant="outline" className={cn("border-transparent", background, foreground)}>
      <Icon data-icon="inline-start" aria-hidden="true" />
      {label}
    </Badge>
  )
}

export function TaskStatusBadge({ status }: { status: TaskStatus }) {
  return <StateBadge tone={status} label={statuses[status]} />
}

export function TaskDeadlineBadge({ deadline }: { deadline: DeadlineBucket }) {
  return <StateBadge tone={deadline === "completed" ? "done" : deadline} label={deadlineLabels[deadline]} />
}

export function PriorityBadge({ priority }: { priority: TaskPriority }) {
  return <Badge className={priorityColors[priority]}>{priorities[priority]}</Badge>
}
