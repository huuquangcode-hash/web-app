import "server-only"

import type { UserRecord } from "firebase-admin/auth"
import type { Query } from "firebase-admin/firestore"

import { getAppAdminAuth, getAppFirestore } from "@/lib/firestore-admin"
import { invalidateFirebaseUserCache } from "@/lib/firebase-session"

import { areaKeys, areaScopes } from "../data/areas"
import { auditScopeKey, can, canOpenArea, hasSystemItem, scopeKeys, type Access, type AccountRow, type AdminCommand, type AdminView, type AuditRow, type Grant, type Role, type Scope, type Settings, type Target } from "../data/access"
import { accountAccess, auditCollection, getSuperAdminEmail, isReservedIdentity, isSuperAdminIdentity, logTransaction, onlineWindowMs, presenceCollection, rolesCollection, settingsCollection, writeAudit, type AccountAccessDocument } from "./access-store"

export class AdminError extends Error {
  constructor(message: string, public status = 403) {
    super(message)
  }
}

const system = { scope: "system" } as const

function check(allowed: boolean) {
  if (!allowed) throw new AdminError("Bạn chưa được cấp quyền cho thao tác này.")
}

function sameTarget(grant: Grant, target: Target) {
  return grant.scope === target.scope && grant.project === target.project && grant.record === target.record
}

function assertMutable(access: Access, user: UserRecord) {
  check(user.uid !== access.uid && !isReservedIdentity(user.uid, user.email))
}

export function commandTarget(command: AdminCommand): Target {
  if (command.action === "grant" || command.action === "revoke") return command.target
  if (command.action === "save-role" || command.action === "settings") return { scope: command.scope }
  return system
}

function delegationAllowed(access: Access, role: Role, target: Target) {
  if (access.superAdmin) return true
  return role.delegable && can(access, target.scope === "system" ? "accounts.manage" : "members.manage", target) &&
    can(access, "roles.manage", target) &&
    role.permissions.every((permission) => can(access, permission, target))
}

async function changeGrant(access: Access, command: Extract<AdminCommand, { action: "grant" | "revoke" }>) {
  const { target, action } = command
  check(can(access, "roles.manage", target) && can(access, target.scope === "system" ? "accounts.manage" : "members.manage", target))
  const auth = getAppAdminAuth()
  const user = action === "grant" && command.email ? await auth.getUserByEmail(command.email) : await auth.getUser(command.uid!)
  const uid = user.uid
  assertMutable(access, user)
  const ref = accountAccess().doc(uid)
  await getAppFirestore().runTransaction(async (tx) => {
    const previous = (await tx.get(ref)).data() as AccountAccessDocument | undefined
    check(previous?.status !== "deleted")
    const current = previous?.grants ?? []
    const replaced = current.find((grant) => sameTarget(grant, target))
    const grants = current.filter((grant) => !sameTarget(grant, target))
    if (replaced && !access.superAdmin) {
      const oldRole = (await tx.get(rolesCollection().doc(replaced.roleId))).data() as Role | undefined
      check(!!oldRole && delegationAllowed(access, oldRole, target))
    }
    if (action === "grant") {
      const role = (await tx.get(rolesCollection().doc(command.roleId))).data() as Role | undefined
      if (!role) throw new AdminError("Không tìm thấy vai trò.", 404)
      check(!role.retired && role.scope === target.scope && delegationAllowed(access, role, target))
      if (replaced?.roleId === role.id) return
      if (grants.length >= 100) throw new AdminError("Tài khoản đã đạt giới hạn số phạm vi được cấp quyền.", 409)
      grants.push({ ...target, roleId: role.id, by: access.uid, at: new Date().toISOString() })
    } else if (!replaced) {
      throw new AdminError("Không tìm thấy quyền đã gán trong phạm vi này.", 404)
    }
    const sessionsAfter = replaced ? Math.floor(Date.now() / 1000) + 1 : previous?.sessionsAfter ?? 0
    tx.set(ref, { grants, roleIds: [...new Set(grants.map((grant) => grant.roleId))], revoked: grants.length === 0, sessionsAfter }, { merge: true })
    logTransaction(tx, access.uid, action, uid, target, "success", {
      before: replaced ?? null, after: grants.find((grant) => sameTarget(grant, target)) ?? null,
    })
  })
}

