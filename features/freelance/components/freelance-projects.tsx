"use client"

import { createColumnHelper } from "@tanstack/react-table"
import { ArrowRightIcon, PencilIcon, PlusIcon } from "lucide-react"
import Link from "next/link"
import { useState } from "react"

import { Button } from "@/components/ui/button"
import { Input } from "@/components/ui/input"
import { NativeSelect, NativeSelectOption } from "@/components/ui/native-select"
import { WorkspaceTable, workspaceTableFeatures } from "@/features/shared/components/workspace-table"
import { dashboardHref } from "@/lib/dashboard-navigation"

import { formatDay, formatDong, paymentAgreement, paymentStageAmounts, paymentStages, portfolioFinance, projectFinance, submissionIsOverdue } from "../data/freelance-calculations"
import { disciplines, paymentStatuses, projectInput, projectStatuses, sourceTypes, type FreelanceWorkspace, type ProjectInput, type ProjectView, type Submission } from "../data/freelance-schema"
import type { FreelanceView } from "../data/navigation"
import { DeleteButton, EditorSheet, Metric, NamedItem, StatusBadge } from "./freelance-controls"
import type { ExecuteFreelance } from "./freelance-entries"
import { FreelanceForm, projectFields } from "./freelance-form"

export function projectHref(view: FreelanceView, id?: string) {
  return `${dashboardHref("freelance", view)}${id ? `?${new URLSearchParams({ duAn: id })}` : ""}`
}

const projectColumn = createColumnHelper<typeof workspaceTableFeatures, ProjectView>()
const submissionColumn = createColumnHelper<typeof workspaceTableFeatures, Submission & { project: ProjectView }>()

function MoneyPair({ team, personal }: { team?: number; personal?: number }) {
  return <div className="min-w-[5.4rem] text-right text-xs leading-normal tabular-nums whitespace-nowrap">
    <p className="font-medium"><span className="sr-only">Toàn đội </span>{team === undefined ? "—" : formatDong(team)}</p>
    <p className="text-red-700 dark:text-red-300"><span className="sr-only">Phần của tôi </span>{personal === undefined ? "—" : formatDong(personal)}</p>
  </div>
}

const compactColumns = {
  name: "min-w-32 max-w-64 whitespace-normal",
  discipline: "w-18 min-w-14 max-w-24 whitespace-normal",
  status: "w-18 min-w-16 max-w-24 whitespace-normal",
  counterparty: "min-w-24 max-w-36 whitespace-normal",
  amount: "w-24 text-right",
  received: "w-24 text-right",
  outstanding: "w-24 text-right",
  actions: "w-px",
}

