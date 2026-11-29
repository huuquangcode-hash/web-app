export async function register() {
  if (process.env.NEXT_RUNTIME !== "nodejs" || process.env.NEXT_PHASE === "phase-production-build" || process.env.VERCEL === "1") return

  const { processTaskReminders } = await import("./features/task/services/task-store")
  let running = false
  const scan = async () => {
    if (running) return
    running = true
    try {
      await processTaskReminders()
    } catch (error) {
      console.error("Không thể xử lý nhắc việc TASK.", error)
    } finally {
      running = false
    }
  }

  setTimeout(scan, 0).unref()
  setInterval(scan, 60_000).unref()
}
