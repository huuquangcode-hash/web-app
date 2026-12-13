import { companyNavigation } from "@/features/company/data/navigation"
import { extensionNavigation } from "@/features/extension/data/navigation"
import { freelanceNavigation } from "@/features/freelance/data/navigation"
import { personalNavigation } from "@/features/personal/data/navigation"
import { systemNavigation } from "@/features/system/data/navigation"
import { taskNavigation } from "@/features/task/data/navigation"

type AreaScope = "system" | "personal" | "company" | "freelance"

/**
 * Groups and items a role can be limited to ("Phạm vi áp dụng" checkboxes).
 * Each group belongs to one data scope; "Tổng quan" is always available and is not listed.
 */
export const areaGroups = [
  { id: personalNavigation.id, title: personalNavigation.title, scope: "personal", items: personalNavigation.items },
  { id: taskNavigation.id, title: taskNavigation.title, scope: "personal", items: taskNavigation.items },
  { id: extensionNavigation.id, title: extensionNavigation.title, scope: "personal", items: extensionNavigation.items },
  { id: companyNavigation.id, title: companyNavigation.title, scope: "company", items: companyNavigation.items },
  { id: freelanceNavigation.id, title: freelanceNavigation.title, scope: "freelance", items: freelanceNavigation.items },
  { id: systemNavigation.id, title: systemNavigation.title, scope: "system", items: systemNavigation.items },
] as const satisfies readonly { id: string; title: string; scope: AreaScope; items: readonly { id: string; title: string }[] }[]

export type AreaGroup = (typeof areaGroups)[number]

export const areaKey = (section: string, item: string) => `${section}/${item}`
export const areaKeys: string[] = areaGroups.flatMap((group) => group.items.map((item) => areaKey(group.id, item.id)))
const scopeBySection = new Map<string, AreaScope>(areaGroups.map((group) => [group.id, group.scope]))

export function areaSectionScope(section: string) {
  return scopeBySection.get(section)
}

/** Data scopes covered by a list of area keys, in a stable order. */
export function areaScopes(areas: readonly string[]): AreaScope[] {
  const covered = new Set(areas.map((key) => scopeBySection.get(key.split("/")[0])).filter((scope) => scope !== undefined))
  return (["personal", "company", "freelance", "system"] as const).filter((scope) => covered.has(scope))
}

/** Every area of a legacy (scope-only) role, used to prefill the checkboxes. */
export function areasOfScope(scope: AreaScope) {
  if (scope === "system") return [...areaKeys]
  return areaGroups.filter((group) => group.scope === scope).flatMap((group) => group.items.map((item) => areaKey(group.id, item.id)))
}

/** Human-readable "Nhóm: mục, mục" lines for a role's areas. */
export function areaSummary(areas: readonly string[]) {
  const selected = new Set(areas)
  return areaGroups.flatMap((group) => {
    const items = group.items.filter((item) => selected.has(areaKey(group.id, item.id)))
    if (!items.length) return []
    return [{ group: group.title, items: items.length === group.items.length ? "Tất cả các mục" : items.map((item) => item.title).join(", ") }]
  })
}
