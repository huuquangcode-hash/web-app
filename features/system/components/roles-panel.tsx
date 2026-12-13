"use client"

import Link from "next/link"
import { useSearchParams } from "next/navigation"
import { useState, type FormEvent } from "react"

import { Badge } from "@/components/ui/badge"
import { Button } from "@/components/ui/button"
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from "@/components/ui/table"
import { Checkbox } from "@/components/ui/checkbox"
import { Label } from "@/components/ui/label"
import { NativeSelect, NativeSelectOption } from "@/components/ui/native-select"
import { Sheet, SheetContent, SheetDescription, SheetHeader, SheetTitle } from "@/components/ui/sheet"
import { DashboardPageActions } from "@/features/shared/components/dashboard-page-header"

import { extensionNavigation } from "@/features/extension/data/navigation"
import { freelanceNavigation } from "@/features/freelance/data/navigation"
import { companyNavigation } from "@/features/company/data/navigation"
import { personalNavigation } from "@/features/personal/data/navigation"
import { taskNavigation } from "@/features/task/data/navigation"

import { permissionKeys, permissions, roleTemplates, scopes, type AccountRow, type Permission, type Role, type Scope } from "../data/access"
import { ConfirmButton, targetLabel, TextField, type AdminControls, type Execute } from "./admin-controls"

function RoleForm({ role, copy, busy, execute, close }: { role?: Role; copy: boolean; busy: boolean; execute: Execute; close: () => void }) {
  const [scope, setScope] = useState<Scope>(role?.scope ?? "personal")
  const [selected, setSelected] = useState<Permission[]>(role?.permissions ?? [])
  const [delegable, setDelegable] = useState(role?.delegable ?? false)
  const id = copy ? undefined : role?.id

  async function save(event: FormEvent<HTMLFormElement>) {
    event.preventDefault()
    const form = new FormData(event.currentTarget)
    const name = String(form.get("name"))
    const description = String(form.get("description"))
    if (await execute({ action: "save-role", id, name, description, scope, delegable, permissions: selected })) close()
  }

  return (
    <form className="space-y-4 px-4 pb-5" onSubmit={(event) => void save(event)}>
      <TextField label="Tên vai trò" name="name" value={role && (copy ? `${role.name} (Bản sao)` : role.name)} required />
      <TextField label="Mô tả" name="description" value={role?.description} />
      <Label className="grid gap-2">Phạm vi áp dụng
        <NativeSelect value={scope} disabled={!!id} onChange={(event) => setScope(event.target.value as Scope)}>
          {Object.entries(scopes).map(([value, label]) => <NativeSelectOption key={value} value={value}>{label}</NativeSelectOption>)}
        </NativeSelect>
      </Label>
      {!id && <Label className="grid gap-2">Áp dụng mẫu quyền
        <NativeSelect defaultValue="" onChange={(event) => { if (event.target.value) setSelected(roleTemplates[event.target.value]) }}>
          <NativeSelectOption value="">Chọn mẫu</NativeSelectOption>
          {Object.keys(roleTemplates).map((name) => <NativeSelectOption key={name} value={name}>{name}</NativeSelectOption>)}
        </NativeSelect>
      </Label>}
      <fieldset className="grid grid-cols-2 gap-3">
        <legend className="mb-2 text-sm font-medium">Quyền</legend>
        {permissionKeys.map((permission) => <Label key={permission} className="items-start leading-snug">
          <Checkbox checked={selected.includes(permission)} onCheckedChange={(on) =>
            setSelected((old) => on ? [...old, permission] : old.filter((value) => value !== permission))
          } /> {permissions[permission]}
        </Label>)}
      </fieldset>
      <Label className="leading-snug"><Checkbox checked={delegable} onCheckedChange={(on) => setDelegable(on === true)} /> Cho phép quản lý không gian gán vai trò này</Label>
      <Button disabled={busy || !selected.length}>Lưu vai trò</Button>
    </form>
  )
}

/** Whether the current admin may revoke this grant (same rule as the server's delegation check). */
export function canRevokeGrant(account: AccountRow, grant: AccountRow["grants"][number], role: Role | undefined, controls: AdminControls) {
  return account.uid !== controls.uid && !account.superAdmin && (
    controls.manageRoles || !!role?.delegable && controls.grantTargets.some((target) =>
      target.scope === grant.scope && (!target.project || target.project === grant.project) && (!target.record || target.record === grant.record))
  )
}

