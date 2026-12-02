import type { FamilyMember } from "./family"

const vietnameseOrdinals = ["nhất", "hai", "ba", "tư", "năm", "sáu", "bảy", "tám", "chín", "mười"]

function titleOrder(member: FamilyMember) {
  if (member.siblingOrder != null) return member.siblingOrder
  const title = member.role.toLocaleLowerCase("vi").trim() + " " + member.relationship.toLocaleLowerCase("vi").trim()
  if (/(^|\s)(đầu|cả|trưởng)(\s|$)/u.test(title)) return 1
  const ordinal = title.match(/(?:^|\s)thứ\s+(\d{1,2}|nhất|hai|ba|tư|năm|sáu|bảy|tám|chín|mười)(?=\s|$)/u)?.[1]
  if (ordinal) return Number(ordinal) || vietnameseOrdinals.indexOf(ordinal) + 1
  if (/(^|\s)thứ(\s|$)/u.test(title)) return 2
  if (/(^|\s)(út|chủ webapp)(\s|$)/u.test(title)) return 101
  return 100
}

function compareFamilyOrder(a: FamilyMember, b: FamilyMember) {
  return titleOrder(a) - titleOrder(b) ||
    Number(!a.birthDate) - Number(!b.birthDate) ||
    a.birthDate.localeCompare(b.birthDate) ||
    a.name.localeCompare(b.name, "vi") || a.id.localeCompare(b.id)
}

function isSpouseRole(member: FamilyMember) {
  return /(?:^|\s)(?:vợ|chồng|rể|dâu)(?=\s|$)/u.test(`${member.role} ${member.relationship}`.toLocaleLowerCase("vi"))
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
