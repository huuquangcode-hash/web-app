"use client"

import { createColumnHelper } from "@tanstack/react-table"
import { PlusIcon } from "lucide-react"
import { useState, type ReactNode } from "react"
import type { ZodType } from "zod"

import { Button } from "@/components/ui/button"
import { Label } from "@/components/ui/label"
import { NativeSelect, NativeSelectOption } from "@/components/ui/native-select"
import { DashboardPageActions } from "@/features/shared/components/dashboard-page-header"
import { WorkspaceTable, workspaceTableFeatures, type WorkspaceColumn } from "@/features/shared/components/workspace-table"

import { allocateDong, formatDay, formatDong, formatPaymentPercent, formatShare, paymentStageAmounts, paymentStages, projectFinance, submissionIsOverdue } from "../data/freelance-calculations"
import {
  partnerInput, paymentInput, paymentKinds, paymentStatuses, sourceTypes, submissionInput, submissionStatuses, workInput, workStatuses,
  type FreelanceCommand, type Partner, type Payment, type ProjectView, type Submission, type Work,
} from "../data/freelance-schema"
import type { FreelanceDetailTab } from "../data/navigation"
import { AgreedPayment, DeleteButton, EditorSheet, Metric, NamedItem, StatusBadge } from "./freelance-controls"
import { FreelanceForm, partnerFields, paymentFields, submissionFields, workFields } from "./freelance-form"

export type ExecuteFreelance = (command: FreelanceCommand) => Promise<string | undefined>
type EntryKind = Extract<FreelanceCommand, { action: "delete-entry" }>["kind"]
type SaveEntry = Extract<FreelanceCommand, { action: "save-partner" | "save-work" | "save-payment" | "save-submission" }>
type Entry = Partner | Work | Payment | Submission
type Input<T extends Entry> = Omit<T, "id">
/** One table row: an entry together with the project it belongs to. */
type Row<T> = { id: string; item: T; project: ProjectView; owner?: boolean }

const byDay = (a: string, b: string) => (a || "9999-99-99").localeCompare(b || "9999-99-99")

function rowsOf<T extends Entry>(projects: ProjectView[], pick: (project: ProjectView) => T[], sort?: (a: T, b: T) => number) {
  return projects.flatMap((project) => {
    const items = sort ? [...pick(project)].sort(sort) : pick(project)
    return items.map((item) => ({ id: `${project.id}:${item.id}`, item, project }))
  })
}

function ProjectCell({ project, onFilter }: { project: ProjectView; onFilter: (id: string) => void }) {
  return <div className="min-w-36 max-w-56 whitespace-normal">
    <button type="button" title="Chỉ xem dự án này" onClick={() => onFilter(project.id)} className="cursor-pointer text-left font-medium wrap-anywhere text-primary hover:underline">{project.name}</button>
    {(project.investor || project.contractor) && <p className="text-xs wrap-anywhere text-muted-foreground">{project.investor || project.contractor}</p>}
  </div>
}