async function changeRole(access: Access, command: Extract<AdminCommand, { action: "save-role" | "retire-role" | "delete-role" }>) {
  check(access.superAdmin)
  const ref = command.id ? rolesCollection().doc(command.id) : rolesCollection().doc()
  await getAppFirestore().runTransaction(async (tx) => {
    const before = (await tx.get(ref)).data() as Role | undefined
    if (command.id && (!before || before.deletedAt)) throw new AdminError("Không tìm thấy vai trò.", 404)
    let after: Role
    if (command.action === "retire-role" || command.action === "delete-role") {
      if (!before) throw new AdminError("Không tìm thấy vai trò.", 404)
      // Super Admin may retire/delete a role that is still assigned: it is revoked from every account first.
      const assignments = await tx.get(accountAccess().where("roleIds", "array-contains", ref.id))
      const sessionsAfter = Math.floor(Date.now() / 1000) + 1
      assignments.docs.forEach((doc) => {
        const current = (doc.data() as AccountAccessDocument).grants ?? []
        const grants = current.filter((grant) => grant.roleId !== ref.id)
        tx.set(doc.ref, { grants, roleIds: [...new Set(grants.map((grant) => grant.roleId))], revoked: grants.length === 0, sessionsAfter }, { merge: true })
        current.filter((grant) => grant.roleId === ref.id).forEach((grant) =>
          logTransaction(tx, access.uid, "revoke", doc.id, { scope: grant.scope, ...(grant.project && { project: grant.project }), ...(grant.record && { record: grant.record }) }, "success", {
            before: grant, after: null, detail: `Tự thu hồi khi ${command.action === "delete-role" ? "xóa" : "ngừng"} vai trò ${before.name}.`,
          }))
      })
      after = { ...before, retired: true, ...(command.action === "delete-role" && { deletedAt: new Date().toISOString() }) }
    } else {
      const areas = command.areas ? areaKeys.filter((key) => command.areas!.includes(key)) : before?.areas
      if (areas && !areas.length) throw new AdminError("Chọn ít nhất một nhóm hoặc mục trong phạm vi áp dụng.", 400)
      // Area roles derive their data scope from the checked groups; legacy roles keep their single scope.
      const scope = areas?.length ? areaScopes(areas)[0] ?? "personal" : command.scope
      if (before?.retired) throw new AdminError("Không thể sửa vai trò đã ngừng sử dụng.", 409)
      if (before && !areas?.length && before.scope !== scope) throw new AdminError("Không thể đổi phạm vi của vai trò.", 409)
      if (/super[ -]*admin|quản trị viên cao nhất/iu.test(command.name)) throw new AdminError("Tên này dành riêng cho vai trò được bảo vệ.", 400)
      const { name, description, delegable, permissions, sharedWorkspace } = command
      after = { id: ref.id, name, description, scope, delegable, sharedWorkspace: sharedWorkspace ?? false, permissions: [...new Set(permissions)], retired: false, ...(areas?.length && { areas }) }
    }
    tx.set(ref, after)
    logTransaction(tx, access.uid, command.action, ref.id, { scope: after.scope }, "success", { before: before ?? null, after })
  })
}

