import { notFound } from "next/navigation"

import { DashboardModulePage } from "@/features/shared/components/dashboard-module-page"
import { can, type Access } from "@/features/system/data/access"

import { extensionNavigation } from "../data/navigation"
import { DrivePanel } from "./drive-panel"
import { MindMapsPanel } from "./mind-maps-panel"
import { NotesPanel } from "./notes-panel"
import { PersonalDocumentsPanel } from "./personal-documents-panel"

export function ExtensionModule({ itemId, access, filters }: {
  itemId: string
  access: Access
  filters: Record<string, string | string[] | undefined>
}) {
  const item = extensionNavigation.items.find(({ id }) => id === itemId)
  if (!item) notFound()
  const scope = { scope: "personal" } as const
  const update = can(access, "update", scope)
  const permissions = { create: can(access, "create", scope), update, delete: can(access, "delete", scope) }
  return (
    <DashboardModulePage section={extensionNavigation.title} title={item.title}>
      {item.id === "ghi-chu" ? (
        <NotesPanel key={access.uid} permissions={permissions} />
      ) : item.id === "so-do-tu-duy" ? (
        <MindMapsPanel key={access.uid} permissions={{ ...permissions, export: can(access, "export", scope) }} />
      ) : item.id === "tai-lieu-cua-toi" ? (
        <PersonalDocumentsPanel key={access.uid} permissions={permissions} />
      ) : (
        <DrivePanel key={access.uid} manage={update} result={typeof filters["ket-noi"] === "string" ? filters["ket-noi"] : undefined} />
      )}
    </DashboardModulePage>
  )
}
