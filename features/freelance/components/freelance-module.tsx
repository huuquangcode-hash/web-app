import { notFound } from "next/navigation"

import { DashboardModulePage } from "@/features/shared/components/dashboard-module-page"

import { freelanceNavigation, type FreelanceDetailTab } from "../data/navigation"
import { FreelanceWorkspaceView } from "./freelance-workspace"

export function FreelanceModule({ itemId, projectId, tab }: { itemId: string; projectId?: string; tab?: FreelanceDetailTab }) {
  const item = freelanceNavigation.items.find(({ id }) => id === itemId)
  if (!item) notFound()

  return (
    <DashboardModulePage section={freelanceNavigation.title} title={item.title}>
      <FreelanceWorkspaceView key={itemId} view={item.id} initialProjectId={projectId} initialTab={tab} />
    </DashboardModulePage>
  )
}
