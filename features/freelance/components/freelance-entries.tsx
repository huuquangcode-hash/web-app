"use client"

import { createColumnHelper } from "@tanstack/react-table"
import { PlusIcon } from "lucide-react"
import { useState, type ReactNode } from "react"
import type { ZodType } from "zod"

import { Button } from "@/components/ui/button"
import { DashboardPageActions } from "@/features/shared/components/dashboard-page-header"
import { WorkspaceTable, workspaceTableFeatures, type WorkspaceColumn } from "@/features/shared/components/workspace-table"

import { allocateDong, formatDay, formatDong, formatPaymentPercent, formatShare, paymentStageAmounts, paymentStages, projectFinance, submissionIsOverdue } from "../data/freelance-calculations"
import {
  partnerInput, paymentInput, paymentKinds, paymentStatuses, sourceTypes, submissionInput, submissionStatuses, workInput, workStatuses,
  type FreelanceCommand, type Partner, type Payment, type ProjectView, type Submission, type Work,
} from "../data/freelance-schema"
import type { FreelanceView } from "../data/navigation"
import { AgreedPayment, DeleteButton, EditorSheet, Metric, NamedItem, StatusBadge } from "./freelance-controls"
import { FreelanceForm, partnerFields, paymentFields, submissionFields, workFields } from "./freelance-form"

export type ExecuteFreelance = (command: FreelanceCommand) => Promise<string | undefined>
type EntryKind = Extract<FreelanceCommand, { action: "delete-entry" }>["kind"]
type SaveEntry = Extract<FreelanceCommand, { action: "save-partner" | "save-work" | "save-payment" | "save-submission" }>
type Entry = Partner | Work | Payment | Submission
type Input<T extends Entry> = Omit<T, "id">

function EntriesTable<T extends Entry>({ title, add, items, columns, schema, fields, defaults, caption, kind, today, project, busy, execute, command, sharePoints }: {
  title: string; add: string; items: T[]; columns: WorkspaceColumn<T>[]
  schema: ZodType<Input<T>, Input<T>>
  fields: Parameters<typeof FreelanceForm<Input<T>>>[0]["fields"]
  defaults: Input<T>; caption: string; kind: EntryKind; today: string; project: ProjectView; busy: boolean
  execute: ExecuteFreelance; command: (input: Input<T>, entryId?: string) => SaveEntry; sharePoints?: number
}) {
  const [editing, edit] = useState<{ item: T | null; revision: number }>()
  const column = createColumnHelper<typeof workspaceTableFeatures, T>()
  const actions = column.display({ id: "actions", header: "Tác vụ", cell: ({ row: { original: item } }) => (
    <div className="flex gap-2">
      {project.canUpdate && <Button variant="outline" size="sm" disabled={busy} onClick={() => edit({ item, revision: project.revision })}>Sửa</Button>}
      {project.canDelete && <DeleteButton name={item.name} title="Xóa mục này?" consequence={kind === "partners" ? "Tỷ lệ và giá trị phần riêng sẽ được tính lại." : "Mục sẽ được gỡ khỏi dự án."}
        busy={busy} remove={() => execute({ action: "delete-entry", projectId: project.id, revision: project.revision, entryId: item.id, kind })} />}
    </div>
  ) })
  return (
    <div className="space-y-3">
      <h2 className="font-semibold">{title}</h2>
      {project.canCreateEntry && <DashboardPageActions>
        <Button size="sm" disabled={busy} onClick={() => edit({ item: null, revision: project.revision })}><PlusIcon />{add}</Button>
      </DashboardPageActions>}
      <WorkspaceTable label={title} data={items} columns={project.canUpdate || project.canDelete ? [...columns, actions] : columns} empty="Chưa có dữ liệu cho dự án này." />
      <EditorSheet title={editing?.item ? `Sửa ${caption}` : add} description={project.name} open={editing !== undefined} busy={busy} close={() => edit(undefined)}>
        {editing && <FreelanceForm
          key={editing.item?.id ?? "new"} schema={schema} fields={fields} today={today} sharePoints={sharePoints} initial={editing.item ?? defaults}
          save={async (value) => {
            const error = await execute({ ...command(value, editing.item?.id), revision: editing.revision })
            if (!error) edit(undefined)
            return error
          }}
        />}
      </EditorSheet>
    </div>
  )
}

