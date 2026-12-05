"use client"

import { CircleAlertIcon, PlusIcon, RefreshCwIcon } from "lucide-react"
import Link from "next/link"
import { useCallback, useState } from "react"

import { Alert, AlertDescription } from "@/components/ui/alert"
import { AlertDialog, AlertDialogAction, AlertDialogCancel, AlertDialogContent, AlertDialogDescription, AlertDialogFooter, AlertDialogHeader, AlertDialogTitle, AlertDialogTrigger } from "@/components/ui/alert-dialog"
import { Button } from "@/components/ui/button"
import { DashboardModulePage } from "@/features/shared/components/dashboard-module-page"

import { matchesTaskList } from "../data/task-lists"
import type { TaskView } from "../data/task-schema"
import { useTaskWorkspace } from "./task-workspace-provider"
import { TaskCalendar } from "./task-calendar"
import { TaskEditor, type TaskEditorSelection } from "./task-editor"
import { TaskNotifications, TaskOverview } from "./task-overview"
import { TaskSettings, WarningSettings } from "./task-settings"
import { TaskTable } from "./task-table"

type TaskPermissions = Record<"create" | "settings" | "members" | "export" | "removeFile" | "update" | "delete", boolean> & {
  updateRecords: string[]; deleteRecords: string[]; exportRecords: string[]; removeFileRecords: string[]
}

