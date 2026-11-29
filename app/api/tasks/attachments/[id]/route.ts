import type { NextRequest } from "next/server"

import { taskIdSchema } from "@/features/task/data/task-commands"
import { taskError, taskFirestoreError, taskRequestUser } from "@/features/task/services/task-request"
import { getTaskAttachment } from "@/features/task/services/task-store"

export async function GET(request: NextRequest, { params }: RouteContext<"/api/tasks/attachments/[id]">) {
  const user = await taskRequestUser(request)
  if (!user) return taskError("Phiên đã hết hạn. Hãy đăng nhập lại.", 401)
  const { id } = await params
  if (!taskIdSchema.safeParse(id).success) return taskError("Không tìm thấy tệp.", 404)

  try {
    const file = await getTaskAttachment(user.uid, id)
    if (!file) return taskError("Không tìm thấy tệp.", 404)
    const body = new ReadableStream<Uint8Array>({
      start(controller) {
        controller.enqueue(file.bytes)
        controller.close()
      },
    })
    return new Response(body, {
      headers: {
        "Content-Type": "application/octet-stream",
        "Content-Disposition": `attachment; filename*=UTF-8''${encodeURIComponent(file.name.toWellFormed()).replace(/['()*]/g, (char) => "%" + char.charCodeAt(0).toString(16))}`,
        "X-Content-Type-Options": "nosniff",
        "Cache-Control": "private, no-store",
      },
    })
  } catch (error) {
    return taskFirestoreError("attachment", error, "Máy chủ không tải được tệp đính kèm.")
  }
}
