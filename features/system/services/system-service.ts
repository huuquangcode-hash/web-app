import { systemNavigation } from "../data/navigation"

export function getSystemModule(itemId: string) {
  return systemNavigation.items.find((item) => item.id === itemId)
}
