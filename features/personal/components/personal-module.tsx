import { notFound } from "next/navigation"

import { DashboardModulePage } from "@/features/shared/components/dashboard-module-page"
import { ProfileDetails, type DashboardProfile } from "@/features/shared/components/profile-details"

import { personalNavigation } from "../data/navigation"
import { getPersonalModule } from "../services/personal-service"

export function PersonalModule({ itemId, profile }: { itemId: string; profile: DashboardProfile }) {
  const item = getPersonalModule(itemId)
  if (!item) notFound()

  return (
    <DashboardModulePage section={personalNavigation.title} title={item.title}>
      {item.id === "ho-so-ca-nhan" && <ProfileDetails profile={profile} />}
    </DashboardModulePage>
  )
}
