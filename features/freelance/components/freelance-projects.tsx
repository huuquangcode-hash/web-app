"use client"

import { createColumnHelper } from "@tanstack/react-table"
import { ArrowRightIcon, PlusIcon } from "lucide-react"
import Link from "next/link"
import { useState } from "react"

import { Button } from "@/components/ui/button"
import { Input } from "@/components/ui/input"
import { NativeSelect, NativeSelectOption } from "@/components/ui/native-select"
import { WorkspaceTable, workspaceTableFeatures } from "@/features/shared/components/workspace-table"
import { dashboardHref } from "@/lib/dashboard-navigation"

import { formatDay, formatDong, paymentAgreement, portfolioFinance, submissionIsOverdue } from "../data/freelance-calculations"
import { disciplines, projectInput, projectStatuses, sourceTypes, type FreelanceWorkspace, type Payment, type ProjectInput, type ProjectView, type Submission } from "../data/freelance-schema"
import type { FreelanceView } from "../data/navigation"
import { AgreedPayment, DeleteButton, EditorSheet, Metric, NamedItem, StatusBadge } from "./freelance-controls"
import type { ExecuteFreelance } from "./freelance-entries"
import { FreelanceForm, projectFields } from "./freelance-form"

export function projectHref(view: FreelanceView, id?: string) {
  return `${dashboardHref("freelance", view)}${id ? `?${new URLSearchParams({ duAn: id })}` : ""}`
}

const projectColumn = createColumnHelper<typeof workspaceTableFeatures, ProjectView>()
const submissionColumn = createColumnHelper<typeof workspaceTableFeatures, Submission & { project: ProjectView }>()

function ProjectPaymentStages({ project, kind }: { project: ProjectView; kind: Payment["kind"] }) {
  const stages = project.payments.filter((item) => item.kind === kind && paymentAgreement(item, project.amount))
    .sort((a, b) => a.day.localeCompare(b.day))
  if (!stages.length) return <span className="text-muted-foreground">—</span>
  return <ul className="min-w-40 max-w-64 space-y-2 whitespace-normal">
    {stages.map((stage) => <li className="border-b pb-2 last:border-0 last:pb-0" key={stage.id}>
      <p className="text-sm wrap-anywhere">{stage.name}</p>
      <AgreedPayment project={project} payment={stage} />
    </li>)}
  </ul>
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
  const visible = projects.filter((item) => (!status || item.status === status) &&
    [item.name, item.investor, item.contractor, disciplines[item.discipline]].some((value) => value.toLocaleLowerCase("vi").includes(query.trim().toLocaleLowerCase("vi"))))
  const columns = [
    projectColumn.display({ id: "name", header: "Dự án", cell: ({ row: { original: item } }) => <NamedItem name={item.name} detail={item.description || undefined} /> }),
    projectColumn.display({ id: "discipline", header: "Lĩnh vực", cell: ({ row }) => disciplines[row.original.discipline] }),
    projectColumn.display({ id: "status", header: "Trạng thái", cell: ({ row: { original: item } }) => <StatusBadge tone={item.status === "done" ? "green" : item.status === "active" ? "blue" : item.status === "paused" ? "amber" : "muted"}>{projectStatuses[item.status]}</StatusBadge> }),
    projectColumn.display({ id: "counterparty", header: "Chủ đầu tư / Thầu chính", cell: ({ row: { original: item } }) => <NamedItem name={item.investor || "—"} detail={item.contractor || undefined} /> }),
    projectColumn.display({ id: "amount", header: "Giá trị dự án đã gồm VAT", cell: ({ row }) => formatDong(row.original.amount) }),
    projectColumn.display({ id: "advance", header: "Tạm ứng thỏa thuận", cell: ({ row }) => <ProjectPaymentStages project={row.original} kind="advance" /> }),
    projectColumn.display({ id: "payment", header: "Thanh toán thỏa thuận", cell: ({ row }) => <ProjectPaymentStages project={row.original} kind="payment" /> }),
    projectColumn.display({ id: "actions", header: "Tác vụ", cell: ({ row: { original: item } }) => <div className="flex gap-2">
      <Button variant="outline" size="sm" asChild><Link href={projectHref("tien-do-thiet-ke", item.id)} prefetch={false}>Mở <ArrowRightIcon /></Link></Button>
      {!overview && item.canUpdate && <Button disabled={busy} size="sm" variant="outline" onClick={() => edit(item)}>Sửa</Button>}
      {!overview && item.canDelete && <DeleteButton name={item.name} title="Xóa dự án?" busy={busy} consequence="Cộng sự, công việc, các đợt thanh toán và lịch nộp của dự án này sẽ bị xóa."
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
        <WorkspaceTable key={`${query}:${status}`} label="Danh sách dự án thiết kế" data={visible} columns={columns} empty="Chưa có dự án phù hợp." />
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
