import type { NextRequest } from "next/server"

import { maxAttachmentBytes, maxAttachmentCount, taskCommandSchema } from "@/features/task/data/task-commands"
import { taskError, taskRequestUser } from "@/features/task/services/task-request"
import { addTaskOption, copyTask, deleteTask, getTaskWorkspace, markTaskNotifications, saveTask, setTaskWarningDays, TaskStoreError } from "@/features/task/services/task-store"

export async function GET(request: NextRequest) {
  const user = await taskRequestUser(request)
  if (!user) return taskError("Phiên đã hết hạn. Hãy đăng nhập lại.", 401)

  try {
    return Response.json(getTaskWorkspace(user.uid), { headers: { "Cache-Control": "no-store" } })
  } catch (error) {
    console.error("Không thể tải dữ liệu TASK.", error)
    return taskError("Máy chủ không tải được dữ liệu công việc. Hãy thử tải lại.", 500)
  }
}

export async function POST(request: NextRequest) {
  if (request.headers.get("x-task-request") !== "1") return taskError("Yêu cầu không hợp lệ.", 403)
  const user = await taskRequestUser(request)
  if (!user) return taskError("Phiên đã hết hạn. Hãy đăng nhập lại.", 401)

  const maxRequestBytes = maxAttachmentBytes * maxAttachmentCount + 128 * 1024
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
  if (files.length > maxAttachmentCount || files.some((file) => !file.size || file.size > maxAttachmentBytes)) {
    return taskError("Chọn tối đa 4 tệp, mỗi tệp từ 1 byte đến 5 MB.", 413)
  }

  const command = parsed.data
  let taskId: string | undefined
  try {
    switch (command.action) {
      case "save": {
        const uploads = await Promise.all(files.map(async (file) => ({
          name: file.name.replace(/[\r\n\x00-\x1f]/g, "_").slice(0, 180) || "tep-dinh-kem",
          bytes: new Uint8Array(await file.arrayBuffer()),
        })))
        taskId = saveTask(user, command.input, uploads, command.removed, command.current?.id, command.current?.updatedAt)
        break
      }
      case "delete":
        deleteTask(user.uid, command.id, command.updatedAt)
        break
      case "copy":
        taskId = copyTask(user, command.id)
        break
      case "option":
        addTaskOption(user.uid, command.kind, command.name)
        break
      case "settings":
        setTaskWarningDays(user.uid, command.days)
        break
      case "read":
        markTaskNotifications(user.uid, command.id)
        break
    }
    return Response.json({ taskId, workspace: getTaskWorkspace(user.uid) }, { headers: { "Cache-Control": "no-store" } })
  } catch (error) {
    if (error instanceof TaskStoreError) return taskError(error.message, error.status)
    console.error("Không thể hoàn tất yêu cầu TASK.", { action: command.action, error })
    return taskError("Máy chủ gặp lỗi khi cập nhật công việc. Hãy tải lại danh sách để kiểm tra kết quả.", 500)
  }
}
