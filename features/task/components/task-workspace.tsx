"use client"

import { CircleAlertIcon, PlusIcon, RefreshCwIcon } from "lucide-react"
import Link from "next/link"
import { useCallback, useEffect, useRef, useState } from "react"
import { toast } from "sonner"

import { Alert, AlertDescription } from "@/components/ui/alert"
import { Button } from "@/components/ui/button"
import { SiteHeader } from "@/components/site-header"

import type { TaskCommand } from "../data/task-commands"
import { isApproaching } from "../data/task-dates"
import type { TaskView, TaskWorkspace as Workspace } from "../data/task-schema"
import { loadTaskWorkspace, submitTaskCommand } from "../services/task-client"
import { TaskCalendar } from "./task-calendar"
import { TaskEditor, type TaskEditorSelection } from "./task-editor"
import { TaskOverview } from "./task-overview"
import { TaskSettings, WarningSettings } from "./task-settings"
import { TaskTable } from "./task-table"

export function TaskWorkspace({ view, title, statusFilter = "", deadlineFilter = "" }: { view: string; title: string; statusFilter?: string; deadlineFilter?: string }) {
  const [workspace, setWorkspace] = useState<Workspace | null>(null)
  const [message, setMessage] = useState("")
  const [busy, setBusy] = useState(false)
  const [editor, setEditor] = useState<TaskEditorSelection | null>(null)
  const writeInProgress = useRef(false)
  const generation = useRef(0)

  const refresh = useCallback(async (signal?: AbortSignal) => {
    if (writeInProgress.current) return
    const ticket = ++generation.current
    try {
      const next = await loadTaskWorkspace(signal)
      if (!signal?.aborted && ticket === generation.current) {
        setWorkspace(next)
        setMessage("")
      }
    } catch (error) {
      if (!signal?.aborted && ticket === generation.current) {
        setMessage(error instanceof Error ? error.message : "Không tải được công việc.")
      }
    }
  }, [])

  useEffect(() => {
    const controller = new AbortController()
    const update = () => { if (document.visibilityState === "visible") void refresh(controller.signal) }
    void Promise.resolve().then(() => {
      if (!controller.signal.aborted) return refresh(controller.signal)
    })
    const timer = window.setInterval(update, 60_000)
    document.addEventListener("visibilitychange", update)
    return () => {
      controller.abort()
      window.clearInterval(timer)
      document.removeEventListener("visibilitychange", update)
    }
  }, [refresh])

  async function execute(command: TaskCommand, files?: File[]) {
    if (writeInProgress.current) return false
    writeInProgress.current = true
    generation.current++
    setBusy(true)
    try {
      const result = await submitTaskCommand(command, files)
      setWorkspace(result.workspace)
      setMessage("")
      if (command.action !== "read") toast.success("Đã lưu thay đổi.")
      return true
    } catch (error) {
      toast.error(error instanceof Error ? error.message : "Không thể cập nhật công việc.")
      return false
    } finally {
      writeInProgress.current = false
      setBusy(false)
    }
  }

  const openTask = useCallback((task: TaskView) => setEditor({ task }), [])
  const tasks = workspace?.tasks.filter((task) => {
    switch (view) {
      case "ke-hoach": return task.status !== "done"
      case "sap-toi": return isApproaching(task, workspace.warningDays)
      case "qua-han": return task.deadlineBucket === "overdue"
      case "hoan-thanh": return task.status === "done"
      case "dang-lam": return task.status === "doing"
      default: return true
    }
  }) ?? []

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
        {workspace && view === "danh-muc" && <TaskSettings workspace={workspace} execute={execute} />}
        {workspace && view === "lich" && <TaskCalendar workspace={workspace} onCreate={(day) => setEditor({ day })} onOpen={(task, reschedule) => setEditor({ task, reschedule })} />}
        {workspace && !["tong-quan", "danh-muc", "lich"].includes(view) && (
          <>
            {view === "sap-toi" && <WarningSettings key={workspace.warningDays} days={workspace.warningDays} execute={execute} />}
            <TaskTable key={`${view}:${statusFilter}:${deadlineFilter}`} workspace={workspace} tasks={tasks} planning={view === "ke-hoach"} initialStatus={statusFilter} initialDeadline={deadlineFilter} onOpen={openTask} />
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