type GrantFormProps = { roles: Role[]; controls: AdminControls; busy: boolean; execute: Execute }

export function GrantForm({ roles, controls, busy, execute, ...recipient }: GrantFormProps & (
  { accounts: AccountRow[]; fixedUid?: never; onAssigned?: never } |
  { accounts?: never; fixedUid: string; onAssigned: () => void }
)) {
  const { accounts, fixedUid, onAssigned } = recipient
  const params = useSearchParams()
  const [account, setAccount] = useState(params.get("account") ?? "")
  const [emailMode, setEmailMode] = useState(false)
  const [targetIndex, setTargetIndex] = useState(0)
  const [roleId, setRoleId] = useState("")
  const target = controls.grantTargets[targetIndex]
  const candidates = roles.filter((role) => !role.retired && role.scope === target?.scope && (controls.manageRoles || role.delegable))
  const chosen = candidates.find(({ id }) => id === roleId)
  if (!target) return null

  async function save(event: FormEvent<HTMLFormElement>) {
    event.preventDefault()
    if (!chosen || !target) return
    const form = new FormData(event.currentTarget)
    const value = (field: string) => String(form.get(field) ?? "").trim() || undefined
    const saved = await execute({ action: "grant", roleId: chosen.id, uid: fixedUid ?? (emailMode ? undefined : account), email: !fixedUid && emailMode ? value("email") : undefined, target: {
      ...target, project: target.project || value("project"), record: target.record || value("record"),
    } })
    if (saved) onAssigned?.()
  }

  return (
    <form className={fixedUid ? "space-y-4" : "space-y-4 rounded-lg border p-4"} onSubmit={(event) => void save(event)}>
      {!fixedUid && <>
        <h2 className="font-semibold">Gán hoặc thay thế vai trò</h2>
        <Label><Checkbox checked={emailMode} onCheckedChange={(on) => setEmailMode(on === true)} /> Cấp quyền theo email Firebase</Label>
      </>}
      <div className="grid gap-3 sm:grid-cols-2">
        {accounts && (emailMode ? <TextField label="Email tài khoản đã đăng ký" name="email" type="email" required /> :
          <Label className="grid gap-2">Tài khoản
            <NativeSelect required value={account} onChange={(event) => setAccount(event.target.value)}>
              <NativeSelectOption value="">Chọn tài khoản</NativeSelectOption>
              {accounts.filter(({ uid, superAdmin, state }) => uid !== controls.uid && !superAdmin && state !== "deleted").map(({ uid, name, email }) =>
                <NativeSelectOption key={uid} value={uid}>{name ? `${name} · ${email}` : email}</NativeSelectOption>
              )}
            </NativeSelect>
          </Label>)}
        <Label className="grid gap-2">Không gian hoặc phạm vi
          <NativeSelect value={targetIndex} onChange={(event) => { setTargetIndex(Number(event.target.value)); setRoleId("") }}>
            {controls.grantTargets.map((entry, index) => <NativeSelectOption key={index} value={index}>{targetLabel(entry)}</NativeSelectOption>)}
          </NativeSelect>
        </Label>
        <Label className="grid gap-2">Vai trò
          <NativeSelect required value={roleId} onChange={(event) => setRoleId(event.target.value)}>
            <NativeSelectOption value="">Chọn vai trò</NativeSelectOption>
            {candidates.map(({ id, name }) => <NativeSelectOption key={id} value={id}>{name}</NativeSelectOption>)}
          </NativeSelect>
        </Label>
        {target.scope !== "system" && !target.project && <div className="grid gap-1">
          <TextField label="Mã dự án (tùy chọn)" name="project" />
          <p className="text-xs text-muted-foreground">Chỉ cấp quyền trong một dự án (mã định danh của dự án). Để trống: áp dụng cho toàn bộ {scopes[target.scope]}.</p>
        </div>}
        {target.scope !== "system" && !target.record && <div className="grid gap-1">
          <TextField label="Mã bản ghi (tùy chọn)" name="record" />
          <p className="text-xs text-muted-foreground">Chỉ cấp quyền trên một bản ghi cụ thể, ví dụ mã một công việc TASK. Để trống: áp dụng cho mọi bản ghi.</p>
        </div>}
      </div>
      {chosen && <div className="space-y-2 text-sm">
        <p>Xem trước quyền của vai trò</p>
        <div className="flex flex-wrap gap-1.5">{chosen.permissions.map((permission) => <Badge key={permission} variant="secondary">{permissions[permission]}</Badge>)}</div>
      </div>}
      <Button disabled={busy || !chosen}>Xác nhận gán vai trò</Button>
    </form>
  )
}

