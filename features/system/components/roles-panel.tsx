"use client"

import Link from "next/link"
import { useSearchParams } from "next/navigation"
import { useState, type FormEvent } from "react"

import { Badge } from "@/components/ui/badge"
import { Button } from "@/components/ui/button"
import { Checkbox } from "@/components/ui/checkbox"
import { Label } from "@/components/ui/label"
import { NativeSelect, NativeSelectOption } from "@/components/ui/native-select"
import { Sheet, SheetContent, SheetDescription, SheetHeader, SheetTitle } from "@/components/ui/sheet"
import { DashboardPageActions } from "@/features/shared/components/dashboard-page-header"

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
        {target.scope !== "system" && !target.project && <TextField label="Mã dự án (tùy chọn)" name="project" />}
        {target.scope !== "system" && !target.record && <TextField label="Mã bản ghi (tùy chọn)" name="record" />}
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

  return (
    <div className="space-y-6">
      {controls.manageRoles && <DashboardPageActions>
        <Button size="sm" disabled={busy} onClick={() => setEditing({ copy: false })}>Tạo vai trò</Button>
      </DashboardPageActions>}
      <h2 className="font-semibold">Vai trò</h2>
      {controls.manageRoles && <div className="rounded-lg border p-3 text-sm"><b>Super Admin</b> · Toàn hệ thống · Vai trò được bảo vệ</div>}
      {roles.map((role) => {
        const members = accounts.filter(({ grants }) => grants.some(({ roleId }) => roleId === role.id))
        return <section key={role.id} className="space-y-2 rounded-lg border p-3 text-sm">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <h3 className="font-semibold">{role.name} · {scopes[role.scope]}</h3>
            {role.retired && <Badge variant="outline">Đã ngừng sử dụng</Badge>}
            {controls.manageRoles && <div className="flex flex-wrap gap-2">
              {!role.retired && <Button variant="outline" size="sm" onClick={() => setEditing({ role, copy: false })}>Sửa</Button>}
              <Button variant="outline" size="sm" onClick={() => setEditing({ role, copy: true })}>Sao chép</Button>
              {!role.retired && <ConfirmButton label="Ngừng sử dụng" title="Ngừng sử dụng vai trò?" description="Hãy chuyển tất cả thành viên sang vai trò khác trước khi ngừng sử dụng." disabled={busy || members.length > 0} action={() => execute({ action: "retire-role", id: role.id })} />}
              <ConfirmButton label="Xóa vai trò" title={`Xóa vai trò ${role.name}?`} description="Vai trò sẽ được ẩn khỏi danh sách và lưu lại trong nhật ký. Hãy thu hồi vai trò khỏi mọi tài khoản trước khi xóa." disabled={busy || members.length > 0} destructive action={() => execute({ action: "delete-role", id: role.id })} />
              {controls.audit && <Button variant="outline" size="sm" asChild><Link href={`/dashboard/quan-tri/nhat-ky-hoat-dong?subject=${role.id}`}>Lịch sử</Link></Button>}
            </div>}
          </div>
          {role.description && <p className="text-muted-foreground">{role.description}</p>}
          <div className="flex flex-wrap gap-1.5">{role.permissions.map((permission) => <Badge key={permission} variant="secondary">{permissions[permission]}</Badge>)}</div>
          <p className="break-words text-muted-foreground">{members.length ? members.map(({ name, email }) => name || email).join(", ") : "Chưa có thành viên sử dụng"}</p>
        </section>
      })}
      <GrantForm accounts={accounts} roles={roles} controls={controls} busy={busy} execute={execute} />
      <div className="space-y-2">
        <h2 className="font-semibold">Quyền đã gán</h2>
        {accounts.flatMap((account) => account.grants.map((grant) => {
          const role = roleById.get(grant.roleId)
          const allowed = account.uid !== controls.uid && !account.superAdmin && (
            controls.manageRoles || role?.delegable && controls.grantTargets.some((target) =>
              target.scope === grant.scope && (!target.project || target.project === grant.project) && (!target.record || target.record === grant.record))
          )
          return <div key={account.uid + JSON.stringify(grant)} className="flex flex-wrap items-center justify-between gap-2 rounded-lg border p-2 text-sm">
            <span>{account.name || account.email} · {role?.name ?? grant.roleId} · {targetLabel(grant)}</span>
            {allowed && <ConfirmButton label="Thu hồi" title="Thu hồi vai trò?" description="Quyền trong phạm vi này hết hiệu lực ngay. Thành viên cần đăng nhập lại." disabled={busy} destructive action={() =>
              execute({ action: "revoke", uid: account.uid, target: { scope: grant.scope, project: grant.project, record: grant.record } })
            } />}
          </div>
        }))}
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
