"use client"

import { createColumnHelper } from "@tanstack/react-table"
import { ChevronRightIcon, ExternalLinkIcon, FileIcon, FolderIcon, FolderOpenIcon, HardDriveIcon } from "lucide-react"
import { useEffect, useState } from "react"

import { Alert } from "@/components/ui/alert"
import { Button } from "@/components/ui/button"
import { cn } from "@/lib/utils"

import { driveFolderType, type DriveAccount, type DriveFile, type DrivePage } from "../data/extension-schema"
import { extensionDate, extensionFetch } from "../services/extension-client"
import { WorkspaceTable as ExtensionTable, workspaceTableFeatures as extensionTableFeatures } from "@/features/shared/components/workspace-table"

const column = createColumnHelper<typeof extensionTableFeatures, DriveFile>()
type Folder = Pick<DriveFile, "id" | "name" | "resourceKey">
const root: Folder = { id: "root", name: "Drive của tôi" }

export function formatDriveBytes(value?: string | null) {
  const bytes = Number(value)
  if (value == null || !Number.isFinite(bytes) || bytes < 0) return "—"
  if (bytes < 1024) return `${bytes} B`
  const units = ["KB", "MB", "GB", "TB", "PB", "EB"]
  const power = Math.min(units.length, Math.floor(Math.log(bytes) / Math.log(1024)))
  return `${(bytes / 1024 ** power).toLocaleString("vi-VN", { maximumFractionDigits: 2 })} ${units[power - 1]}`
}

function openLink(file: DriveFile) {
  const url = file.webViewLink ? URL.parse(file.webViewLink) : null
  if (url?.protocol !== "https:" || !["drive.google.com", "docs.google.com", "sheets.google.com", "slides.google.com", "forms.google.com", "sites.google.com", "script.google.com"].includes(url.hostname)) return null
  return url.href
}

