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
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from "@/components/ui/table"
import { Textarea } from "@/components/ui/textarea"

import { scopes, type AdminCommand, type AdminView, type AuditRow, type Scope, type Settings } from "../data/access"
import { AccountsTable } from "./accounts-table"
import { dateLabel, targetLabel, TextField, type AdminControls, type Execute } from "./admin-controls"
import { RolesPanel } from "./roles-panel"

const actions: Record<string, string> = {
  "create-account": "Thêm tài khoản", "edit-account": "Sửa tài khoản", "account-state": "Đổi trạng thái tài khoản",
  "purge-account": "Xóa vĩnh viễn tài khoản",
  "save-role": "Lưu vai trò", "retire-role": "Ngừng vai trò", "delete-role": "Xóa vai trò", grant: "Gán vai trò", revoke: "Thu hồi vai trò",
  settings: "Sửa cấu hình", view: "Xem dữ liệu",
  "task.save": "Thêm / sửa công việc", "task.delete": "Xóa mềm công việc", "task.restore": "Khôi phục công việc",
  "task.purge": "Xóa vĩnh viễn công việc", "task.copy": "Sao chép công việc", "task.completion": "Đổi trạng thái hoàn thành",
  "task.option": "Thêm danh mục / thành viên", "task.rename-category": "Sửa tên danh mục", "task.delete-category": "Xóa danh mục",
  "task.settings": "Sửa cài đặt nhắc việc", "task.read": "Xem công việc", "task.download": "Tải tệp đính kèm",
  "freelance.create-project": "Thêm dự án", "freelance.save-project": "Sửa dự án", "freelance.delete-project": "Xóa dự án",
  "freelance.save-partner": "Lưu đối tác", "freelance.save-work": "Lưu hạng mục công việc", "freelance.save-payment": "Lưu thanh toán",
  "freelance.save-submission": "Lưu hồ sơ nộp", "freelance.delete-entry": "Xóa mục trong dự án",
}
const results = { success: "Thành công", denied: "Bị từ chối", failed: "Thất bại", started: "Bắt đầu" }
const groups: Record<string, string> = { task: "TASK", freelance: "FREELANCE", extension: "TIỆN ÍCH", personal: "PERSONAL", company: "THIẾT KẾ" }

function auditGroup(row: AuditRow) {
  const prefix = row.action.includes(".") ? row.action.split(".")[0] : ""
  if (groups[prefix]) return groups[prefix]
  return row.target.scope === "system" || !prefix ? "QUẢN TRỊ" : scopes[row.target.scope]
}

function auditAction(action: string) {
  if (actions[action]) return actions[action]
  const verb = action.split(".").at(-1) ?? action
  return verb.startsWith("create") ? "Thêm" : verb.startsWith("save") || verb.startsWith("edit") ? "Sửa"
    : verb.startsWith("delete") ? "Xóa" : verb.startsWith("restore") ? "Khôi phục" : action
}

