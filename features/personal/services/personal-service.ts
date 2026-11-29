import { personalNavigation } from "../data/navigation"

export function getPersonalModule(itemId: string) {
  return personalNavigation.items.find((item) => item.id === itemId)
}
