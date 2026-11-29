import { taskNavigation } from "../data/navigation"

export function getTaskModule(itemId: string) {
  if (itemId === "dang-lam") return { id: "dang-lam", title: "Công việc đang làm" } as const
  return taskNavigation.items.find((item) => item.id === itemId)
}
