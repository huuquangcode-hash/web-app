import { completeFamilyParents, type FamilyMember } from "./family"

const vietnameseOrdinals = ["nhất", "hai", "ba", "tư", "năm", "sáu", "bảy", "tám", "chín", "mười"]

function roleOrder(value: string) {
  const title = value.toLocaleLowerCase("vi").trim()
  if (/(^|\s)(đầu|cả|trưởng)(\s|$)/u.test(title)) return 1
  const ordinal = title.match(/(?:^|\s)thứ\s+(\d{1,2}|nhất|hai|ba|tư|năm|sáu|bảy|tám|chín|mười)(?=\s|$)/u)?.[1]
  if (ordinal) return Number(ordinal) || vietnameseOrdinals.indexOf(ordinal) + 1
  if (/(^|\s)thứ(\s|$)/u.test(title)) return 2
  if (/(^|\s)(út|chủ webapp)(\s|$)/u.test(title)) return 101
}

function compareFamilyOrder(a: FamilyMember, b: FamilyMember) {
  const titleOrder = (member: FamilyMember) => member.siblingOrder ?? roleOrder(member.relationship) ?? roleOrder(member.role) ?? 100
  return titleOrder(a) - titleOrder(b) || compareBirthDate(a, b) || compareName(a, b)
}

function compareName(a: FamilyMember, b: FamilyMember) {
  return a.name.localeCompare(b.name, "vi") || a.id.localeCompare(b.id)
}

function compareBirthDate(a: FamilyMember, b: FamilyMember) {
  return Number(!a.birthDate) - Number(!b.birthDate) || a.birthDate.localeCompare(b.birthDate)
}

export function orderedFamilyGrandchildren(members: FamilyMember[], parents: FamilyMember[]) {
  const parentOrder = new Map(parents.map(({ id }, index) => [id, index]))
  const households = new Map<string, { order: number; children: FamilyMember[] }>()
  for (const child of members) {
    const ids = completeFamilyParents(parents, child.parentIds, child.generation)
      .filter((id) => parentOrder.has(id)).sort()
    const key = ids.length ? ids.join("/") : `unlinked:${child.id}`
    const household = households.get(key) ?? { order: Math.min(parents.length, ...ids.map((id) => parentOrder.get(id)!)), children: [] }
    household.children.push(child)
    households.set(key, household)
  }
  return [...households.values()]
    .sort((a, b) => a.order - b.order || compareName(a.children[0], b.children[0]))
    .flatMap(({ children }) => children.sort((a, b) => compareBirthDate(a, b) || compareName(a, b)))
}

function isSpouseRole(member: FamilyMember) {
  return /(?:^|\s)(?:vợ|chồng|rể|dâu)(?=\s|$)/u.test((member.relationship || member.role).toLocaleLowerCase("vi"))
}

export function orderedFamilyGeneration(members: FamilyMember[]): FamilyMember[] {
  const byId = new Map(members.map((member) => [member.id, member]))
  const visited = new Set<string>()
  const households: FamilyMember[][] = []
  for (const member of members) {
    if (visited.has(member.id)) continue
    visited.add(member.id)
    const spouse = member.spouseId ? byId.get(member.spouseId) : undefined
    if (!spouse || spouse.id === member.id || spouse.spouseId !== member.id) {
      households.push([member])
      continue
    }
    visited.add(spouse.id)
    const lead = Number(!!spouse.parentIds.length) - Number(!!member.parentIds.length) ||
      Number(isSpouseRole(member)) - Number(isSpouseRole(spouse)) ||
      compareFamilyOrder(member, spouse)
    households.push(lead <= 0 ? [member, spouse] : [spouse, member])
  }
  return households.sort(([a], [b]) => compareFamilyOrder(a, b)).flat()
}
