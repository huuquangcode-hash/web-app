"use client"

import { BellRingIcon } from "lucide-react"
import { useEffect, useState } from "react"
import { toast } from "sonner"

import { Button } from "@/components/ui/button"
import { familyReminders, type FamilyWorkspace } from "@/features/personal/data/family"
import type { TaskWorkspace } from "@/features/task/data/task-schema"
import { dashboardHref } from "@/lib/dashboard-navigation"

type Reminder = { key: string; title: string; body: string; href: string }

const shownPrefix = "browser-reminder:"
const promptKey = "browser-reminder:prompted"
const recheckMs = 60 * 60_000

function supported() {
  return typeof window !== "undefined" && "Notification" in window
}

/** Ask for permission; must be called from a click so every browser shows the prompt. */
export async function enableBrowserNotifications() {
  if (!supported()) {
    toast.error("Trình duyệt này không hỗ trợ thông báo đẩy.")
    return "unsupported" as const
  }
  const result = await Notification.requestPermission()
  if (result === "granted") toast.success("Đã bật thông báo trên trình duyệt.")
  else if (result === "denied") toast.error("Thông báo đang bị chặn. Hãy cho phép trong cài đặt trang của trình duyệt.")
  return result
}

async function quietJson<T>(url: string) {
  try {
    const response = await fetch(url, { cache: "no-store" })
    return response.ok ? await response.json() as T : null
  } catch {
    return null
  }
}

/** Personal events that start tomorrow: birthdays and documents expiring. */
async function personalReminders(): Promise<Reminder[]> {
  const workspace = await quietJson<FamilyWorkspace>("/api/personal")
  if (!workspace) return []
  return familyReminders(workspace).filter(({ days }) => days === 1).map(({ id, title, member, kind, date }) => ({
    key: `personal:${id}:${date}`,
    title: kind === "birthday" ? "Ngày mai: sinh nhật" : "Ngày mai: giấy tờ đến hạn",
    body: `${title} · ${member.name}`,
    href: dashboardHref("personal", "ngay-sinh-su-kien"),
  }))
}

/** Open tasks whose deadline is tomorrow. */
async function taskReminders(): Promise<Reminder[]> {
  const workspace = await quietJson<TaskWorkspace>("/api/tasks")
  if (!workspace) return []
  return workspace.tasks.filter((task) => task.status !== "done" && task.daysUntilDeadline === 1).map((task) => ({
    key: `task:${task.id}:${task.deadline}`,
    title: "Ngày mai hết hạn công việc",
    body: task.title,
    href: dashboardHref("tong-quan", "thong-bao-nhac-viec"),
  }))
}

function wasShown(key: string) {
  try { return window.localStorage.getItem(shownPrefix + key) !== null } catch { return false }
}

function markShown(key: string) {
  try { window.localStorage.setItem(shownPrefix + key, String(Date.now())) } catch {}
}

function show(reminder: Reminder) {
  if (supported() && Notification.permission === "granted") {
    try {
      const notification = new Notification(reminder.title, { body: reminder.body, tag: reminder.key, lang: "vi" })
      notification.onclick = () => {
        window.focus()
        window.location.assign(reminder.href)
        notification.close()
      }
      return
    } catch {
      // Some mobile browsers only allow notifications from a service worker; fall back to an in-app toast.
    }
  }
  toast.info(reminder.title, {
    description: reminder.body, duration: 15_000,
    action: { label: "Xem", onClick: () => window.location.assign(reminder.href) },
  })
}

/**
 * Mounted in the dashboard shell: when the browser opens the app (and hourly while it stays open),
 * notify once per item about personal events starting tomorrow and tasks due tomorrow.
 */
export function BrowserReminders({ personal, tasks }: { personal: boolean; tasks: boolean }) {
  useEffect(() => {
    if (!personal && !tasks) return
    let cancelled = false

    async function check() {
      const lists = await Promise.all([personal ? personalReminders() : [], tasks ? taskReminders() : []])
      if (cancelled) return
      const pending = lists.flat().filter(({ key }) => !wasShown(key))
      if (!pending.length) return
      if (supported() && Notification.permission === "default" && !window.sessionStorage.getItem(promptKey)) {
        window.sessionStorage.setItem(promptKey, "1")
        toast("Bật thông báo trình duyệt để nhận nhắc trước 1 ngày?", {
          duration: 20_000,
          action: { label: "Bật thông báo", onClick: () => void enableBrowserNotifications().then(() => void check()) },
        })
      }
      pending.forEach((reminder) => {
        markShown(reminder.key)
        show(reminder)
      })
    }

    void check()
    const timer = window.setInterval(() => void check(), recheckMs)
    return () => {
      cancelled = true
      window.clearInterval(timer)
    }
  }, [personal, tasks])

  return null
}

/** Small status line + button placed on the reminder pages. */
export function BrowserNotificationSetting({ subject }: { subject: string }) {
  const [permission, setPermission] = useState<NotificationPermission | "unsupported" | null>(null)
  useEffect(() => {
    // Read after mount: Notification does not exist during server rendering.
    const read = () => setPermission(supported() ? Notification.permission : "unsupported")
    read()
    window.addEventListener("focus", read)
    return () => window.removeEventListener("focus", read)
  }, [])
  if (permission === null) return null

  return (
    <div className="flex flex-wrap items-center gap-2 rounded-lg border bg-muted/30 px-3 py-2 text-sm">
      <BellRingIcon className="size-4 shrink-0 text-muted-foreground" aria-hidden="true" />
      <p className="min-w-0 flex-1">
        Thông báo đẩy trước 1 ngày {subject} khi mở trình duyệt:{" "}
        <b>{permission === "granted" ? "Đang bật" : permission === "denied" ? "Bị chặn trong trình duyệt" : permission === "unsupported" ? "Trình duyệt không hỗ trợ (hiện trong ứng dụng)" : "Chưa bật"}</b>
      </p>
      {permission === "default" && <Button size="sm" variant="outline" onClick={() => void enableBrowserNotifications().then(setPermission)}>Bật thông báo</Button>}
      {permission === "denied" && <div className="basis-full space-y-1 text-xs text-muted-foreground">
        <p>Trình duyệt đã chặn thông báo cho trang này nên trang không thể tự hỏi lại. Cách bỏ chặn:</p>
        <ol className="list-decimal space-y-0.5 pl-5">
          <li>Bấm biểu tượng <b>ổ khóa / cài đặt trang</b> ở bên trái thanh địa chỉ.</li>
          <li>Ở mục <b>Thông báo</b> (Notifications), chọn <b>Cho phép</b> (Allow). Chrome/Edge: có thể vào <b>Quyền cho trang web</b> → Thông báo.</li>
          <li>Tải lại trang (F5). Trên Windows, kiểm tra thêm Cài đặt → Hệ thống → Thông báo đã bật cho trình duyệt.</li>
        </ol>
        <p>Trong lúc bị chặn, nhắc trước 1 ngày vẫn hiện ngay trong ứng dụng khi mở trang.</p>
      </div>}
    </div>
  )
}
