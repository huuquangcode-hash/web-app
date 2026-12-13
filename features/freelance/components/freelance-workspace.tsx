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
import { freelanceDetailTabs, type FreelanceDetailTab, type FreelanceView } from "../data/navigation"
import { freelanceFetch } from "../services/freelance-client"
import { FreelanceEntries, type ExecuteFreelance } from "./freelance-entries"
import { FreelanceProjects, projectHref } from "./freelance-projects"

export function FreelanceWorkspaceView({ view, initialProjectId, initialTab }: { view: FreelanceView; initialProjectId?: string; initialTab?: FreelanceDetailTab }) {
  const [workspace, setWorkspace] = useState<FreelanceWorkspace>()
  const [refresh, reload] = useState(0)
  const [error, setError] = useState("")
  const [busy, setBusy] = useState(false)
  const [loading, setLoading] = useState(true)
  // Project filter for the detail views; "" shows every project. Reset when the route's project changes.
  const [selection, setSelection] = useState<{ routeProject?: string; id: string }>()
  const [tabSelection, setTabSelection] = useState<{ routeTab?: string; id: FreelanceDetailTab }>()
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

  const selected = selection?.routeProject === initialProjectId && selection ? selection.id : initialProjectId ?? ""
  const filtered = selected ? workspace.projects.filter(({ id }) => id === selected) : []
  const shownProjects = filtered.length ? filtered : workspace.projects
  const filterValue = filtered.length ? selected : ""
  const isProjectList = view === "tong-quan" || view === "du-an"
  const tab = (tabSelection?.routeTab === initialTab && tabSelection ? tabSelection.id : initialTab) ?? freelanceDetailTabs[0].id
  const filterProject = (id: string) => setSelection({ routeProject: initialProjectId, id })

  return (
    <div className="space-y-4">
      <DashboardPageActions>
        <Button variant="outline" size="sm" disabled={busy} onClick={refreshWorkspace}><RefreshCwIcon />Tải lại</Button>
      </DashboardPageActions>
      {!isProjectList && workspace.projects.length > 0 && <div className="flex flex-wrap items-end gap-2">
        <Label className="grid gap-2">Lọc theo dự án
          <NativeSelect value={filterValue} disabled={busy} onChange={(event) => filterProject(event.target.value)}>
            <NativeSelectOption value="">Tất cả dự án ({workspace.projects.length})</NativeSelectOption>
            {workspace.projects.map(({ id, name }) => <NativeSelectOption value={id} key={id}>{name}</NativeSelectOption>)}
          </NativeSelect>
        </Label>
      </div>}
      {isProjectList ? <FreelanceProjects workspace={workspace} overview={view === "tong-quan"} busy={busy} execute={execute} />
        : workspace.projects.length ? <>
          <div role="tablist" aria-label="Nội dung chi tiết" className="flex flex-wrap gap-2">
            {freelanceDetailTabs.map((item) => <Button key={item.id} type="button" role="tab" size="sm" aria-selected={item.id === tab}
              variant={item.id === tab ? "secondary" : "outline"} onClick={() => setTabSelection({ routeTab: initialTab, id: item.id })}>{item.title}</Button>)}
          </div>
          <FreelanceEntries key={`${tab}:${filterValue}`} view={tab} onFilter={filterProject} projects={shownProjects} today={workspace.today} uid={workspace.uid}
            showOwnerShare={workspace.showOwnerShare} busy={busy} execute={execute} />
        </> : <Alert>Chưa có dự án để quản lý. <Link className="font-medium underline" href={projectHref("du-an")}>Mở danh sách dự án</Link></Alert>}
    </div>
  )
}