function EntriesTable<T extends Entry>({ title, add, rows, columns, schema, fields, defaults, caption, kind, today, projects, busy, execute, command, sharePoints, onFilter, consequence }: {
  title: string; add: string; rows: Row<T>[]; columns: WorkspaceColumn<Row<T>>[]
  schema: ZodType<Input<T>, Input<T>>
  fields: Parameters<typeof FreelanceForm<Input<T>>>[0]["fields"]
  defaults: Input<T>; caption: string; kind: EntryKind; today: string; projects: ProjectView[]; busy: boolean; onFilter: (id: string) => void
  execute: ExecuteFreelance; command: (project: ProjectView, input: Input<T>, entryId?: string) => SaveEntry
  sharePoints?: (project: ProjectView) => number; consequence: string
}) {
  const [editing, edit] = useState<{ item: T | null; projectId: string; revision: number }>()
  const creatable = projects.filter(({ canCreateEntry }) => canCreateEntry)
  const editingProject = projects.find(({ id }) => id === editing?.projectId)
  const column = createColumnHelper<typeof workspaceTableFeatures, Row<T>>()
  const anyActions = rows.some(({ project, owner }) => !owner && (project.canUpdate || project.canDelete))
  const actions = column.display({ id: "actions", header: "Tác vụ", cell: ({ row: { original: { item, project, owner } } }) => owner ? null : (
    <div className="flex gap-2">
      {project.canUpdate && <Button variant="outline" size="sm" disabled={busy} onClick={() => edit({ item, projectId: project.id, revision: project.revision })}>Sửa</Button>}
      {project.canDelete && <DeleteButton name={item.name} title="Xóa mục này?" consequence={consequence}
        busy={busy} remove={() => execute({ action: "delete-entry", projectId: project.id, revision: project.revision, entryId: item.id, kind })} />}
    </div>
  ) })
  const projectColumn = column.display({ id: "project", header: "Dự án", cell: ({ row: { original } }) => <ProjectCell project={original.project} onFilter={onFilter} /> })

  return (
    <div className="space-y-3">
      <h2 className="font-semibold">{title}</h2>
      {creatable.length > 0 && <DashboardPageActions>
        <Button size="sm" disabled={busy} onClick={() => edit({ item: null, projectId: creatable[0].id, revision: creatable[0].revision })}><PlusIcon />{add}</Button>
      </DashboardPageActions>}
      <WorkspaceTable label={title} data={rows} columns={[projectColumn, ...columns, ...(anyActions ? [actions] : [])]} empty="Chưa có dữ liệu cho dự án đã chọn." />
      <EditorSheet title={editing?.item ? `Sửa ${caption}` : add} description={editingProject?.name ?? ""} open={editing !== undefined} busy={busy} close={() => edit(undefined)}>
        {editing && !editing.item && creatable.length > 1 && <Label className="grid gap-2 px-4">Dự án
          <NativeSelect value={editing.projectId} disabled={busy} onChange={(event) => {
            const next = creatable.find(({ id }) => id === event.target.value)
            if (next) edit({ item: null, projectId: next.id, revision: next.revision })
          }}>
            {creatable.map(({ id, name }) => <NativeSelectOption key={id} value={id}>{name}</NativeSelectOption>)}
          </NativeSelect>
        </Label>}
        {editing && editingProject && <FreelanceForm
          key={`${editing.projectId}:${editing.item?.id ?? "new"}`} schema={schema} fields={fields} today={today}
          sharePoints={sharePoints?.(editingProject)} initial={editing.item ?? defaults}
          save={async (value) => {
            const error = await execute({ ...command(editingProject, value, editing.item?.id), revision: editing.revision })
            if (!error) edit(undefined)
            return error
          }}
        />}
      </EditorSheet>
    </div>
  )
}

const partnerColumn = createColumnHelper<typeof workspaceTableFeatures, Row<Partner>>()
const workColumn = createColumnHelper<typeof workspaceTableFeatures, Row<Work>>()
const paymentColumn = createColumnHelper<typeof workspaceTableFeatures, Row<Payment>>()
const submissionColumn = createColumnHelper<typeof workspaceTableFeatures, Row<Submission>>()