export function TaskWorkspace({ view, title, section = "Nhiệm vụ - TASK", statusFilter = "", deadlineFilter = "", searchFilter = "", permissions }: {
  view: string; title: string; section?: string; statusFilter?: string; deadlineFilter?: string; searchFilter?: string; permissions: TaskPermissions
}) {
  const { workspace, message, busy, refresh, execute } = useTaskWorkspace()
  const [editor, setEditor] = useState<TaskEditorSelection | null>(null)

  const openTask = useCallback((task: TaskView) => setEditor({ task }), [])
  const tasks = workspace ? workspace.tasks.filter((task) => matchesTaskList(task, view, workspace)) : []
  const showTable = !["tong-quan", "danh-muc", "lich", "nhac-viec"].includes(view)
  const allowsUpdate = (task: TaskView) => permissions.update || permissions.updateRecords.includes(task.id)
  const allowsDelete = (task: TaskView) => permissions.delete || permissions.deleteRecords.includes(task.id)

  return (
    <DashboardModulePage section={section} title={title} fillHeight={!!workspace && showTable} actions={
          <div className="flex flex-wrap items-center gap-2">
            {view === "tong-quan" && <Button variant="outline" asChild><Link href="/dashboard/task/tat-ca">Xem danh sách</Link></Button>}
            <Button variant="outline" size="icon" aria-label="Tải lại công việc" onClick={() => void refresh()} disabled={busy}><RefreshCwIcon /></Button>
            {view !== "nhac-viec" && permissions.create && <Button disabled={!workspace || busy} onClick={() => setEditor({})}><PlusIcon /> Tạo công việc</Button>}
          </div>
    }>

        {message && (
          <Alert variant="destructive" className={showTable ? "mb-2 shrink-0" : undefined}>
            <CircleAlertIcon aria-hidden="true" />
            <AlertDescription>{message}</AlertDescription>
          </Alert>
        )}
        {!workspace && !message && <p role="status" className="text-sm text-muted-foreground">Đang tải công việc…</p>}
        {workspace && view === "tong-quan" && <>
          <TaskOverview workspace={workspace} busy={busy} onOpen={openTask} execute={execute} canMarkRead={permissions.update} />
          {!!workspace.trash?.length && <section className="space-y-2 rounded-lg border p-4">
            <h2 className="font-semibold">Thùng rác</h2>
            {workspace.trash.map((task) => <div key={task.id} className="flex flex-wrap items-center justify-between gap-2">
              <span>{task.title}</span>
              <div className="flex flex-wrap gap-2">
                {task.canRestore !== false && <Button variant="outline" size="sm" disabled={busy} onClick={() => void execute({ action: "restore", id: task.id })}>Khôi phục</Button>}
                {task.canPurge && <AlertDialog>
                  <AlertDialogTrigger asChild><Button variant="destructive" size="sm" disabled={busy}>Xóa vĩnh viễn</Button></AlertDialogTrigger>
                  <AlertDialogContent>
                    <AlertDialogHeader>
                      <AlertDialogTitle>Xóa vĩnh viễn công việc?</AlertDialogTitle>
                      <AlertDialogDescription>Công việc “{task.title}” và các tệp đính kèm của công việc này sẽ không thể khôi phục.</AlertDialogDescription>
                    </AlertDialogHeader>
                    <AlertDialogFooter>
                      <AlertDialogCancel>Hủy</AlertDialogCancel>
                      <AlertDialogAction variant="destructive" disabled={busy}
                        onClick={() => void execute({ action: "purge", id: task.id, deletedAt: task.deletedAt })}>Xóa vĩnh viễn</AlertDialogAction>
                    </AlertDialogFooter>
                  </AlertDialogContent>
                </AlertDialog>}
              </div>
            </div>)}
          </section>}
        </>}
        {workspace && view === "nhac-viec" && <TaskNotifications workspace={workspace} busy={busy} onOpen={openTask} execute={execute} canMarkRead={permissions.update} />}
        {workspace && view === "danh-muc" && <TaskSettings workspace={workspace} execute={execute} busy={busy} permissions={permissions} />}
        {workspace && view === "lich" && <TaskCalendar workspace={workspace}
          onCreate={permissions.create ? (day) => setEditor({ day }) : undefined}
          onOpen={(task, reschedule) => setEditor({ task, reschedule: allowsUpdate(task) ? reschedule : undefined })}
        />}
        {workspace && showTable && (
          <>
            {view === "ke-hoach" && workspace.sharedOverview && (
              <section aria-label="Lịch chung" className="space-y-1 rounded-lg border p-4">
                <h2 className="font-semibold">Lịch chung</h2>
                <p className="text-sm text-muted-foreground"><strong className="text-foreground">{workspace.sharedOverview.upcomingCount}</strong> công việc sắp tới</p>
              </section>
            )}
            {view === "ke-hoach" && workspace.sharedOverview && <h2 className="font-semibold">Công việc của tôi</h2>}
            {view === "sap-toi" && permissions.settings && <div className="mb-2 shrink-0">
              <WarningSettings key={workspace.warningDays} days={workspace.warningDays} execute={execute} />
            </div>}
            <TaskTable key={JSON.stringify([view, statusFilter, deadlineFilter, searchFilter])} workspace={workspace} tasks={tasks} planning={view === "ke-hoach"}
              showAll={view === "tat-ca"} initialStatus={statusFilter} initialDeadline={deadlineFilter} initialQuery={searchFilter} onOpen={openTask}
              completion={view === "tat-ca" ? { busy, allowed: allowsUpdate, update: (task, completed) =>
                void execute({ action: "completion", id: task.id, updatedAt: task.updatedAt, completed }) } : undefined}
            />
          </>
        )}
        {workspace && editor && <TaskEditor
          key={editor.task?.id ?? "new"}
          selection={editor}
          categories={workspace.categories}
          members={workspace.members}
          today={workspace.today}
          busy={busy}
          editable={editor.task ? allowsUpdate(editor.task) : permissions.create}
          canCopy={permissions.create}
          canDelete={!!editor.task && allowsDelete(editor.task)}
          canDownload={permissions.export || !!editor.task && permissions.exportRecords.includes(editor.task.id)}
          canRemoveFile={permissions.removeFile || !!editor.task && permissions.removeFileRecords.includes(editor.task.id)}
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
    </DashboardModulePage>
  )
}