const partnerColumn = createColumnHelper<typeof workspaceTableFeatures, Partner>()
const workColumn = createColumnHelper<typeof workspaceTableFeatures, Work>()
const paymentColumn = createColumnHelper<typeof workspaceTableFeatures, Payment>()
const submissionColumn = createColumnHelper<typeof workspaceTableFeatures, Submission>()
const byDay = (a: string, b: string) => (a || "9999-99-99").localeCompare(b || "9999-99-99")

export function FreelanceEntries({ view, project, today, uid, showOwnerShare, busy, execute }: {
  view: Exclude<FreelanceView, "du-an" | "tong-quan">; project: ProjectView; today: string; uid: string; showOwnerShare: boolean; busy: boolean; execute: ExecuteFreelance
}) {
  const finance = projectFinance(project)
  const own = project.ownerUid === uid
  const shareOwner = showOwnerShare ? "của chủ dự án" : own ? "của tôi" : `của ${project.ownerName}`
  const common = { project, today, busy, execute }
  const target = { projectId: project.id, revision: project.revision }
  let summary: ReactNode
  let entries: ReactNode

  switch (view) {
    case "cong-su":
      summary = <div className="grid gap-3 sm:grid-cols-3">
        <Metric label="Tổng tỷ lệ cộng sự">{formatShare(100 - finance.share / 100)}</Metric>
        <Metric label={`Tỷ lệ ${shareOwner}`}>{formatShare(finance.share / 100)}</Metric>
        <Metric label={`Giá trị thỏa thuận ${shareOwner} · Đã gồm VAT`}>{formatDong(finance.personalTotal)}</Metric>
      </div>
      entries = <EntriesTable<Partner> {...common} kind="partners" title="Danh sách cộng sự" add="Thêm cộng sự" caption="cộng sự"
        schema={partnerInput} fields={partnerFields} defaults={{ name: "", role: "", share: 0 }} items={project.partners}
        command={(input, entryId) => ({ action: "save-partner", ...target, input, entryId })}
        columns={[
          partnerColumn.display({ id: "name", header: "Cộng sự", cell: ({ row }) => row.original.name }),
          partnerColumn.display({ id: "role", header: "Phần việc", cell: ({ row }) => row.original.role || "—" }),
          partnerColumn.display({ id: "share", header: "Tỷ lệ chia", cell: ({ row }) => formatShare(row.original.share) }),
          partnerColumn.display({ id: "amount", header: "Giá trị theo tỷ lệ đã gồm VAT", cell: ({ row }) => formatDong(allocateDong(project.amount, Math.round(row.original.share * 100))) }),
        ]} />
      break
    case "tien-do-thiet-ke":
      summary = <p className="text-sm text-muted-foreground">{project.work.filter(({ status }) => status === "done").length}/{project.work.length} hạng mục đã hoàn thành</p>
      entries = <EntriesTable<Work> {...common} kind="work" title="Hạng mục công việc" add="Thêm hạng mục" caption="hạng mục"
        schema={workInput} fields={workFields} defaults={{ name: "", assignee: "", due: "", status: "todo", detail: "" }}
        items={[...project.work].sort((a, b) => byDay(a.due, b.due))}
        command={(input, entryId) => ({ action: "save-work", ...target, input, entryId })}
        columns={[
          workColumn.display({ id: "name", header: "Hạng mục", cell: ({ row: { original: item } }) => <NamedItem name={item.name} detail={item.detail} /> }),
          workColumn.display({ id: "assignee", header: "Phụ trách", cell: ({ row }) => row.original.assignee || "—" }),
          workColumn.display({ id: "due", header: "Hạn hoàn thành", cell: ({ row }) => formatDay(row.original.due) }),
          workColumn.display({ id: "status", header: "Trạng thái", cell: ({ row: { original: item } }) => <StatusBadge tone={item.status === "done" ? "green" : item.due && item.due < today ? "red" : item.status === "doing" ? "blue" : "muted"}>{workStatuses[item.status]}</StatusBadge> }),
        ]} />
      break
    case "thu-tien-cong-no": {
      const stages = new Map(paymentStages(project.payments).map((stage) => [stage.payment.id, stage]))
      summary = <div className="grid gap-3 sm:grid-cols-2">
        <Metric label="Còn lại toàn dự án · Đã gồm VAT" detail={`Đã nhận ${formatDong(finance.received)} / ${formatDong(project.amount)}`}
          className={finance.outstanding < 0 ? "text-destructive" : undefined}>{formatDong(finance.outstanding)}</Metric>
        <Metric label={`Còn lại phần ${shareOwner} · Đã gồm VAT`} detail={`Đã nhận ${formatDong(finance.personalReceived)} / ${formatDong(finance.personalTotal)}`}
          className={finance.personalOutstanding < 0 ? "text-destructive" : undefined}>{formatDong(finance.personalOutstanding)}</Metric>
      </div>
      entries = <EntriesTable<Payment> {...common} kind="payments" title="Các đợt tạm ứng và thanh toán" add="Thêm đợt" caption="đợt"
        schema={paymentInput} fields={paymentFields} sharePoints={finance.share}
        defaults={{ name: "", kind: "advance", status: "planned", day: today, amount: 0, personalAmount: 0, payer: "", agreedAmount: 0, agreedPercent: 0, note: "" }}
        items={project.payments}
        command={(input, entryId) => ({ action: "save-payment", ...target, input, entryId })}
        columns={[
          paymentColumn.display({ id: "name", header: "Đợt", cell: ({ row: { original: item } }) => {
            const stage = stages.get(item.id)!
            return <NamedItem name={`Đợt ${stage.position} (${stage.code}) · ${item.name}`} detail={item.note} />
          } }),
          paymentColumn.display({ id: "kind", header: "Loại", cell: ({ row }) => paymentKinds[row.original.kind] }),
          paymentColumn.display({ id: "day", header: "Ngày", cell: ({ row }) => formatDay(row.original.day) }),
          paymentColumn.display({ id: "agreed", header: "Thỏa thuận đã gồm VAT", cell: ({ row }) => <AgreedPayment payment={row.original} project={project} /> }),
          paymentColumn.display({ id: "amount", header: "Thực nhận đã gồm VAT", cell: ({ row: { original: item } }) => item.status === "received"
            ? <NamedItem name={formatDong(item.amount)} detail={formatPaymentPercent(item.amount, project.amount)} /> : "—" }),
          paymentColumn.display({ id: "personal", header: `Phần ${shareOwner}`, cell: ({ row: { original: item } }) => {
            const { personal } = paymentStageAmounts(item, project.amount, finance.share)
            return personal === undefined ? "—" : <NamedItem name={formatDong(personal)} detail={paymentStatuses[item.status]} />
          } }),
          paymentColumn.display({ id: "status", header: "Tình trạng", cell: ({ row }) => <StatusBadge tone={row.original.status === "received" ? "green" : "amber"}>{paymentStatuses[row.original.status]}</StatusBadge> }),
        ]} />
      break
    }
    case "san-pham-thiet-ke":
      summary = <p className="text-sm text-muted-foreground">{project.submissions.filter((item) => submissionIsOverdue(item, today)).length} hồ sơ quá hạn nộp</p>
      entries = <EntriesTable<Submission> {...common} kind="submissions" title="Lịch nộp hồ sơ" add="Thêm lịch nộp" caption="lịch nộp"
        schema={submissionInput} fields={submissionFields}
        defaults={{ name: "", source: "investor", requester: "", due: "", submitted: "", status: "planned", detail: "" }}
        items={[...project.submissions].sort((a, b) => byDay(a.due, b.due))}
        command={(input, entryId) => ({ action: "save-submission", ...target, input, entryId })}
        columns={[
          submissionColumn.display({ id: "name", header: "Hồ sơ", cell: ({ row: { original: item } }) => <NamedItem name={item.name} detail={item.detail} /> }),
          submissionColumn.display({ id: "source", header: "Bên yêu cầu", cell: ({ row: { original: item } }) => <NamedItem name={sourceTypes[item.source]} detail={item.requester || (item.source === "investor" ? project.investor : project.contractor)} /> }),
          submissionColumn.display({ id: "due", header: "Hạn nộp", cell: ({ row }) => formatDay(row.original.due) }),
          submissionColumn.display({ id: "submitted", header: "Ngày đã nộp", cell: ({ row }) => formatDay(row.original.submitted) }),
          submissionColumn.display({ id: "status", header: "Tình trạng", cell: ({ row: { original: item } }) => submissionIsOverdue(item, today)
            ? <StatusBadge tone="red">Quá hạn</StatusBadge> : <StatusBadge tone={item.status === "accepted" ? "green" : item.status === "submitted" ? "blue" : "amber"}>{submissionStatuses[item.status]}</StatusBadge> }),
        ]} />
      break
  }
  return <div className="space-y-5">{summary}{entries}</div>
}
