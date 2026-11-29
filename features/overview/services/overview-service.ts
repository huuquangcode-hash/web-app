import { overviewNavigation, overviewActivityDescriptions } from "../data/navigation"

export function getOverviewModule(itemId: string) {
  return overviewNavigation.items.find((item) => item.id === itemId && item.id !== "dashboard")
}

export function getOverviewActivities() {
  return overviewNavigation.items
    .filter((item) => item.id !== "dashboard")
    .map((item) => ({ ...item, description: overviewActivityDescriptions[item.id] }))
}
