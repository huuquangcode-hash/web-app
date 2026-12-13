"use client"

import Link from "next/link"
import { useState, type FormEvent } from "react"

import { Badge } from "@/components/ui/badge"
import { Button } from "@/components/ui/button"
import { Input } from "@/components/ui/input"
import { NativeSelect, NativeSelectOption } from "@/components/ui/native-select"
import { Sheet, SheetContent, SheetDescription, SheetHeader, SheetTitle } from "@/components/ui/sheet"
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from "@/components/ui/table"
import { DashboardPageActions } from "@/features/shared/components/dashboard-page-header"

import { accountStates, scopes, type AccountRow, type Role } from "../data/access"
import { ConfirmButton, dateLabel, targetLabel, TextField, type AdminControls, type Execute } from "./admin-controls"
import { canRevokeGrant, GrantForm, RoleScope } from "./roles-panel"

export function AccountsTable({ accounts, roles, controls, busy, execute }: {
  accounts: AccountRow[]; roles: Role[]; controls: AdminControls; busy: boolean; execute: Execute
}) {
  const [query, setQuery] = useState("")
  const [state, setState] = useState("")
  const [scope, setScope] = useState("")
  const [role, setRole] = useState("")
  const [selected, select] = useState<string | null>(null)
  // After "Thêm tài khoản" the sheet switches to the new account (matched by email) so a role can be assigned right away.
  const selectedAccount = accounts.find(({ uid, email }) => uid === selected || (!!email && `email:${email}` === selected))
  const names = new Map(roles.map(({ id, name }) => [id, name]))
  const roleById = new Map(roles.map((item) => [item.id, item]))
  const canGrantTo = (account: AccountRow) => controls.grantTargets.length > 0 && account.uid !== controls.uid &&
    !account.protected && !account.superAdmin && account.state !== "deleted"
  const visible = accounts.filter((account) => {
    const text = [account.name, account.email, accountStates[account.state]].join(" ").toLocaleLowerCase("vi")
    return text.includes(query.trim().toLocaleLowerCase("vi")) && (!state || state === account.state) &&
      (!role || account.grants.some(({ roleId }) => roleId === role)) &&
      (!scope || account.grants.some((grant) => grant.scope === scope))
  })
  const [page, setPage] = useState(0)
  const last = Math.max(0, Math.ceil(visible.length / 15) - 1)
  const current = Math.min(page, last)
  const canManage = controls.manageAccounts
  const canEdit = (account: AccountRow) => canManage && account.uid !== controls.uid && !account.protected && !account.superAdmin

  async function save(event: FormEvent<HTMLFormElement>) {
    event.preventDefault()
    const form = new FormData(event.currentTarget)
    const name = String(form.get("name") ?? "")
    const command = selectedAccount
      ? { action: "edit-account" as const, uid: selectedAccount.uid, name }
      : { action: "create-account" as const, name, email: String(form.get("email") ?? "") }
    if (!(await execute(command))) return
    if (command.action === "create-account" && controls.grantTargets.length > 0) select(`email:${command.email.trim().toLowerCase()}`)
    else select(null)
  }

  return (
    <div className="space-y-4">
      {canManage && <DashboardPageActions>
        <Button size="sm" disabled={busy} onClick={() => select("new")}>Thêm tài khoản</Button>
      </DashboardPageActions>}
      <div className="flex flex-wrap items-center gap-2">
        <Input className="w-full sm:max-w-56" placeholder="Tên, email hoặc trạng thái" aria-label="Tìm tài khoản" value={query} onChange={(e) => { setQuery(e.target.value); setPage(0) }} />
        <NativeSelect aria-label="Lọc trạng thái" value={state} onChange={(e) => { setState(e.target.value); setPage(0) }}>
          <NativeSelectOption value="">Mọi trạng thái</NativeSelectOption>
          {Object.entries(accountStates).map(([id, label]) => <NativeSelectOption key={id} value={id}>{label}</NativeSelectOption>)}
        </NativeSelect>
        <NativeSelect aria-label="Lọc không gian" value={scope} onChange={(e) => { setScope(e.target.value); setPage(0) }}>
          <NativeSelectOption value="">Mọi không gian</NativeSelectOption>
          {Object.entries(scopes).map(([id, label]) => <NativeSelectOption key={id} value={id}>{label}</NativeSelectOption>)}
        </NativeSelect>
        <NativeSelect aria-label="Lọc vai trò" value={role} onChange={(e) => { setRole(e.target.value); setPage(0) }}>
          <NativeSelectOption value="">Mọi vai trò</NativeSelectOption>
          {roles.map(({ id, name }) => <NativeSelectOption key={id} value={id}>{name}</NativeSelectOption>)}
        </NativeSelect>
      </div>
      <div className="rounded-lg border">
        <Table aria-label="Danh sách tài khoản">
          <TableHeader><TableRow>
            {["STT", "Tài khoản", "Trạng thái", "Trực tuyến", "Vai trò và phạm vi", "Lần đăng nhập gần nhất"].map((heading) => <TableHead key={heading}>{heading}</TableHead>)}
            {canManage && <TableHead>Tác vụ</TableHead>}
          </TableRow></TableHeader>
          <TableBody>
            {visible.slice(current * 15, current * 15 + 15).map((account, index) => (
              <TableRow key={account.uid}>
                <TableCell>{current * 15 + index + 1}</TableCell>
                <TableCell>
                  <Button size="sm" variant="link" className="h-auto px-0" onClick={() => select(account.uid)}>{account.name || account.email || "Mở tài khoản"}</Button>
                  <p className="text-xs text-muted-foreground">{account.email}</p>
                </TableCell>
                <TableCell><Badge variant={account.state === "locked" || account.state === "deleted" ? "destructive" : "secondary"}>{accountStates[account.state]}</Badge></TableCell>
                <TableCell><Badge variant="outline" className={account.online ? "bg-emerald-100 text-emerald-900 dark:bg-emerald-950 dark:text-emerald-200" : ""}>{account.online ? "Đang online" : "Ngoại tuyến"}</Badge></TableCell>
                <TableCell className="whitespace-normal">
                  {account.superAdmin ? "Super Admin" : account.grants.map((grant) => <p key={JSON.stringify(grant)}>{names.get(grant.roleId) ?? "—"}{!roleById.get(grant.roleId)?.areas?.length && ` · ${targetLabel(grant)}`}</p>)}
                  {!account.superAdmin && !account.grants.length && "—"}
                </TableCell>
                <TableCell>{dateLabel(account.lastLogin)}</TableCell>
                {canManage && <TableCell>
                  {canEdit(account) && account.state !== "deleted" ? (
                    <div className="flex items-center gap-2">
                      <Button variant="outline" size="sm" disabled={busy} onClick={() => select(account.uid)}>Chỉnh sửa</Button>
                      <ConfirmButton label="Xóa" title={`Xóa mềm tài khoản ${account.name || account.email}?`}
                        description="Tài khoản sẽ mất quyền truy cập. Bạn có thể khôi phục tài khoản từ danh sách."
                        destructive disabled={busy} action={() => execute({ action: "account-state", uid: account.uid, state: "deleted" })}
                      />
                    </div>
                  ) : canEdit(account) && controls.purgeAccounts ? (
                    <ConfirmButton label="Xóa vĩnh viễn"
                      title={`Xóa vĩnh viễn tài khoản ${account.email || account.name || account.uid}?`}
                      description="Hệ thống sẽ xóa tài khoản đăng nhập khỏi Firebase. Không thể khôi phục tài khoản sau thao tác này."
                      destructive disabled={busy} confirmLabel="Xác nhận xóa vĩnh viễn"
                      action={() => execute({ action: "purge-account", uid: account.uid })}
                    />
                  ) : "—"}
                </TableCell>}
              </TableRow>
            ))}
            {!visible.length && <TableRow><TableCell colSpan={canManage ? 7 : 6} className="h-16 text-center text-muted-foreground">Không tìm thấy tài khoản.</TableCell></TableRow>}
          </TableBody>
        </Table>
      </div>
      <div className="flex items-center justify-between gap-2 text-sm text-muted-foreground">
        <span>{visible.length} tài khoản</span>
        {last > 0 && <div className="flex items-center gap-2">
          <Button variant="outline" size="sm" disabled={current === 0} onClick={() => setPage(current - 1)}>Trước</Button>
          <span>{current + 1}/{last + 1}</span>
          <Button variant="outline" size="sm" disabled={current === last} onClick={() => setPage(current + 1)}>Sau</Button>
        </div>}
      </div>
      {controls.grantTargets.length > 0 && <GrantForm accounts={accounts} roles={roles} controls={controls} busy={busy} execute={execute} />}
      <Sheet open={selected !== null} onOpenChange={(open) => { if (!open) select(null) }}>
        <SheetContent className="overflow-y-auto sm:max-w-lg">
          <SheetHeader>
            <SheetTitle>{selectedAccount ? selectedAccount.name || selectedAccount.email : "Thêm tài khoản"}</SheetTitle>
            <SheetDescription>{selectedAccount ? selectedAccount.email : "Thành viên có thể đặt mật khẩu qua email hoặc đăng nhập Google bằng cùng địa chỉ."}</SheetDescription>
          </SheetHeader>
          <div className="space-y-5 px-4 pb-5">
            {selectedAccount && <>
              <dl className="grid grid-cols-2 gap-2 text-sm">
                <dt>Ngày tạo</dt><dd>{dateLabel(selectedAccount.createdAt)}</dd>
                <dt>Đăng nhập gần nhất</dt><dd>{dateLabel(selectedAccount.lastLogin)}</dd>
                <dt>Trạng thái</dt><dd>{accountStates[selectedAccount.state]}</dd>
                <dt>Phiên web</dt><dd>{selectedAccount.online ? "Đang online" : "Ngoại tuyến"}</dd>
              </dl>
              <section className="space-y-3 rounded-lg border p-3" aria-label="Vai trò của tài khoản">
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <h3 className="text-sm font-semibold">Vai trò (theo Phân quyền)</h3>
                  {controls.manageRoles && <Link href="/dashboard/quan-tri/phan-quyen" className="text-xs text-primary hover:underline">Thiết lập vai trò</Link>}
                </div>
                {selectedAccount.superAdmin ? <p className="text-sm">Super Admin · toàn quyền hệ thống</p> : <ul className="space-y-2 text-sm">
                  {selectedAccount.grants.map((grant) => <li key={JSON.stringify(grant)} className="flex flex-wrap items-start justify-between gap-2">
                    <div className="min-w-0">
                      <b>{names.get(grant.roleId) ?? grant.roleId}</b>
                      {roleById.get(grant.roleId) ? <RoleScope role={roleById.get(grant.roleId)!} compact /> : <p className="text-xs">{targetLabel(grant)}</p>}
                      <p className="break-all text-xs text-muted-foreground">Cấp bởi {accounts.find(({ uid }) => uid === grant.by)?.email || grant.by} · {dateLabel(grant.at)}</p>
                    </div>
                    {canRevokeGrant(selectedAccount, grant, roleById.get(grant.roleId), controls) && <ConfirmButton label="Thu hồi" title="Thu hồi vai trò?"
                      description="Quyền trong phạm vi này hết hiệu lực ngay. Thành viên cần đăng nhập lại." disabled={busy} destructive
                      action={() => execute({ action: "revoke", uid: selectedAccount.uid, target: { scope: grant.scope, project: grant.project, record: grant.record } })} />}
                  </li>)}
                  {!selectedAccount.grants.length && <li className="text-muted-foreground">Chưa được gán vai trò.</li>}
                </ul>}
                {canGrantTo(selectedAccount) && <div className="space-y-2 border-t pt-3">
                  <p className="text-sm font-medium">Gán hoặc thay thế vai trò</p>
                  <p className="text-xs text-muted-foreground">Chỉ cần chọn vai trò đã thiết lập ở mục Phân quyền; nhóm/mục được áp dụng theo vai trò. Vai trò mới cùng phạm vi chính sẽ thay thế vai trò cũ.</p>
                  <GrantForm key={selectedAccount.uid} fixedUid={selectedAccount.uid} roles={roles} controls={controls} busy={busy} execute={execute} onAssigned={() => {}} />
                </div>}
              </section>
              <div className="flex flex-wrap gap-2">
                {controls.audit && <Button variant="outline" size="sm" asChild><Link href={`/dashboard/quan-tri/nhat-ky-hoat-dong?subject=${encodeURIComponent(selectedAccount.uid)}`}>Lịch sử</Link></Button>}
              </div>
            </>}
            {canManage && (!selectedAccount || canEdit(selectedAccount) && selectedAccount.state !== "deleted") && (
              <form key={selected} className="space-y-3" onSubmit={(event) => void save(event)}>
                <TextField label="Họ tên hiển thị" name="name" value={selectedAccount?.name} required />
                {!selectedAccount && <TextField label="Email đăng nhập" name="email" type="email" required />}
                <Button disabled={busy}>Lưu tài khoản</Button>
              </form>
            )}
            {selectedAccount?.purgePending && <p className="text-sm text-muted-foreground">Đang chờ hoàn tất xóa vĩnh viễn.</p>}
            {selectedAccount && canEdit(selectedAccount) && !selectedAccount.purgePending && (
              <div className="flex flex-wrap gap-2 border-t pt-4">
                {selectedAccount.state === "locked" || selectedAccount.state === "deleted"
                  ? <ConfirmButton label={selectedAccount.state === "locked" ? "Mở khóa" : "Khôi phục"} title="Khôi phục quyền đăng nhập?" description="Thành viên cần đăng nhập lại. Hệ thống áp dụng các vai trò hiện có." disabled={busy} action={() => execute({ action: "account-state", uid: selectedAccount.uid, state: "restore" })} />
                  : <ConfirmButton label="Khóa" title="Khóa tài khoản?" description="Tài khoản sẽ mất quyền truy cập ngay." disabled={busy} action={() => execute({ action: "account-state", uid: selectedAccount.uid, state: "locked" })} />}
                {selectedAccount.state !== "deleted" && <ConfirmButton label="Xóa mềm" title="Xóa mềm tài khoản?" description="Tài khoản sẽ mất quyền truy cập. Có thể khôi phục từ danh sách." destructive disabled={busy} action={() => execute({ action: "account-state", uid: selectedAccount.uid, state: "deleted" })} />}
              </div>
            )}
          </div>
        </SheetContent>
      </Sheet>
    </div>
  )
}
