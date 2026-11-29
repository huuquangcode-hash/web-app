import { notFound } from "next/navigation"

import { DashboardModulePage } from "@/features/shared/components/dashboard-module-page"
import { ProfileDetails, type DashboardProfile } from "@/features/shared/components/profile-details"

import { systemNavigation } from "../data/navigation"
import { getSystemModule } from "../services/system-service"

export function SystemModule({ itemId, profile }: { itemId: string; profile: DashboardProfile }) {
  const item = getSystemModule(itemId)
  if (!item) notFound()

  return (
    <DashboardModulePage section={systemNavigation.title} title={item.title}>
      {item.id === "tai-khoan" && <ProfileDetails profile={profile} />}
    </DashboardModulePage>
  )
}