async function updateAccount(access: Access, command: Extract<AdminCommand, { action: "create-account" | "edit-account" | "account-state" }>) {
  check(can(access, "accounts.manage", system))
  const auth = getAppAdminAuth()
  if (command.action === "create-account") {
    check(command.email !== getSuperAdminEmail())
    await writeAudit(access.uid, command.action, command.email, system, "started")
    const user = await auth.createUser({ email: command.email, displayName: command.name })
    await writeAudit(access.uid, command.action, user.uid, system, "success", { after: { name: command.name, email: command.email } })
    return
  }
  const user = await auth.getUser(command.uid)
  assertMutable(access, user)
  if (command.action === "edit-account") {
    await writeAudit(access.uid, command.action, user.uid, system, "started", { before: user.displayName ?? "", after: command.name })
    await auth.updateUser(user.uid, { displayName: command.name })
    invalidateFirebaseUserCache(user.uid)
    await writeAudit(access.uid, command.action, user.uid, system, "success", { before: user.displayName ?? "", after: command.name })
    return
  }
  const ref = accountAccess().doc(user.uid)
  await getAppFirestore().runTransaction(async (tx) => {
    const before = (await tx.get(ref)).data() as AccountAccessDocument | undefined
    const status = command.state === "restore" ? null : command.state
    if (before?.purge || before?.purgedAt) throw new AdminError("Không thể đổi trạng thái khi tài khoản đang hoặc đã bị xóa vĩnh viễn.", 409)
    if (before?.status === "deleted" && status === "locked") throw new AdminError("Hãy khôi phục tài khoản trước.", 409)
    tx.set(ref, { status, sessionsAfter: Math.floor(Date.now() / 1000) + 1 }, { merge: true })
    logTransaction(tx, access.uid, command.action, user.uid, system, "success", {
      before: before?.status ?? (user.disabled ? "locked" : null), after: status,
    })
  })
  if (command.state === "restore" && user.disabled) {
    await auth.updateUser(user.uid, { disabled: false })
    await writeAudit(access.uid, command.action, user.uid, system, "success", { detail: "Đã mở khóa trong Firebase Authentication." })
  }
  invalidateFirebaseUserCache(user.uid)
}

function authUserMissing(error: unknown) {
  return typeof error === "object" && error !== null && "code" in error && error.code === "auth/user-not-found"
}

async function purgeAccount(access: Access, uid: string) {
  check(access.superAdmin && uid !== access.uid && !isReservedIdentity(uid))
  const auth = getAppAdminAuth()
  const user = await auth.getUser(uid).catch((error) => {
    if (authUserMissing(error)) return null
    throw error
  })
  if (user) assertMutable(access, user)
  const db = getAppFirestore()
  const ref = accountAccess().doc(uid)
  const purge = await db.runTransaction(async (tx) => {
    const before = (await tx.get(ref)).data() as AccountAccessDocument | undefined
    if (!user && (!before || before.purgedAt)) return null
    if (before?.status !== "deleted") throw new AdminError("Hãy xóa mềm tài khoản trước khi xóa vĩnh viễn.", 409)
    if (before.purge) {
      check(!isReservedIdentity(uid, before.purge.email ?? undefined))
      return before.purge
    }
    if (!user) throw new AdminError("Không tìm thấy tài khoản Firebase.", 404)
    // Keep the account soft-deleted while Firebase Auth and Firestore are finalized separately.
    const pending = { email: user.email ?? null }
    tx.update(ref, { purge: pending })
    logTransaction(tx, access.uid, "purge-account", uid, system, "started", { before: { ...pending, status: "deleted" } })
    return pending
  })
  if (!purge) return

  await auth.deleteUser(uid).catch((error) => {
    if (!authUserMissing(error)) throw error
  })
  invalidateFirebaseUserCache(uid)
  await db.runTransaction(async (tx) => {
    if (!(await tx.get(ref)).get("purge")) return
    tx.set(ref, { status: "deleted", purgedAt: new Date().toISOString() } satisfies AccountAccessDocument)
    tx.delete(presenceCollection().doc(uid))
    logTransaction(tx, access.uid, "purge-account", uid, system, "success", {
      before: { ...purge, status: "deleted" }, after: null,
    })
  })
}

