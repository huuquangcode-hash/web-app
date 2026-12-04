import { notFound } from "next/navigation"

import { DashboardModulePage } from "@/features/shared/components/dashboard-module-page"

import { can, hasSystemItem, scopeKeys, type Access } from "../data/access"
import { systemNavigation } from "../data/navigation"
import { getSystemModule } from "../services/system-service"
import { AdminPanel } from "./admin-panel"

export function SystemModule({ itemId, access }: { itemId: string; access: Access }) {
  const item = getSystemModule(itemId)
  if (!item) notFound()

  return (
    <DashboardModulePage section={systemNavigation.title} title={item.title}>
      <AdminPanel key={itemId} view={itemId} controls={{
        uid: access.uid,
        manageAccounts: can(access, "accounts.manage", { scope: "system" }),
        purgeAccounts: access.superAdmin,
        manageRoles: access.superAdmin,
        audit: hasSystemItem(access, "nhat-ky-hoat-dong"),
        grantTargets: access.superAdmin ? scopeKeys.map((scope) => ({ scope })) : [
          ...scopeKeys.filter((scope) => can(access, scope === "system" ? "accounts.manage" : "members.manage", { scope }) &&
            can(access, "roles.manage", { scope })).map((scope) => ({ scope })),
          ...access.grants.filter((grant) => (grant.project || grant.record) && can(access, "members.manage", grant) && can(access, "roles.manage", grant))
            .map(({ scope, project, record }) => ({ scope, project, record })),
        ],
      }} />
    </DashboardModulePage>
  )
}
