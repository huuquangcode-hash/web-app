import { can, type Access, type Permission } from "@/features/system/data/access"

export const taskScope = { scope: "personal" } as const

export function canReadSharedTaskOverview(access: Access) {
  const editsWorkspace: Permission[] = ["create", "update", "delete", "settings.manage", "members.manage"]
  return !access.superAdmin && can(access, "read", { scope: "system" }) &&
    !editsWorkspace.some((permission) => can(access, permission, taskScope))
}

// Null is an unrestricted list inside the signed-in user's TASK workspace.
export function taskRecordFilter(access: Access, permission: Permission): string[] | null {
  if (can(access, permission, taskScope)) return null
  if (access.state !== "active") return []
  return [...new Set(access.grants.flatMap((grant) =>
    grant.scope === "personal" && !grant.project && grant.record && can(access, permission, { ...taskScope, record: grant.record })
      ? [grant.record] : []
  ))]
}