export async function executeAdminCommand(access: Access, command: AdminCommand) {
  switch (command.action) {
    case "create-account": case "edit-account": case "account-state":
      return updateAccount(access, command)
    case "purge-account":
      return purgeAccount(access, command.uid)
    case "save-role": case "retire-role": case "delete-role":
      return changeRole(access, command)
    case "grant": case "revoke":
      return changeGrant(access, command)
    case "settings": {
      const target = { scope: command.scope }
      check(can(access, "settings.manage", target))
      const ref = settingsCollection().doc(target.scope)
      return getAppFirestore().runTransaction(async (tx) => {
        const before = (await tx.get(ref)).data() ?? null
        tx.set(ref, command.settings)
        logTransaction(tx, access.uid, command.action, target.scope, target, "success", { before, after: command.settings })
      })
    }
  }
}

async function loadAccounts(access: Access, global: boolean, view: string) {
  const auth = getAppAdminAuth()
  const docs = await accountAccess().get()
  const visibleGrants = (grants: Grant[]) => global ? grants : grants.filter((grant) =>
    can(access, "members.manage", grant) || can(access, "roles.manage", grant)
  )
  const byUid = new Map(docs.docs.map((doc) => [doc.id, doc.data() as AccountAccessDocument]))
  const users: UserRecord[] = []
  if (global) {
    let token: string | undefined
    do {
      const page = await auth.listUsers(1000, token)
      users.push(...page.users)
      token = page.pageToken
    } while (token)
  } else {
    const ids = [...byUid].filter(([, data]) => visibleGrants(data.grants ?? []).length).map(([uid]) => ({ uid }))
    for (let i = 0; i < ids.length; i += 100) users.push(...(await auth.getUsers(ids.slice(i, i + 100))).users)
  }
  const rows: AccountRow[] = []
  for (let i = 0; i < users.length; i += 100) {
    const page = users.slice(i, i + 100)
    const presence = await getAppFirestore().getAll(...page.map((user) => presenceCollection().doc(user.uid)))
    page.forEach((user, j) => {
      const metadata = byUid.get(user.uid)
      const grants = visibleGrants(metadata?.grants ?? [])
      const sessions = presence[j].get("sessions") as Record<string, number> | undefined
      const superAdmin = isSuperAdminIdentity(user)
      const state = metadata?.status ?? (user.disabled ? "locked" : (grants.length || superAdmin) ? "active" : metadata?.revoked ? "revoked" : "pending")
      const online = state !== "locked" && state !== "deleted" && Object.entries(sessions ?? {}).some(([authTime, time]) =>
        Number(authTime) >= (metadata?.sessionsAfter ?? 0) && time > Date.now() - onlineWindowMs
      )
      rows.push({
        uid: user.uid, name: user.displayName ?? "", email: user.email ?? "", createdAt: user.metadata.creationTime,
        lastLogin: user.metadata.lastSignInTime, online, state, superAdmin,
        protected: isReservedIdentity(user.uid, user.email), purgePending: !!metadata?.purge, grants,
      })
    })
  }
  if (access.superAdmin && view === "tai-khoan") {
    const listed = new Set(users.map((user) => user.uid))
    for (const [uid, metadata] of byUid) {
      if (!metadata.purge || listed.has(uid)) continue
      const email = metadata.purge.email ?? ""
      rows.push({
        uid, name: "", email, createdAt: "", lastLogin: "", online: false, state: "deleted", grants: [],
        superAdmin: false, protected: isReservedIdentity(uid, email), purgePending: true,
      })
    }
  }
  return rows.sort((a, b) => (a.name || a.email).localeCompare(b.name || b.email, "vi"))
}

async function withActorLabels(rows: AuditRow[]) {
  const ids = [...new Set(rows.map(({ actor }) => actor).filter(Boolean))]
  const labels = new Map<string, string>()
  for (let i = 0; i < ids.length; i += 100) {
    const { users } = await getAppAdminAuth().getUsers(ids.slice(i, i + 100).map((uid) => ({ uid })))
    users.forEach((user) => labels.set(user.uid, user.email || user.displayName || user.uid))
  }
  return rows.map((row) => ({ ...row, actorLabel: labels.get(row.actor) }))
}

