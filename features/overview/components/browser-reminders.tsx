"use client"

import { BellRingIcon } from "lucide-react"
import { useEffect, useState } from "react"
import { toast } from "sonner"

import { Button } from "@/components/ui/button"
import { familyReminders, type FamilyWorkspace } from "@/features/personal/data/family"
import { vietnamDay } from "@/features/task/data/task-dates"
import type { TaskWorkspace } from "@/features/task/data/task-schema"
import { dashboardHref } from "@/lib/dashboard-navigation"

type Reminder = { key: string; title: string; when: string }
type ReminderGroup = { id: string; heading: (count: number) => string; href: string; items: Reminder[] }

const listLimit = 5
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
  if (result === "granted") {
    toast.success("Đã bật thông báo trên trình duyệt.")
    showSystem("enabled", "Đã bật thông báo", "Nhắc việc và sự kiện sẽ hiện ở đây khi bạn mở ứng dụng.")
  }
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

/** Birthdays and expiring documents that fall on today or tomorrow. */
async function personalReminders(): Promise<ReminderGroup | null> {
  const workspace = await quietJson<FamilyWorkspace>("/api/personal")
  return workspace && {
    id: "personal",
    heading: (count) => `${count} sự kiện sắp diễn ra`,
    href: dashboardHref("personal", "ngay-sinh-su-kien"),
    items: familyReminders(workspace).filter(({ days }) => days === 0 || days === 1).map(({ id, title, member, date, days }) => ({
      key: `personal:${id}:${date}`, title: `${title} · ${member.name}`, when: days === 0 ? "Hôm nay" : "Ngày mai",
    })),
  }
}

/** Open tasks that are overdue, due today or due tomorrow; the most overdue first. */
async function taskReminders(): Promise<ReminderGroup | null> {
  const workspace = await quietJson<TaskWorkspace>("/api/tasks")
  return workspace && {
    id: "task",
    heading: (count) => `${count} công việc cần chú ý`,
    href: dashboardHref("tong-quan", "thong-bao-nhac-viec"),
    items: workspace.tasks.flatMap((task) => {
      const days = task.daysUntilDeadline
      if (task.status === "done" || days === null || days > 1) return []
      return [{ key: `task:${task.id}:${task.deadline}`, title: task.title, days }]
    }).sort((a, b) => a.days - b.days).map(({ key, title, days }) => ({
      key, title, when: days < 0 ? `Quá hạn ${-days} ngày` : days === 0 ? "Hết hạn hôm nay" : "Hết hạn ngày mai",
    })),
  }
}

// Once per item per day in this tab, so opening the browser again reminds again but moving between pages does not.
const shownKey = (key: string) => `${shownPrefix}${vietnamDay()}:${key}`

function wasShown(key: string) {
  try { return window.sessionStorage.getItem(shownKey(key)) !== null } catch { return false }
}

function markShown(key: string) {
  try { window.sessionStorage.setItem(shownKey(key), "1") } catch {}
}

function showSystem(tag: string, title: string, body: string, href?: string) {
  if (!supported() || Notification.permission !== "granted") return
  try {
    const notification = new Notification(title, { body, tag, lang: "vi", requireInteraction: true })
    notification.onclick = () => {
      window.focus()
      if (href) window.location.assign(href)
      notification.close()
    }
  } catch {
    // Some mobile browsers only allow notifications from a service worker; the in-app toast is shown anyway.
  }
}

/** The floating card always appears in the app; the system notification is added when the browser allows it. */
function show({ id, heading, href, items }: ReminderGroup) {
  const title = heading(items.length)
  const listed = items.slice(0, listLimit)
  const more = items.length > listLimit ? `và ${items.length - listLimit} mục khác` : ""
  showSystem(id, title, [...listed.map((item) => `${item.when}: ${item.title}`), more].filter(Boolean).join("\n"), href)
  toast.warning(title, {
    id: `reminder-${id}`, position: "top-right", duration: Infinity, closeButton: true,
    description: <ul className="mt-1 space-y-1">
      {listed.map((item) => <li key={item.key} className="wrap-anywhere"><b>{item.when}:</b> {item.title}</li>)}
      {more && <li>{more}</li>}
    </ul>,
    action: { label: "Xem", onClick: () => window.location.assign(href) },
  })
}

function showSample() {
  show({ id: "sample", heading: () => "Thông báo thử", href: window.location.pathname,
    items: [{ key: "sample", when: "Ngày mai", title: "Đây là ví dụ, không phải nhắc việc thật." }] })
}

/**
 * Mounted in the dashboard shell: when the browser opens the app (and hourly while it stays open),
 * show a floating reminder for tasks overdue or due by tomorrow and personal events today or tomorrow.
 */
export function BrowserReminders({ personal, tasks }: { personal: boolean; tasks: boolean }) {
  useEffect(() => {
    if (!personal && !tasks) return
    let cancelled = false

    async function check() {
      const groups = await Promise.all([personal ? personalReminders() : null, tasks ? taskReminders() : null])
      if (cancelled) return
      const pending = groups.filter((group) => group !== null)
        .map((group) => ({ ...group, items: group.items.filter(({ key }) => !wasShown(key)) }))
        .filter(({ items }) => items.length)
      if (!pending.length) return
      if (supported() && Notification.permission === "default" && !window.sessionStorage.getItem(promptKey)) {
        window.sessionStorage.setItem(promptKey, "1")
        toast("Bật thông báo trình duyệt để nhận nhắc việc và sự kiện?", {
          duration: 20_000,
          action: { label: "Bật thông báo", onClick: () => void enableBrowserNotifications() },
        })
      }
      pending.forEach((group) => {
        group.items.forEach(({ key }) => markShown(key))
        show(group)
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
        {subject} Thông báo của trình duyệt:{" "}
        <b>{permission === "granted" ? "Đang bật" : permission === "denied" ? "Bị chặn trong trình duyệt" : permission === "unsupported" ? "Không được hỗ trợ" : "Chưa bật"}</b>
      </p>
      <Button size="sm" variant="outline" onClick={showSample}>Xem thử</Button>
      {permission === "default" && <Button size="sm" variant="outline" onClick={() => void enableBrowserNotifications().then(setPermission)}>Bật thông báo</Button>}
      {permission === "denied" && <div className="basis-full space-y-1 text-xs text-muted-foreground">
        <p>Trình duyệt đã chặn thông báo cho trang này nên trang không thể tự hỏi lại. Cách bỏ chặn:</p>
        <ol className="list-decimal space-y-0.5 pl-5">
          <li>Bấm biểu tượng <b>ổ khóa / cài đặt trang</b> ở bên trái thanh địa chỉ.</li>
          <li>Ở mục <b>Thông báo</b> (Notifications), chọn <b>Cho phép</b> (Allow). Chrome/Edge: có thể vào <b>Quyền cho trang web</b> → Thông báo.</li>
          <li>Tải lại trang (F5). Trên Windows, kiểm tra thêm Cài đặt → Hệ thống → Thông báo đã bật cho trình duyệt.</li>
        </ol>
        <p>Trong lúc bị chặn, thông báo nổi vẫn hiện ở góc trên bên phải ứng dụng.</p>
      </div>}
    </div>
  )
}
