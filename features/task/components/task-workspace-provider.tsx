"use client"

import { usePathname } from "next/navigation"
import { createContext, useCallback, useContext, useEffect, useMemo, useRef, useState, type ReactNode } from "react"
import { toast } from "sonner"

import type { TaskCommand } from "../data/task-commands"
import type { TaskWorkspace } from "../data/task-schema"
import { loadTaskWorkspace, submitTaskCommand } from "../services/task-client"

const pollIntervalMs = 60_000
const visibilityCooldownMs = 20_000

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
  const lastFetchedAt = useRef(0)

  const refresh = useCallback(async (signal?: AbortSignal) => {
    if (writeInProgress.current) return
    const ticket = ++generation.current
    try {
      const next = await loadTaskWorkspace(signal)
      if (!signal?.aborted && ticket === generation.current) {
        lastFetchedAt.current = Date.now()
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
    const poll = () => { if (document.visibilityState === "visible") void refresh(controller.signal) }
    const onVisibilityChange = () => {
      if (document.visibilityState === "visible" && Date.now() - lastFetchedAt.current >= visibilityCooldownMs) {
        void refresh(controller.signal)
      }
    }
    void Promise.resolve().then(() => {
      if (!controller.signal.aborted) return refresh(controller.signal)
    })
    const timer = window.setInterval(poll, pollIntervalMs)
    document.addEventListener("visibilitychange", onVisibilityChange)
    return () => {
      controller.abort()
      window.clearInterval(timer)
      document.removeEventListener("visibilitychange", onVisibilityChange)
    }
  }, [enabled, refresh])

  const showSidebarCounts = useCallback(() => {
    setSidebarRequested(true)
  }, [])

  const execute = useCallback(async (command: TaskCommand, files?: File[]) => {
    if (writeInProgress.current) return false
    writeInProgress.current = true
    generation.current++
    setBusy(true)
    try {
      const result = await submitTaskCommand(command, files)
      lastFetchedAt.current = Date.now()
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
  }, [])

  const value = useMemo(
    () => ({ workspace, message, busy, showSidebarCounts, refresh, execute }),
    [workspace, message, busy, showSidebarCounts, refresh, execute],
  )

  return (
    <TaskWorkspaceContext.Provider value={value}>
      {children}
    </TaskWorkspaceContext.Provider>
  )
}

export function useTaskWorkspace() {
  const value = useContext(TaskWorkspaceContext)
  if (!value) throw new Error("TaskWorkspaceProvider is required")
  return value
}
