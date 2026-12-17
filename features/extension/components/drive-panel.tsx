"use client"

import { createColumnHelper } from "@tanstack/react-table"
import { LinkIcon, RefreshCwIcon } from "lucide-react"
import { useEffect, useState } from "react"
import { toast } from "sonner"

import { Alert } from "@/components/ui/alert"
import { AlertDialog, AlertDialogAction, AlertDialogCancel, AlertDialogContent, AlertDialogDescription, AlertDialogFooter, AlertDialogHeader, AlertDialogTitle, AlertDialogTrigger } from "@/components/ui/alert-dialog"
import { Button } from "@/components/ui/button"

import type { DriveAccount, DriveSetup } from "../data/extension-schema"
import { extensionDate, extensionFetch } from "../services/extension-client"
import { DriveExplorer, formatDriveBytes } from "./drive-explorer"
import { DriveSetupGuide } from "./drive-setup-guide"
import { DashboardPageActions } from "@/features/shared/components/dashboard-page-header"
import { WorkspaceTable as ExtensionTable, workspaceTableFeatures as extensionTableFeatures } from "@/features/shared/components/workspace-table"

const column = createColumnHelper<typeof extensionTableFeatures, DriveAccount>()
type DriveData = { accounts: DriveAccount[]; configured: boolean; setup?: DriveSetup }
const connectionMessages: Record<string, string> = {
  connected: "Đã kết nối tài khoản Google Drive.",
  cancelled: "Bạn đã hủy kết nối Google Drive.",
  invalid: "Phiên kết nối Google Drive đã hết hạn hoặc không hợp lệ. Hãy kết nối lại.",
  session: "Phiên đăng nhập ứng dụng đã hết hạn. Hãy đăng nhập và kết nối lại.",
  consent: "Google chưa cấp đủ quyền truy cập. Hãy kết nối lại và cấp quyền xem thông tin tệp.",
  failed: "Không thể kết nối Google Drive. Hãy kiểm tra cấu hình Google Cloud hoặc thử lại.",
}

function Quota({ account }: { account: DriveAccount }) {
  const used = Number(account.used)
  const limit = Number(account.limit)
  const percent = account.used !== null && account.limit !== null && limit > 0 && Number.isFinite(used) && Number.isFinite(limit)
    ? Math.max(0, Math.round(100 * used / limit)) : null
  return (
    <div className="min-w-40 space-y-1">
      <div>{formatDriveBytes(account.used)} / {account.limit === null ? "Chưa có hạn mức hiển thị" : formatDriveBytes(account.limit)}</div>
      {percent !== null && <div className="flex items-center gap-2">
        <progress aria-label="Tỷ lệ dung lượng đã sử dụng" className="h-2 w-full max-w-28 accent-primary"
          max={100} value={Math.min(100, percent)} />
        <span className="text-xs tabular-nums text-muted-foreground">{percent}%</span>
      </div>}
    </div>
  )
}