function AuditList({ rows }: { rows: AuditRow[] }) {
  return <div className="overflow-x-auto rounded-lg border">
    <Table aria-label="Nhật ký hoạt động">
      <TableHeader><TableRow>
        {["STT", "Người dùng", "Ngày giờ", "Nhóm thao tác", "Hành động", "Chi tiết"].map((heading) => <TableHead key={heading}>{heading}</TableHead>)}
      </TableRow></TableHeader>
      <TableBody>
        {rows.map((row, index) => <TableRow key={row.id} className="align-top">
          <TableCell>{index + 1}</TableCell>
          <TableCell className="max-w-56 whitespace-normal break-all">{row.actorLabel || row.actor || "Hệ thống"}</TableCell>
          <TableCell className="whitespace-nowrap">{dateLabel(row.at)}</TableCell>
          <TableCell><Badge variant="outline">{auditGroup(row)}</Badge></TableCell>
          <TableCell className="min-w-40 whitespace-normal">
            <p className="font-medium">{auditAction(row.action)}</p>
            <Badge className="mt-1" variant={row.result === "denied" || row.result === "failed" ? "destructive" : "secondary"}>{results[row.result]}</Badge>
          </TableCell>
          <TableCell className="min-w-64 whitespace-normal text-xs">
            <p><span className="text-muted-foreground">Phạm vi:</span> {targetLabel(row.target)}</p>
            {row.subject && <p className="break-all"><span className="text-muted-foreground">Đối tượng:</span> {row.subject}</p>}
            {row.detail && <p><span className="text-muted-foreground">Ghi chú:</span> {row.detail}</p>}
            {(row.before !== undefined || row.after !== undefined) && <details className="mt-1">
              <summary className="cursor-pointer text-muted-foreground">Giá trị trước / sau</summary>
              {row.before !== undefined && <pre className="mt-1 whitespace-pre-wrap break-all">Trước: {JSON.stringify(row.before, null, 2)}</pre>}
              {row.after !== undefined && <pre className="mt-1 whitespace-pre-wrap break-all">Sau: {JSON.stringify(row.after, null, 2)}</pre>}
            </details>}
          </TableCell>
        </TableRow>)}
        {!rows.length && <TableRow><TableCell colSpan={6} className="h-16 text-center text-muted-foreground">Chưa có nhật ký trong phạm vi này.</TableCell></TableRow>}
      </TableBody>
    </Table>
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

function SettingsGuide() {
  return (
    <details className="rounded-lg border bg-muted/30 p-4 text-sm" open>
      <summary className="cursor-pointer font-semibold">Giải thích các mục cấu hình</summary>
      <dl className="mt-3 grid gap-3">
        <div><dt className="font-medium">Tên hiển thị</dt>
          <dd className="text-muted-foreground">Tên gọi của từng không gian. Tên của phạm vi &quot;Toàn hệ thống&quot; được hiển thị ở đầu thanh điều hướng bên trái cho mọi người dùng; tên của các phạm vi khác dùng để nhận diện không gian trong quản trị.</dd></div>
        <div><dt className="font-medium">Bật thông báo theo cấu hình</dt>
          <dd className="text-muted-foreground">Công tắc tổng cho nhắc việc tự động của TASK (nhắc trước hạn, nhắc lặp lại). Nhắc việc chỉ chạy khi cả &quot;Toàn hệ thống&quot; và &quot;Cá nhân &amp; Gia đình&quot; đều đang bật; tắt một trong hai sẽ tạm dừng mọi nhắc việc mới.</dd></div>
        <div><dt className="font-medium">Thời hạn lưu trữ theo chính sách (ngày)</dt>
          <dd className="text-muted-foreground">Số ngày dữ liệu đã xóa mềm và nhật ký được giữ lại theo quy định nội bộ (1–3650 ngày). Hiện giá trị này được ghi nhận làm chính sách; hệ thống chưa tự động xóa dữ liệu khi hết hạn.</dd></div>
        <div><dt className="font-medium">Danh mục dùng chung</dt>
          <dd className="text-muted-foreground">Danh sách danh mục chuẩn (mỗi dòng một mục) mà các thành viên trong không gian thống nhất sử dụng, ví dụ: Hồ sơ, Thanh toán, Thiết kế. Đây là danh sách tham chiếu; danh mục của TASK vẫn được quản lý trong mục Cài đặt của TASK.</dd></div>
      </dl>
    </details>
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
    const timer = view === "tai-khoan" ? window.setInterval(update, 30_000) : undefined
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
      {data && view === "tai-khoan" && <AccountsTable accounts={accounts} roles={roles} controls={controls} busy={busy} execute={execute} />}
      {data && view === "phan-quyen" && <RolesPanel accounts={accounts} roles={roles} controls={controls} busy={busy} execute={execute} />}
      {data && view === "nhat-ky-hoat-dong" && <AuditList rows={data.audit ?? []} />}
      {data?.settings && <SettingsGuide />}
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
