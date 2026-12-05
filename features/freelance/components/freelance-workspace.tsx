"use client"

import { RefreshCwIcon } from "lucide-react"
import Link from "next/link"
import { useEffect, useRef, useState } from "react"
import { toast } from "sonner"

import { Alert } from "@/components/ui/alert"
import { Button } from "@/components/ui/button"
import { Label } from "@/components/ui/label"
import { NativeSelect, NativeSelectOption } from "@/components/ui/native-select"
import { DashboardPageActions } from "@/features/shared/components/dashboard-page-header"

import { vietnamDay } from "../data/freelance-calculations"
import type { FreelanceWorkspace, ProjectView } from "../data/freelance-schema"
import { freelanceNavigation, type FreelanceView } from "../data/navigation"
import { freelanceFetch } from "../services/freelance-client"
import { FreelanceEntries, type ExecuteFreelance } from "./freelance-entries"
import { FreelanceProjects, projectHref } from "./freelance-projects"

export function FreelanceWorkspaceView({ view, initialProjectId }: { view: FreelanceView; initialProjectId?: string }) {
  const [workspace, setWorkspace] = useState<FreelanceWorkspace>()
  const [refresh, reload] = useState(0)
  const [error, setError] = useState("")
  const [busy, setBusy] = useState(false)
  const [loading, setLoading] = useState(true)
  const [selection, setSelection] = useState<{ routeProject?: string; id: string }>()
  const writing = useRef(false)

  useEffect(() => {
    const controller = new AbortController()
    void freelanceFetch<FreelanceWorkspace>({ signal: controller.signal })
      .then((data) => { if (!controller.signal.aborted) setWorkspace(data) })
      .catch((err: Error) => { if (!controller.signal.aborted) setError(err.message) })
      .finally(() => { if (!controller.signal.aborted) setLoading(false) })
    return () => controller.abort()
  }, [refresh])

  const execute: ExecuteFreelance = async (command) => {
    if (writing.current) return "Đang xử lý yêu cầu trước."
    writing.current = true
    setBusy(true)
    try {
      const result = await freelanceFetch<{ project?: ProjectView; projectId?: string }>({ body: command })
      setWorkspace((old) => {
        if (!old) return old
        const projects = old.projects.filter(({ id }) => id !== (result.project?.id ?? result.projectId))
        if (result.project) projects.push(result.project)
        projects.sort((a, b) => b.createdAt.localeCompare(a.createdAt) || a.id.localeCompare(b.id))
        return { ...old, projects, today: vietnamDay() }
      })
      toast.success("Đã lưu thay đổi.")
    } catch (err) {
      const message = err instanceof Error ? err.message : "Không lưu được dữ liệu."
      toast.error(message)
      return message
    } finally {
      setBusy(false)
      writing.current = false
    }
  }

  function refreshWorkspace() {
    setLoading(true)
    setError("")
    reload((value) => value + 1)
  }

  if (error) return <div className="space-y-2"><Alert variant="destructive">{error}</Alert><Button variant="outline" onClick={refreshWorkspace}>Thử lại</Button></div>
  if (!workspace || loading) return <p role="status" className="text-sm text-muted-foreground">Đang tải dữ liệu FREELANCE…</p>

  const selected = selection?.routeProject === initialProjectId && selection ? selection.id : initialProjectId
  const project = workspace.projects.find(({ id }) => id === selected) ?? workspace.projects[0]
  const isProjectList = view === "tong-quan" || view === "du-an"

  return (
    <div className="space-y-4">
      <DashboardPageActions>
        <Button variant="outline" size="sm" disabled={busy} onClick={refreshWorkspace}><RefreshCwIcon />Tải lại</Button>
      </DashboardPageActions>
      {!isProjectList && project && <div className="flex flex-wrap items-end gap-2">
        <Label className="grid gap-2">Dự án đang xem
          <NativeSelect value={project.id} disabled={busy} onChange={(event) => setSelection({ routeProject: initialProjectId, id: event.target.value })}>
            {workspace.projects.map(({ id, name }) => <NativeSelectOption value={id} key={id}>{name}</NativeSelectOption>)}
          </NativeSelect>
        </Label>
      </div>}
      {isProjectList ? <FreelanceProjects workspace={workspace} overview={view === "tong-quan"} busy={busy} execute={execute} />
        : project ? <>
          <nav aria-label="Chi tiết dự án" className="flex flex-wrap gap-2">
            {freelanceNavigation.items.slice(2).map((item) => <Button key={item.id} size="sm" variant={item.id === view ? "secondary" : "outline"} asChild>
              <Link href={projectHref(item.id, project.id)} prefetch={false} aria-current={item.id === view ? "page" : undefined}>{item.title}</Link>
            </Button>)}
          </nav>
          <FreelanceEntries key={project.id} view={view} project={project} today={workspace.today} uid={workspace.uid}
            showOwnerShare={workspace.showOwnerShare} busy={busy} execute={execute} />
        </> : <Alert>Chưa có dự án để quản lý. <Link className="font-medium underline" href={projectHref("du-an")}>Mở danh sách dự án</Link></Alert>}
    </div>
  )
}
