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
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from "@/components/ui/table"
import { DashboardPageActions } from "@/features/shared/components/dashboard-page-header"

import { permissionKeys, permissions, roleTemplates, scopes, type AccountRow, type Permission, type Role, type Target } from "../data/access"
import { areaGroups, areaKey, areaScopes, areaSummary, areasOfScope } from "../data/areas"
import { ConfirmButton, TextField, type AdminControls, type Execute } from "./admin-controls"

/** "Nhóm: mục…" lines describing where a role applies; legacy roles cover their whole scope. */
export function RoleScope({ role, compact = false }: { role: Role; compact?: boolean }) {
  const lines = areaSummary(role.areas?.length ? role.areas : areasOfScope(role.scope))
  return <div className={compact ? "space-y-0.5 text-xs" : "space-y-1 text-xs"}>
    {!role.areas?.length && <p className="font-medium">{scopes[role.scope]}</p>}
    {lines.map(({ group, items }) => <p key={group}><b>{group}:</b> {items}</p>)}
  </div>
}

function AreaPicker({ value, onChange }: { value: string[]; onChange: (next: string[]) => void }) {
  const selected = new Set(value)
  const toggle = (keys: string[], on: boolean) => {
    const next = new Set(selected)
    keys.forEach((key) => on ? next.add(key) : next.delete(key))
    onChange([...next])
  }
  return (
    <fieldset className="space-y-2">
      <legend className="mb-1 text-sm font-medium">Phạm vi áp dụng</legend>
      <p className="text-xs text-muted-foreground">Tích chọn nhóm (áp dụng cho mọi mục) hoặc từng mục con. Tài khoản được gán vai trò chỉ thấy và mở được các mục đã chọn.</p>
      {areaGroups.map((group) => {
        const keys = group.items.map((item) => areaKey(group.id, item.id))
        const count = keys.filter((key) => selected.has(key)).length
        return <div key={group.id} className="rounded-lg border p-2">
          <Label className="font-semibold">
            <Checkbox checked={count === keys.length ? true : count ? "indeterminate" : false} onCheckedChange={(on) => toggle(keys, on === true)} />
            {group.title}
          </Label>
          <div className="mt-2 grid gap-2 pl-6 sm:grid-cols-2">
            {group.items.map((item) => {
              const key = areaKey(group.id, item.id)
              return <Label key={key} className="items-start font-normal leading-snug">
                <Checkbox checked={selected.has(key)} onCheckedChange={(on) => toggle([key], on === true)} /> {item.title}
              </Label>
            })}
          </div>
        </div>
      })}
    </fieldset>
  )
}

