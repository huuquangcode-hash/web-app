export async function register() {
  if (process.env.NEXT_RUNTIME !== "nodejs" || process.env.NEXT_PHASE === "phase-production-build") return

  const { processTaskReminders } = await import("./features/task/services/task-store")
  const scan = () => {
    try {
      processTaskReminders()
    } catch (error) {
      console.error("Không thể xử lý nhắc việc TASK.", error)
    }
  }

  setTimeout(scan, 0).unref()
  setInterval(scan, 60_000).unref()
}
