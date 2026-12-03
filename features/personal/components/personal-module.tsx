import { notFound } from "next/navigation"

import { DashboardModulePage } from "@/features/shared/components/dashboard-module-page"
import type { Access } from "@/features/system/data/access"
import { can } from "@/features/system/data/access"

import { personalNavigation } from "../data/navigation"
import { getPersonalModule } from "../services/personal-service"
import { FamilyPanel } from "./family-panel"

export function PersonalModule({ itemId, access }: { itemId: string; access: Access }) {
  const item = getPersonalModule(itemId)
  if (!item) notFound()

  return (
    <DashboardModulePage section={personalNavigation.title} title={item.title} fillHeight={item.id === "thanh-vien-gia-dinh"}>
      <FamilyPanel view={item.id} permissions={{
        create: can(access, "create", { scope: "personal" }),
        update: can(access, "update", { scope: "personal" }),
        delete: can(access, "delete", { scope: "personal" }),
        download: can(access, "export", { scope: "personal" }),
      }} />
    </DashboardModulePage>
  )
}