function RoleForm({ role, copy, busy, execute, close }: { role?: Role; copy: boolean; busy: boolean; execute: Execute; close: () => void }) {
  const [areas, setAreas] = useState<string[]>(role ? role.areas?.length ? role.areas : areasOfScope(role.scope) : [])
  const [selected, setSelected] = useState<Permission[]>(role?.permissions ?? [])
  const [delegable, setDelegable] = useState(role?.delegable ?? false)
  const [sharedWorkspace, setSharedWorkspace] = useState(
    role?.sharedWorkspace ?? (role?.name.trim().toLowerCase() === "admin" || false)
  )
  const id = copy ? undefined : role?.id

  async function save(event: FormEvent<HTMLFormElement>) {
    event.preventDefault()
    const form = new FormData(event.currentTarget)
    const name = String(form.get("name"))
    const description = String(form.get("description"))
    const scope = areaScopes(areas)[0] ?? "personal"
    if (await execute({ action: "save-role", id, name, description, scope, delegable, sharedWorkspace, permissions: selected, areas })) close()
  }

  return (
    <form className="space-y-4 px-4 pb-5" onSubmit={(event) => void save(event)}>
      <TextField label="Tên vai trò" name="name" value={role && (copy ? `${role.name} (Bản sao)` : role.name)} required />
      <TextField label="Mô tả" name="description" value={role?.description} />
      {!id && <Label className="grid gap-2">Áp dụng mẫu quyền
        <NativeSelect defaultValue="" onChange={(event) => { if (event.target.value) setSelected(roleTemplates[event.target.value]) }}>
          <NativeSelectOption value="">Chọn mẫu</NativeSelectOption>
          {Object.keys(roleTemplates).map((name) => <NativeSelectOption key={name} value={name}>{name}</NativeSelectOption>)}
        </NativeSelect>
      </Label>}
      <fieldset className="grid grid-cols-2 gap-3">
        <legend className="mb-2 text-sm font-medium">Quyền (xem, sửa, xóa…)</legend>
        {permissionKeys.map((permission) => <Label key={permission} className="items-start leading-snug">
          <Checkbox checked={selected.includes(permission)} onCheckedChange={(on) =>
            setSelected((old) => on ? [...old, permission] : old.filter((value) => value !== permission))
          } /> {permissions[permission]}
        </Label>)}
      </fieldset>
      <AreaPicker value={areas} onChange={setAreas} />
      <Label className="leading-snug"><Checkbox checked={delegable} onCheckedChange={(on) => setDelegable(on === true)} /> Cho phép quản lý không gian gán vai trò này</Label>
      <Label className="leading-snug"><Checkbox checked={sharedWorkspace} onCheckedChange={(on) => setSharedWorkspace(on === true)} /> Truy cập không gian dữ liệu dùng chung (vai trò quản trị hệ thống)</Label>
      <Button disabled={busy || !selected.length || !areas.length}>Lưu vai trò</Button>
      {!areas.length && <p className="text-xs text-muted-foreground">Chọn ít nhất một nhóm hoặc mục.</p>}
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

/** The grant target for a role: its own scope (where the role's groups apply), within the admin's delegated targets. */
function roleTarget(role: Role, controls: AdminControls): Target | undefined {
  if (controls.manageRoles) return { scope: role.scope }
  return role.delegable ? controls.grantTargets.find((target) => target.scope === role.scope) : undefined
}

type GrantFormProps = { roles: Role[]; controls: AdminControls; busy: boolean; execute: Execute }

/** Assign (or replace) a role: only the role is chosen; where it applies comes from the role itself. */
export function GrantForm({ roles, controls, busy, execute, ...recipient }: GrantFormProps & (
  { accounts: AccountRow[]; fixedUid?: never; onAssigned?: never } |
  { accounts?: never; fixedUid: string; onAssigned: () => void }
)) {
  const { accounts, fixedUid, onAssigned } = recipient
  const params = useSearchParams()
  const [account, setAccount] = useState(params.get("account") ?? "")
  const [emailMode, setEmailMode] = useState(false)
  const [roleId, setRoleId] = useState("")
  const candidates = roles.filter((role) => !role.retired && roleTarget(role, controls))
  const chosen = candidates.find(({ id }) => id === roleId)
  if (!controls.grantTargets.length) return null

  async function save(event: FormEvent<HTMLFormElement>) {
    event.preventDefault()
    const target = chosen && roleTarget(chosen, controls)
    if (!chosen || !target) return
    const form = new FormData(event.currentTarget)
    const email = String(form.get("email") ?? "").trim() || undefined
    const saved = await execute({ action: "grant", roleId: chosen.id, uid: fixedUid ?? (emailMode ? undefined : account), email: !fixedUid && emailMode ? email : undefined, target })
    if (saved) {
      setRoleId("")
      onAssigned?.()
    }
  }

  return (
    <form className={fixedUid ? "space-y-3" : "space-y-4 rounded-lg border p-4"} onSubmit={(event) => void save(event)}>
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
        <Label className="grid gap-2">Vai trò (đã thiết lập ở Phân quyền)
          <NativeSelect required value={roleId} onChange={(event) => setRoleId(event.target.value)}>
            <NativeSelectOption value="">Chọn vai trò</NativeSelectOption>
            {candidates.map(({ id, name }) => <NativeSelectOption key={id} value={id}>{name}</NativeSelectOption>)}
          </NativeSelect>
        </Label>
      </div>
      {chosen && <div className="space-y-2 rounded-lg bg-muted/40 p-2 text-sm">
        <div className="flex flex-wrap gap-1.5">{chosen.permissions.map((permission) => <Badge key={permission} variant="secondary">{permissions[permission]}</Badge>)}</div>
        <RoleScope role={chosen} compact />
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
                const inUse = members.length
                  ? ` Vai trò đang được gán cho ${members.length} tài khoản (${members.map(({ name, email }) => name || email).join(", ")}); hệ thống sẽ tự thu hồi khỏi các tài khoản này và họ cần đăng nhập lại.`
                  : ""
                return <TableRow key={role.id}>
                  <TableCell>{index + 1 + Number(controls.manageRoles)}</TableCell>
                  <TableCell className="min-w-40 whitespace-normal">
                    <b>{role.name}</b>{role.retired && <Badge className="ml-2" variant="outline">Đã ngừng</Badge>}
                    {role.description && <p className="mt-1 text-xs text-muted-foreground">{role.description}</p>}
                    <p className="mt-1 text-xs text-muted-foreground">{members.length ? `${members.length} tài khoản đang dùng` : "Chưa gán cho tài khoản nào"}</p>
                  </TableCell>
                  <TableCell className="min-w-48 whitespace-normal">{role.permissions.map((permission) => permissions[permission]).join(", ")}</TableCell>
                  <TableCell className="min-w-64 whitespace-normal"><RoleScope role={role} /></TableCell>
                  <TableCell><div className="flex flex-wrap gap-1">
                    {controls.manageRoles && <>
                      {!role.retired && <Button variant="outline" size="sm" disabled={busy} onClick={() => setEditing({ role, copy: false })}>Sửa</Button>}
                      <Button variant="outline" size="sm" disabled={busy} onClick={() => setEditing({ role, copy: true })}>Sao chép</Button>
                      {!role.retired && <ConfirmButton label="Ngừng" title={`Ngừng sử dụng vai trò ${role.name}?`}
                        description={`Vai trò sẽ không thể gán thêm.${inUse}`} disabled={busy} action={() => execute({ action: "retire-role", id: role.id })} />}
                      <ConfirmButton label="Xóa" title={`Xóa vai trò ${role.name}?`}
                        description={`Vai trò được ẩn khỏi danh sách và lưu trong nhật ký.${inUse}`} disabled={busy} destructive action={() => execute({ action: "delete-role", id: role.id })} />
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
      <div className="space-y-2">
        <h2 className="font-semibold">Vai trò đã gán</h2>
        <p className="text-xs text-muted-foreground">Gán hoặc thay thế vai trò cho từng tài khoản tại mục Quản lý tài khoản → Chỉnh sửa.</p>
        <div className="overflow-x-auto rounded-lg border">
          <Table aria-label="Vai trò đã gán cho tài khoản">
            <TableHeader><TableRow>{["STT", "Tài khoản", "Vai trò", "Phạm vi", "Tác vụ"].map((heading) => <TableHead key={heading}>{heading}</TableHead>)}</TableRow></TableHeader>
            <TableBody>{accounts.flatMap((account) => account.grants.map((grant) => ({ account, grant }))).map(({ account, grant }, index) => {
              const role = roleById.get(grant.roleId)
              return <TableRow key={account.uid + JSON.stringify(grant)}>
                <TableCell>{index + 1}</TableCell>
                <TableCell>{account.name || account.email}</TableCell>
                <TableCell>{role?.name ?? grant.roleId}</TableCell>
                <TableCell className="min-w-56 whitespace-normal">{role ? <RoleScope role={role} compact /> : scopes[grant.scope]}</TableCell>
                <TableCell>{canRevokeGrant(account, grant, role, controls) && <ConfirmButton label="Thu hồi" title="Thu hồi vai trò?" description="Quyền của vai trò hết hiệu lực ngay. Thành viên cần đăng nhập lại." disabled={busy} destructive action={() =>
                  execute({ action: "revoke", uid: account.uid, target: { scope: grant.scope, project: grant.project, record: grant.record } })
                } />}</TableCell>
              </TableRow>
            })}
            {!accounts.some(({ grants }) => grants.length) && <TableRow><TableCell colSpan={5} className="h-16 text-center text-muted-foreground">Chưa có vai trò được gán.</TableCell></TableRow>}</TableBody>
          </Table>
        </div>
      </div>
      <Sheet open={!!editing} onOpenChange={(open) => { if (!open) setEditing(null) }}>
        <SheetContent className="overflow-y-auto sm:max-w-xl">
          <SheetHeader><SheetTitle>{editing?.role && !editing.copy ? "Sửa vai trò" : "Tạo vai trò"}</SheetTitle><SheetDescription>Chọn quyền và các nhóm/mục mà vai trò được áp dụng.</SheetDescription></SheetHeader>
          {editing && <RoleForm {...editing} busy={busy} execute={execute} close={() => setEditing(null)} />}
        </SheetContent>
      </Sheet>
    </div>
  )
}
