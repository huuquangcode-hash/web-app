import type { TaskCommand } from "../data/task-commands"
import type { TaskWorkspace } from "../data/task-schema"

async function parseResponse<T>(response: Response): Promise<T> {
  if (response.status === 401) {
    window.location.replace("/login")
    throw new Error("Phiên đã hết hạn.")
  }
  const result = await response.json().catch(() => null)
  if (!response.ok || result === null) throw new Error(result?.error ?? "Không thể cập nhật công việc. Vui lòng thử lại.")
  return result as T
}

export async function loadTaskWorkspace(signal?: AbortSignal) {
  return parseResponse<TaskWorkspace>(await fetch("/api/tasks", { cache: "no-store", signal }))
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

  return parseResponse<{ workspace: TaskWorkspace; taskId?: string }>(await fetch("/api/tasks", { method: "POST", headers, body }))
}
