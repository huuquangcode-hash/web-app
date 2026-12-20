import { z } from "zod"

import { areaKey, areaKeys, areaScopes, areaSectionScope, freelanceOwnShareArea } from "./areas"

export const scopes = {
  system: "Toàn hệ thống",
  personal: "Cá nhân & Gia đình",
  company: "Dự án Công ty",
  freelance: "Dự án Freelance",
} as const

export const permissions = {
  read: "Xem dữ liệu",
  create: "Tạo",
  update: "Sửa",
  delete: "Xóa",
  restore: "Khôi phục",
  approve: "Duyệt",
  export: "Xuất và tải tệp",
  share: "Chia sẻ",
  "delete.permanent": "Xóa vĩnh viễn",
  "profile.update_own": "Sửa hồ sơ của mình",
  "members.manage": "Quản lý thành viên",
  "roles.manage": "Gán và thu hồi vai trò",
  "settings.manage": "Quản lý cấu hình",
  "accounts.read": "Xem tài khoản",
  "accounts.manage": "Quản lý tài khoản",
  "audit.read": "Xem nhật ký",
  "system.dashboard.read": "Xem tổng quan quản trị",
} as const

export type Scope = keyof typeof scopes
export type Permission = keyof typeof permissions
export type Target = { scope: Scope; project?: string; record?: string }
export type Role = {
  id: string
  name: string
  description: string
  scope: Scope
  permissions: Permission[]
  delegable: boolean
  /** Explicit flag replacing the legacy role-name === "admin" heuristic for shared workspace access. */
  sharedWorkspace?: boolean
  retired: boolean
  deletedAt?: string
  /** Groups/items ("section/item") the role is limited to. Absent on legacy roles, which cover their whole scope. */
  areas?: string[]
}
export type Grant = { roleId: string; scope: Scope; project?: string; record?: string; by: string; at: string }
export type Access = { uid: string; superAdmin: boolean; state: "pending" | "active" | "locked" | "revoked" | "deleted"; grants: (Grant & { role: Role })[] }

export const systemItems = {
  "tong-quan": ["system", "system.dashboard.read"],
  "tai-khoan": ["system", "accounts.read"],
  "phan-quyen": ["system", "roles.manage"],
  "nhat-ky-hoat-dong": ["system", "audit.read"],
  "cai-dat-he-thong": ["system", "settings.manage"],
} as const

export const scopeKeys = Object.keys(scopes) as Scope[]
export const permissionKeys = Object.keys(permissions) as Permission[]
export const accountStates = {
  pending: "Chờ cấp quyền",
  active: "Đang hoạt động",
  locked: "Bị khóa",
  revoked: "Đã thu hồi quyền",
  deleted: "Đã xóa mềm",
} as const

export function can(access: Access, permission: Permission, target: Target) {
  if (access.superAdmin) return true
  if (access.state !== "active") return false
  return access.grants.some(({ role, scope, project, record }) =>
    !role.retired && role.permissions.includes(permission) &&
    (role.areas?.length ? areaScopes(role.areas).includes(target.scope) : scope === "system" || scope === target.scope) &&
    (!project || project === target.project) && (!record || record === target.record)
  )
}

export function isSystemReadOnly(access: Access) {
  // Read-only viewers (system-wide, or limited by areas) look at the super admin's shared workspace.
  const viewer = access.state === "active" && access.grants.some(({ scope, role }) =>
    !role.retired && role.permissions.includes("read") && (role.areas?.length ? true : scope === "system"))
  return !access.superAdmin && (can(access, "read", { scope: "system" }) || viewer) &&
    access.grants.every(({ scope, role }) =>
      (!role.areas?.length && scope !== "system" && scope !== "personal") || role.permissions.every((permission) => permission === "read"))
}

/**
 * Item-level visibility from role areas. Legacy grants allow every item of their scope;
 * area-limited grants allow only their checked items. "Tổng quan" is not area-limited.
 */
export function canOpenArea(access: Access, section: string, item: string) {
  if (access.superAdmin) return true
  const scope = areaSectionScope(section)
  if (scope === undefined) return true
  return access.state === "active" && access.grants.some(({ role, scope: grantScope }) => !role.retired && (
    role.areas?.length ? role.areas.includes(areaKey(section, item)) : scope === null || grantScope === "system" || grantScope === scope))
}

export function canOpenAnyArea(access: Access, areas: readonly string[]) {
  if (access.superAdmin) return true
  return areas.some((area) => {
    const [section, item] = area.split("/")
    return Boolean(section && item && canOpenArea(access, section, item))
  })
}

/** FREELANCE "Giá trị của tôi": roles that check this item see the project owner's personal share. */
export function canSeeFreelanceOwnShare(access: Access) {
  return !access.superAdmin && access.state === "active" &&
    access.grants.some(({ role }) => !role.retired && !!role.areas?.includes(freelanceOwnShareArea))
}