export async function loadAdminView(access: Access, item: string, subject?: string): Promise<AdminView> {
  check(hasSystemItem(access, item) && canOpenArea(access, "quan-tri", item))
  const globalAccounts = can(access, "accounts.read", system) || can(access, "accounts.manage", system)
  if (item === "nhat-ky-hoat-dong") {
    let query: Query = auditCollection()
    if (subject) query = query.where("subject", "==", subject)
    const base = query.orderBy("at", "desc").limit(100)
    const queries: Query[] = []
    if (can(access, "audit.read", system)) queries.push(base)
    else {
      const keys = new Set(access.grants.filter((grant) => can(access, "audit.read", grant)).flatMap((grant) => {
        const key = auditScopeKey(grant)
        return grant.scope === "personal" ? [key, `${access.uid}:${key}`] : [key]
      }))
      const values = [...keys]
      for (let i = 0; i < values.length; i += 30) queries.push(base.where("audiences", "array-contains-any", values.slice(i, i + 30)))
    }
    const audit = await Promise.all(queries.map((part) => part.get()))
    const rows = new Map(audit.flatMap((page) => page.docs.map((doc) => [doc.id, { ...doc.data(), id: doc.id } as AuditRow])))
    const sorted = [...rows.values()].sort((a, b) => b.at.localeCompare(a.at)).slice(0, 100)
    return { audit: await withActorLabels(sorted) }
  }
  if (item === "cai-dat-he-thong") {
    const allowed = scopeKeys.filter((scope) => can(access, "settings.manage", { scope }))
    const settings = await getAppFirestore().getAll(...allowed.map((scope) => settingsCollection().doc(scope)))
    return { settings: Object.fromEntries(settings.map((doc) => [doc.id as Scope, doc.data() as Settings | undefined ?? {
      name: "", notifications: true, retentionDays: 90, categories: "",
    }])) }
  }
  const showAllAccounts = item === "tong-quan" || globalAccounts ||
    ((item === "phan-quyen" || item === "tai-khoan") && (can(access, "roles.manage", system) || can(access, "members.manage", system)))
  const [accounts, roles] = await Promise.all([
    loadAccounts(access, showAllAccounts, item),
    rolesCollection().get(),
  ])
  const allRoles = roles.docs.map((doc) => doc.data() as Role).filter((role) => !role.deletedAt)
  const roleRows = allRoles.filter((role) =>
    access.superAdmin || can(access, "roles.manage", { scope: role.scope }) ||
    access.grants.some((grant) => grant.scope === role.scope && delegationAllowed(access, role, grant)) ||
    accounts.some((account) => account.grants.some((grant) => grant.roleId === role.id))
  )
  if (item === "tong-quan") {
    const recent = can(access, "audit.read", system) ? await auditCollection().orderBy("at", "desc").limit(10).get() : null
    const rolesInUse = allRoles.filter((role) => !role.retired)
    return {
      totals: {
        accounts: accounts.length, active: accounts.filter((user) => user.state === "active").length,
        locked: accounts.filter((user) => user.state === "locked").length, pending: accounts.filter((user) => user.state === "pending").length,
        roles: rolesInUse.length, permissions: new Set(rolesInUse.flatMap((role) => role.permissions)).size,
        members: Object.fromEntries(scopeKeys.map((scope) => [scope, accounts.filter((user) => user.grants.some((grant) => grant.scope === scope)).length])) as Record<Scope, number>,
      },
      audit: recent ? await withActorLabels(recent.docs.map((doc) => ({ ...doc.data(), id: doc.id }) as AuditRow)) : undefined,
    }
  }
  return { accounts, roles: roleRows }
}