export function FreelanceProjects({ workspace, overview, busy, execute }: {
  workspace: FreelanceWorkspace; overview: boolean; busy: boolean; execute: ExecuteFreelance
}) {
  const [editing, edit] = useState<ProjectView | null>()
  const [query, setQuery] = useState("")
  const [status, setStatus] = useState("")
  const { projects, today } = workspace
  const pending = projects.flatMap((project) => project.submissions
    .filter((item) => item.status === "planned").map((item) => ({ ...item, project }))).sort((a, b) => a.due.localeCompare(b.due))
  const { team, personal } = portfolioFinance(projects, workspace.uid)
  const projectRows = new Map(projects.map((project) => [project.id, {
    finance: projectFinance(project), stages: paymentStages(project.payments),
  }]))
  const stageCount = projects.reduce((count, { payments }) => Math.max(count, payments.length), 3)
  const stageColumns = Array.from({ length: stageCount }, (_, index) => {
    const typeCodes = new Set([...projectRows.values()].flatMap(({ stages }) => stages[index] ? [stages[index].code] : []))
    const code = typeCodes.size === 1 ? [...typeCodes][0] : typeCodes.size === 0 ? ["TƯ", "TT1", "TT2"][index] : undefined
    return projectColumn.display({
      id: `stage-${index + 1}`,
      header: () => <span className="block min-w-[5.4rem] text-right">Đợt {index + 1}{code && <span className="block">({code})</span>}</span>,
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
        return <Link href={projectHref("thu-tien-cong-no", project.id)} prefetch={false} title={description} className="block rounded-sm hover:underline">
          <span className="sr-only">{description}</span>
          <MoneyPair team={amounts.team} personal={project.ownerUid === workspace.uid ? amounts.personal : undefined} />
          <p className="text-right text-[0.65rem] leading-tight text-muted-foreground">
            {typeCodes.size > 1 && `${stage.code} · `}{status}
          </p>
        </Link>
      },
    })
  })
  const visible = projects.filter((item) => (!status || item.status === status) &&
    [item.name, item.investor, item.contractor, disciplines[item.discipline]].some((value) => value.toLocaleLowerCase("vi").includes(query.trim().toLocaleLowerCase("vi"))))
  const columns = [
    projectColumn.display({ id: "name", header: "Dự án", cell: ({ row: { original: item } }) => <div className="wrap-anywhere">
      <p className="font-medium">{item.name}</p>
      {item.description && <p className="text-xs text-muted-foreground">{item.description}</p>}
    </div> }),
    projectColumn.display({ id: "discipline", header: "Lĩnh vực", cell: ({ row }) => <span className="text-xs">{disciplines[row.original.discipline]}</span> }),
    projectColumn.display({ id: "status", header: "Trạng thái", cell: ({ row: { original: item } }) => <span className="[&_[data-slot=badge]]:h-auto [&_[data-slot=badge]]:py-0.5 [&_[data-slot=badge]]:leading-tight [&_[data-slot=badge]]:whitespace-normal">
      <StatusBadge tone={item.status === "done" ? "green" : item.status === "active" ? "blue" : item.status === "paused" ? "amber" : "muted"}>{projectStatuses[item.status]}</StatusBadge>
    </span> }),
    projectColumn.display({ id: "counterparty", header: "Chủ đầu tư / Thầu chính", cell: ({ row: { original: item } }) => <div className="text-xs wrap-anywhere">
      <p>{item.investor || "—"}</p>{item.contractor && <p className="text-muted-foreground">{item.contractor}</p>}
    </div> }),
    projectColumn.display({ id: "amount", header: "Giá trị dự án đã gồm VAT", cell: ({ row }) => formatDong(row.original.amount) }),
    ...stageColumns,
    projectColumn.display({ id: "received", header: "Đã nhận", cell: ({ row: { original: item } }) => {
      const { received, personalReceived } = projectRows.get(item.id)!.finance
      return <MoneyPair team={received} personal={item.ownerUid === workspace.uid ? personalReceived : undefined} />
    } }),
    projectColumn.display({ id: "outstanding", header: "Còn lại", cell: ({ row: { original: item } }) => {
      const { outstanding, personalOutstanding } = projectRows.get(item.id)!.finance
      return <MoneyPair team={outstanding} personal={item.ownerUid === workspace.uid ? personalOutstanding : undefined} />
    } }),
    projectColumn.display({ id: "actions", header: "Tác vụ", cell: ({ row: { original: item } }) => <div className="flex gap-1">
      <Button variant="outline" size="icon-sm" asChild><Link href={projectHref("tien-do-thiet-ke", item.id)} prefetch={false} title="Mở dự án"><ArrowRightIcon /><span className="sr-only">Mở dự án</span></Link></Button>
      {!overview && item.canUpdate && <Button disabled={busy} size="icon-sm" variant="outline" title="Sửa dự án" onClick={() => edit(item)}>
        <PencilIcon /><span className="sr-only">Sửa dự án</span>
      </Button>}
      {!overview && item.canDelete && <DeleteButton name={item.name} title="Xóa dự án?" busy={busy} iconOnly consequence="Cộng sự, công việc, các đợt thanh toán và lịch nộp của dự án này sẽ bị xóa."
        remove={() => execute({ action: "delete-project", projectId: item.id, revision: item.revision })} />}
    </div> }),
  ]

  return (
    <div className="space-y-6">
      {overview && <div className="space-y-5">
        <section aria-labelledby="freelance-team" className="space-y-2">
          <h2 id="freelance-team" className="font-semibold">Toàn đội · Đã gồm VAT</h2>
          <div className="grid gap-3 sm:grid-cols-2 xl:grid-cols-4">
            <Metric label="Dự án tham gia" detail={`${projects.filter(({ status }) => status === "active").length} đang thực hiện`}>{projects.length}</Metric>
            <Metric label="Giá trị thỏa thuận">{formatDong(team.agreed)}</Metric>
            <Metric label="Đã nhận">{formatDong(team.received)}</Metric>
            <Metric label="Còn lại">{formatDong(team.outstanding)}</Metric>
          </div>
        </section>
        <section aria-labelledby="freelance-personal" className="space-y-2">
          <h2 id="freelance-personal" className="font-semibold">Phần của tôi · Đã gồm VAT</h2>
          <div className="grid gap-3 sm:grid-cols-3">
            <Metric label="Giá trị theo tỷ lệ chia">{formatDong(personal.agreed)}</Metric>
            <Metric label="Đã nhận">{formatDong(personal.received)}</Metric>
            <Metric label="Còn lại">{formatDong(personal.outstanding)}</Metric>
          </div>
        </section>
      </div>}
      <section className="space-y-3" aria-label="Dự án thiết kế">
        <div className="flex flex-wrap items-center gap-2">
          {overview && <h2 className="font-semibold">Dự án thiết kế</h2>}
          <Input className="w-full sm:max-w-60" aria-label="Tìm dự án" placeholder="Tìm dự án" value={query} onChange={(event) => setQuery(event.target.value)} />
          <NativeSelect aria-label="Lọc trạng thái dự án" value={status} onChange={(event) => setStatus(event.target.value)}>
            <NativeSelectOption value="">Mọi trạng thái</NativeSelectOption>
            {Object.entries(projectStatuses).map(([value, label]) => <NativeSelectOption key={value} value={value}>{label}</NativeSelectOption>)}
          </NativeSelect>
          {workspace.canCreate && <Button className="ml-auto" disabled={busy} onClick={() => edit(null)}><PlusIcon />Thêm dự án</Button>}
        </div>
        <p className="text-xs text-muted-foreground">Số tiền đã gồm VAT. Dòng trên là toàn đội, <span className="font-medium text-red-700 dark:text-red-300">dòng đỏ</span> là phần của tôi.</p>
        <WorkspaceTable key={`${query}:${status}`} label="Danh sách dự án thiết kế" data={visible} columns={columns}
          empty="Chưa có dự án phù hợp." compact columnClasses={compactColumns} />
      </section>
      {overview && <section className="space-y-3" aria-label="Hồ sơ cần nộp">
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
              <Link href={projectHref("san-pham-thiet-ke", row.original.project.id)} prefetch={false}>Xem lịch nộp</Link>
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
