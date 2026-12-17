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
import { dashboardHref, dashboardLocation, dashboardNavigation, type DashboardSectionId } from "@/lib/dashboard-navigation"
import { cn } from "@/lib/utils"
import { taskAppearance } from "@/features/task/components/task-badges"
import { useTaskWorkspace } from "@/features/task/components/task-workspace-provider"
import { useExtensionCounts } from "@/features/extension/components/use-extension-counts"
import { matchesTaskList } from "@/features/task/data/task-lists"
import type { DashboardLinks } from "@/features/system/services/access-store"

const sectionIcons = {
  "tong-quan": { icon: LayoutDashboardIcon, tone: "text-status-blue-foreground" },
  personal: { icon: HouseIcon, tone: "text-status-green-foreground" },
  task: { icon: ListTodoIcon, tone: "text-status-teal-foreground" },
  company: { icon: BriefcaseBusinessIcon, tone: "text-status-orange-foreground" },
  freelance: { icon: PencilRulerIcon, tone: "text-status-purple-foreground" },
  "tien-ich": { icon: PuzzleIcon, tone: "text-status-red-foreground" },
  "quan-tri": { icon: SettingsIcon, tone: "text-status-neutral-foreground" },
} satisfies Record<DashboardSectionId, { icon: typeof HouseIcon; tone: string }>

const activeIndicator = "relative data-[active=true]:before:pointer-events-none data-[active=true]:before:absolute data-[active=true]:before:inset-y-1 data-[active=true]:before:start-0 data-[active=true]:before:w-0.5 data-[active=true]:before:rounded-full data-[active=true]:before:bg-sidebar-primary"

const taskCountTones = {
  "tat-ca": "total",
  cho: "todo",
  "dang-lam": "doing",
  "qua-han": "overdue",
  "hoan-thanh": "done",
} as const

export function NavMain({ links }: { links: DashboardLinks }) {
  const pathname = usePathname()
  const { isMobile, setOpen, setOpenMobile, state } = useSidebar()
  const { section: activeSection, item: activeItem } = dashboardLocation(pathname)
  const [selection, setSelection] = useState<{ pathname: string; section: string | null }>()
  const expandedSection = selection?.pathname === pathname ? selection.section : activeSection?.id
  const { workspace, showSidebarCounts } = useTaskWorkspace()
  const extensionCounts = useExtensionCounts(expandedSection === "tien-ich" && links.scopes.includes("personal"))
  const taskCounts = useMemo(() => {
    return new Map(workspace ? Object.entries(taskCountTones).map(([view, color]) => [
      view, {
        count: workspace.tasks.filter((task) => matchesTaskList(task, view)).length,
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
              if (!links.areas.includes(`${section.id}/${item.id}`)) return false
              if (section.id === "tong-quan") return item.id === "dashboard" || item.id === "lich-cong-viec" || links.task
              if (section.id === "quan-tri") return links.system.includes(item.id)
              if (section.id === "task") return links.task
              if (section.id === "tien-ich") return links.scopes.includes("personal")
              return links.scopes.includes(section.id)
            })
            if (!items.length) return null
            const { icon: Icon, tone } = sectionIcons[section.id]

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
                      isActive={activeSection?.id === section.id}
                      className={cn("h-auto min-h-9", activeIndicator)}
                    >
                      <Icon aria-hidden="true" className={tone} />
                      <span className="flex-1 text-xs leading-tight font-semibold uppercase">
                        {section.title}
                      </span>
                      <ChevronRightIcon aria-hidden="true" className="ml-auto motion-safe:transition-transform motion-safe:duration-200 group-data-[state=open]/collapsible:rotate-90" />
                    </SidebarMenuButton>
                  </CollapsibleTrigger>
                  <CollapsibleContent>
                    <SidebarMenuSub className="mt-1 gap-0.5">
                      {items.map((item) => {
                        const href = dashboardHref(section.id, item.id)
                        const current = activeSection?.id === section.id && activeItem?.id === item.id
                        const indicator = section.id === "task" ? taskCounts.get(item.id)
                          : section.id === "tien-ich" && extensionCounts[item.id] !== undefined
                            ? { count: extensionCounts[item.id], tone: taskAppearance.total } : undefined

                        return (
                          <SidebarMenuSubItem key={item.id}>
                            <SidebarMenuSubButton asChild isActive={current} className={cn("h-auto min-h-7 py-1", activeIndicator)}>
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
