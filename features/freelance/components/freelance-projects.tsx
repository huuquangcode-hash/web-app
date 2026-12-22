"use client"

import { createColumnHelper } from "@tanstack/react-table"
import { ArrowRightIcon, PencilIcon, PlusIcon } from "lucide-react"
import Link from "next/link"
import { useState } from "react"

import { Button } from "@/components/ui/button"
import { Input } from "@/components/ui/input"
import { NativeSelect, NativeSelectOption } from "@/components/ui/native-select"
import { DashboardPageActions } from "@/features/shared/components/dashboard-page-header"
import { WorkspaceTable, workspaceTableFeatures } from "@/features/shared/components/workspace-table"
import { dashboardHref } from "@/lib/dashboard-navigation"

import { formatDay, formatDong, formatShare, paymentAgreement, paymentStageAmounts, paymentStages, portfolioFinance, projectFinance, submissionIsOverdue } from "../data/freelance-calculations"
import { disciplines, paymentKinds, paymentStatuses, projectInput, projectStatuses, sourceTypes, submissionStatuses, type FreelanceWorkspace, type ProjectInput, type ProjectView, type Submission } from "../data/freelance-schema"
import { freelanceDetailHref, type FreelanceView } from "../data/navigation"
import { DeleteButton, EditorSheet, Metric, NamedItem, StatusBadge } from "./freelance-controls"
import { FreelanceCashflowChart } from "./freelance-cashflow-chart"
import type { ExecuteFreelance } from "./freelance-entries"
import { FreelanceForm, projectFields } from "./freelance-form"

export function projectHref(view: FreelanceView, id?: string) {
  return `${dashboardHref("freelance", view)}${id ? `?${new URLSearchParams({ duAn: id })}` : ""}`
}

const projectColumn = createColumnHelper<typeof workspaceTableFeatures, ProjectView>()
const submissionColumn = createColumnHelper<typeof workspaceTableFeatures, Submission & { project: ProjectView }>()

type ProjectSummaryRow = ProjectView & { summaryId: string }
const projectSummaryColumn = createColumnHelper<typeof workspaceTableFeatures, ProjectSummaryRow>()

function MoneyPair({ team, personal, personalLabel }: { team?: number; personal?: number; personalLabel: string }) {
  return <div className="text-right text-xs leading-normal tabular-nums">
    <p className="font-medium"><span className="sr-only">Toàn đội </span>{team === undefined ? "—" : formatDong(team)}</p>
    <p className="text-red-700 dark:text-red-300"><span className="sr-only">{personalLabel} </span>{personal === undefined ? "—" : formatDong(personal)}</p>
  </div>
}

const compactColumns = {
  name: "whitespace-normal",
  discipline: "whitespace-normal",
  status: "whitespace-normal",
  counterparty: "whitespace-normal",
  amount: "text-right tabular-nums",
  received: "text-right",
  outstanding: "text-right",
  actions: "text-center",
}

function PartnerSummary({ project, personalLabel, showShare }: { project: ProjectView; personalLabel: string; showShare: boolean }) {
  return <div className="min-w-48 space-y-1 whitespace-normal text-xs">
    {project.partners.length ? project.partners.map((partner) => <p key={partner.id} className="wrap-anywhere">
      <span className="font-medium">{partner.name}</span>{partner.role && <span className="text-muted-foreground"> · {partner.role}</span>}
      <span className="ml-1">{formatShare(partner.share)}</span>
    </p>) : <span className="text-muted-foreground">Chưa có cộng sự</span>}
    {showShare && <p className="text-red-700 dark:text-red-300">{personalLabel}: {formatShare(projectFinance(project).share / 100)}</p>}
  </div>
}

function WorkSummary({ project }: { project: ProjectView }) {
  const completed = project.work.filter(({ status }) => status === "done").length
  return <div className="min-w-44 whitespace-normal text-xs">
    <p>{completed}/{project.work.length} hạng mục hoàn thành</p>
    {project.work.slice(0, 3).map((work) => <p key={work.id} className="wrap-anywhere text-muted-foreground">• {work.name} · {workStatusesLabel(work.status)}</p>)}
    {project.work.length > 3 && <p className="text-muted-foreground">+{project.work.length - 3} hạng mục</p>}
    {!project.work.length && <p className="text-muted-foreground">Chưa có hạng mục</p>}
  </div>
}

