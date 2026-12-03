"use client"

import {
  BriefcaseBusinessIcon,
  ChevronRightIcon,
  HouseIcon,
  LayoutDashboardIcon,
  ListTodoIcon,
  PencilRulerIcon,
  PuzzleIcon,
  SettingsIcon,
} from "lucide-react"
import Link from "next/link"
import { usePathname } from "next/navigation"
import { useMemo, useState } from "react"

import { Badge } from "@/components/ui/badge"
import {
  Collapsible,
  CollapsibleContent,
  CollapsibleTrigger,
} from "@/components/ui/collapsible"
import {
  SidebarGroup,
  SidebarMenu,
  SidebarMenuButton,
  SidebarMenuItem,
  SidebarMenuSub,
  SidebarMenuSubButton,
  SidebarMenuSubItem,
  useSidebar,
} from "@/components/ui/sidebar"
import { dashboardHref, dashboardNavigation } from "@/lib/dashboard-navigation"
import { cn } from "@/lib/utils"
import { taskAppearance } from "@/features/task/components/task-badges"
import { useTaskWorkspace } from "@/features/task/components/task-workspace-provider"
import { matchesTaskList } from "@/features/task/data/task-lists"
import type { DashboardLinks } from "@/features/system/services/access-store"

const sectionIcons = {
  "tong-quan": LayoutDashboardIcon,
  personal: HouseIcon,
  task: ListTodoIcon,
  company: BriefcaseBusinessIcon,
  freelance: PencilRulerIcon,
  "tien-ich": PuzzleIcon,
  "quan-tri": SettingsIcon,
}

const taskCountTones = {
  "tat-ca": "doing",
  "sap-toi": "soon",
  "qua-han": "overdue",
  "hoan-thanh": "done",
  "ke-hoach": "week",
} as const

export function NavMain({ links }: { links: DashboardLinks }) {
  const pathname = usePathname()
  const { isMobile, setOpen, setOpenMobile, state } = useSidebar()
  const activeSection = pathname === "/dashboard" ? "tong-quan" : pathname.split("/")[2]
  const [selection, setSelection] = useState<{ pathname: string; section: string | null }>()
  const expandedSection = selection?.pathname === pathname ? selection.section : activeSection
  const { workspace, showSidebarCounts } = useTaskWorkspace()
  const taskCounts = useMemo(() => {
    return new Map(workspace ? Object.entries(taskCountTones).map(([view, color]) => [
      view, {
        count: (view === "ke-hoach" ? workspace.sharedOverview?.upcomingCount : undefined) ??
          workspace.tasks.filter((task) => matchesTaskList(task, view, workspace)).length,
        tone: taskAppearance[color],
      },
    ] as const) : [])
  }, [workspace])

  return (
    <nav aria-label="Điều hướng chính">
      <SidebarGroup>
        <SidebarMenu className="gap-1">
          {dashboardNavigation.map((section) => {
            const items = section.items.filter((item) => {
              if (section.id === "tong-quan") return item.id === "dashboard" || item.id === "lich-cong-viec" || links.task
              if (section.id === "quan-tri") return links.system.includes(item.id)
              if (section.id === "task") return links.task
              if (section.id === "tien-ich") return links.scopes.includes("personal")
              return links.scopes.includes(section.id)
            })
            if (!items.length) return null
            const Icon = sectionIcons[section.id]

            return (
              <Collapsible
                key={section.id}
                asChild
                open={expandedSection === section.id}
                onOpenChange={(open) => {
                  const collapsed = !isMobile && state === "collapsed"
                  if (collapsed) setOpen(true)
                  if (section.id === "task" && (open || collapsed)) showSidebarCounts()
                  setSelection({ pathname, section: open || collapsed ? section.id : null })
                }}
                className="group/collapsible"
              >
                <SidebarMenuItem>
                  <CollapsibleTrigger asChild>
                    <SidebarMenuButton
                      tooltip={section.title}
                      isActive={activeSection === section.id}
                      className="h-auto min-h-9"
                    >
                      <Icon aria-hidden="true" />
                      <span className="flex-1 text-xs leading-tight font-semibold uppercase">
                        {section.title}
                      </span>
                      <ChevronRightIcon aria-hidden="true" className="ml-auto transition-transform duration-200 group-data-[state=open]/collapsible:rotate-90" />
                    </SidebarMenuButton>
                  </CollapsibleTrigger>
                  <CollapsibleContent>
                    <SidebarMenuSub className="mt-1 gap-0.5">
                      {items.map((item) => {
                        const href = dashboardHref(section.id, item.id)
                        const current = pathname === href
                        const indicator = section.id === "task" ? taskCounts.get(item.id) : undefined

                        return (
                          <SidebarMenuSubItem key={item.id}>
                            <SidebarMenuSubButton asChild isActive={current} className="h-auto min-h-7 py-1">
                              <Link
                                href={href}
                                aria-current={current ? "page" : undefined}
                                prefetch={false}
                                onClick={() => {
                                  if (isMobile) setOpenMobile(false)
                                }}
                              >
                                <span className="min-w-0 flex-1 whitespace-normal">{item.title}</span>
                                {indicator && <Badge variant="outline" className={cn("ml-auto min-w-5 border-transparent px-1 tabular-nums", indicator.tone.background, indicator.tone.foreground)}>{indicator.count}</Badge>}
                              </Link>
                            </SidebarMenuSubButton>
                          </SidebarMenuSubItem>
                        )
                      })}
                    </SidebarMenuSub>
                  </CollapsibleContent>
                </SidebarMenuItem>
              </Collapsible>
            )
          })}
        </SidebarMenu>
      </SidebarGroup>
    </nav>
  )
}
