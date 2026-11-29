import type { NextRequest } from "next/server"

import { taskError, taskRequestUser } from "@/features/task/services/task-request"
import { getTaskAttachment } from "@/features/task/services/task-store"

export async function GET(request: NextRequest, { params }: RouteContext<"/api/tasks/attachments/[id]">) {
  const user = await taskRequestUser(request)
  if (!user) return taskError("Phiên đã hết hạn. Hãy đăng nhập lại.", 401)
  const { id } = await params
  const file = getTaskAttachment(user.uid, id)
  if (!file) return taskError("Không tìm thấy tệp.", 404)

  return new Response(Uint8Array.from(file.bytes), {
    headers: {
      "Content-Type": "application/octet-stream",
      "Content-Disposition": `attachment; filename*=UTF-8''${encodeURIComponent(file.name.toWellFormed()).replace(/['()*]/g, (char) => "%" + char.charCodeAt(0).toString(16))}`,
      "X-Content-Type-Options": "nosniff",
      "Cache-Control": "private, no-store",
    },
  })
}