export function RolesPanel({ accounts, roles, controls, busy, execute }: {
  accounts: AccountRow[]; roles: Role[]; controls: AdminControls; busy: boolean; execute: Execute
}) {
  const [editing, setEditing] = useState<{ role?: Role; copy: boolean } | null>(null)
  const roleById = new Map(roles.map((role) => [role.id, role]))
  const scopeItems = (scope: Scope) => scope === "personal"
    ? [{ title: "PERSONAL", items: personalNavigation.items }, { title: "Nhiệm vụ - TASK", items: taskNavigation.items }, { title: "Tiện ích - EXTENSION", items: extensionNavigation.items }]
    : scope === "company" ? [{ title: "COMPANY", items: companyNavigation.items }]
      : scope === "freelance" ? [{ title: "FREELANCE", items: freelanceNavigation.items }]
        : [{ title: "Toàn bộ hệ thống", items: [{ id: "all", title: "Tất cả nhóm và mục con" }] }]

  return (
    <div className="space-y-6">
      {controls.manageRoles && <DashboardPageActions>
        <Button size="sm" disabled={busy} onClick={() => setEditing({ copy: false })}>Tạo vai trò</Button>
      </DashboardPageActions>}
      <section aria-label="Vai trò và quyền">
        <div className="overflow-x-auto rounded-lg border">
          <Table aria-label="Danh sách vai trò và quyền">
            <TableHeader><TableRow>
              {["STT", "Tên quyền (vai trò)", "Chi tiết quyền", "Phạm vi quyền", "Tác vụ"].map((heading) => <TableHead key={heading}>{heading}</TableHead>)}
            </TableRow></TableHeader>
            <TableBody>
              {controls.manageRoles && <TableRow>
                <TableCell>1</TableCell><TableCell className="font-medium">Super Admin</TableCell>
                <TableCell>Toàn quyền quản trị hệ thống</TableCell><TableCell>Toàn hệ thống và mọi nhóm</TableCell><TableCell>Vai trò được bảo vệ</TableCell>
              </TableRow>}
              {roles.map((role, index) => {
                const members = accounts.filter(({ grants }) => grants.some(({ roleId }) => roleId === role.id))
                const applicable = scopeItems(role.scope)
                const permissionText = role.permissions.map((permission) => permissions[permission]).join(", ")
                return <TableRow key={role.id}>
                  <TableCell>{index + 1 + Number(controls.manageRoles)}</TableCell>
                  <TableCell className="min-w-40 whitespace-normal"><b>{role.name}</b>{role.retired && <Badge className="ml-2" variant="outline">Đã ngừng</Badge>}{role.description && <p className="mt-1 text-xs text-muted-foreground">{role.description}</p>}</TableCell>
                  <TableCell className="min-w-48 whitespace-normal">{permissionText}</TableCell>
                  <TableCell className="min-w-64 whitespace-normal">
                    <p className="font-medium">{scopes[role.scope]}</p>
                    {applicable.map((group) => <p key={group.title} className="mt-1 text-xs"><b>{group.title}:</b> {group.items.map((item) => item.title).join(", ")}</p>)}
                  </TableCell>
                  <TableCell><div className="flex flex-wrap gap-1">
                    {controls.manageRoles && <>
                      {!role.retired && <Button variant="outline" size="sm" disabled={busy} onClick={() => setEditing({ role, copy: false })}>Sửa</Button>}
                      <Button variant="outline" size="sm" disabled={busy} onClick={() => setEditing({ role, copy: true })}>Sao chép</Button>
                      {!role.retired && <ConfirmButton label="Ngừng" title="Ngừng sử dụng vai trò?" description="Hãy thay thế vai trò của các thành viên trước." disabled={busy || members.length > 0} action={() => execute({ action: "retire-role", id: role.id })} />}
                      <ConfirmButton label="Xóa" title={`Xóa vai trò ${role.name}?`} description="Vai trò được lưu trong nhật ký. Hãy thu hồi khỏi mọi tài khoản trước." disabled={busy || members.length > 0} destructive action={() => execute({ action: "delete-role", id: role.id })} />
                    </>}
                    {controls.audit && <Button variant="outline" size="sm" asChild><Link href={`/dashboard/quan-tri/nhat-ky-hoat-dong?subject=${role.id}`}>Lịch sử</Link></Button>}
                  </div></TableCell>
                </TableRow>
              })}
              {!roles.length && <TableRow><TableCell colSpan={5} className="h-16 text-center text-muted-foreground">Chưa có vai trò.</TableCell></TableRow>}
            </TableBody>
          </Table>
        </div>
      </section>
      <details className="rounded-lg border bg-muted/30 p-4 text-sm">
        <summary className="cursor-pointer font-semibold">Mã dự án và Mã bản ghi là gì?</summary>
        <div className="mt-2 space-y-2 text-muted-foreground">
          <p><b className="text-foreground">Mã dự án</b>: thu hẹp vai trò vào một dự án duy nhất trong không gian đã chọn. Ví dụ gán &quot;Người chỉ xem&quot; ở Dự án Freelance với mã dự án của dự án A thì người đó chỉ xem được dự án A, không thấy các dự án khác.</p>
          <p><b className="text-foreground">Mã bản ghi</b>: thu hẹp hơn nữa, chỉ vào một bản ghi cụ thể, ví dụ một công việc trong TASK (mã công việc). Người được gán chỉ thao tác được trên đúng bản ghi đó.</p>
          <p>Để trống cả hai: vai trò có hiệu lực trên toàn bộ không gian. Phạm vi &quot;Toàn hệ thống&quot; không nhận mã dự án hay mã bản ghi. Mã chỉ gồm chữ, số, dấu gạch ngang hoặc gạch dưới.</p>
        </div>
      </details>
      <GrantForm accounts={accounts} roles={roles} controls={controls} busy={busy} execute={execute} />
      <div className="space-y-2">
        <h2 className="font-semibold">Vai trò đã gán</h2>
        <div className="overflow-x-auto rounded-lg border">
          <Table aria-label="Vai trò đã gán cho tài khoản">
            <TableHeader><TableRow>{["STT", "Tài khoản", "Vai trò", "Phạm vi", "Tác vụ"].map((heading) => <TableHead key={heading}>{heading}</TableHead>)}</TableRow></TableHeader>
            <TableBody>{accounts.flatMap((account) => account.grants.map((grant) => ({ account, grant }))).map(({ account, grant }, index) => {
              const role = roleById.get(grant.roleId)
              const allowed = canRevokeGrant(account, grant, role, controls)
              return <TableRow key={account.uid + JSON.stringify(grant)}>
                <TableCell>{index + 1}</TableCell>
                <TableCell>{account.name || account.email}</TableCell>
                <TableCell>{role?.name ?? grant.roleId}</TableCell>
                <TableCell className="whitespace-normal">{targetLabel(grant)}</TableCell>
                <TableCell>{allowed && <ConfirmButton label="Thu hồi" title="Thu hồi vai trò?" description="Quyền trong phạm vi này hết hiệu lực ngay. Thành viên cần đăng nhập lại." disabled={busy} destructive action={() =>
                  execute({ action: "revoke", uid: account.uid, target: { scope: grant.scope, project: grant.project, record: grant.record } })
                } />}</TableCell>
              </TableRow>
            })}
            {!accounts.some(({ grants }) => grants.length) && <TableRow><TableCell colSpan={5} className="h-16 text-center text-muted-foreground">Chưa có vai trò được gán.</TableCell></TableRow>}</TableBody>
          </Table>
        </div>
      </div>
      <Sheet open={!!editing} onOpenChange={(open) => { if (!open) setEditing(null) }}>
        <SheetContent className="overflow-y-auto sm:max-w-lg">
          <SheetHeader><SheetTitle>{editing?.role && !editing.copy ? "Sửa vai trò" : "Tạo vai trò"}</SheetTitle><SheetDescription>Chọn các quyền được phép trong phạm vi áp dụng.</SheetDescription></SheetHeader>
          {editing && <RoleForm {...editing} busy={busy} execute={execute} close={() => setEditing(null)} />}
        </SheetContent>
      </Sheet>
    </div>
  )
}
