import "server-only"

import type { Transaction } from "firebase-admin/firestore"

import { FirestoreConfigurationError, getAppFirestore } from "@/lib/firestore-admin"
import type { FirebaseProfile } from "@/lib/firebase-session"
import { canOpenFreelance } from "@/features/freelance/data/freelance-access"
import { taskRecordFilter } from "@/features/task/data/task-access"

import { areaKeys, freelancePageAreas, taskApiAreas } from "../data/areas"
import { auditScopeKey, canOpenAnyArea, canOpenArea, hasSystemItem, can, isSystemAdmin, isSystemReadOnly, type Access, type AuditRow, type Grant, type Role, type Scope, type Settings, type Target } from "../data/access"

const defaultSuperAdminEmail = "huuquangcode@gmail.com"
export const onlineWindowMs = 90_000

export function getSuperAdminEmail() {
  return process.env.FIREBASE_SUPER_ADMIN_EMAIL?.trim().toLowerCase() || defaultSuperAdminEmail
}
export type AccountAccessDocument = {
  grants?: Grant[]; status?: "locked" | "deleted" | null; revoked?: boolean; sessionsAfter?: number
  purge?: { email: string | null }
  purgedAt?: string
}
export const accountAccess = () => getAppFirestore().collection("accountAccess")
export const rolesCollection = () => getAppFirestore().collection("accessRoles")
export const auditCollection = () => getAppFirestore().collection("accessAudit")
export const presenceCollection = () => getAppFirestore().collection("accountPresence")
export const settingsCollection = () => getAppFirestore().collection("systemSettings")

export async function getSystemSettings(scope: Scope) {
  return (await settingsCollection().doc(scope).get()).data() as Settings | undefined
}

export function isSuperAdminIdentity(user: { uid: string; email?: string | null; emailVerified?: boolean }) {
  return user.uid === process.env.FIREBASE_SUPER_ADMIN_UID && user.email?.toLowerCase() === getSuperAdminEmail() && user.emailVerified === true
}

export function isReservedIdentity(uid: string, email?: string) {
  return uid === process.env.FIREBASE_SUPER_ADMIN_UID || email?.toLowerCase() === getSuperAdminEmail()
}

export async function getAccess(user: FirebaseProfile): Promise<Access> {
  if (isSuperAdminIdentity(user)) return { uid: user.uid, superAdmin: true, state: "active", grants: [] }
  const data = (await accountAccess().doc(user.uid).get()).data() as AccountAccessDocument | undefined
  const grants = data?.grants ?? []
  const refs = [...new Set(grants.map(({ roleId }) => roleId))].map((id) => rolesCollection().doc(id))
  const roles = refs.length ? await getAppFirestore().getAll(...refs) : []
  const byId = new Map(roles.filter((doc) => doc.exists).map((doc) => [doc.id, doc.data() as Role]))
  const effective = grants.flatMap((grant) => {
    const role = byId.get(grant.roleId)
    // Area roles may change their primary scope when edited; the grant still applies.
    return role && !role.retired && (role.scope === grant.scope || !!role.areas?.length) ? [{ ...grant, role }] : []
  })
  const state = data?.status ?? (
    user.authTime < (data?.sessionsAfter ?? 0) ? "revoked" : effective.length ? "active" : data?.revoked ? "revoked" : "pending"
  )
  return { uid: user.uid, superAdmin: false, state, grants: effective }
}

export function dashboardLinks(access: Access) {
  const taskRead = taskRecordFilter(access, "read")
  return {
    scopes: (["personal", "company", "freelance"] as const).filter((scope) =>
      scope === "freelance" ? canOpenFreelance(access) && canOpenAnyArea(access, freelancePageAreas) : can(access, "read", { scope })),
    task: (taskRead === null || taskRead.length > 0) && canOpenAnyArea(access, taskApiAreas),
    system: ["tong-quan", "tai-khoan", "phan-quyen", "nhat-ky-hoat-dong", "cai-dat-he-thong"].filter((item) => hasSystemItem(access, item) && canOpenArea(access, "quan-tri", item)),
    // Group/item keys ("section/item") the account may open; roles limited by "Phạm vi áp dụng" narrow this list.
    areas: areaKeys.filter((key) => {
      const [section, item] = key.split("/")
      return canOpenArea(access, section, item)
    }),
  }
}

export type DashboardLinks = ReturnType<typeof dashboardLinks>

export function personalWorkspaceTarget(access: Access, shareWithViewers = true) {
  const readOnly = shareWithViewers && isSystemReadOnly(access)
  if (!readOnly && !isSystemAdmin(access)) return { owner: access.uid, readOnly: false }
  const owner = process.env.FIREBASE_SUPER_ADMIN_UID
  if (!owner) throw new FirestoreConfigurationError("Máy chủ chưa cấu hình không gian làm việc chung.")
  return { owner, readOnly }
}

export function auditData(actor: string, action: string, subject: string, target: Target, result: AuditRow["result"],
  details: Pick<AuditRow, "before" | "after" | "detail"> = {}) {
  const { scope, project, record } = target
  const keys = new Set([
    auditScopeKey({ scope }), auditScopeKey({ scope, project }), auditScopeKey({ scope, record }), auditScopeKey(target),
  ])
  const audiences = [...keys].map((key) => action.startsWith("task.") ? `${actor}:${key}` : key)
  return { at: new Date().toISOString(), actor, action, subject, target, result, audiences, ...details }
}

export function writeAudit(...args: Parameters<typeof auditData>) {
  return auditCollection().add(auditData(...args))
}

export function logTransaction(tx: Transaction, ...args: Parameters<typeof auditData>) {
  tx.create(auditCollection().doc(), auditData(...args))
}

export async function updatePresence(user: FirebaseProfile, active: boolean) {
  const ref = presenceCollection().doc(user.uid)
  const now = Date.now()
  await getAppFirestore().runTransaction(async (tx) => {
    const old = (await tx.get(ref)).get("sessions") as Record<string, number> | undefined
    const sessions = Object.fromEntries(Object.entries(old ?? {}).filter(([, time]) => time > now - onlineWindowMs))
    if (active) sessions[user.authTime] = now
    else delete sessions[user.authTime]
    tx.set(ref, { sessions })
  })
}
