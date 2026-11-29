import { freelanceNavigation } from "../data/navigation"

export function getFreelanceModule(itemId: string) {
  return freelanceNavigation.items.find((item) => item.id === itemId)
}
