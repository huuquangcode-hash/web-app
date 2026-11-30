import type { TaskCommand } from "../data/task-commands"
import type { TaskWorkspace } from "../data/task-schema"

async function parseResponse<T>(response: Response, operation: "tải" | "cập nhật"): Promise<T> {
  if (response.status === 401) {
    window.location.replace("/login")
    throw new Error("Phiên đã hết hạn.")
  }
  if (response.status === 403 && operation === "tải") {
    window.location.replace("/dashboard")
    throw new Error("Bạn chưa được cấp quyền xem công việc.")
  }
  const result = await response.json().catch(() => null)
  if (!response.ok || result === null) {
    throw new Error(result?.error ?? `Không thể ${operation} công việc. API TASK trả về phản hồi không hợp lệ (HTTP ${response.status}).`)
  }
  return result as T
}

export async function loadTaskWorkspace(signal?: AbortSignal) {
  return parseResponse<TaskWorkspace>(await fetch("/api/tasks", { cache: "no-store", signal }), "tải")
}

export async function submitTaskCommand(command: TaskCommand, files: File[] = []) {
  const headers = new Headers({ "x-task-request": "1" })
  let body: string | FormData = JSON.stringify(command)
  if (files.length) {
    body = new FormData()
    body.set("command", JSON.stringify(command))
    for (const file of files) body.append("attachments", file)
  } else {
    headers.set("Content-Type", "application/json")
  }

  return parseResponse<{ workspace: TaskWorkspace; taskId?: string }>(await fetch("/api/tasks", { method: "POST", headers, body }), "cập nhật")
}
