import { companyNavigation } from "@/features/company/data/navigation"
import { extensionNavigation } from "@/features/extension/data/navigation"
import { freelanceNavigation } from "@/features/freelance/data/navigation"
import { overviewNavigation } from "@/features/overview/data/navigation"
import { personalNavigation } from "@/features/personal/data/navigation"
import { systemNavigation } from "@/features/system/data/navigation"
import { taskNavigation } from "@/features/task/data/navigation"

type AreaScope = "system" | "personal" | "company" | "freelance"

/** Extra permission-only item: see the owner's personal share ("Giá trị của tôi") in FREELANCE. */
export const freelanceOwnShareArea = "freelance/gia-tri-cua-toi"

/**
 * Groups and items a role can be limited to ("Phạm vi áp dụng" checkboxes).
 * Each group belongs to one data scope; "Tổng quan" only aggregates other groups and adds no data scope.
 */
export const areaGroups = [
  { id: overviewNavigation.id, title: overviewNavigation.title, scope: null, items: overviewNavigation.items },
  { id: personalNavigation.id, title: personalNavigation.title, scope: "personal", items: personalNavigation.items },
  { id: taskNavigation.id, title: taskNavigation.title, scope: "personal", items: taskNavigation.items },
  { id: extensionNavigation.id, title: extensionNavigation.title, scope: "personal", items: extensionNavigation.items },
  { id: companyNavigation.id, title: companyNavigation.title, scope: "company", items: companyNavigation.items },
  { id: freelanceNavigation.id, title: freelanceNavigation.title, scope: "freelance", items: [
    ...freelanceNavigation.items, { id: "gia-tri-cua-toi", title: "Giá trị của tôi (phần chia của chủ dự án)" },
  ] },
  { id: systemNavigation.id, title: systemNavigation.title, scope: "system", items: systemNavigation.items },
] as const satisfies readonly { id: string; title: string; scope: AreaScope | null; items: readonly { id: string; title: string }[] }[]

export type AreaGroup = (typeof areaGroups)[number]

export const areaKey = (section: string, item: string) => `${section}/${item}`
export const areaKeys: string[] = areaGroups.flatMap((group) => group.items.map((item) => areaKey(group.id, item.id)))
export const personalAreas = personalNavigation.items.map((item) => areaKey(personalNavigation.id, item.id))
export const extensionAreas = extensionNavigation.items.map((item) => areaKey(extensionNavigation.id, item.id))
export const taskApiAreas = [
  ...taskNavigation.items.map((item) => areaKey(taskNavigation.id, item.id)),
  ...overviewNavigation.items.map((item) => areaKey(overviewNavigation.id, item.id)),
]
export const freelancePageAreas = freelanceNavigation.items.map((item) => areaKey(freelanceNavigation.id, item.id))
const scopeBySection = new Map<string, AreaScope | null>(areaGroups.map((group) => [group.id, group.scope]))

/** The data scope of a menu group: undefined when the group is not area-controlled, null for "Tổng quan". */
export function areaSectionScope(section: string) {
  return scopeBySection.get(section)
}

/** Data scopes covered by a list of area keys, in a stable order. */
export function areaScopes(areas: readonly string[]): AreaScope[] {
  const covered = new Set(areas.map((key) => scopeBySection.get(key.split("/")[0])).filter((scope) => scope != null))
  return (["personal", "company", "freelance", "system"] as const).filter((scope) => covered.has(scope))
}

/** Every area of a legacy (scope-only) role, used to prefill the checkboxes. */
export function areasOfScope(scope: AreaScope) {
  if (scope === "system") return areaKeys.filter((key) => key !== freelanceOwnShareArea)
  return areaGroups.filter((group) => group.scope === scope || group.scope === null)
    .flatMap((group) => group.items.map((item) => areaKey(group.id, item.id)))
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