export function FreelanceEntries({ view, projects, today, uid, showOwnerShare, busy, execute, onFilter }: {
  view: FreelanceDetailTab; onFilter: (id: string) => void; projects: ProjectView[]; today: string; uid: string; showOwnerShare: boolean; busy: boolean; execute: ExecuteFreelance
}) {
  const single = projects.length === 1 ? projects[0] : undefined
  const canShowShare = (project: ProjectView) => showOwnerShare || project.ownerUid === uid
  const ownerLabel = (project: ProjectView) => showOwnerShare ? "của chủ dự án" : project.ownerUid === uid ? "của tôi" : `của ${project.ownerName}`
  const personalHeader = showOwnerShare ? "Phần của chủ dự án" : "Phần của tôi"
  const finances = new Map(projects.map((project) => [project.id, projectFinance(project)]))
  const shared = projects.filter(canShowShare)
  const sum = (values: number[]) => values.reduce((total, value) => total + value, 0)
  const common = { projects, today, busy, execute, onFilter }
  const target = (project: ProjectView) => ({ projectId: project.id, revision: project.revision })
  let summary: ReactNode
  let entries: ReactNode

  switch (view) {
    case "cong-su": {
      const ownerRows: Row<Partner>[] = shared.map((project) => ({
        id: `${project.id}:owner`, project, owner: true,
        item: { id: "owner", name: showOwnerShare ? `Chủ dự án · ${project.ownerName}` : project.ownerUid === uid ? "Tôi (chủ dự án)" : project.ownerName, role: "Chủ dự án", share: finances.get(project.id)!.share / 100 },
      }))
      const partnerRows = rowsOf(projects, ({ partners }) => partners)
      const rows = projects.flatMap((project) => [...ownerRows, ...partnerRows].filter((row) => row.project.id === project.id))
      summary = single ? <div className="grid gap-3 sm:grid-cols-3">
        <Metric label="Tổng tỷ lệ cộng sự">{formatShare(100 - finances.get(single.id)!.share / 100)}</Metric>
        <Metric label={`Tỷ lệ ${ownerLabel(single)}`}>{formatShare(finances.get(single.id)!.share / 100)}</Metric>
        <Metric label={`Giá trị thỏa thuận ${ownerLabel(single)} · Đã gồm VAT`}>{formatDong(finances.get(single.id)!.personalTotal)}</Metric>
      </div> : <div className="grid gap-3 sm:grid-cols-3">
        <Metric label="Số dự án">{projects.length}</Metric>
        <Metric label="Lượt cộng sự tham gia">{partnerRows.length}</Metric>
        <Metric label={`${personalHeader} · Đã gồm VAT`}>{formatDong(sum(shared.map(({ id }) => finances.get(id)!.personalTotal)))}</Metric>
      </div>
      entries = <EntriesTable<Partner> {...common} kind="partners" title="Danh sách cộng sự" add="Thêm cộng sự" caption="cộng sự"
        consequence="Tỷ lệ và giá trị phần riêng sẽ được tính lại."
        schema={partnerInput} fields={partnerFields} defaults={{ name: "", role: "", share: 0 }} rows={rows}
        command={(project, input, entryId) => ({ action: "save-partner", ...target(project), input, entryId })}
        columns={[
          partnerColumn.display({ id: "name", header: "Cộng sự", cell: ({ row: { original } }) => <span className={original.owner ? "font-medium text-red-700 dark:text-red-300" : undefined}>{original.item.name}</span> }),
          partnerColumn.display({ id: "role", header: "Phần việc", cell: ({ row }) => row.original.item.role || "—" }),
          partnerColumn.display({ id: "share", header: "Tỷ lệ chia", cell: ({ row }) => formatShare(row.original.item.share) }),
          partnerColumn.display({ id: "projectAmount", header: "Giá trị dự án đã gồm VAT", cell: ({ row }) => formatDong(row.original.project.amount) }),
          partnerColumn.display({ id: "amount", header: "Giá trị theo tỷ lệ đã gồm VAT", cell: ({ row: { original } }) => formatDong(allocateDong(original.project.amount, Math.round(original.item.share * 100))) }),
        ]} />
      break
    }
    case "tien-do-thiet-ke": {
      const rows = rowsOf(projects, ({ work }) => work, (a, b) => byDay(a.due, b.due))
      const done = rows.filter(({ item }) => item.status === "done").length
      const late = rows.filter(({ item }) => item.status !== "done" && item.due && item.due < today).length
      summary = <p className="text-sm text-muted-foreground">{done}/{rows.length} hạng mục đã hoàn thành{late > 0 && ` · ${late} hạng mục quá hạn`}{!single && ` · ${projects.length} dự án`}</p>
      entries = <EntriesTable<Work> {...common} kind="work" title="Hạng mục công việc" add="Thêm hạng mục" caption="hạng mục"
        consequence="Mục sẽ được gỡ khỏi dự án."
        schema={workInput} fields={workFields} defaults={{ name: "", assignee: "", due: "", status: "todo", detail: "" }} rows={rows}
        command={(project, input, entryId) => ({ action: "save-work", ...target(project), input, entryId })}
        columns={[
          workColumn.display({ id: "name", header: "Hạng mục", cell: ({ row: { original: { item } } }) => <NamedItem name={item.name} detail={item.detail} /> }),
          workColumn.display({ id: "assignee", header: "Phụ trách", cell: ({ row }) => row.original.item.assignee || "—" }),
          workColumn.display({ id: "due", header: "Hạn hoàn thành", cell: ({ row }) => formatDay(row.original.item.due) }),
          workColumn.display({ id: "status", header: "Trạng thái", cell: ({ row: { original: { item } } }) => <StatusBadge tone={item.status === "done" ? "green" : item.due && item.due < today ? "red" : item.status === "doing" ? "blue" : "muted"}>{workStatuses[item.status]}</StatusBadge> }),
        ]} />
      break
    }
    case "thu-tien-cong-no": {
      const stages = new Map<string, ReturnType<typeof paymentStages>[number]>(projects.flatMap((project) => paymentStages(project.payments).map((stage) => [`${project.id}:${stage.payment.id}`, stage] as const)))
      const rows = rowsOf(projects, ({ payments }) => payments)
      const amount = sum(projects.map(({ amount }) => amount))
      const received = sum(projects.map(({ id }) => finances.get(id)!.received))
      const outstanding = sum(projects.map(({ id }) => finances.get(id)!.outstanding))
      const personalTotal = sum(shared.map(({ id }) => finances.get(id)!.personalTotal))
      const personalReceived = sum(shared.map(({ id }) => finances.get(id)!.personalReceived))
      const personalOutstanding = sum(shared.map(({ id }) => finances.get(id)!.personalOutstanding))
      summary = <div className="grid gap-3 sm:grid-cols-2">
        <Metric label={`Còn lại ${single ? "toàn dự án" : `${projects.length} dự án`} · Đã gồm VAT`} detail={`Đã nhận ${formatDong(received)} / ${formatDong(amount)}`}
          className={outstanding < 0 ? "text-destructive" : undefined}>{formatDong(outstanding)}</Metric>
        <Metric label={`Còn lại ${single ? `phần ${ownerLabel(single)}` : personalHeader.toLowerCase()} · Đã gồm VAT`} detail={`Đã nhận ${formatDong(personalReceived)} / ${formatDong(personalTotal)}`}
          className={personalOutstanding < 0 ? "text-destructive" : undefined}>{formatDong(personalOutstanding)}</Metric>
      </div>
      entries = <EntriesTable<Payment> {...common} kind="payments" title="Các đợt tạm ứng và thanh toán" add="Thêm đợt" caption="đợt"
        consequence="Mục sẽ được gỡ khỏi dự án."
        schema={paymentInput} fields={paymentFields} sharePoints={(project) => finances.get(project.id)?.share ?? projectFinance(project).share}
        defaults={{ name: "", kind: "advance", status: "planned", day: today, amount: 0, personalAmount: 0, payer: "", agreedAmount: 0, agreedPercent: 0, note: "" }}
        rows={rows}
        command={(project, input, entryId) => ({ action: "save-payment", ...target(project), input, entryId })}
        columns={[
          paymentColumn.display({ id: "name", header: "Đợt", cell: ({ row: { original } }) => {
            const stage = stages.get(original.id)!
            return <NamedItem name={`Đợt ${stage.position} (${stage.code}) · ${original.item.name}`} detail={original.item.note} />
          } }),
          paymentColumn.display({ id: "kind", header: "Loại", cell: ({ row }) => paymentKinds[row.original.item.kind] }),
          paymentColumn.display({ id: "day", header: "Ngày", cell: ({ row }) => formatDay(row.original.item.day) }),
          paymentColumn.display({ id: "agreed", header: "Thỏa thuận đã gồm VAT", cell: ({ row }) => <AgreedPayment payment={row.original.item} project={row.original.project} /> }),
          paymentColumn.display({ id: "amount", header: "Thực nhận đã gồm VAT", cell: ({ row: { original: { item, project } } }) => item.status === "received"
            ? <NamedItem name={formatDong(item.amount)} detail={formatPaymentPercent(item.amount, project.amount)} /> : "—" }),
          paymentColumn.display({ id: "personal", header: personalHeader, cell: ({ row: { original: { item, project } } }) => {
            if (!canShowShare(project)) return "—"
            const { personal } = paymentStageAmounts(item, project.amount, finances.get(project.id)!.share)
            return personal === undefined ? "—" : <NamedItem name={formatDong(personal)} detail={paymentStatuses[item.status]} />
          } }),
          paymentColumn.display({ id: "status", header: "Tình trạng", cell: ({ row }) => <StatusBadge tone={row.original.item.status === "received" ? "green" : "amber"}>{paymentStatuses[row.original.item.status]}</StatusBadge> }),
        ]} />
      break
    }
    case "san-pham-thiet-ke": {
      const rows = rowsOf(projects, ({ submissions }) => submissions, (a, b) => byDay(a.due, b.due))
      const overdue = rows.filter(({ item }) => submissionIsOverdue(item, today)).length
      const waiting = rows.filter(({ item }) => item.status === "planned").length
      summary = <p className="text-sm text-muted-foreground">{waiting} hồ sơ chưa nộp · {overdue} hồ sơ quá hạn nộp{!single && ` · ${projects.length} dự án`}</p>
      entries = <EntriesTable<Submission> {...common} kind="submissions" title="Lịch nộp hồ sơ" add="Thêm lịch nộp" caption="lịch nộp"
        consequence="Mục sẽ được gỡ khỏi dự án."
        schema={submissionInput} fields={submissionFields}
        defaults={{ name: "", source: "investor", requester: "", due: "", submitted: "", status: "planned", detail: "" }}
        rows={rows}
        command={(project, input, entryId) => ({ action: "save-submission", ...target(project), input, entryId })}
        columns={[
          submissionColumn.display({ id: "name", header: "Hồ sơ", cell: ({ row: { original: { item } } }) => <NamedItem name={item.name} detail={item.detail} /> }),
          submissionColumn.display({ id: "source", header: "Bên yêu cầu", cell: ({ row: { original: { item, project } } }) => <NamedItem name={sourceTypes[item.source]} detail={item.requester || (item.source === "investor" ? project.investor : project.contractor)} /> }),
          submissionColumn.display({ id: "due", header: "Hạn nộp", cell: ({ row }) => formatDay(row.original.item.due) }),
          submissionColumn.display({ id: "submitted", header: "Ngày đã nộp", cell: ({ row }) => formatDay(row.original.item.submitted) }),
          submissionColumn.display({ id: "status", header: "Tình trạng", cell: ({ row: { original: { item } } }) => submissionIsOverdue(item, today)
            ? <StatusBadge tone="red">Quá hạn</StatusBadge> : <StatusBadge tone={item.status === "accepted" ? "green" : item.status === "submitted" ? "blue" : "amber"}>{submissionStatuses[item.status]}</StatusBadge> }),
        ]} />
      break
    }
  }
  return <div className="space-y-5">{summary}{entries}</div>
}
