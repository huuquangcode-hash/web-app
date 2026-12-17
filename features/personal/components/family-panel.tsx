"use client"

import { BellIcon, CakeIcon, DownloadIcon, PencilIcon, PlusIcon, RefreshCwIcon, Trash2Icon } from "lucide-react"
import { useRouter } from "next/navigation"
import { type ReactNode, useEffect, useRef, useState } from "react"
import { toast } from "sonner"

import { Alert } from "@/components/ui/alert"
import { AlertDialog, AlertDialogAction, AlertDialogCancel, AlertDialogContent, AlertDialogDescription, AlertDialogFooter, AlertDialogHeader, AlertDialogTitle } from "@/components/ui/alert-dialog"
import { Badge } from "@/components/ui/badge"
import { Button } from "@/components/ui/button"
import { Sheet, SheetContent, SheetDescription, SheetHeader, SheetTitle } from "@/components/ui/sheet"
import { BrowserNotificationSetting } from "@/features/overview/components/browser-reminders"
import { DashboardPageActions } from "@/features/shared/components/dashboard-page-header"
import { WorkspaceTable, type WorkspaceColumn } from "@/features/shared/components/workspace-table"
import { cn } from "@/lib/utils"

import { birthCertificateLabel, familyFileLimit, familyReminderDays, familyReminders, formatFamilyDay, genderLabels, licenseKeys, licenseLabels, type FamilyCommand, type FamilyDocument, type FamilyMember, type FamilyMemberInput, type FamilyWorkspace } from "../data/family"
import { personalNavigation } from "../data/navigation"
import { familyFetch, familyFileUrl, type FamilyPermissions } from "../services/family-client"
import { FamilyFiles, type FamilyConfirm } from "./family-files"
import { FamilyMemberDetails } from "./family-member-details"
import { FamilyMemberForm } from "./family-member-form"
import { FamilyAvatar, FamilyTree } from "./family-tree"

type FamilyView = (typeof personalNavigation.items)[number]["id"]
const emptyCell = "—"
const masked = (value: string) => value ? `••••${value.slice(-4)}` : emptyCell

function stacked(values: string[]) {
  return values.length ? <div className="space-y-0.5">{values.map((value, index) => <div key={index}>{value}</div>)}</div> : emptyCell
}

function fitHeader(title: ReactNode, values: string[], className?: string) {
  return <>
    {title}
    <span aria-hidden="true" className={cn("invisible grid h-0 w-max overflow-hidden font-normal", className)}>
      {[...new Set(values)].map((value) => <span key={value} className="col-start-1 row-start-1">{value}</span>)}
    </span>
  </>
}

function emailLines(email: string) {
  if (!email) return []
  const separator = email.lastIndexOf("@")
  return separator > 0 ? [email.slice(0, separator), email.slice(separator)] : [email]
}

