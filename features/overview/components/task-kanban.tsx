import { FlagIcon } from "lucide-react"
import Link from "next/link"

import { Badge } from "@/components/ui/badge"
import { TaskDeadlineBadge, TaskStatusBadge, taskAppearance } from "@/features/task/components/task-badges"
import { formatDay, vietnamDay } from "@/features/task/data/task-dates"
import { compareTaskGroups, kanbanColumn, priorityRank, type KanbanColumn } from "@/features/task/data/task-lists"
import { priorities, type TaskView, type TaskWorkspace } from "@/features/task/data/task-schema"
import { dashboardHref } from "@/lib/dashboard-navigation"
import { cn } from "@/lib/utils"

const columnLimit = 5
const columns: { id: KanbanColumn; title: string; empty: string; view: string }[] = [
  { id: "todo", title: "Chưa thực hiện", empty: "Không có việc chờ", view: "tat-ca" },
  { id: "doing", title: "Đang thực hiện", empty: "Chưa bắt tay việc nào", view: "dang-lam" },
  { id: "done", title: "Hoàn thành", empty: "Chưa xong việc nào", view: "hoan-thanh" },
  { id: "overdue", title: "Quá hạn", empty: "Không có việc quá hạn", view: "qua-han" },
]

function initials(name: string) {
  const words = name.trim().split(/\s+/)
  return [words[0], words.length > 1 ? words[words.length - 1] : ""].map((word) => Array.from(word)[0] ?? "").join("").toUpperCase()
}

function KanbanCard({ task, column, category, assignee, href }: {
  task: TaskView; column: KanbanColumn; category?: string; assignee?: string; href: string
}) {
  const flagged = column !== "done" && priorityRank[task.priority] >= priorityRank.high
  return (
    <Link href={href} prefetch={false}
      className="relative block min-w-0 overflow-hidden rounded-lg border bg-card py-2 ps-3.5 pe-2.5 text-sm shadow-xs outline-offset-2 hover:bg-table-hover">
      <span aria-hidden="true" className={cn("absolute inset-y-0 start-0 w-1", taskAppearance[column].accent)} />
      <span className="line-clamp-2 font-medium wrap-anywhere" title={task.title}>
        {flagged && <FlagIcon role="img" aria-label={`Ưu tiên ${priorities[task.priority].toLowerCase()}`} className="me-1 inline size-3.5 -translate-y-px fill-current text-task-overdue-accent" />}
        {task.title}
      </span>
      <span className="mt-1.5 flex items-end justify-between gap-2">
        <span className="flex min-w-0 flex-wrap items-center gap-1">
          {column === "done"
            ? task.completedAt && <span className="text-xs text-muted-foreground">Xong {formatDay(vietnamDay(new Date(task.completedAt)))}</span>
            : task.deadline && <TaskDeadlineBadge deadline={task.deadlineBucket} days={task.daysUntilDeadline ?? undefined} />}
          {(column === "overdue" || task.status === "paused") && <TaskStatusBadge status={task.status} />}
          {category && <Badge variant="outline" className="max-w-32"><span className="truncate">{category}</span></Badge>}
        </span>
        {assignee && <span role="img" aria-label={`Người thực hiện: ${assignee}`} title={assignee}
          className="grid size-6 shrink-0 place-items-center rounded-full bg-primary text-[0.625rem] font-semibold text-primary-foreground">{initials(assignee)}</span>}
      </span>
    </Link>
  )
}

/** Read-only board: each task sits in exactly one column; overdue tasks leave their status column. */
export function TaskKanban({ workspace, taskHref }: {
  workspace: Pick<TaskWorkspace, "tasks" | "categories" | "members">
  taskHref: (id: string) => string
}) {
  const categories = new Map(workspace.categories.map(({ id, name }) => [id, name]))
  const members = new Map(workspace.members.map(({ id, name }) => [id, name]))
  const sorted = [...workspace.tasks].sort(compareTaskGroups)

  return (
    <div role="group" aria-label="Bảng công việc theo trạng thái" className="grid min-w-0 items-start gap-3 @2xl:grid-cols-2 @5xl:grid-cols-4">
      {columns.map(({ id, title, empty, view }) => {
        const tasks = sorted.filter((task) => kanbanColumn(task) === id)
        if (id === "overdue") tasks.sort((a, b) => a.deadline.localeCompare(b.deadline))
        const { icon: Icon, background, foreground } = taskAppearance[id]
        const rest = tasks.length - columnLimit
        return (
          <section key={id} aria-labelledby={`kanban-${id}`} className="min-w-0 rounded-(--card-radius) border bg-muted/40 p-2.5 shadow-(--card-shadow)">
            <div className="mb-2 flex items-center justify-between gap-2 px-1">
              <h2 id={`kanban-${id}`} className={cn("flex min-w-0 items-center gap-1.5 text-sm font-semibold", foreground)}>
                <Icon className="size-4 shrink-0" aria-hidden="true" />{title}
              </h2>
              <Badge variant="outline" className={cn("min-w-6 border-transparent tabular-nums", background, foreground)}>{tasks.length}</Badge>
            </div>
            {tasks.length ? <ul className="space-y-2">
              {tasks.slice(0, columnLimit).map((task) => <li key={task.id}>
                <KanbanCard task={task} column={id} category={categories.get(task.categoryId)} assignee={members.get(task.assigneeId)} href={taskHref(task.id)} />
              </li>)}
            </ul> : <p className="rounded-lg border border-dashed px-2 py-4 text-center text-sm text-muted-foreground">{empty}</p>}
            {rest > 0 && <Link href={dashboardHref("task", view)} prefetch={false}
              className="mt-2 block rounded-md px-1 py-1 text-center text-xs font-medium text-muted-foreground hover:text-foreground hover:underline">
              Xem thêm {rest} việc
            </Link>}
          </section>
        )
      })}
    </div>
  )
}