export function DrivePanel({ manage, result }: { manage: boolean; result?: string }) {
  const [data, setData] = useState<DriveData>()
  const [error, setError] = useState("")
  const [revision, reload] = useState(0)
  const [busy, setBusy] = useState(false)
  const [selected, select] = useState<string>()

  useEffect(() => {
    const controller = new AbortController()
    void extensionFetch<DriveData>("drive", { signal: controller.signal })
      .then((value) => { if (!controller.signal.aborted) setData(value) })
      .catch((err: Error) => { if (!controller.signal.aborted) setError(err.message) })
    return () => controller.abort()
  }, [revision])

  async function connect() {
    setBusy(true)
    try {
      const { url } = await extensionFetch<{ url: string }>("drive", { body: { action: "connect" } })
      window.location.assign(url)
    } catch (err) {
      toast.error(err instanceof Error ? err.message : "Không thể bắt đầu kết nối.")
      setBusy(false)
    }
  }

  async function change(action: "refresh" | "disconnect", id: string) {
    setBusy(true)
    try {
      const { account } = await extensionFetch<{ account?: DriveAccount }>("drive", { body: { action, id } })
      setData((old) => old && {
        ...old, accounts: account ? old.accounts.map((item) => item.id === id ? account : item) : old.accounts.filter((item) => item.id !== id),
      })
      if (!account && selected === id) select(undefined)
      toast.success(account ? "Đã cập nhật dung lượng." : "Đã ngắt kết nối trong ứng dụng.")
    } catch (err) {
      toast.error(err instanceof Error ? err.message : "Không thực hiện được thao tác.")
    } finally {
      setBusy(false)
    }
  }

  if (error) return <div className="space-y-2"><Alert variant="destructive">{error}</Alert>
    <Button variant="outline" onClick={() => { setError(""); reload((value) => value + 1) }}>Thử lại</Button></div>
  if (!data) return <p role="status" className="text-sm text-muted-foreground">Đang tải tài khoản Google Drive…</p>

  const active = data.accounts.find((account) => account.id === selected) ?? data.accounts[0]
  const message = result && Object.hasOwn(connectionMessages, result) ? connectionMessages[result] : ""
  const columns = [
    column.display({ id: "account", header: "Tài khoản Google", cell: ({ row: { original: account } }) => (
      <div>
        <p className="font-medium">{account.name || account.email}</p>
        {account.name && <p className="text-sm text-muted-foreground">{account.email}</p>}
      </div>
    ) }),
    column.display({ id: "quota", header: "Tổng dung lượng đã dùng", cell: ({ row }) => <Quota account={row.original} /> }),
    column.display({ id: "driveUsed", header: "Riêng Google Drive", cell: ({ row }) => formatDriveBytes(row.original.driveUsed) }),
    column.display({ id: "checked", header: "Cập nhật", cell: ({ row }) => extensionDate(row.original.checkedAt) }),
    column.display({ id: "actions", header: "Tác vụ", cell: ({ row: { original: account } }) => (
      <div className="flex gap-2">
        <Button size="sm" variant={active?.id === account.id ? "secondary" : "outline"} aria-pressed={active?.id === account.id}
          disabled={!data.configured} onClick={() => select(account.id)}>Xem tệp</Button>
        <Button size="icon-sm" variant="outline" disabled={busy || !data.configured} title="Cập nhật dung lượng"
          aria-label={`Cập nhật dung lượng ${account.email}`} onClick={() => void change("refresh", account.id)}><RefreshCwIcon /></Button>
        {manage && <AlertDialog>
          <AlertDialogTrigger asChild><Button size="sm" variant="ghost" disabled={busy}>Ngắt kết nối</Button></AlertDialogTrigger>
          <AlertDialogContent>
            <AlertDialogHeader><AlertDialogTitle>Ngắt kết nối Google Drive?</AlertDialogTitle>
              <AlertDialogDescription>Ứng dụng sẽ gỡ kết nối với {account.email}. Bạn có thể kết nối lại sau.</AlertDialogDescription>
            </AlertDialogHeader>
            <AlertDialogFooter><AlertDialogCancel>Hủy</AlertDialogCancel>
              <AlertDialogAction onClick={() => void change("disconnect", account.id)}>Ngắt kết nối</AlertDialogAction>
            </AlertDialogFooter>
          </AlertDialogContent>
        </AlertDialog>}
      </div>
    ) }),
  ]

  return (
    <div className="space-y-4">
      {message && <Alert variant={result === "connected" || result === "cancelled" ? "default" : "destructive"}>{message}</Alert>}
      {!data.configured && (data.setup ? <DriveSetupGuide setup={data.setup} />
        : <Alert>Máy chủ chưa cấu hình kết nối Google Drive. Hãy liên hệ quản trị viên.</Alert>)}
      {manage && <DashboardPageActions>
        <Button size="sm" disabled={busy || !data.configured} onClick={() => void connect()}><LinkIcon />Kết nối tài khoản Google</Button>
      </DashboardPageActions>}
      <h2 className="text-base font-semibold">Tài khoản đã kết nối</h2>
      <ExtensionTable label="Danh sách tài khoản Google Drive" data={data.accounts} columns={columns} empty="Chưa kết nối tài khoản Google Drive nào." />
      {data.configured && active && <DriveExplorer key={active.id} account={active} />}
    </div>
  )
}
