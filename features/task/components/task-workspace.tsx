"use client"

import { CircleAlertIcon, PlusIcon, RefreshCwIcon } from "lucide-react"
import Link from "next/link"
import { useCallback, useState } from "react"

import { Alert, AlertDescription } from "@/components/ui/alert"
import { Button } from "@/components/ui/button"
import { SiteHeader } from "@/components/site-header"

import { matchesTaskList } from "../data/task-lists"
import type { TaskView } from "../data/task-schema"
import { useTaskWorkspace } from "./task-workspace-provider"
import { TaskCalendar } from "./task-calendar"
import { TaskEditor, type TaskEditorSelection } from "./task-editor"
import { TaskOverview } from "./task-overview"
import { TaskSettings, WarningSettings } from "./task-settings"
import { TaskTable } from "./task-table"

export function TaskWorkspace({ view, title, statusFilter = "", deadlineFilter = "" }: { view: string; title: string; statusFilter?: string; deadlineFilter?: string }) {
  const { workspace, message, busy, refresh, execute } = useTaskWorkspace()
  const [editor, setEditor] = useState<TaskEditorSelection | null>(null)

  const openTask = useCallback((task: TaskView) => setEditor({ task }), [])
  const tasks = workspace ? workspace.tasks.filter((task) => matchesTaskList(task, view, workspace.warningDays)) : []

  return (
    <>
      <SiteHeader section="Nhiệm vụ - TASK" />
      <div className="mx-auto w-full max-w-7xl space-y-5 p-4 md:p-8">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <h1 className="text-2xl font-semibold tracking-tight md:text-3xl">{title}</h1>
          <div className="flex gap-2">
            {view === "tong-quan" && <Button variant="outline" asChild><Link href="/dashboard/task/tat-ca">Xem danh sách</Link></Button>}
            <Button variant="outline" size="icon" aria-label="Tải lại công việc" onClick={() => void refresh()} disabled={busy}><RefreshCwIcon /></Button>
            <Button disabled={!workspace || busy} onClick={() => setEditor({})}><PlusIcon /> Tạo công việc</Button>
          </div>
        </div>

        {message && (
          <Alert variant="destructive">
            <CircleAlertIcon aria-hidden="true" />
            <AlertDescription>{message}</AlertDescription>
          </Alert>
        )}
        {!workspace && !message && <p role="status" className="text-sm text-muted-foreground">Đang tải công việc…</p>}
        {workspace && view === "tong-quan" && <TaskOverview workspace={workspace} busy={busy} onOpen={openTask} execute={execute} />}
        {workspace && view === "danh-muc" && <TaskSettings workspace={workspace} execute={execute} busy={busy} />}
        {workspace && view === "lich" && <TaskCalendar workspace={workspace} onCreate={(day) => setEditor({ day })} onOpen={(task, reschedule) => setEditor({ task, reschedule })} />}
        {workspace && !["tong-quan", "danh-muc", "lich"].includes(view) && (
          <>
            {view === "sap-toi" && <WarningSettings key={workspace.warningDays} days={workspace.warningDays} execute={execute} />}
            <TaskTable key={`${view}:${statusFilter}:${deadlineFilter}`} workspace={workspace} tasks={tasks} planning={view === "ke-hoach"} initialStatus={statusFilter} initialDeadline={deadlineFilter} onOpen={openTask} completion={view === "tat-ca" ? { busy, update: (task, completed) => void execute({ action: "completion", id: task.id, updatedAt: task.updatedAt, completed }) } : undefined} />
          </>
        )}
        {workspace && editor && <TaskEditor
          key={editor.task?.id ?? "new"}
          selection={editor}
          categories={workspace.categories}
          members={workspace.members}
          today={workspace.today}
          busy={busy}
          onClose={() => setEditor(null)}
          onSave={async (input, files, removed) => {
            const current = editor.task && { id: editor.task.id, updatedAt: editor.task.updatedAt }
            if (await execute({ action: "save", input, removed, current }, files)) setEditor(null)
          }}
          onCopy={async () => {
            if (editor.task && await execute({ action: "copy", id: editor.task.id })) setEditor(null)
          }}
          onDelete={async () => {
            if (editor.task && await execute({ action: "delete", id: editor.task.id, updatedAt: editor.task.updatedAt })) setEditor(null)
          }}
        />}
      </div>
    </>
  )
}
