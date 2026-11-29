"use client"

import { BellIcon, CheckCheckIcon } from "lucide-react"
import Link from "next/link"

import { Badge } from "@/components/ui/badge"
import { Button } from "@/components/ui/button"
import { Card, CardContent } from "@/components/ui/card"

import type { TaskCommand } from "../data/task-commands"
import { formatDay, formatInstant, isApproaching } from "../data/task-dates"
import type { TaskView, TaskWorkspace } from "../data/task-schema"
import { deadlineLabels, priorityRank, PriorityBadge } from "./task-table"

const dashboardBase = "/dashboard/task/"

const deadlineRank = { overdue: 0, today: 1, soon: 2, week: 3, later: 4, none: 5, completed: 6 }

export function TaskOverview({ workspace, busy, onOpen, execute }: {
  workspace: TaskWorkspace
  busy: boolean
  onOpen: (task: TaskView) => void
  execute: (command: TaskCommand) => Promise<boolean>
}) {
  const { tasks, warningDays, notifications, unreadCount } = workspace
  const count = (test: (task: TaskView) => boolean) => tasks.filter(test).length
  const indicators = [
    { title: "Tổng số công việc", count: tasks.length, route: "tat-ca" },
    { title: "Chưa thực hiện", count: count((task) => task.status === "todo"), route: "tat-ca?trang-thai=todo" },
    { title: "Đang thực hiện", count: count((task) => task.status === "doing"), route: "dang-lam" },
    { title: "Sắp đến hạn", count: count((task) => isApproaching(task, warningDays) && task.deadlineBucket !== "today"), route: "sap-toi?han=upcoming" },
    { title: "Đến hạn hôm nay", count: count((task) => task.deadlineBucket === "today"), route: "sap-toi?han=today" },
    { title: "Quá hạn", count: count((task) => task.deadlineBucket === "overdue"), route: "qua-han" },
    { title: "Đã hoàn thành", count: count((task) => task.status === "done"), route: "hoan-thanh" },
  ]
  const attention = tasks.filter((task) => task.status !== "done" && (
    isApproaching(task, warningDays) || task.deadlineBucket === "overdue" || priorityRank[task.priority] >= priorityRank.high
  )).sort((a, b) => deadlineRank[a.deadlineBucket] - deadlineRank[b.deadlineBucket] || priorityRank[b.priority] - priorityRank[a.priority] || a.deadline.localeCompare(b.deadline)).slice(0, 8)

  return (
    <div className="space-y-6">
      <div className="grid grid-cols-2 gap-3 sm:grid-cols-3 xl:grid-cols-4">
        {indicators.map(({ title, count, route }) => (
          <Link key={title} href={dashboardBase + route} prefetch={false} className="rounded-xl outline-offset-2">
            <Card className="h-full transition-colors hover:bg-muted/50">
              <CardContent>
                <p className="text-muted-foreground">{title}</p>
                <p className="mt-1 text-3xl font-semibold tabular-nums">{count}</p>
              </CardContent>
            </Card>
          </Link>
        ))}
      </div>

      <div className="grid items-start gap-4 xl:grid-cols-2">
        <Card>
          <CardContent className="space-y-3">
            <h2 className="font-semibold">Công việc cần ưu tiên</h2>
            {attention.length ? <ul className="divide-y">
              {attention.map((task) => <li key={task.id} className="flex flex-wrap items-center gap-2 py-2">
                <Button variant="link" title={task.title} className="h-auto max-w-full justify-start overflow-hidden px-0 text-start whitespace-normal [display:-webkit-box] [-webkit-box-orient:vertical] [-webkit-line-clamp:2]" onClick={() => onOpen(task)}>{task.title}</Button>
                <PriorityBadge priority={task.priority} />
                <span className="text-xs text-muted-foreground">{task.deadline ? `${deadlineLabels[task.deadlineBucket]} · ${formatDay(task.deadline)}` : deadlineLabels.none}</span>
              </li>)}
            </ul> : <p className="text-muted-foreground">Chưa có công việc cần ưu tiên.</p>}
          </CardContent>
        </Card>
        <Card>
          <CardContent className="space-y-3">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <h2 id="nhac-viec" className="flex items-center gap-2 font-semibold"><BellIcon className="size-4" /> Nhắc việc {unreadCount > 0 && <Badge variant="secondary">{unreadCount} chưa xem</Badge>}</h2>
              {unreadCount > 0 && <Button size="sm" variant="ghost" disabled={busy} onClick={() => void execute({ action: "read" })}><CheckCheckIcon /> Đọc tất cả</Button>}
            </div>
            {notifications.length ? <ul className="max-h-96 divide-y overflow-y-auto">
              {notifications.map((notice) => {
                const task = tasks.find((item) => item.id === notice.taskId)
                return <li key={notice.id} className="flex flex-wrap items-center justify-between gap-2 py-2">
                  <div>
                    {task ? <Button variant="link" title={notice.message} className="h-auto max-w-full justify-start overflow-hidden px-0 text-left whitespace-normal [display:-webkit-box] [-webkit-box-orient:vertical] [-webkit-line-clamp:2]" onClick={() => onOpen(task)}>{notice.message}</Button> : <p className="line-clamp-2">{notice.message}</p>}
                    <p className="text-xs text-muted-foreground">{formatInstant(notice.createdAt)}</p>
                  </div>
                  {!notice.readAt && <Button size="sm" variant="outline" disabled={busy} onClick={() => void execute({ action: "read", id: notice.id })}>Đã xem</Button>}
                </li>
              })}
            </ul> : <p className="text-muted-foreground">Chưa có thông báo nhắc việc.</p>}
          </CardContent>
        </Card>
      </div>
    </div>
  )
}