function workStatusesLabel(status: "todo" | "doing" | "done") {
  return status === "done" ? "Hoàn thành" : status === "doing" ? "Đang làm" : "Chưa làm"
}

export function FreelanceProjects({ workspace, overview, busy, execute }: {
  workspace: FreelanceWorkspace; overview: boolean; busy: boolean; execute: ExecuteFreelance
}) {
  const [editing, edit] = useState<ProjectView | null>()
  const [query, setQuery] = useState("")
  const [status, setStatus] = useState("")
  const { projects, today, uid, showOwnerShare } = workspace
  const personalLabel = showOwnerShare ? "Phần của chủ dự án" : "Phần của tôi"
  const canShowShare = (project: ProjectView) => showOwnerShare || project.ownerUid === uid
  const shareLegend = <p className="text-xs text-muted-foreground">Số tiền đã gồm VAT. Dòng trên là toàn đội. <span className="font-medium text-red-700 dark:text-red-300">{personalLabel}</span> ở dòng dưới.</p>
  const pending = projects.flatMap((project) => project.submissions
    .filter((item) => item.status === "planned").map((item) => ({ ...item, project }))).sort((a, b) => a.due.localeCompare(b.due))
  const { team, personal } = portfolioFinance(projects, showOwnerShare ? undefined : uid)
  const projectRows = new Map(projects.map((project) => [project.id, {
    finance: projectFinance(project), stages: paymentStages(project.payments),
  }]))
  const stageCount = projects.reduce((count, { payments }) => Math.max(count, payments.length), 3)
  const stageIds = Array.from({ length: stageCount }, (_, index) => `stage-${index + 1}`)
  const stageColumns = stageIds.map((id, index) => {
    const typeCodes = new Set([...projectRows.values()].flatMap(({ stages }) => stages[index] ? [stages[index].code] : []))
    const code = typeCodes.size === 1 ? [...typeCodes][0] : typeCodes.size === 0 ? ["TƯ", "TT1", "TT2"][index] : undefined
    return projectColumn.display({
      id,
      header: () => <span className="block text-right">Đợt {index + 1}{code && <span className="block">({code})</span>}</span>,
      cell: ({ row: { original: project } }) => {
        const values = projectRows.get(project.id)!
        const stage = values.stages[index]
        if (!stage) return <span className="block text-center text-muted-foreground">—</span>
        const payment = stage.payment
        const amounts = paymentStageAmounts(payment, project.amount, values.finance.share)
        const agreement = paymentAgreement(payment, project.amount)
        const counterparty = payment.payer ? project[payment.payer] || sourceTypes[payment.payer] : ""
        const status = paymentStatuses[payment.status]
        const description = [
          `Đợt ${stage.position} (${stage.code}) · ${payment.name}`, status, formatDay(payment.day), counterparty,
          agreement?.amount !== undefined ? `Thỏa thuận ${formatDong(agreement.amount)} (${agreement.percentage})` : "",
        ].filter(Boolean).join(" · ")
        return <Link href={freelanceDetailHref("thu-tien-cong-no", project.id)} prefetch={false} title={description} className="block rounded-sm hover:underline">
          <span className="sr-only">{description}</span>
          <MoneyPair team={amounts.team} personalLabel={personalLabel} personal={canShowShare(project) ? amounts.personal : undefined} />
          <p className="text-right text-xs leading-tight text-muted-foreground">
            {typeCodes.size > 1 && `${stage.code} · `}{status}
          </p>
        </Link>
      },
    })
  })
  const financialColumnWidth = 128
  const columnWidths = {
    name: overview ? Math.max(144, ...projects.map(({ name }) => Math.ceil(name.length * 8 + 32))) : 220,
    discipline: 74, status: 124, counterparty: 106,
    amount: financialColumnWidth, received: financialColumnWidth, outstanding: financialColumnWidth, actions: financialColumnWidth,
    ...Object.fromEntries(stageIds.map((id) => [id, financialColumnWidth] as const)),
  }
  const tableLayout = {
    numberWidth: 32,
    minWidth: 32 + Object.values(columnWidths).reduce((sum, width) => sum + width, 0),
    columnWidths,
  }
  const visible = projects.filter((item) => (!status || item.status === status) &&
    [item.name, item.investor, item.contractor, disciplines[item.discipline]].some((value) => value.toLocaleLowerCase("vi").includes(query.trim().toLocaleLowerCase("vi"))))
  const columns = [
    projectColumn.display({ id: "name", header: "Dự án", cell: ({ row: { original: item } }) => <div className="wrap-anywhere">
      <p className="font-medium">{item.name}</p>
      {item.description && <p className="text-xs text-muted-foreground">{item.description}</p>}
    </div> }),
    projectColumn.display({ id: "discipline", header: "Lĩnh vực", cell: ({ row }) => <span className="text-xs">{disciplines[row.original.discipline]}</span> }),
    projectColumn.display({ id: "status", header: "Trạng thái", cell: ({ row: { original: item } }) => (
      <StatusBadge tone={item.status === "done" ? "green" : item.status === "active" ? "blue" : item.status === "paused" ? "amber" : "muted"}>{projectStatuses[item.status]}</StatusBadge>
    ) }),
    projectColumn.display({ id: "counterparty", header: "CĐT / Thầu chính", cell: ({ row: { original: item } }) => <div className="text-xs wrap-anywhere">
      <p>{item.investor || "—"}</p>{item.contractor && <p className="text-muted-foreground">{item.contractor}</p>}
    </div> }),
    projectColumn.display({ id: "amount", header: "Giá trị dự án đã gồm VAT", cell: ({ row }) => <span className="text-xs">{formatDong(row.original.amount)}</span> }),
    ...stageColumns,
    projectColumn.display({ id: "received", header: "Đã nhận", cell: ({ row: { original: item } }) => {
      const { received, personalReceived } = projectRows.get(item.id)!.finance
      return <MoneyPair team={received} personalLabel={personalLabel} personal={canShowShare(item) ? personalReceived : undefined} />
    } }),
    projectColumn.display({ id: "outstanding", header: "Còn lại", cell: ({ row: { original: item } }) => {
      const { outstanding, personalOutstanding } = projectRows.get(item.id)!.finance
      return <MoneyPair team={outstanding} personalLabel={personalLabel} personal={canShowShare(item) ? personalOutstanding : undefined} />
    } }),
    projectColumn.display({ id: "actions", header: "Tác vụ", cell: ({ row: { original: item } }) => <div className="flex justify-center gap-1">
      <Button variant="outline" size="icon-sm" asChild><Link href={freelanceDetailHref("tien-do-thiet-ke", item.id)} prefetch={false} title="Mở dự án"><ArrowRightIcon /><span className="sr-only">Mở dự án</span></Link></Button>
      {item.canUpdate && <Button disabled={busy} size="icon-sm" variant="outline" title="Sửa dự án" onClick={() => edit(item)}>
        <PencilIcon /><span className="sr-only">Sửa dự án</span>
      </Button>}
      {item.canDelete && <DeleteButton name={item.name} title="Xóa dự án?" busy={busy} iconOnly consequence="Cộng sự, công việc, các đợt thanh toán và lịch nộp của dự án này sẽ bị xóa."
        remove={() => execute({ action: "delete-project", projectId: item.id, revision: item.revision })} />}
    </div> }),
  ]
  const summaryRows: ProjectSummaryRow[] = visible.map((project) => ({ ...project, summaryId: project.id }))
  const summaryColumns = [
    projectSummaryColumn.display({ id: "project", header: "Tên dự án", cell: ({ row: { original: project } }) => <div className="min-w-40 whitespace-normal">
      <Link href={freelanceDetailHref("tien-do-thiet-ke", project.id)} prefetch={false} className="font-medium text-primary hover:underline">{project.name}</Link>
      <p className="text-xs text-muted-foreground">{projectStatuses[project.status]}</p>
    </div> }),
    projectSummaryColumn.display({ id: "partners", header: "Cộng sự & tỷ lệ chia", cell: ({ row: { original: project } }) => <PartnerSummary project={project} personalLabel={personalLabel} showShare={canShowShare(project)} /> }),
    projectSummaryColumn.display({ id: "work", header: "Nội dung công việc", cell: ({ row: { original: project } }) => <WorkSummary project={project} /> }),
    projectSummaryColumn.display({ id: "payments", header: "Tạm ứng & thanh toán", cell: ({ row: { original: project } }) => <div className="min-w-44 space-y-1 whitespace-normal text-xs">
      {project.payments.length ? project.payments.map((payment) => {
        const agreement = paymentAgreement(payment, project.amount)
        const amounts = paymentStageAmounts(payment, project.amount, projectFinance(project).share)
        return <p key={payment.id} className="wrap-anywhere"><span className="font-medium">{paymentKinds[payment.kind]}</span> · {paymentStatuses[payment.status]} · {formatDay(payment.day)} · {amounts.team === undefined ? agreement?.percentage ?? "Chưa có giá trị" : formatDong(amounts.team)}</p>
      }) : <span className="text-muted-foreground">Chưa có đợt thanh toán</span>}
    </div> }),
    projectSummaryColumn.display({ id: "submissions", header: "Kế hoạch nộp hồ sơ", cell: ({ row: { original: project } }) => <div className="min-w-44 space-y-1 whitespace-normal text-xs">
      {project.submissions.length ? project.submissions.map((submission) => <p key={submission.id} className="wrap-anywhere">
        <span className="font-medium">{submission.name}</span> · {formatDay(submission.due)} · {submissionIsOverdue(submission, today) ? "Quá hạn" : submissionStatuses[submission.status]}
      </p>) : <span className="text-muted-foreground">Chưa có kế hoạch hồ sơ</span>}
    </div> }),
    projectSummaryColumn.display({ id: "actions", header: "Tác vụ", cell: ({ row: { original: project } }) => <div className="flex flex-wrap gap-1">
      <Button variant="outline" size="icon-sm" asChild><Link href={freelanceDetailHref("cong-su", project.id)} prefetch={false} title="Mở dự án"><ArrowRightIcon /><span className="sr-only">Mở dự án</span></Link></Button>
      {project.canUpdate && <Button disabled={busy} size="icon-sm" variant="outline" title="Sửa dự án" onClick={() => edit(project)}><PencilIcon /><span className="sr-only">Sửa dự án</span></Button>}
    </div> }),
  ]

  return (
    <div className="space-y-6">
      {workspace.canCreate && <DashboardPageActions>
        <Button size="sm" disabled={busy} onClick={() => edit(null)}><PlusIcon />Thêm dự án</Button>
      </DashboardPageActions>}
      {overview && <section aria-labelledby="freelance-summary" className="space-y-2">
        <h2 id="freelance-summary" className="font-semibold">Thống kê dự án</h2>
        {shareLegend}
        <div className="grid gap-3 sm:grid-cols-2 xl:grid-cols-4">
          <Metric label="Dự án tham gia" detail={`${projects.filter(({ status }) => status === "active").length} đang thực hiện`}>{projects.length}</Metric>
          <Metric label="Giá trị thỏa thuận" personalLabel={personalLabel} personal={formatDong(personal.agreed)}>{formatDong(team.agreed)}</Metric>
          <Metric label="Đã nhận" personalLabel={personalLabel} personal={formatDong(personal.received)}>{formatDong(team.received)}</Metric>
          <Metric label="Còn lại" personalLabel={personalLabel} personal={formatDong(personal.outstanding)}>{formatDong(team.outstanding)}</Metric>
        </div>
      </section>}
      {overview && (
        <section aria-label="Biểu đồ dòng tiền theo thời gian">
          <FreelanceCashflowChart projects={projects} uid={uid} today={today} showOwnerShare={showOwnerShare} />
        </section>
      )}
      <section className="space-y-3" aria-label={overview ? "Dự án thiết kế" : "Tổng hợp dự án thiết kế"}>
        <div className="flex flex-wrap items-center gap-2">
          {overview && <h2 className="font-semibold">Dự án thiết kế</h2>}
          <Input className="w-full sm:max-w-60" aria-label="Tìm dự án" placeholder="Tìm dự án" value={query} onChange={(event) => setQuery(event.target.value)} />
          <NativeSelect aria-label="Lọc trạng thái dự án" value={status} onChange={(event) => setStatus(event.target.value)}>
            <NativeSelectOption value="">Mọi trạng thái</NativeSelectOption>
            {Object.entries(projectStatuses).map(([value, label]) => <NativeSelectOption key={value} value={value}>{label}</NativeSelectOption>)}
          </NativeSelect>
        </div>
        {overview ? <>
          {shareLegend}
          <WorkspaceTable key={`overview:${query}:${status}`} label="Danh sách dự án thiết kế" data={visible} columns={columns}
            empty="Chưa có dự án phù hợp." compact columnClasses={compactColumns} layout={tableLayout} />
        </> : <>
          <p className="text-xs text-muted-foreground">Tóm tắt cộng sự, nội dung công việc, tạm ứng và thanh toán, cùng kế hoạch nộp hồ sơ theo từng dự án.</p>
          <WorkspaceTable<ProjectSummaryRow> key={`summary:${query}:${status}`} label="Tổng hợp dự án thiết kế" data={summaryRows}
            columns={summaryColumns} empty="Chưa có dự án phù hợp." compact columnClasses={{ project: "whitespace-normal", partners: "whitespace-normal", work: "whitespace-normal", payments: "whitespace-normal", submissions: "whitespace-normal", actions: "text-center" }} />
        </>}
      </section>
      {overview && <section id="ho-so-can-nop" className="space-y-3" aria-label="Hồ sơ cần nộp">
        <h2 className="font-semibold">Hồ sơ cần nộp</h2>
        <p className="text-sm text-muted-foreground">{pending.length} hồ sơ chưa nộp · {pending.filter((item) => submissionIsOverdue(item, today)).length} quá hạn</p>
        <WorkspaceTable label="Hồ sơ cần nộp" data={pending.map((item) => ({ ...item, id: `${item.project.id}:${item.id}` }))}
          empty="Chưa có hồ sơ chờ nộp."
          columns={[
            submissionColumn.display({ id: "name", header: "Hồ sơ", cell: ({ row: { original: item } }) => <NamedItem name={item.name} detail={item.project.name} /> }),
            submissionColumn.display({ id: "source", header: "Bên yêu cầu", cell: ({ row }) => sourceTypes[row.original.source] }),
            submissionColumn.display({ id: "day", header: "Hạn nộp", cell: ({ row }) => formatDay(row.original.due) }),
            submissionColumn.display({ id: "status", header: "Tình trạng", cell: ({ row }) => submissionIsOverdue(row.original, today) ? <StatusBadge tone="red">Quá hạn</StatusBadge> : <StatusBadge tone="amber">{row.original.due === today ? "Hôm nay" : "Chưa nộp"}</StatusBadge> }),
            submissionColumn.display({ id: "open", header: "Kế hoạch", cell: ({ row }) => <Button size="sm" variant="outline" asChild>
              <Link href={freelanceDetailHref("san-pham-thiet-ke", row.original.project.id)} prefetch={false}>Xem lịch nộp</Link>
            </Button> }),
          ]} />
      </section>}
      <EditorSheet title={editing ? "Sửa dự án" : "Thêm dự án"} description="Thông tin thiết kế và giá trị thỏa thuận của dự án."
        open={editing !== undefined} busy={busy} close={() => edit(undefined)}>
        {editing !== undefined && <FreelanceForm<ProjectInput> key={editing?.id ?? "new"} schema={projectInput} fields={projectFields} today={today}
          initial={editing ?? { name: "", amount: 0, discipline: "traffic", investor: "", contractor: "", status: "active", description: "" }}
          save={async (input) => {
            const error = await execute(editing ? { action: "save-project", projectId: editing.id, revision: editing.revision, input } : { action: "create-project", input })
            if (!error) edit(undefined)
            return error
          }} />}
      </EditorSheet>
    </div>
  )
}
