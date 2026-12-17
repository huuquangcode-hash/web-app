"use client"

import { ArrowUpRightIcon, BellIcon, CalendarDaysIcon, ClipboardListIcon, ClockIcon, FileTextIcon, ListTodoIcon, NetworkIcon, NotebookPenIcon, PencilRulerIcon, UsersIcon } from "lucide-react"
import Link from "next/link"
import type { ReactNode } from "react"

import { Badge } from "@/components/ui/badge"
import { Card, CardContent } from "@/components/ui/card"
import { PriorityBadge, TaskDeadlineBadge, taskAppearance, type TaskAppearance } from "@/features/task/components/task-badges"
import { useTaskWorkspace } from "@/features/task/components/task-workspace-provider"
import { formatDay, formatInstant } from "@/features/task/data/task-dates"
import { priorityTasks } from "@/features/task/data/task-lists"
import { freelanceDetailHref } from "@/features/freelance/data/navigation"
import { dashboardHref } from "@/lib/dashboard-navigation"
import { cn } from "@/lib/utils"

import { TaskKanban } from "./task-kanban"

const allTasks = dashboardHref("task", "tat-ca")
const allSubmissions = `${dashboardHref("freelance", "tong-quan")}#ho-so-can-nop`
const portfolioHref = dashboardHref("freelance", "du-an")
const taskHref = (id: string) => `${allTasks}?${new URLSearchParams({ tim: id })}`
const submissionHref = (project: string) => freelanceDetailHref("san-pham-thiet-ke", project)

type Activity = { id: string; title: string; at: string; description: string; href: string }

export type OverviewFreelance = {
  today: string
  submissions: { id: string; name: string; projectId: string; projectName: string; due: string }[]
  activity: Activity[]
}

function DashboardSection({ title, icon: Icon, href, children }: {
  title: string; icon: typeof ClockIcon; href?: string; children: ReactNode
}) {
  return <Card size="sm" className="min-w-0">
    <CardContent>
      <div className="mb-2 flex flex-wrap items-center justify-between gap-2">
        <h2 className="flex items-center gap-2 text-base font-semibold"><Icon className="size-4 shrink-0 text-muted-foreground" aria-hidden="true" />{title}</h2>
        {href && <Link href={href} prefetch={false} aria-label={`Xem tất cả: ${title}`} className="inline-flex items-center gap-1 text-xs font-medium text-muted-foreground hover:text-foreground">
          Xem tất cả <ArrowUpRightIcon className="size-3.5" aria-hidden="true" />
        </Link>}
      </div>
      {children}
    </CardContent>
  </Card>
}

