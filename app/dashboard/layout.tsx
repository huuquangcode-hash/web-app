import { Suspense, type CSSProperties, type ReactNode } from "react"

import { AppSidebar } from "@/components/app-sidebar"
import { DashboardViewport } from "@/components/site-header"
import { SidebarInset, SidebarProvider } from "@/components/ui/sidebar"
import { TaskWorkspaceProvider } from "@/features/task/components/task-workspace-provider"
import { BrowserReminders } from "@/features/overview/components/browser-reminders"
import { IdleLogout } from "@/features/system/components/idle-logout"
import { Presence } from "@/features/system/components/presence"
import { dashboardLinks, getSystemSettings } from "@/features/system/services/access-store"
import { dashboardHref } from "@/lib/dashboard-navigation"

import { requireDashboardUser } from "./session"

export default function DashboardLayout({ children }: { children: ReactNode }) {
  return (
    <Suspense fallback={<p role="status" className="p-6">Đang kiểm tra phiên đăng nhập…</p>}>
      <DashboardShell>{children}</DashboardShell>
    </Suspense>
  )
}

async function DashboardShell({ children }: { children: ReactNode }) {
  const { uid, name, email, avatar, access } = await requireDashboardUser()
  const links = dashboardLinks(access)
  // Home is NHIỆM VỤ → Tất cả công việc; roles without it fall back to /dashboard, which picks their first allowed page.
  const homeHref = links.task && links.areas.includes("task/tat-ca") ? dashboardHref("task", "tat-ca") : "/dashboard"
  const settings = await getSystemSettings("system")

  return (
    <SidebarProvider
      lang="vi"
      className="h-dvh min-h-0 overflow-hidden"
      style={{ "--sidebar-width": "20rem", "--header-height": "3rem" } as CSSProperties}
    >
      <TaskWorkspaceProvider key={uid} canReadTasks={links.task}>
        <Presence uid={uid} state={access.state} />
        <IdleLogout />
        <BrowserReminders personal={links.scopes.includes("personal") && links.areas.some((key) => key.startsWith("personal/"))} tasks={links.task} />
        <AppSidebar variant="inset" user={{ name, email, avatar }} links={links} homeHref={homeHref} workspaceName={settings?.name || "Hữu Quang's Home"} />
        <SidebarInset className="@container/main min-h-0 min-w-0 overflow-hidden">
          <DashboardViewport homeHref={homeHref} awaitingAccess={access.state === "pending" || access.state === "revoked"}>
            {children}
          </DashboardViewport>
        </SidebarInset>
      </TaskWorkspaceProvider>
    </SidebarProvider>
  )
}
