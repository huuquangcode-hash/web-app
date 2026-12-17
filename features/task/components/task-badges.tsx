import { AlarmClockIcon, ArrowDownIcon, ArrowUpIcon, CalendarDaysIcon, CircleAlertIcon, CircleCheckIcon, CircleIcon, CirclePauseIcon, CirclePlayIcon, ClockIcon, ListTodoIcon, MinusIcon } from "lucide-react"

import { Badge } from "@/components/ui/badge"
import { cn } from "@/lib/utils"

import { priorities, statuses, type DeadlineBucket, type TaskPriority, type TaskStatus } from "../data/task-schema"

const priorityAppearance = {
  low: { icon: ArrowDownIcon, foreground: "text-status-neutral-foreground" },
  normal: { icon: MinusIcon, foreground: "text-status-blue-foreground" },
  high: { icon: ArrowUpIcon, foreground: "text-status-orange-foreground" },
  urgent: { icon: CircleAlertIcon, foreground: "text-status-red-foreground" },
}

export const deadlineLabels: Record<DeadlineBucket, string> = {
  overdue: "Quá hạn", today: "Đến hạn hôm nay", soon: "Trong 1–3 ngày",
  later: "Sau 3 ngày", none: "Chưa có deadline", completed: "Đã hoàn thành",
}

const neutral = { background: "bg-status-neutral", foreground: "text-status-neutral-foreground", accent: "bg-current" }
const planned = {
  icon: CalendarDaysIcon,
  background: "bg-status-teal",
  foreground: "text-status-teal-foreground",
  accent: "bg-current",
}

export const taskAppearance = {
  total: { icon: ListTodoIcon, background: "bg-task-total", foreground: "text-task-total-foreground", accent: "bg-task-total-accent" },
  todo: { icon: CircleIcon, background: "bg-task-todo", foreground: "text-task-todo-foreground", accent: "bg-task-todo-accent" },
  doing: { icon: CirclePlayIcon, background: "bg-task-doing", foreground: "text-task-doing-foreground", accent: "bg-task-doing-accent" },
  paused: { icon: CirclePauseIcon, background: "bg-status-purple", foreground: "text-status-purple-foreground", accent: "bg-current" },
  done: { icon: CircleCheckIcon, background: "bg-task-done", foreground: "text-task-done-foreground", accent: "bg-task-done-accent" },
  overdue: { icon: CircleAlertIcon, background: "bg-task-overdue", foreground: "text-task-overdue-foreground", accent: "bg-task-overdue-accent" },
  today: { icon: AlarmClockIcon, background: "bg-status-orange", foreground: "text-status-orange-foreground", accent: "bg-current" },
  soon: { icon: ClockIcon, background: "bg-status-orange", foreground: "text-status-orange-foreground", accent: "bg-current" },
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

export function TaskStatusBadge({ status, progress }: { status: TaskStatus; progress?: number }) {
  const label = statuses[status]
  return <StateBadge tone={status} label={progress === undefined ? label : `${label} · ${progress}%`} />
}

export function TaskDeadlineBadge({ deadline, days }: { deadline: DeadlineBucket; days?: number }) {
  const label = days === undefined ? deadlineLabels[deadline]
    : days === 0 ? "Hôm nay" : days < 0 ? `Quá hạn ${Math.abs(days)} ngày` : `Còn ${days} ngày`
  return <StateBadge tone={deadline === "completed" ? "done" : deadline} label={label} />
}

export function PriorityBadge({ priority }: { priority: TaskPriority }) {
  const { icon: Icon, foreground } = priorityAppearance[priority]
  return (
    <Badge variant="outline" className={cn("border-current", foreground)}>
      <Icon data-icon="inline-start" aria-hidden="true" />
      {priorities[priority]}
    </Badge>
  )
}