export function OverviewDashboard({ canReadTasks, canReadFreelance, canReadPersonal, freelance }: {
  canReadTasks: boolean; canReadFreelance: boolean; canReadPersonal: boolean; freelance: OverviewFreelance | null
}) {
  const { workspace, message } = useTaskWorkspace()
  const tasks = canReadTasks ? workspace?.tasks : undefined
  const priority = canReadTasks && workspace ? priorityTasks(workspace).slice(0, 6) : undefined
  const indicators: { label: string; tone: TaskAppearance; count?: number; href: string }[] = [
    { label: "Tất cả công việc", tone: "total", count: tasks?.length, href: allTasks },
    { label: "Việc đã hoàn thành", tone: "done", count: tasks?.filter(({ status }) => status === "done").length, href: dashboardHref("task", "hoan-thanh") },
    { label: "Việc chưa thực hiện", tone: "todo", count: tasks?.filter(({ status }) => status === "todo").length, href: `${allTasks}?trang-thai=todo` },
    { label: "Việc đang thực hiện", tone: "doing", count: tasks?.filter(({ status }) => status === "doing").length, href: `${allTasks}?trang-thai=doing` },
    { label: "Việc quá hạn", tone: "overdue", count: tasks?.filter(({ deadlineBucket }) => deadlineBucket === "overdue").length, href: dashboardHref("task", "qua-han") },
    { label: "Việc đến hạn hôm nay", tone: "today", count: tasks?.filter(({ deadlineBucket }) => deadlineBucket === "today").length, href: `${dashboardHref("task", "sap-toi")}?han=today` },
  ]
  const recent: Activity[] = [
    ...(tasks ?? []).map((task) => ({
      id: task.id, title: task.title, at: task.updatedAt || task.createdAt, href: taskHref(task.id),
      description: task.updatedAt === task.createdAt ? "Tạo công việc" : "Cập nhật công việc",
    })),
    ...(freelance?.activity ?? []),
  ].filter(({ at }) => at).sort((a, b) => b.at.localeCompare(a.at)).slice(0, 6)
  const shortcuts = [
    { label: "Lịch công việc", href: dashboardHref("tong-quan", "lich-cong-viec"), icon: CalendarDaysIcon, visible: true },
    { label: "Tất cả công việc", href: allTasks, icon: ListTodoIcon, visible: canReadTasks },
    { label: "Thông báo và nhắc việc", href: dashboardHref("tong-quan", "thong-bao-nhac-viec"), icon: BellIcon, visible: canReadTasks },
    { label: "Kế hoạch nộp hồ sơ", href: freelanceDetailHref("san-pham-thiet-ke"), icon: FileTextIcon, visible: canReadFreelance },
    { label: "Dự án thiết kế", href: portfolioHref, icon: PencilRulerIcon, visible: canReadFreelance },
    { label: "Danh sách thành viên", href: dashboardHref("personal", "thanh-vien-gia-dinh"), icon: UsersIcon, visible: canReadPersonal },
    { label: "Ghi chú", href: dashboardHref("tien-ich", "ghi-chu"), icon: NotebookPenIcon, visible: canReadPersonal },
    { label: "Sơ đồ tư duy", href: dashboardHref("tien-ich", "so-do-tu-duy"), icon: NetworkIcon, visible: canReadPersonal },
  ]
  const taskState = !canReadTasks ? "Bạn chưa có quyền xem công việc." : message || "Đang tải công việc…"
  const activityUnavailable = (canReadTasks && !tasks) || (canReadFreelance && !freelance)
  const emptyText = "py-2 text-sm text-muted-foreground"

  return <div className="@container min-w-0 space-y-3">
    <div className="grid grid-cols-2 gap-3 @2xl:grid-cols-3 @4xl:grid-cols-6" aria-label="Thống kê công việc">
      {indicators.map(({ label, tone, count, href }) => {
        const { icon: Icon, background, foreground } = taskAppearance[tone]
        const tile = <Card size="sm" className="h-full min-w-0 group-hover:bg-muted/40">
          <CardContent className="flex min-w-0 flex-col items-start gap-2 @6xl:flex-row @6xl:items-center">
            <span className={cn("grid size-9 shrink-0 place-items-center rounded-lg", background, foreground)}><Icon className="size-4" aria-hidden="true" /></span>
            <div className="min-w-0">
              <p className="text-sm leading-tight text-muted-foreground">{label}</p>
              <p className={cn("mt-0.5 text-2xl leading-none font-semibold tabular-nums", foreground)}>{count ?? "—"}</p>
            </div>
          </CardContent>
        </Card>
        return canReadTasks ? <Link key={tone} href={href} prefetch={false} className="group min-w-0 rounded-xl outline-offset-2">{tile}</Link>
          : <div key={tone} className="min-w-0">{tile}</div>
      })}
    </div>

    {canReadTasks && (workspace ? <TaskKanban workspace={workspace} taskHref={taskHref} />
      : <p role="status" className={emptyText}>{taskState}</p>)}

    <div className="grid min-w-0 gap-3 @2xl:grid-cols-2">
      <DashboardSection title="Công việc cần ưu tiên" icon={ClipboardListIcon} href={canReadTasks ? allTasks : undefined}>
        {priority?.length ? <ul className="divide-y">
          {priority.map((task) => <li key={task.id} className="flex flex-wrap items-center gap-x-3 gap-y-1 py-2">
            <Link href={taskHref(task.id)} prefetch={false} className="min-w-0 grow basis-full font-medium wrap-anywhere hover:underline @5xl:basis-40">{task.title}</Link>
            <PriorityBadge priority={task.priority} />
            <TaskDeadlineBadge deadline={task.deadlineBucket} />
            {task.deadline && <span className="text-xs text-muted-foreground">{formatDay(task.deadline)}</span>}
          </li>)}
        </ul> : <p className={emptyText}>{priority ? "Chưa có công việc cần ưu tiên." : taskState}</p>}
      </DashboardSection>

      <DashboardSection title="Hồ sơ cần nộp" icon={FileTextIcon} href={canReadFreelance ? allSubmissions : undefined}>
        {freelance?.submissions.length ? <ul className="divide-y">
          {freelance.submissions.map((item) => <li key={item.id} className="flex flex-wrap items-center gap-x-3 gap-y-1 py-2">
            <div className="min-w-0 grow basis-full @5xl:basis-40">
              <Link href={submissionHref(item.projectId)} prefetch={false} className="font-medium wrap-anywhere hover:underline">{item.name}</Link>
              <p className="text-xs wrap-anywhere text-muted-foreground">{item.projectName}</p>
            </div>
            {item.due <= freelance.today && <TaskDeadlineBadge deadline={item.due === freelance.today ? "today" : "overdue"} />}
            {item.due > freelance.today && <Badge variant="secondary">Chưa nộp</Badge>}
            <span className="text-xs text-muted-foreground">{formatDay(item.due)}</span>
          </li>)}
        </ul> : <p className={emptyText}>{freelance ? "Chưa có hồ sơ chờ nộp." : canReadFreelance ? "Không tải được kế hoạch nộp hồ sơ." : "Bạn chưa có quyền xem hồ sơ FREELANCE."}</p>}
      </DashboardSection>
    </div>

    <DashboardSection title="Hoạt động gần đây" icon={ClockIcon}>
      {recent.length ? <ul className="grid gap-2 @2xl:grid-cols-2 @5xl:grid-cols-3">
        {recent.map((item) => <li key={item.href + item.id} className="min-w-0">
          <Link href={item.href} prefetch={false} className="block h-full rounded-lg border px-3 py-2 hover:bg-muted/50">
            <span className="block text-xs text-muted-foreground">{item.description}</span>
            <span className="mt-0.5 block font-medium wrap-anywhere">{item.title}</span>
            <time dateTime={item.at} className="mt-0.5 block text-xs text-muted-foreground">{formatInstant(item.at)}</time>
          </Link>
        </li>)}
      </ul> : <p className={emptyText}>{activityUnavailable ? "Chưa tải được dữ liệu hoạt động." : "Chưa có hoạt động gần đây."}</p>}
    </DashboardSection>

    <DashboardSection title="Thao tác nhanh" icon={ArrowUpRightIcon}>
      <nav aria-label="Thao tác nhanh" className="grid grid-cols-2 gap-2 @3xl:grid-cols-4">
        {shortcuts.filter(({ visible }) => visible).map(({ label, href, icon: Icon }) => (
          <Link key={href} href={href} prefetch={false} className="flex min-w-0 items-center gap-2 rounded-lg border px-2 py-2.5 font-medium wrap-anywhere hover:bg-muted/50 sm:px-3">
            <Icon className="size-4 shrink-0 text-muted-foreground" aria-hidden="true" />{label}
          </Link>
        ))}
      </nav>
    </DashboardSection>
  </div>
}
