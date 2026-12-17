"use client"

import { PanelsTopLeftIcon } from "lucide-react"
import Link from "next/link"
import type { ComponentProps } from "react"
import type { DashboardLinks } from "@/features/system/services/access-store"

import { NavMain } from "@/components/nav-main"
import { NavUser, type NavUserProfile } from "@/components/nav-user"
import {
  Sidebar,
  SidebarContent,
  SidebarFooter,
  SidebarHeader,
  SidebarMenu,
  SidebarMenuButton,
  SidebarMenuItem,
  SidebarRail,
  useSidebar,
} from "@/components/ui/sidebar"

export function AppSidebar({
  user,
  links,
  homeHref,
  workspaceName,
  ...props
}: ComponentProps<typeof Sidebar> & { user: NavUserProfile; links: DashboardLinks; homeHref: string; workspaceName: string }) {
  const { isMobile, setOpenMobile } = useSidebar()

  return (
    <Sidebar collapsible="icon" {...props}>
      <SidebarHeader className="shrink-0 border-b border-sidebar-border">
        <SidebarMenu>
          <SidebarMenuItem>
            <SidebarMenuButton asChild size="lg" tooltip={workspaceName}>
              <Link href={homeHref} prefetch={false} onClick={() => {
                if (isMobile) setOpenMobile(false)
              }}>
                <span className="flex size-8 shrink-0 items-center justify-center rounded-lg bg-sidebar-primary text-sidebar-primary-foreground">
                  <PanelsTopLeftIcon aria-hidden="true" />
                </span>
                <span className="truncate font-semibold">{workspaceName}</span>
              </Link>
            </SidebarMenuButton>
          </SidebarMenuItem>
        </SidebarMenu>
      </SidebarHeader>
      <SidebarContent>
        <NavMain links={links} />
      </SidebarContent>
      <SidebarFooter className="shrink-0 border-t border-sidebar-border">
        <NavUser user={user} showNotifications={links.task} />
      </SidebarFooter>
      <SidebarRail />
    </Sidebar>
  )
}
