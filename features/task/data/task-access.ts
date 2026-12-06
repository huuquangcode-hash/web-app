import { can, type Access, type Permission } from "@/features/system/data/access"

export const taskScope = { scope: "personal" } as const

// Null allows every record in the workspace selected by the server.
export function taskRecordFilter(access: Access, permission: Permission): string[] | null {
  if (can(access, permission, taskScope)) return null
  if (access.state !== "active") return []
  return [...new Set(access.grants.flatMap((grant) =>
    grant.scope === "personal" && !grant.project && grant.record && can(access, permission, { ...taskScope, record: grant.record })
      ? [grant.record] : []
  ))]
}
