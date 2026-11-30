import { notFound } from "next/navigation"

import { DashboardModulePage } from "@/features/shared/components/dashboard-module-page"

import { freelanceNavigation } from "../data/navigation"
import { FreelanceWorkspaceView } from "./freelance-workspace"

export function FreelanceModule({ itemId, projectId }: { itemId: string; projectId?: string }) {
  const item = freelanceNavigation.items.find(({ id }) => id === itemId)
  if (!item) notFound()

  return (
    <DashboardModulePage section={freelanceNavigation.title} title={item.title} wide={item.id === "du-an" || item.id === "tong-quan"}>
      <FreelanceWorkspaceView key={itemId} view={item.id} initialProjectId={projectId} />
    </DashboardModulePage>
  )
}
