import { timingSafeEqual } from "node:crypto"

import { processTaskReminders } from "@/features/task/services/task-store"

export function POST(request: Request) {
  const secret = process.env.TASK_REMINDER_SECRET
  if (!secret) return new Response(null, { status: 503 })
  const expected = Buffer.from(`Bearer ${secret}`)
  const received = Buffer.from(request.headers.get("authorization") ?? "")
  if (received.length !== expected.length || !timingSafeEqual(received, expected)) {
    return new Response(null, { status: 401 })
  }

  return Response.json({ created: processTaskReminders() }, { headers: { "Cache-Control": "no-store" } })
}