export function DriveExplorer({ account }: { account: DriveAccount }) {
  const [trail, setTrail] = useState<Folder[]>([root])
  const [folders, setFolders] = useState<Record<string, DrivePage>>({})
  const [request, setRequest] = useState<{ folder: Folder; page?: string }>({ folder: root })
  const [outcome, setOutcome] = useState<{ request: typeof request; error?: string }>()
  const folder = trail[trail.length - 1]
  const current = folders[folder.id]
  const pending = outcome?.request !== request
  const error = pending ? undefined : outcome.error

  useEffect(() => {
    const controller = new AbortController()
    const params = new URLSearchParams({ account: account.id, folder: request.folder.id })
    if (request.page) params.set("page", request.page)
    if (request.folder.resourceKey) params.set("key", request.folder.resourceKey)
    void extensionFetch<DrivePage>(`drive?${params}`, { signal: controller.signal }).then((page) => {
      if (controller.signal.aborted) return
      setFolders((old) => {
        const id = request.folder.id
        const files = request.page ? [...(old[id]?.files ?? []), ...page.files] : page.files
        return { ...old, [id]: { ...page, files: [...new Map(files.map((file) => [file.id, file])).values()] } }
      })
      setOutcome({ request })
    }).catch((err: Error) => {
      if (!controller.signal.aborted) setOutcome({ request, error: err.message })
    })
    return () => controller.abort()
  }, [account.id, request])

  function navigate(path: Folder[]) {
    setTrail(path)
    setRequest({ folder: path[path.length - 1] })
  }

  function tree(path: Folder[]) {
    const node = path[path.length - 1]
    const activePath = trail[path.length - 1]?.id === node.id
    const children = activePath ? folders[node.id]?.files.filter((file) => file.mimeType === driveFolderType) ?? [] : []
    const Icon = node.id === root.id ? HardDriveIcon : activePath ? FolderOpenIcon : FolderIcon
    return (
      <li key={node.id}>
        <Button size="sm" variant="ghost" aria-current={node.id === folder.id ? "location" : undefined}
          className={cn("w-full min-w-0 justify-start px-2", node.id === folder.id && "bg-accent text-accent-foreground")}
          title={node.name} onClick={() => navigate(path)}>
          <Icon /><span className="truncate">{node.name}</span>
        </Button>
        {children.length > 0 && <ul className="ml-3 space-y-0.5 border-l pl-1">{children.map((child) => tree([...path, child]))}</ul>}
      </li>
    )
  }

  const columns = [
    column.display({ id: "name", header: "Tên", cell: ({ row: { original: file } }) => {
      if (file.mimeType === driveFolderType) return (
        <Button variant="ghost" size="sm" className="max-w-full justify-start px-1" title={file.name}
          onClick={() => navigate([...trail, file])}><FolderIcon className="text-amber-600" /><span className="truncate">{file.name}</span></Button>
      )
      const link = openLink(file)
      if (!link) return <span className="flex items-center gap-2 px-1"><FileIcon className="size-4 shrink-0" />{file.name}</span>
      return <Button asChild variant="ghost" size="sm" className="max-w-full justify-start px-1" title={file.name}>
        <a href={link} target="_blank" rel="noopener noreferrer"><FileIcon /><span className="truncate">{file.name}</span><ExternalLinkIcon className="text-muted-foreground" /></a>
      </Button>
    } }),
    column.display({ id: "kind", header: "Loại", cell: ({ row }) => row.original.mimeType === driveFolderType ? "Thư mục" : "Tệp" }),
    column.display({ id: "modified", header: "Sửa lần cuối", cell: ({ row }) => extensionDate(row.original.modifiedTime) }),
    column.display({ id: "size", header: "Kích thước", cell: ({ row }) => formatDriveBytes(row.original.size) }),
  ]

  return (
    <section aria-label="Trình duyệt tệp Google Drive" className="overflow-hidden rounded-xl border bg-card shadow-(--card-shadow)">
      <div className="flex flex-wrap items-center justify-between gap-2 border-b px-4 py-3">
        <h2 className="font-semibold">Thư mục và tệp</h2>
        <p className="text-sm wrap-anywhere text-muted-foreground">{account.email}</p>
      </div>
      <div className="grid min-w-0 md:grid-cols-[minmax(10rem,15rem)_minmax(0,1fr)]">
        <nav aria-label="Cây thư mục" className="max-h-64 overflow-auto border-b bg-muted/25 p-2 md:max-h-[34rem] md:border-r md:border-b-0">
          <ul>{tree([root])}</ul>
        </nav>
        <div className="min-w-0 space-y-3 p-3">
          <nav aria-label="Đường dẫn thư mục" className="flex flex-wrap items-center gap-1 text-sm">
            {trail.map((part, index) => <span className="flex min-w-0 items-center gap-1" key={part.id}>
              {index > 0 && <ChevronRightIcon aria-hidden="true" className="size-3.5 shrink-0 text-muted-foreground" />}
              <Button size="sm" variant="ghost" title={part.name} className="max-w-52 px-2"
                aria-current={index === trail.length - 1 ? "location" : undefined}
                onClick={() => navigate(trail.slice(0, index + 1))}><span className="truncate">{part.name}</span></Button>
            </span>)}
          </nav>
          {error && <Alert variant="destructive">{error}<Button size="sm" variant="outline" className="mt-1 justify-self-start"
            onClick={() => setRequest({ ...request })}>Thử lại</Button></Alert>}
          {pending && <p role="status" className="text-sm text-muted-foreground">Đang tải thư mục…</p>}
          {current && <ExtensionTable key={folder.id} label="Danh sách tệp và thư mục" data={current.files} columns={columns} empty="Thư mục này trống." />}
          {current?.nextPageToken && <Button size="sm" variant="outline" disabled={pending}
            onClick={() => setRequest({ folder, page: current.nextPageToken })}>Tải thêm tệp</Button>}
        </div>
      </div>
    </section>
  )
}
