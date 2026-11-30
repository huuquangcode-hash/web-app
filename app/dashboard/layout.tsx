import { connection } from "next/server"
import { Suspense, type CSSProperties, type ReactNode } from "react"

import { AppSidebar } from "@/components/app-sidebar"
import { SidebarInset, SidebarProvider } from "@/components/ui/sidebar"
import { TaskWorkspaceProvider } from "@/features/task/components/task-workspace-provider"

import { requireDashboardUser } from "./session"

export default function DashboardLayout({ children }: { children: ReactNode }) {
  return (
    <Suspense fallback={<p role="status" className="p-6">Đang kiểm tra phiên đăng nhập…</p>}>
      <DashboardShell>{children}</DashboardShell>
    </Suspense>
  )
}

async function DashboardShell({ children }: { children: ReactNode }) {
  await connection()
  const { uid, name, email, avatar } = await requireDashboardUser()

  return (
    <SidebarProvider
      lang="vi"
      style={{ "--sidebar-width": "20rem", "--header-height": "3rem" } as CSSProperties}
    >
      <TaskWorkspaceProvider key={uid}>
        <AppSidebar variant="inset" user={{ name, email, avatar }} />
        <SidebarInset className="@container/main min-w-0">{children}</SidebarInset>
      </TaskWorkspaceProvider>
    </SidebarProvider>
  )
}
