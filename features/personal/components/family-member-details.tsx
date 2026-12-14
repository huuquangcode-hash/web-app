"use client"

import { DownloadIcon, PencilIcon, XIcon } from "lucide-react"
import { Dialog } from "radix-ui"
import type { ReactNode } from "react"

import { Badge } from "@/components/ui/badge"
import { Button } from "@/components/ui/button"

import {
  birthCertificateLabel, formatFamilyDay, genderLabels, generationLabels, licenseKeys, licenseLabels,
  type FamilyDocument, type FamilyMember,
} from "../data/family"
import { familyFileUrl } from "../services/family-client"
import { FamilyAvatar } from "./family-tree"

function Row({ label, children }: { label: string; children: ReactNode }) {
  return <div className="grid grid-cols-[9rem_1fr] gap-2 py-1.5 text-sm">
    <dt className="text-muted-foreground">{label}</dt>
    <dd className="min-w-0 wrap-anywhere">{children || "—"}</dd>
  </div>
}

/** Read-only member profile opened from the family tree; editing stays behind an explicit button. */
export function FamilyMemberDetails({ member, members, documents, today, canEdit, canDownload, onClose, onEdit }: {
  member: FamilyMember | null; members: FamilyMember[]; documents: FamilyDocument[]; today: string
  canEdit: boolean; canDownload: boolean; onClose: () => void; onEdit: (id: string) => void
}) {
  const byId = new Map(members.map((item) => [item.id, item]))
  const name = (id?: string | null) => (id && byId.get(id)?.name) || ""
  const files = member ? documents.filter(({ memberId }) => memberId === member.id) : []

  return (
    <Dialog.Root open={!!member} onOpenChange={(open) => { if (!open) onClose() }}>
      <Dialog.Portal>
        <Dialog.Overlay className="fixed inset-0 z-50 bg-black/30" />
        <Dialog.Content className="fixed inset-x-4 top-1/2 z-50 mx-auto max-h-[88dvh] max-w-xl -translate-y-1/2 overflow-y-auto rounded-xl border bg-popover p-5 text-popover-foreground shadow-lg">
          {member && <>
            <div className="flex items-start gap-3">
              <span className="size-16 shrink-0 overflow-hidden rounded-lg"><FamilyAvatar member={member} /></span>
              <div className="min-w-0 flex-1">
                <Dialog.Title className="text-lg font-semibold wrap-anywhere">{member.name}</Dialog.Title>
                <Dialog.Description className="text-sm text-muted-foreground">
                  {[generationLabels[member.generation], member.role, member.relationship].filter(Boolean).join(" · ")}
                </Dialog.Description>
              </div>
              <Dialog.Close asChild><Button variant="ghost" size="icon-sm" aria-label="Đóng"><XIcon /></Button></Dialog.Close>
            </div>

            <dl className="mt-4 divide-y">
              <Row label="Giới tính">{genderLabels[member.gender]}</Row>
              <Row label="Ngày sinh">{member.birthDate && formatFamilyDay(member.birthDate)}</Row>
              <Row label="Cha / mẹ">{member.parentIds.map(name).filter(Boolean).join(", ")}</Row>
              <Row label="Vợ / chồng">{name(member.spouseId)}</Row>
              {member.siblingOrder ? <Row label="Thứ tự anh chị em">{member.siblingOrder}</Row> : null}
              <Row label="Email">{member.email && <a className="text-primary hover:underline" href={`mailto:${member.email}`}>{member.email}</a>}</Row>
              <Row label="Điện thoại">{[member.phone, member.alternatePhone].filter(Boolean).join(" · ")}</Row>
              {licenseKeys.map((key) => {
                const value = member[key]
                if (!value?.number && !value?.expiresOn) return <Row key={key} label={licenseLabels[key]}>{""}</Row>
                const expired = !!value.expiresOn && value.expiresOn < today
                return <Row key={key} label={licenseLabels[key]}>
                  {value.number || "—"}{value.expiresOn && <span className="text-muted-foreground"> · hạn {formatFamilyDay(value.expiresOn)}</span>}
                  {expired && <Badge variant="destructive" className="ml-2">Đã hết hạn</Badge>}
                </Row>
              })}
              <Row label={birthCertificateLabel}>{member.birthCertificate}</Row>
            </dl>

            <section className="mt-4 space-y-2">
              <h3 className="text-sm font-semibold">Tài liệu ({files.length})</h3>
              {files.length ? <ul className="space-y-1.5">
                {files.map((doc) => <li key={doc.id} className="flex flex-wrap items-center justify-between gap-2 rounded-lg border px-3 py-2 text-sm">
                  <div className="min-w-0">
                    <p className="font-medium wrap-anywhere">{doc.title}</p>
                    <p className="text-xs text-muted-foreground">{doc.expiresOn ? `Hết hạn ${formatFamilyDay(doc.expiresOn)}` : doc.name}</p>
                  </div>
                  {canDownload && <Button variant="outline" size="sm" asChild><a href={familyFileUrl(doc.id)} download><DownloadIcon />Tải tệp</a></Button>}
                </li>)}
              </ul> : <p className="text-sm text-muted-foreground">Chưa có tài liệu.</p>}
            </section>

            <div className="mt-5 flex flex-wrap justify-end gap-2">
              {canEdit && <Button variant="outline" onClick={() => onEdit(member.id)}><PencilIcon />Chỉnh sửa</Button>}
              <Dialog.Close asChild><Button>Đóng</Button></Dialog.Close>
            </div>
          </>}
        </Dialog.Content>
      </Dialog.Portal>
    </Dialog.Root>
  )
}
