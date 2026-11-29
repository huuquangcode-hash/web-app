import { timingSafeEqual } from "node:crypto"

import { taskFirestoreError } from "@/features/task/services/task-request"
import { processTaskReminders } from "@/features/task/services/task-store"

export async function POST(request: Request) {
  const secret = process.env.TASK_REMINDER_SECRET
  if (!secret) return new Response(null, { status: 503 })
  const expected = Buffer.from(`Bearer ${secret}`)
  const received = Buffer.from(request.headers.get("authorization") ?? "")
  if (received.length !== expected.length || !timingSafeEqual(received, expected)) {
    return new Response(null, { status: 401 })
  }

  try {
    return Response.json({ created: await processTaskReminders() }, { headers: { "Cache-Control": "no-store" } })
  } catch (error) {
    return taskFirestoreError("reminders", error, "Không thể xử lý nhắc việc. Hãy thử lại.")
  }
}