export function isSystemAdmin(access: Access) {
  return !access.superAdmin && access.state === "active" && access.grants.some(({ scope, project, record, role }) => {
    const sharedAdminRole = role.sharedWorkspace !== undefined
      ? role.sharedWorkspace
      : role.name.trim().toLowerCase() === "admin"
    return scope === "system" && !project && !record && !role.retired && sharedAdminRole &&
      role.permissions.includes("read") && role.permissions.includes("accounts.manage")
  })
}

export function hasSystemItem(access: Access, item: string) {
  const entry = systemItems[item as keyof typeof systemItems]
  if (!entry) return false
  const [, permission] = entry
  if (item === "tai-khoan") {
    // "Quản lý tài khoản" also hosts the former workspace-member grant form, so space managers keep access.
    return can(access, "accounts.read", { scope: "system" }) || can(access, "accounts.manage", { scope: "system" }) ||
      scopeKeys.some((scope) => can(access, "members.manage", { scope })) ||
      (access.state === "active" && access.grants.some((grant) => can(access, "members.manage", grant)))
  }
  if (item === "phan-quyen" || item === "nhat-ky-hoat-dong" || item === "cai-dat-he-thong") {
    return scopeKeys.some((scope) => can(access, permission, { scope })) ||
      (item !== "cai-dat-he-thong" && access.state === "active" && access.grants.some((grant) => can(access, permission, grant)))
  }
  return can(access, permission, { scope: "system" })
}

export function auditScopeKey({ scope, project, record }: Target) {
  return JSON.stringify([scope, project ?? null, record ?? null])
}

export const roleTemplates: Record<string, Permission[]> = {
  "Người chỉ xem": ["read"],
  "Thành viên nghiệp vụ": ["read", "create", "update"],
  "Quản lý không gian": ["read", "create", "update", "members.manage", "roles.manage"],
  "Quản trị viên hệ thống": ["accounts.read", "accounts.manage", "roles.manage", "settings.manage", "audit.read", "system.dashboard.read"],
}

const key = z.string().trim().min(1).max(128).regex(/^[\p{L}\p{N}_-]+$/u)
const name = z.string().trim().min(1, "Nhập tên.").max(100)
export const scopeSchema = z.enum(["system", "personal", "company", "freelance"])
export const roleInput = z.object({
  name,
  description: z.string().trim().max(500),
  scope: scopeSchema,
  permissions: z.array(z.custom<Permission>((p) => typeof p === "string" && permissionKeys.includes(p as Permission))).min(1, "Chọn ít nhất một quyền.").max(permissionKeys.length),
  delegable: z.boolean(),
  sharedWorkspace: z.boolean().optional(),
  areas: z.array(z.string().refine((value) => areaKeys.includes(value), "Nhóm/mục không hợp lệ.")).max(areaKeys.length).optional(),
})
const target = z.object({
  scope: scopeSchema,
  project: key.optional(),
  record: key.optional(),
}).refine(({ scope, project, record }) => scope !== "system" || (!project && !record), "Phạm vi hệ thống không nhận dự án hoặc bản ghi.")

export const accountInput = z.object({ name, email: z.email().trim().toLowerCase().max(250) })
export const settingsInput = z.object({
  name,
  notifications: z.boolean(),
  retentionDays: z.number().int().min(1).max(3650),
  categories: z.string().trim().max(2000),
})
export const adminCommand = z.discriminatedUnion("action", [
  accountInput.extend({ action: z.literal("create-account") }),
  z.object({ action: z.literal("edit-account"), uid: key, name }),
  z.object({ action: z.literal("account-state"), uid: key, state: z.enum(["locked", "deleted", "restore"]) }),
  z.object({ action: z.literal("purge-account"), uid: key }),
  roleInput.extend({ action: z.literal("save-role"), id: key.optional() }),
  z.object({ action: z.literal("retire-role"), id: key }),
  z.object({ action: z.literal("delete-role"), id: key }),
  z.object({ action: z.literal("grant"), uid: key.optional(), email: accountInput.shape.email.optional(), roleId: key, target })
    .refine((value) => Boolean(value.uid) !== Boolean(value.email), "Chọn tài khoản hoặc nhập email."),
  z.object({ action: z.literal("revoke"), uid: key, target }),
  z.object({ action: z.literal("settings"), scope: scopeSchema, settings: settingsInput }),
])

export type AdminCommand = z.infer<typeof adminCommand>
export type Settings = z.infer<typeof settingsInput>
export type AccountRow = {
  uid: string; name: string; email: string; createdAt: string; lastLogin: string; online: boolean
  state: Access["state"]; superAdmin: boolean; protected: boolean; purgePending: boolean; grants: Grant[]
}
export type AuditRow = {
  id: string; at: string; actor: string; actorLabel?: string; action: string; subject: string; target: Target
  result: "success" | "denied" | "failed" | "started"; detail?: string; before?: unknown; after?: unknown
}
export type AdminView = {
  accounts?: AccountRow[]; roles?: Role[]; audit?: AuditRow[]; settings?: Partial<Record<Scope, Settings>>
  totals?: { accounts: number; active: number; locked: number; pending: number; roles: number; permissions: number; members: Record<Scope, number> }
}
