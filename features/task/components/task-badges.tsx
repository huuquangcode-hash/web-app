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
  week: "Trong 4–7 ngày", later: "Sau 7 ngày", none: "Chưa có deadline", completed: "Đã hoàn thành",
}

const neutral = { background: "bg-status-neutral", foreground: "text-status-neutral-foreground" }
const planned = {
  icon: CalendarDaysIcon,
  background: "bg-status-teal",
  foreground: "text-status-teal-foreground",
}

export const taskAppearance = {
  total: { ...neutral, icon: ListTodoIcon, foreground: "text-foreground" },
  todo: { ...neutral, icon: CircleIcon },
  doing: { icon: CirclePlayIcon, background: "bg-status-blue", foreground: "text-status-blue-foreground" },
  paused: { icon: CirclePauseIcon, background: "bg-status-purple", foreground: "text-status-purple-foreground" },
  done: { icon: CircleCheckIcon, background: "bg-status-green", foreground: "text-status-green-foreground" },
  overdue: { icon: CircleAlertIcon, background: "bg-status-red", foreground: "text-status-red-foreground" },
  today: { icon: AlarmClockIcon, background: "bg-status-orange", foreground: "text-status-orange-foreground" },
  soon: { icon: ClockIcon, background: "bg-status-orange", foreground: "text-status-orange-foreground" },
  week: { ...planned, background: "bg-status-orange", foreground: "text-status-orange-foreground" },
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
