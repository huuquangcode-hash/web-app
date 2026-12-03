"use client"

import { usePathname } from "next/navigation"
import { createContext, useCallback, useContext, useEffect, useRef, useState, type ReactNode } from "react"
import { toast } from "sonner"

import type { TaskCommand } from "../data/task-commands"
import type { TaskWorkspace } from "../data/task-schema"
import { loadTaskWorkspace, submitTaskCommand } from "../services/task-client"

const TaskWorkspaceContext = createContext<{
  workspace: TaskWorkspace | null
  message: string
  busy: boolean
  showSidebarCounts: () => void
  refresh: () => Promise<void>
  execute: (command: TaskCommand, files?: File[]) => Promise<boolean>
} | null>(null)

export function TaskWorkspaceProvider({ children, canReadTasks }: { children: ReactNode; canReadTasks: boolean }) {
  const pathname = usePathname()
  const [sidebarRequested, setSidebarRequested] = useState(false)
  const enabled = canReadTasks && (sidebarRequested || pathname === "/dashboard" ||
    pathname === "/dashboard/tong-quan/dashboard" || pathname === "/dashboard/tong-quan/thong-bao-nhac-viec" ||
    pathname.startsWith("/dashboard/task/"))
  const [workspace, setWorkspace] = useState<TaskWorkspace | null>(null)
  const [message, setMessage] = useState("")
  const [busy, setBusy] = useState(false)
  const writeInProgress = useRef(false)
  const generation = useRef(0)

  const refresh = useCallback(async (signal?: AbortSignal) => {
    if (writeInProgress.current) return
    const ticket = ++generation.current
    try {
      const next = await loadTaskWorkspace(signal)
      if (!signal?.aborted && ticket === generation.current) {
        setWorkspace(next)
        setMessage("")
      }
    } catch (error) {
      if (!signal?.aborted && ticket === generation.current) {
        setMessage(error instanceof Error ? error.message : "Không tải được công việc.")
      }
    }
  }, [])

  useEffect(() => {
    if (!enabled) return
    const controller = new AbortController()
    const update = () => { if (document.visibilityState === "visible") void refresh(controller.signal) }
    void Promise.resolve().then(() => {
      if (!controller.signal.aborted) return refresh(controller.signal)
    })
    const timer = window.setInterval(update, 60_000)
    document.addEventListener("visibilitychange", update)
    return () => {
      controller.abort()
      window.clearInterval(timer)
      document.removeEventListener("visibilitychange", update)
    }
  }, [enabled, refresh])

  async function execute(command: TaskCommand, files?: File[]) {
    if (writeInProgress.current) return false
    writeInProgress.current = true
    generation.current++
    setBusy(true)
    try {
      const result = await submitTaskCommand(command, files)
      setWorkspace(result.workspace)
      setMessage("")
      if (command.action !== "read") toast.success("Đã lưu thay đổi.")
      return true
    } catch (error) {
      toast.error(error instanceof Error ? error.message : "Không thể cập nhật công việc.")
      return false
    } finally {
      writeInProgress.current = false
      setBusy(false)
    }
  }

  return (
    <TaskWorkspaceContext.Provider value={{ workspace, message, busy, showSidebarCounts: () => setSidebarRequested(true), refresh, execute }}>
      {children}
    </TaskWorkspaceContext.Provider>
  )
}

export function useTaskWorkspace() {
  const value = useContext(TaskWorkspaceContext)
  if (!value) throw new Error("TaskWorkspaceProvider is required")
  return value
}
