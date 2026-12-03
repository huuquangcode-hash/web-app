"use client"

import { ClipboardPasteIcon, DownloadIcon, Trash2Icon, UploadIcon } from "lucide-react"
import { useId, useRef, useState, type ClipboardEvent, type FormEvent } from "react"
import { toast } from "sonner"

import { Button } from "@/components/ui/button"
import { DatePicker } from "@/components/ui/date-picker"
import { Input } from "@/components/ui/input"

import { familyFileLimit, formatFamilyDay, type FamilyDocument, type FamilyMember } from "../data/family"
import { familyFileUrl, type FamilyPermissions } from "../services/family-client"
import { FamilyField } from "./family-member-form"
import { FamilyAvatar } from "./family-tree"

export type FamilyConfirm = { title: string; description: string; action: () => Promise<unknown> }

const photoExtensions = new Map([["image/jpeg", "jpg"], ["image/png", "png"], ["image/webp", "webp"]])

export function FamilyFiles({ member, documents, today, permissions, busy, upload, remove }: {
  member: FamilyMember; documents: FamilyDocument[]; today: string; permissions: FamilyPermissions; busy: boolean
  upload: (form: FormData) => Promise<boolean>; remove: (id: string, label: string) => void
}) {
  const id = useId()
  const [expiresOn, setExpiresOn] = useState("")
  const [pastedPhoto, setPastedPhoto] = useState<File>()
  const photoInput = useRef<HTMLInputElement>(null)

  function stagePhoto(image: Blob) {
    const extension = photoExtensions.get(image.type)
    if (!extension || !image.size || image.size > familyFileLimit) {
      toast.error("Chọn ảnh JPG, PNG hoặc WebP có dung lượng tối đa 3 MiB.")
      return
    }
    if (photoInput.current) photoInput.current.value = ""
    setPastedPhoto(new File([image], `anh-tu-bo-nho-tam.${extension}`, { type: image.type }))
  }

  async function readPhoto() {
    try {
      const entries = await navigator.clipboard.read()
      for (const entry of entries) {
        const type = entry.types.find((item) => photoExtensions.has(item))
        if (type) {
          stagePhoto(await entry.getType(type))
          return
        }
      }
      toast.error("Bộ nhớ tạm chưa có ảnh JPG, PNG hoặc WebP.")
    } catch {
      toast.error("Hãy dùng Ctrl+V hoặc ⌘V khi nút Dán ảnh đang được chọn.")
    }
  }

  function pastePhoto(event: ClipboardEvent<HTMLFormElement>) {
    event.preventDefault()
    if (busy) return
    const image = Array.from(event.clipboardData.files).find(({ type }) => photoExtensions.has(type))
    if (image) stagePhoto(image)
    else toast.error("Bộ nhớ tạm chưa có ảnh JPG, PNG hoặc WebP.")
  }

  async function send(event: FormEvent<HTMLFormElement>) {
    event.preventDefault()
    const form = event.currentTarget
    const data = new FormData(form)
    data.set("memberId", member.id)
    const kind = data.get("kind")
    if (kind === "photo" && pastedPhoto) data.set("file", pastedPhoto)
    const file = data.get("file")
    if (!(file instanceof File) || !file.size) return
    if (await upload(data)) {
      form.reset()
      if (kind === "document") setExpiresOn("")
      if (kind === "photo") setPastedPhoto(undefined)
    }
  }

  return <div className="space-y-5 border-t pt-4">
    <section className="space-y-2">
      <h3 className="font-semibold">Ảnh đại diện</h3>
      <div className="flex flex-wrap items-center gap-3">
        <FamilyAvatar member={member} />
        {permissions.update && <form className="flex min-w-0 flex-wrap items-end gap-2" onSubmit={send} onPaste={pastePhoto}>
          <input type="hidden" name="kind" value="photo" />
          <FamilyField label="Chọn ảnh JPG, PNG hoặc WebP" id={`${id}-photo`}>
            <Input ref={photoInput} type="file" id={`${id}-photo`} name="file" accept="image/jpeg,image/png,image/webp"
              required={!pastedPhoto} disabled={busy} onChange={() => setPastedPhoto(undefined)} />
          </FamilyField>
          <Button type="button" variant="outline" disabled={busy} onClick={() => void readPhoto()}><ClipboardPasteIcon />Dán ảnh</Button>
          <Button type="submit" variant="outline" disabled={busy}><UploadIcon />Lưu ảnh</Button>
          {member.photoId && <Button type="button" variant="ghost" disabled={busy} onClick={() => remove(member.photoId!, "Ảnh đại diện")}><Trash2Icon />Xóa ảnh</Button>}
          <p role="status" className="basis-full text-xs text-muted-foreground">
            {pastedPhoto ? "Ảnh đã dán. Chọn Lưu ảnh để cập nhật ảnh đại diện." : "Có thể dán trực tiếp bằng Ctrl+V hoặc ⌘V khi chọn nút Dán ảnh."}
          </p>
        </form>}
      </div>
    </section>
    <section className="space-y-2">
      <h3 className="font-semibold">Tài liệu đính kèm</h3>
      {!documents.length && <p className="text-sm text-muted-foreground">Chưa có tài liệu.</p>}
      {documents.map((doc) => <div key={doc.id} className="flex items-center gap-2 rounded-lg border p-2">
        <div className="min-w-0 flex-1">
          <p className="break-words text-sm font-medium">{doc.title}</p>
          <p className="break-words text-xs text-muted-foreground">{doc.name}{doc.expiresOn && ` · Hết hạn ${formatFamilyDay(doc.expiresOn)}`}</p>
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
