import { setTimeout } from "node:timers/promises"

const secret = process.env.TASK_REMINDER_SECRET
if (!secret) {
  console.error("Thiếu TASK_REMINDER_SECRET.")
  process.exit(1)
}

const endpoint = new URL("/api/tasks/reminders", process.env.TASK_APP_URL || "http://localhost:3000")
const watch = process.argv.includes("--watch")

do {
  try {
    const response = await fetch(endpoint, {
      method: "POST",
      headers: { Authorization: `Bearer ${secret}` },
      redirect: "error",
      signal: AbortSignal.timeout(30_000),
    })
    if (!response.ok) throw new Error(`HTTP ${response.status}`)

    const { created } = await response.json()
    if (created || !watch) console.log(`Đã tạo ${created} thông báo.`)
  } catch (error) {
    console.error(`Lỗi xử lý nhắc việc: ${error.message}`)
    if (!watch) process.exit(1)
  }

  if (watch) await setTimeout(60_000)
} while (watch)
