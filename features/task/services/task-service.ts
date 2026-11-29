import { taskNavigation } from "../data/navigation"

export function getTaskModule(itemId: string) {
  return taskNavigation.items.find((item) => item.id === itemId)
}
