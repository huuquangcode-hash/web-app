import { companyNavigation } from "../data/navigation"

export function getCompanyModule(itemId: string) {
  return companyNavigation.items.find((item) => item.id === itemId)
}
