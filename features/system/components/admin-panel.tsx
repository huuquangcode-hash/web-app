"use client"

import { useSearchParams } from "next/navigation"
import { useCallback, useEffect, useRef, useState, type FormEvent } from "react"
import { toast } from "sonner"

import { Alert, AlertDescription } from "@/components/ui/alert"
import { Badge } from "@/components/ui/badge"
import { Button } from "@/components/ui/button"
import { Checkbox } from "@/components/ui/checkbox"
import { Input } from "@/components/ui/input"
import { Label } from "@/components/ui/label"
import { Textarea } from "@/components/ui/textarea"

import { scopes, type AdminCommand, type AdminView, type AuditRow, type Scope, type Settings } from "../data/access"
import { AccountsTable } from "./accounts-table"
import { dateLabel, targetLabel, TextField, type AdminControls, type Execute } from "./admin-controls"
import { GrantForm, RolesPanel } from "./roles-panel"

const actions: Record<string, string> = {
  "create-account": "Tạo tài khoản", "edit-account": "Sửa tài khoản", "account-state": "Đổi trạng thái tài khoản",
  "purge-account": "Xóa vĩnh viễn tài khoản",
  "save-role": "Lưu vai trò", "retire-role": "Ngừng vai trò", "delete-role": "Xóa vai trò", grant: "Gán vai trò", revoke: "Thu hồi vai trò",
  settings: "Lưu cấu hình", view: "Xem dữ liệu", "task.delete": "Xóa mềm công việc", "task.restore": "Khôi phục công việc",
}
const results = { success: "Thành công", denied: "Bị từ chối", failed: "Thất bại", started: "Bắt đầu" }

function AuditList({ rows }: { rows: AuditRow[] }) {
  return <div className="space-y-2">
    {!rows.length && <p className="text-sm text-muted-foreground">Chưa có nhật ký trong phạm vi này.</p>}
    {rows.map((row) => <details key={row.id} className="rounded-lg border p-3 text-sm">
      <summary className="cursor-pointer space-x-2">
        <span className="font-medium">{actions[row.action] ?? row.action}</span>
        <Badge variant={row.result === "denied" || row.result === "failed" ? "destructive" : "secondary"}>{results[row.result]}</Badge>
        <time className="text-muted-foreground">{dateLabel(row.at)}</time>
      </summary>
      <dl className="mt-2 grid grid-cols-[auto_1fr] gap-x-3 gap-y-1 break-all">
        <dt>Người thực hiện</dt><dd>{row.actor}</dd>
        <dt>Đối tượng</dt><dd>{row.subject || "—"}</dd>
        <dt>Phạm vi</dt><dd>{targetLabel(row.target)}</dd>
        {row.detail && <><dt>Lý do</dt><dd>{row.detail}</dd></>}
        {row.before !== undefined && <><dt>Giá trị trước</dt><dd><pre className="whitespace-pre-wrap">{JSON.stringify(row.before, null, 2)}</pre></dd></>}
        {row.after !== undefined && <><dt>Giá trị sau</dt><dd><pre className="whitespace-pre-wrap">{JSON.stringify(row.after, null, 2)}</pre></dd></>}
      </dl>
    </details>)}
  </div>
}

function SettingsForm({ scope, settings, busy, execute }: { scope: Scope; settings: Settings; busy: boolean; execute: Execute }) {
  const [notifications, setNotifications] = useState(settings.notifications)
  function save(event: FormEvent<HTMLFormElement>) {
    event.preventDefault()
    const form = new FormData(event.currentTarget)
    void execute({ action: "settings", scope, settings: {
      name: String(form.get("name")), notifications, retentionDays: Number(form.get("retentionDays")), categories: String(form.get("categories")),
    } })
  }
  return (
    <form className="space-y-3 rounded-lg border p-4" onSubmit={save}>
      <h2 className="font-semibold">{scopes[scope]}</h2>
      <TextField label="Tên hiển thị" name="name" value={settings.name} required />
      <Label><Checkbox checked={notifications} onCheckedChange={(on) => setNotifications(on === true)} /> Bật thông báo theo cấu hình</Label>
      <Label className="grid gap-2">Thời hạn lưu trữ theo chính sách (ngày)<Input name="retentionDays" type="number" min={1} max={3650} defaultValue={settings.retentionDays} required /></Label>
      <Label className="grid gap-2">Danh mục dùng chung<Textarea name="categories" defaultValue={settings.categories} rows={3} /></Label>
      <Button disabled={busy}>Lưu cấu hình</Button>
    </form>
  )
}

