import { overviewNavigation } from "@/features/overview/data/navigation"
import { personalNavigation } from "@/features/personal/data/navigation"
import { taskNavigation } from "@/features/task/data/navigation"
import { companyNavigation } from "@/features/company/data/navigation"
import { freelanceNavigation } from "@/features/freelance/data/navigation"
import { systemNavigation } from "@/features/system/data/navigation"
import { extensionNavigation } from "@/features/extension/data/navigation"

export const dashboardNavigation = [
  overviewNavigation,
  personalNavigation,
  taskNavigation,
  companyNavigation,
  freelanceNavigation,
  extensionNavigation,
  systemNavigation,
] as const

export type DashboardSectionId = (typeof dashboardNavigation)[number]["id"]

export function dashboardHref(section: string, item: string) {
  return section === "tong-quan" && item === "lich-cong-viec"
    ? "/dashboard"
    : `/dashboard/${section}/${item}`
}

export function dashboardLocation(pathname: string) {
  const [, , sectionId, itemId] = pathname.split("/")
  const section = dashboardNavigation.find(({ id }) =>
    id === (sectionId || "tong-quan"))
  const item = section?.items.find(({ id }) => id === (sectionId ? itemId : "lich-cong-viec"))
  return { section, item }
}