export function FamilyPanel({ view, permissions }: { view: FamilyView; permissions: FamilyPermissions }) {
  const router = useRouter()
  const [workspace, setWorkspace] = useState<FamilyWorkspace>()
  const [loadError, setLoadError] = useState("")
  const [reload, setReload] = useState(0)
  const [selection, select] = useState<string | "new">()
  // Org chart clicks open a read-only profile; editing is a separate, explicit step.
  const [viewing, setViewing] = useState<string>()
  const [busy, setBusy] = useState(false)
  const [confirm, setConfirm] = useState<FamilyConfirm>()
  const pending = useRef(false)

  useEffect(() => {
    const controller = new AbortController()
    void familyFetch<FamilyWorkspace>("", undefined, controller.signal).then((data) => {
      if (!controller.signal.aborted) {
        setWorkspace(data)
        setLoadError("")
      }
    }).catch((error: Error) => { if (!controller.signal.aborted) setLoadError(error.message) })
    return () => controller.abort()
  }, [reload])

  async function perform<T>(operation: () => Promise<T>, message: string, after?: (result: T) => void) {
    if (pending.current) return false
    pending.current = true
    setBusy(true)
    try {
      const result = await operation()
      after?.(result)
      await familyFetch<FamilyWorkspace>().then((data) => {
        setWorkspace(data)
        setLoadError("")
      }).catch(() => setLoadError("Thay đổi đã lưu. Hãy tải lại để xem dữ liệu mới."))
      toast.success(message)
      return true
    } catch (error) {
      toast.error(error instanceof Error ? error.message : "Không lưu được thay đổi.")
      return false
    } finally {
      setBusy(false)
      pending.current = false
    }
  }

  function request(command: FamilyCommand) {
    return familyFetch<{ id?: string }>("", command)
  }

  function removeFile(id: string, label: string) {
    setConfirm({ title: "Xóa tệp?", description: label, action: () => perform(() => request({ action: "removeFile", id }), "Đã xóa tệp.") })
  }

  if (!workspace) return loadError ? <div className="space-y-2">
    <Alert variant="destructive">{loadError}</Alert>
    <Button variant="outline" onClick={() => setReload(reload + 1)}>Thử lại</Button>
  </div> : <p role="status" className="text-sm text-muted-foreground">Đang tải dữ liệu gia đình…</p>

  const { members, documents, today } = workspace
  const member = members.find(({ id }) => id === selection) ?? null
  const owners = new Map(members.map((item) => [item.id, item]))
  const memberFiles = documents.filter(({ memberId }) => memberId === member?.id)

  async function save(input: FamilyMemberInput) {
    const command: FamilyCommand = member ? { action: "update", id: member.id, input } : { action: "create", input }
    const saved = await perform(() => request(command), member ? "Đã lưu hồ sơ." : "Đã thêm thành viên.", ({ id }) => {
      if (!member && id) select(id)
    })
    if (saved && member) {
      select(undefined)
      if (view !== "thanh-vien-gia-dinh") router.push("/dashboard/personal/thanh-vien-gia-dinh")
    }
    return saved
  }

  function confirmDelete(item: FamilyMember) {
    setConfirm({
      title: "Xóa thành viên?",
      description: `Hồ sơ và tất cả tài liệu của ${item.name} sẽ bị xóa vĩnh viễn.`,
      action: () => perform(() => request({ action: "delete", id: item.id }), "Đã xóa thành viên.", () => select(undefined)),
    })
  }

  async function upload(form: FormData) {
    const file = form.get("file")
    if (file instanceof File && file.size > familyFileLimit) {
      toast.error("Tệp tối đa 3 MiB.")
      return false
    }
    return perform(() => familyFetch("/file", form), "Đã lưu tệp.")
  }

  function memberColumn(id: string, title: ReactNode, display: (item: FamilyMember) => string | string[]): WorkspaceColumn<FamilyMember> {
    return {
      id,
      // Include every member so columns keep their widths across pagination.
      header: () => fitHeader(title, members.flatMap(display)),
      cell: ({ row }) => {
        const value = display(row.original)
        return Array.isArray(value) ? stacked(value) : value || emptyCell
      },
    }
  }

  const documentCounts = new Map<string, number>()
  for (const doc of documents) {
    documentCounts.set(doc.memberId, (documentCounts.get(doc.memberId) ?? 0) + 1)
  }

  const memberColumns: WorkspaceColumn<FamilyMember>[] = [
    { id: "name", header: () => fitHeader("Thành viên", members.map(({ name }) => name), "ps-[calc(var(--spacing)*12+2px)] font-semibold"),
      cell: ({ row: { original: item } }) => <Button variant="link" className="h-auto gap-2 px-0 font-semibold whitespace-nowrap" onClick={() => select(item.id)}>
      <FamilyAvatar member={item} />{item.name}
    </Button> },
    memberColumn("birth", "Ngày sinh", (item) => formatFamilyDay(item.birthDate)),
    memberColumn("gender", "Giới tính", (item) => genderLabels[item.gender]),
    memberColumn("email", "Email", (item) => emailLines(item.email)),
    memberColumn("phones", "Điện thoại", (item) => [item.phone, item.alternatePhone].filter(Boolean)),
    memberColumn("birthCertificate", birthCertificateLabel, (item) => masked(item.birthCertificate ?? "")),
    ...licenseKeys.map((key) => memberColumn(key, licenseLabels[key], (item) => masked(item[key]?.number ?? ""))),
    memberColumn("documents", "Tài liệu", (item) => String(documentCounts.get(item.id) ?? 0)),
  ]
  if (permissions.update || permissions.delete) memberColumns.push({
    id: "actions", header: "Tác vụ", cell: ({ row: { original: item } }) => <div className="flex gap-1">
      {permissions.update && <Button variant="outline" size="sm" disabled={busy} aria-label={`Sửa ${item.name}`} onClick={() => select(item.id)}><PencilIcon />Sửa</Button>}
      {permissions.delete && <Button variant="destructive" size="sm" disabled={busy} aria-label={`Xóa ${item.name}`} onClick={() => confirmDelete(item)}><Trash2Icon />Xóa</Button>}
    </div>,
  })
  const documentColumns: WorkspaceColumn<FamilyDocument>[] = [
    { id: "document", header: "Tài liệu", cell: ({ row }) => <div><p className="font-medium">{row.original.title}</p><p className="text-xs text-muted-foreground">{row.original.name}</p></div> },
    { id: "owner", header: "Thành viên", cell: ({ row }) => <Button variant="link" className="px-0" onClick={() => select(row.original.memberId)}>{owners.get(row.original.memberId)?.name}</Button> },
    { id: "expiry", header: "Ngày hết hạn", cell: ({ row }) => formatFamilyDay(row.original.expiresOn) },
    { id: "size", header: "Dung lượng", cell: ({ row }) => `${(row.original.size / 1024).toLocaleString("vi", { maximumFractionDigits: 1 })} KiB` },
    { id: "actions", header: "Tác vụ", cell: ({ row: { original: doc } }) => <div className="flex gap-1">
      {permissions.download && <Button variant="outline" size="sm" asChild><a href={familyFileUrl(doc.id)} download><DownloadIcon />Tải tệp</a></Button>}
      {permissions.update && <Button variant="ghost" size="icon-sm" aria-label={`Xóa ${doc.title}`} disabled={busy} onClick={() => removeFile(doc.id, doc.title)}><Trash2Icon /></Button>}
    </div> },
  ]
  const reminders = view === "ngay-sinh-su-kien" ? familyReminders(workspace) : []
  const isMemberList = view === "thanh-vien-gia-dinh"

  return <div className={isMemberList ? "flex min-h-0 flex-1 flex-col gap-4" : "space-y-4"}>
    <DashboardPageActions>
      <Button variant="outline" size="sm" disabled={busy} onClick={() => setReload(reload + 1)}><RefreshCwIcon />Tải lại</Button>
      {permissions.create && (view === "so-do-to-chuc" || isMemberList) && <Button size="sm" onClick={() => select("new")}><PlusIcon />Thêm thành viên</Button>}
    </DashboardPageActions>
    {loadError && <Alert variant="destructive">{loadError}</Alert>}
    {view === "so-do-to-chuc" && <FamilyTree members={members} open={setViewing} />}
    {isMemberList && <WorkspaceTable data={members} columns={memberColumns} label="Danh sách thành viên gia đình" empty="Chưa có thành viên." stickyHeader />}
    {view === "tai-lieu-ca-nhan" && <WorkspaceTable data={documents} columns={documentColumns} label="Tài liệu các thành viên" empty="Chưa có tài liệu. Có thể đính kèm tệp từ hồ sơ của từng thành viên." />}
    {view === "ngay-sinh-su-kien" && <section className="space-y-3">
      <BrowserNotificationSetting subject="Thông báo nổi hiện khi mở ứng dụng nếu có sự kiện hôm nay hoặc ngày mai." />
      <p className="text-sm text-muted-foreground">Sinh nhật và giấy tờ đến hạn trong {familyReminderDays} ngày tới, cùng giấy tờ đã hết hạn.</p>
      {!reminders.length && <p className="rounded-lg border border-dashed p-6 text-center text-muted-foreground">Không có nhắc nhở trong khoảng này.</p>}
      {reminders.map(({ id, member, kind, title, days, date }) => {
        const Icon = kind === "birthday" ? CakeIcon : BellIcon
        return <div key={id} className="flex items-center gap-3 rounded-lg border p-3">
          <Icon className="size-4 shrink-0 text-muted-foreground" aria-hidden="true" />
          <div className="min-w-0 flex-1">
            <p className="break-words font-medium">{title}</p>
            <Button variant="link" className="h-auto px-0" onClick={() => select(member.id)}>{member.name}</Button>
          </div>
          <div className="shrink-0 text-right">
            <Badge variant={days < 0 ? "destructive" : "secondary"}>{days < 0 ? "Đã hết hạn" : days === 0 ? "Hôm nay" : `Còn ${days} ngày`}</Badge>
            <p className="mt-1 text-xs text-muted-foreground">{formatFamilyDay(date)}</p>
          </div>
        </div>
      })}
    </section>}
    <Sheet open={!!selection} onOpenChange={(open) => { if (!open && !busy) select(undefined) }}>
      <SheetContent className="w-full overflow-y-auto data-[side=right]:sm:max-w-2xl">
        <SheetHeader><SheetTitle>{member ? "Thông tin cá nhân" : "Thêm thành viên"}</SheetTitle>
          <SheetDescription>{member?.name ?? "Nhập thông tin để thêm hồ sơ vào gia phả."}</SheetDescription></SheetHeader>
        <div className="space-y-5 px-4 pb-5">
          {(member || selection === "new") && <FamilyMemberForm key={selection} member={member} members={members} today={today} busy={busy}
            editable={member ? permissions.update : permissions.create} save={save} />}
          {member && <FamilyFiles key={`files-${member.id}`} member={member} documents={memberFiles} today={today} permissions={permissions} busy={busy} upload={upload} remove={removeFile} />}
          {member && permissions.delete && <Button variant="destructive" type="button" disabled={busy} onClick={() => confirmDelete(member)}><Trash2Icon />Xóa thành viên</Button>}
        </div>
      </SheetContent>
    </Sheet>
    <FamilyMemberDetails member={members.find(({ id }) => id === viewing) ?? null} members={members} documents={documents} today={today}
      canEdit={permissions.update} canDownload={permissions.download} onClose={() => setViewing(undefined)}
      onEdit={(id) => { setViewing(undefined); select(id) }} />
    <AlertDialog open={!!confirm} onOpenChange={(open) => { if (!open) setConfirm(undefined) }}>
      <AlertDialogContent>
        <AlertDialogHeader><AlertDialogTitle>{confirm?.title}</AlertDialogTitle><AlertDialogDescription>{confirm?.description}</AlertDialogDescription></AlertDialogHeader>
        <AlertDialogFooter>
          <AlertDialogCancel>Hủy</AlertDialogCancel>
          <AlertDialogAction variant="destructive" onClick={() => void confirm?.action()}>Xác nhận</AlertDialogAction>
        </AlertDialogFooter>
      </AlertDialogContent>
    </AlertDialog>
  </div>
}
