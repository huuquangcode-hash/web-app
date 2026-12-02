"use client"

import { Avatar, AvatarFallback, AvatarImage } from "@/components/ui/avatar"
import { Button } from "@/components/ui/button"

import { generations, generationLabels, type FamilyMember } from "../data/family"
import { familyFileUrl } from "../services/family-client"

export function FamilyAvatar({ member, fullHeight = false }: { member: FamilyMember; fullHeight?: boolean }) {
  return <Avatar size={fullHeight ? "default" : "lg"} aria-hidden="true"
    className={fullHeight ? "absolute inset-0 size-full rounded-none after:hidden" : undefined}>
    {member.photoId && <AvatarImage src={familyFileUrl(member.photoId)} alt="" className={fullHeight ? "aspect-auto rounded-none" : undefined} />}
    <AvatarFallback className={fullHeight ? "rounded-none text-lg" : undefined}>{member.name.split(/\s+/).slice(-2).map((part) => Array.from(part)[0]).join("").toLocaleUpperCase("vi")}</AvatarFallback>
  </Avatar>
}

const cardWidth = 122
const cardGap = 22
const step = cardWidth + cardGap
const labelWidth = 106

type Position = { member: FamilyMember; center: number }
type FamilyBranch = { key: string; pairCenter?: number; from: number[]; to: number[] }

function nameLines(name: string) {
  const words = name.trim().split(/\s+/)
  if (words.length <= 2) return words
  return [words[0], words.slice(1, -1).join(" "), words.at(-1)!]
}

function branchesBetween(parents: Position[], children: Position[]): FamilyBranch[] {
  const byId = new Map(parents.map((item) => [item.member.id, item]))
  const groups = new Map<string, FamilyBranch>()
  for (const child of children) {
    const ids = [...child.member.parentIds].sort()
    const linked = ids.flatMap((id) => {
      const position = byId.get(id)
      return position ? [position] : []
    })
    if (!linked.length) continue
    const key = linked.map(({ member }) => member.id).join("/")
    let branch = groups.get(key)
    if (!branch) {
      const [a, b] = linked
      const isCouple = b && a.member.spouseId === b.member.id && b.member.spouseId === a.member.id
      const pairCenter = isCouple ? (a.center + b.center) / 2 : undefined
      branch = { key, pairCenter, from: pairCenter === undefined ? linked.map(({ center }) => center) : [pairCenter], to: [] }
      groups.set(key, branch)
    }
    branch.to.push(child.center)
  }
  return [...groups.values()]
}

function BranchRails({ branches }: { branches: FamilyBranch[] }) {
  return <div aria-hidden="true" className="pointer-events-none relative" style={{ height: branches.length ? 60 + (branches.length - 1) * 12 : 32 }}>
    {branches.map(({ key, from, to }, lane) => {
      const y = 28 + lane * 12
      // Leave a gap between unrelated branches that start and end in the same column.
      const drops = to.map((x) => branches.some((branch) => branch.key !== key && branch.from.includes(x)) ? x - 10 : x)
      const left = Math.min(...from, ...drops)
      const right = Math.max(...from, ...drops)
      return <div key={key}>
        {from.map((x) => <span key={x} className="absolute w-0.5 bg-primary/45" style={{ left: x - 1, top: 0, height: y }} />)}
        <span className="absolute h-0.5 bg-primary/45" style={{ left: left - 1, width: right - left + 2, top: y }} />
        {drops.map((x) => <span key={x} className="absolute bottom-0 w-0.5 bg-primary/45" style={{ left: x - 1, top: y }}>
          <span className="absolute bottom-0 left-1/2 size-1.5 -translate-x-1/2 rotate-45 border-r-2 border-b-2 border-primary/45" />
        </span>)}
      </div>
    })}
  </div>
}

export function FamilyTree({ members, open }: { members: FamilyMember[]; open: (id: string) => void }) {
  if (!members.length) return <p className="rounded-lg border border-dashed p-8 text-center text-sm text-muted-foreground">Chưa có thành viên trong sơ đồ gia đình.</p>
  const groups = generations.map((generation) => members.filter((member) => member.generation === generation))
  const treeWidth = Math.max(2, ...groups.map((group) => group.length)) * step
  const rows = groups.map((group) => group.map((member, index) => ({
    member, center: (treeWidth - group.length * step) / 2 + index * step + step / 2,
  })))
  return (
    <div className="overflow-x-auto rounded-xl border bg-muted/20" aria-label="Gia phả theo ba thế hệ" role="region" tabIndex={0}>
      <div className="mx-auto py-5" style={{ width: treeWidth + labelWidth }}>
        {rows.map((row, index) => {
          const generation = generations[index]
          const next = rows[index + 1]
          const branches = next ? branchesBetween(row, next) : []
          const trunks = new Set(branches.flatMap(({ pairCenter }) => pairCenter === undefined ? [] : [pairCenter]))
          return <div key={generation} className="grid" style={{ gridTemplateColumns: `${labelWidth}px ${treeWidth}px` }}>
            <h2 className="self-center pl-3 text-sm font-semibold text-muted-foreground">{generationLabels[generation]}</h2>
            <div className="relative flex min-h-20 items-stretch justify-center" style={{ gap: cardGap }}>
              {!row.length && <p className="self-center text-sm text-muted-foreground">Chưa có thành viên</p>}
              {row.map(({ member, center }, i) => {
                const spouse = row[i + 1]?.member
                if (!spouse || member.spouseId !== spouse.id || spouse.spouseId !== member.id) return null
                const coupleX = center + step / 2
                return <div key={`couple-${member.id}`} aria-hidden="true" className="pointer-events-none absolute inset-y-0"
                  style={{ left: coupleX - cardGap / 2, width: cardGap }}>
                  <span className="absolute inset-x-0 top-1/2 h-0.5 bg-primary/65" />
                  {trunks.has(coupleX) && <span className="absolute top-1/2 bottom-0 left-1/2 w-0.5 -translate-x-1/2 bg-primary/45" />}
                </div>
              })}
              {row.map(({ member }) => (
                <Button key={member.id} type="button" size="default" variant="outline"
                  aria-label={member.name}
                  className="relative z-10 h-auto shrink-0 flex-col items-stretch justify-start gap-0 bg-card p-0 text-center whitespace-normal shadow-sm"
                  style={{ width: cardWidth }}
                  onClick={() => open(member.id)}>
                  <span className="relative h-20 shrink-0 overflow-hidden rounded-t-[inherit]"><FamilyAvatar member={member} fullHeight /></span>
                  <span className="flex min-w-0 flex-1 flex-col justify-center gap-1 px-2.5 py-2">
                    <span className="block font-semibold leading-tight wrap-anywhere">
                      {nameLines(member.name).map((line, index) => <span key={index} className="block">{line}</span>)}
                    </span>
                    <span className="block text-xs font-normal wrap-anywhere text-muted-foreground">{member.relationship || member.role || generationLabels[generation]}</span>
                  </span>
                </Button>
              ))}
            </div>
            {next && <div className="col-start-2"><BranchRails branches={branches} /></div>}
          </div>
        })}
      </div>
    </div>
  )
}
