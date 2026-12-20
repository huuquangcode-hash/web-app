import type { NextRequest } from "next/server"

import { can, canOpenAnyArea, isSystemReadOnly, type Access, type Permission } from "@/features/system/data/access"
import { taskApiAreas } from "@/features/system/data/areas"
import { getAccess, personalWorkspaceTarget, writeAudit } from "@/features/system/services/access-store"
import { taskRecordFilter, taskScope as personal } from "@/features/task/data/task-access"
import { isValidTaskUpload, maxUploadBytes, taskCommandSchema, taskUploadLimitMessage } from "@/features/task/data/task-commands"
import { taskError, taskFirestoreError, taskRequestUser } from "@/features/task/services/task-request"
import { addTaskOption, copyTask, deleteTask, deleteTaskCategory, getTaskWorkspace, markTaskNotifications, purgeTask, renameTaskCategory, restoreTask, saveTask, setTaskCompleted, setTaskWarningDays } from "@/features/task/services/task-store"

const taskPermissions = {
  delete: "delete", restore: "restore", purge: "delete.permanent", copy: "create", completion: "update",
  "rename-category": "update", "delete-category": "delete", settings: "settings.manage", read: "update",
} satisfies Record<string, Permission>

async function denied(uid: string, action: string, subject = "") {
  await writeAudit(uid, `task.${action}`, subject, subject ? { ...personal, record: subject } : personal, "denied").catch(console.error)
  return taskError("Bạn chưa được cấp quyền cho thao tác này.", 403)
}

function loadWorkspace(access: Access, read: ReturnType<typeof taskRecordFilter>, syncReminders = true) {
  const { owner, readOnly } = personalWorkspaceTarget(access)
  return getTaskWorkspace(owner, new Date(), {
    read,
    restore: readOnly ? [] : taskRecordFilter(access, "restore"),
    purge: readOnly ? [] : taskRecordFilter(access, "delete.permanent"),
    readOnly,
    syncReminders,
  })
}

export async function GET(request: NextRequest) {
  const user = await taskRequestUser(request)
  if (!user) return taskError("Phiên đã hết hạn. Hãy đăng nhập lại.", 401)

  try {
    const access = await getAccess(user)
    const read = taskRecordFilter(access, "read")
    if (!canOpenAnyArea(access, taskApiAreas) || read?.length === 0) return denied(user.uid, "view")
    return Response.json(await loadWorkspace(access, read), { headers: { "Cache-Control": "no-store" } })
  } catch (error) {
    return taskFirestoreError("load", error, "Máy chủ không tải được dữ liệu công việc. Hãy thử tải lại.")
  }
}

export async function POST(request: NextRequest) {
  if (request.headers.get("x-task-request") !== "1") return taskError("Yêu cầu không hợp lệ.", 403)
  const user = await taskRequestUser(request)
  if (!user) return taskError("Phiên đã hết hạn. Hãy đăng nhập lại.", 401)

  const maxRequestBytes = maxUploadBytes + 128 * 1024
  if (Number(request.headers.get("content-length")) > maxRequestBytes) {
    return taskError("Tệp vượt giới hạn tải lên.", 413)
  }

  let raw: unknown
  let files: File[] = []
  try {
    if (request.headers.get("content-type")?.startsWith("multipart/form-data")) {
      const form = await request.formData()
      raw = JSON.parse(String(form.get("command")))
      files = form.getAll("attachments").filter((file): file is File => file instanceof File)
    } else {
      raw = await request.json()
    }
  } catch {
    return taskError("Dữ liệu gửi lên không hợp lệ.", 400)
  }

  const parsed = taskCommandSchema.safeParse(raw)
  if (!parsed.success) return taskError(parsed.error.issues[0].message, 400)
  if (!isValidTaskUpload(files)) {
    return taskError(taskUploadLimitMessage, 413)
  }

  const command = parsed.data
  let taskId: string | undefined
  try {
    const access = await getAccess(user)
    const read = taskRecordFilter(access, "read")
    const permission = command.action === "save" ? (command.current ? "update" : "create")
      : command.action === "option" ? (command.kind === "member" ? "members.manage" : "create")
      : taskPermissions[command.action]
    const record = command.action === "save" ? command.current?.id : "id" in command ? command.id : undefined
    const recordAction = command.action === "save" || ["delete", "restore", "purge", "copy", "completion"].includes(command.action)
    const target = record && recordAction ? { ...personal, record } : personal
    if (isSystemReadOnly(access) || !canOpenAnyArea(access, taskApiAreas) || !can(access, "read", target) || !can(access, permission, target) ||
      (command.action === "copy" && !can(access, "create", personal)) ||
      (command.action === "save" && command.removed.length > 0 && !can(access, "delete.permanent", target))) {
      return denied(user.uid, command.action, record)
    }
    const { owner } = personalWorkspaceTarget(access)
    switch (command.action) {
      case "save": {
        const uploads = await Promise.all(files.map(async (file) => ({
          name: file.name.replace(/[\r\n\x00-\x1f]/g, "_").slice(0, 180) || "tep-dinh-kem",
          bytes: new Uint8Array(await file.arrayBuffer()),
        })))
        taskId = await saveTask(owner, user, command.input, uploads, command.removed, command.current?.id, command.current?.updatedAt)
        break
      }
      case "delete":
        await deleteTask(owner, command.id, command.updatedAt, user.uid)
        break
      case "restore":
        await restoreTask(owner, command.id, user.uid)
        break
      case "purge":
        await purgeTask(owner, command.id, command.deletedAt, user.uid)
        break
      case "copy":
        taskId = await copyTask(owner, user, command.id)
        break
      case "completion":
        await setTaskCompleted(owner, command.id, command.updatedAt, command.completed)
        break
      case "option":
        await addTaskOption(owner, command.kind, command.name)
        break
      case "rename-category":
        await renameTaskCategory(owner, command.id, command.name)
        break
      case "delete-category":
        await deleteTaskCategory(owner, command.id)
        break
      case "settings":
        await setTaskWarningDays(owner, command.days, user.uid)
        break
      case "read":
        await markTaskNotifications(owner, command.id)
        break
    }
    const syncReminders = command.action === "save" || command.action === "copy" || command.action === "restore" || command.action === "completion"
    return Response.json({ taskId, workspace: await loadWorkspace(access, read, syncReminders) }, { headers: { "Cache-Control": "no-store" } })
  } catch (error) {
    return taskFirestoreError(command.action, error, "Máy chủ gặp lỗi khi cập nhật công việc. Hãy tải lại danh sách để kiểm tra kết quả.")
  }
}
