"use client"

import { XIcon } from "lucide-react"
import { useCallback, useRef, useState } from "react"
import { toast } from "sonner"

import { Button } from "@/components/ui/button"

import type { VisionProgress } from "../services/vision-client"

export type AgentProgressState = VisionProgress & { label: string }

/** Chạy một việc của agent có thanh tiến trình và nút Dừng; lỗi được báo bằng toast. Trả về true khi chạy xong. */
export function useAgentTask() {
  const [progress, setProgress] = useState<AgentProgressState | null>(null)
  const abort = useRef<AbortController | null>(null)

  const runTask = useCallback(async (
    label: string, total: number, work: (signal: AbortSignal, report: (value: VisionProgress) => void) => Promise<void>,
  ) => {
    const controller = new AbortController()
    abort.current = controller
    setProgress({ label, done: 0, total })
    try {
      await work(controller.signal, (value) => setProgress({ ...value, label }))
      return true
    } catch (error) {
      if (error instanceof DOMException && error.name === "AbortError") toast.info("Đã dừng; giữ lại phần đã xử lý.")
      else toast.error(error instanceof Error ? error.message : "Agent gặp lỗi.")
      return false
    } finally {
      abort.current = null
      setProgress(null)
    }
  }, [])

  return { progress, runTask, stop: () => abort.current?.abort() }
}

export function AgentProgress({ progress, onStop }: { progress: AgentProgressState | null; onStop: () => void }) {
  if (!progress) return null
  return (
    <div className="space-y-1.5 rounded-md border border-primary/30 bg-primary/5 p-3 text-xs">
      <div className="flex items-center justify-between gap-2">
        <span>
          {progress.label} — {progress.done}/{progress.total}
          {progress.waiting && ` · Gemini hết lượt gọi hoặc quá tải, chờ ${progress.waiting} giây rồi thử lại`}
        </span>
        <Button size="xs" variant="ghost" onClick={onStop}><XIcon /> Dừng</Button>
      </div>
      <div className="h-1.5 overflow-hidden rounded-full bg-muted">
        <div className="h-full bg-primary transition-[width]" style={{ width: `${Math.round((progress.done / Math.max(1, progress.total)) * 100)}%` }} />
      </div>
    </div>
  )
}