export function AdminPanel({ view, controls }: { view: string; controls: AdminControls }) {
  const [data, setData] = useState<AdminView | null>(null)
  const [error, setError] = useState("")
  const [notice, setNotice] = useState("")
  const [busy, setBusy] = useState(false)
  const writing = useRef(false)
  const loaded = useRef(0)
  const params = useSearchParams()
  const subject = view === "nhat-ky-hoat-dong" ? params.get("subject") : null
  const url = `/api/system?${new URLSearchParams(subject ? { view, subject } : { view })}`
  const refresh = useCallback(async (signal?: AbortSignal) => {
    const load = ++loaded.current
    try {
      const response = await fetch(url, { signal, cache: "no-store" })
      const result = await response.json()
      if (!response.ok) throw Error(result.error)
      if (!signal?.aborted && load === loaded.current) {
        setData(result)
        setError("")
      }
    } catch (error) {
      if (!signal?.aborted && load === loaded.current) {
        setData(null)
        setError(error instanceof Error && error.message ? error.message : "Không tải được dữ liệu.")
      }
    }
  }, [url])

  useEffect(() => {
    const controller = new AbortController()
    const update = () => { if (!writing.current && document.visibilityState === "visible") void refresh(controller.signal) }
    void refresh(controller.signal)
    const timer = view === "tai-khoan" || view === "thanh-vien-khong-gian" ? window.setInterval(update, 30_000) : undefined
    return () => { controller.abort(); window.clearInterval(timer) }
  }, [refresh, view])

  const execute: Execute = async (command: AdminCommand) => {
    if (writing.current) return false
    writing.current = true
    setBusy(true)
    setError("")
    setNotice("")
    try {
      const response = await fetch("/api/system", {
        method: "POST", headers: { "Content-Type": "application/json", "x-system-request": "1" }, body: JSON.stringify(command),
      })
      if (!response.ok) throw Error((await response.json()).error ?? "Không lưu được thay đổi.")
      await refresh()
      setNotice("Đã lưu thay đổi.")
      return true
    } catch (error) {
      const message = error instanceof Error ? error.message : "Không lưu được thay đổi."
      setError(message)
      toast.error(message)
      return false
    } finally {
      setBusy(false)
      writing.current = false
    }
  }

  const accounts = data?.accounts ?? []
  const roles = data?.roles ?? []
  const totals = data?.totals
  return (
    <div className="space-y-4">
      {error && <Alert variant="destructive"><AlertDescription>{error}</AlertDescription></Alert>}
      {notice && <p role="status" className="text-sm text-muted-foreground">{notice}</p>}
      {!data && !error && <p role="status">Đang tải dữ liệu quản trị…</p>}
      {!data && error && <Button variant="outline" onClick={() => void refresh()}>Tải lại</Button>}
      {data && (view === "tai-khoan" || view === "thanh-vien-khong-gian") && (
        <AccountsTable accounts={accounts} roles={roles} controls={controls} busy={busy} execute={execute} members={view !== "tai-khoan"} />
      )}
      {data && view === "thanh-vien-khong-gian" && <GrantForm accounts={accounts} roles={roles} controls={controls} busy={busy} execute={execute} />}
      {data && view === "phan-quyen" && <RolesPanel accounts={accounts} roles={roles} controls={controls} busy={busy} execute={execute} />}
      {data && view === "nhat-ky-hoat-dong" && <AuditList rows={data.audit ?? []} />}
      {data?.settings && Object.entries(data.settings).map(([scope, settings]) =>
        <SettingsForm key={scope} scope={scope as Scope} settings={settings} busy={busy} execute={execute} />
      )}
      {totals && <>
        <div className="grid grid-cols-2 gap-3 md:grid-cols-3">
          {[
            ["Tổng tài khoản", totals.accounts], ["Đang hoạt động", totals.active], ["Bị khóa", totals.locked],
            ["Chờ cấp quyền", totals.pending], ["Vai trò đang dùng", totals.roles], ["Quyền đang dùng", totals.permissions],
            ["Thành viên Cá nhân & Gia đình", totals.members.personal], ["Thành viên Công ty", totals.members.company],
            ["Thành viên Freelance", totals.members.freelance],
          ].map(([label, total]) => <div className="rounded-lg border p-3" key={label}>
            <p className="text-sm text-muted-foreground">{label}</p><p className="text-2xl font-semibold tabular-nums">{total}</p>
          </div>)}
        </div>
        {data.audit && <div className="space-y-3"><h2 className="font-semibold">Hoạt động quản trị gần đây</h2><AuditList rows={data.audit} /></div>}
      </>}
    </div>
  )
}
