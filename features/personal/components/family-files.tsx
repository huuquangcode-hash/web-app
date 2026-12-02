"use client"

import { DownloadIcon, Trash2Icon, UploadIcon } from "lucide-react"
import { useId, useState, type FormEvent } from "react"

import { Button } from "@/components/ui/button"
import { DatePicker } from "@/components/ui/date-picker"
import { Input } from "@/components/ui/input"
import { formatDay } from "@/features/task/data/task-dates"

import { familyFileLimit, type FamilyDocument, type FamilyMember } from "../data/family"
import { familyFileUrl, type FamilyPermissions } from "../services/family-client"
import { FamilyField } from "./family-member-form"
import { FamilyAvatar } from "./family-tree"

export type FamilyConfirm = { title: string; description: string; action: () => Promise<unknown> }

export function FamilyFiles({ member, documents, today, permissions, busy, upload, remove }: {
  member: FamilyMember; documents: FamilyDocument[]; today: string; permissions: FamilyPermissions; busy: boolean
  upload: (form: FormData) => Promise<boolean>; remove: (id: string, label: string) => void
}) {
  const id = useId()
  const [expiresOn, setExpiresOn] = useState("")

  async function send(event: FormEvent<HTMLFormElement>) {
    event.preventDefault()
    const form = event.currentTarget
    const data = new FormData(form)
    data.set("memberId", member.id)
    const file = data.get("file")
    if (!(file instanceof File) || !file.size) return
    if (await upload(data)) {
      form.reset()
      if (data.get("kind") === "document") setExpiresOn("")
    }
  }

  return <div className="space-y-5 border-t pt-4">
    <section className="space-y-2">
      <h3 className="font-semibold">Ảnh đại diện</h3>
      <div className="flex flex-wrap items-center gap-3">
        <FamilyAvatar member={member} />
        {permissions.update && <form className="flex min-w-0 flex-wrap items-end gap-2" onSubmit={send}>
          <input type="hidden" name="kind" value="photo" />
          <FamilyField label="Chọn ảnh JPG, PNG hoặc WebP" id={`${id}-photo`}>
            <Input type="file" id={`${id}-photo`} name="file" accept="image/jpeg,image/png,image/webp" required disabled={busy} />
          </FamilyField>
          <Button type="submit" variant="outline" disabled={busy}><UploadIcon />Tải ảnh</Button>
          {member.photoId && <Button type="button" variant="ghost" disabled={busy} onClick={() => remove(member.photoId!, "Ảnh đại diện")}><Trash2Icon />Xóa ảnh</Button>}
        </form>}
      </div>
    </section>
    <section className="space-y-2">
      <h3 className="font-semibold">Tài liệu đính kèm</h3>
      {!documents.length && <p className="text-sm text-muted-foreground">Chưa có tài liệu.</p>}
      {documents.map((doc) => <div key={doc.id} className="flex items-center gap-2 rounded-lg border p-2">
        <div className="min-w-0 flex-1">
          <p className="break-words text-sm font-medium">{doc.title}</p>
          <p className="break-words text-xs text-muted-foreground">{doc.name}{doc.expiresOn && ` · Hết hạn ${formatDay(doc.expiresOn)}`}</p>
        </div>
        {permissions.download && <Button variant="outline" size="icon-sm" asChild><a href={familyFileUrl(doc.id)} aria-label={`Tải ${doc.title}`} download><DownloadIcon /></a></Button>}
        {permissions.update && <Button type="button" variant="ghost" size="icon-sm" aria-label={`Xóa ${doc.title}`} disabled={busy} onClick={() => remove(doc.id, doc.title)}><Trash2Icon /></Button>}
      </div>)}
      {permissions.update && <form className="grid gap-3 rounded-lg border p-3 sm:grid-cols-2" onSubmit={send}>
        <input type="hidden" name="kind" value="document" />
        <input type="hidden" name="expiresOn" value={expiresOn} />
        <FamilyField label="Tên tài liệu" id={`${id}-title`}>
          <Input id={`${id}-title`} name="title" required maxLength={120} disabled={busy} />
        </FamilyField>
        <FamilyField label="Ngày hết hạn" id={`${id}-date`}>
          <DatePicker id={`${id}-date`} value={expiresOn} onChange={setExpiresOn} today={today} disabled={busy} />
        </FamilyField>
        <FamilyField label="Chọn tệp" id={`${id}-file`}>
          <Input type="file" id={`${id}-file`} name="file" required disabled={busy} />
        </FamilyField>
        <Button type="submit" variant="outline" disabled={busy} className="self-end justify-self-start"><UploadIcon />Đính kèm</Button>
      </form>}
      {permissions.update && <p className="text-xs text-muted-foreground">Tối đa {familyFileLimit / 1024 / 1024} MiB mỗi tệp.</p>}
    </section>
  </div>
}
