"use client"

import { Avatar, AvatarFallback, AvatarImage } from "@/components/ui/avatar"
import { Button } from "@/components/ui/button"

import { generations, generationLabels, type FamilyMember } from "../data/family"
import { familyFileUrl } from "../services/family-client"

export function FamilyAvatar({ member }: { member: FamilyMember }) {
  return <Avatar size="lg">
    {member.photoId && <AvatarImage src={familyFileUrl(member.photoId)} alt="" />}
    <AvatarFallback>{member.name.split(/\s+/).slice(-2).map((part) => Array.from(part)[0]).join("").toLocaleUpperCase("vi")}</AvatarFallback>
  </Avatar>
}

const cardWidth = 172
const cardHeight = 76
const stepX = 194
const stepY = 150
const top = 146
const labelWidth = 110

export function FamilyTree({ members, open }: { members: FamilyMember[]; open: (id: string) => void }) {
  if (!members.length) return <p className="rounded-lg border border-dashed p-8 text-center text-sm text-muted-foreground">Chưa có thành viên trong sơ đồ gia đình.</p>
  const groups = generations.map((generation) => members.filter((member) => member.generation === generation))
  const treeWidth = Math.max(2, ...groups.map((group) => group.length)) * stepX
  const positions = groups.flatMap((group, row) => group.map((member, index) => ({
    member, x: (treeWidth - group.length * stepX) / 2 + index * stepX + stepX / 2, y: row * stepY + 18,
  })))
  const byId = new Map(positions.map((position) => [position.member.id, position]))
  return (
    <div className="overflow-x-auto rounded-xl border bg-muted/20" aria-label="Gia phả theo ba thế hệ" role="region" tabIndex={0}>
      <div className="relative mx-auto" style={{ width: treeWidth + labelWidth, height: top + 2 * stepY - 20 }}>
        {generations.map((generation, row) => <div key={generation} className="absolute left-3 text-sm font-semibold text-muted-foreground"
          style={{ top: row * stepY + 43 }}>{generationLabels[generation]}</div>)}
        <div aria-hidden="true" className="pointer-events-none absolute inset-y-0" style={{ left: labelWidth, width: treeWidth }}>
          {positions.flatMap(({ member, x, y }) => member.parentIds.map((parentId) => {
            const parent = byId.get(parentId)
            if (!parent) return null
            const dy = y - parent.y - cardHeight
            const dx = x - parent.x
            return <div key={`${parentId}-${member.id}`} className="absolute h-0.5 origin-left bg-primary/40"
              style={{ left: parent.x, top: parent.y + cardHeight, width: Math.hypot(dx, dy), transform: `rotate(${Math.atan2(dy, dx)}rad)` }} />
          }))}
        </div>
        {positions.map(({ member, x, y }) => <Button key={member.id} type="button" variant="outline"
          className="absolute justify-start gap-2 bg-card px-2 text-left shadow-sm" style={{ left: labelWidth + x - cardWidth / 2, top: y, width: cardWidth, height: cardHeight }}
          onClick={() => open(member.id)}>
          <FamilyAvatar member={member} />
          <span className="min-w-0">
            <span className="block truncate font-semibold" title={member.name}>{member.name}</span>
            <span className="block truncate font-normal text-muted-foreground">{member.role || member.relationship || generationLabels[member.generation]}</span>
          </span>
        </Button>)}
        {groups.map((group, row) => !group.length && <p key={row} className="absolute text-sm text-muted-foreground"
          style={{ left: labelWidth + 12, top: row * stepY + 43 }}>Chưa có thành viên</p>)}
      </div>
    </div>
  )
}
