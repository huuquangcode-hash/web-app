"use client"

import {
  BriefcaseBusinessIcon,
  ChevronRightIcon,
  HouseIcon,
  LayoutDashboardIcon,
  ListTodoIcon,
  PencilRulerIcon,
  SettingsIcon,
} from "lucide-react"
import Link from "next/link"
import { usePathname } from "next/navigation"
import { useState } from "react"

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

const sectionIcons = {
  "tong-quan": LayoutDashboardIcon,
  personal: HouseIcon,
  task: ListTodoIcon,
  company: BriefcaseBusinessIcon,
  freelance: PencilRulerIcon,
  "quan-tri": SettingsIcon,
}

export function NavMain() {
  const pathname = usePathname()
  const { isMobile, setOpen, setOpenMobile, state } = useSidebar()
  const activeSection = pathname === "/dashboard" ? "tong-quan" : pathname.split("/")[2]
  const [selection, setSelection] = useState<{ pathname: string; section: string | null }>()
  const expandedSection = selection?.pathname === pathname ? selection.section : activeSection

  return (
    <nav aria-label="Điều hướng chính">
      <SidebarGroup>
        <SidebarMenu className="gap-1">
          {dashboardNavigation.map((section) => {
            const Icon = sectionIcons[section.id]

            return (
              <Collapsible
                key={section.id}
                asChild
                open={expandedSection === section.id}
                onOpenChange={(open) => {
                  const collapsed = !isMobile && state === "collapsed"
                  if (collapsed) setOpen(true)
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
                      {section.items.map((item) => {
                        const href = dashboardHref(section.id, item.id)
                        const current = pathname === href

                        return (
                          <SidebarMenuSubItem key={item.id}>
                            <SidebarMenuSubButton asChild isActive={current} className="h-auto min-h-7 py-1 [&>span:last-child]:whitespace-normal">
                              <Link
                                href={href}
                                aria-current={current ? "page" : undefined}
                                prefetch={false}
                                onClick={() => {
                                  if (isMobile) setOpenMobile(false)
                                }}
                              >
                                <span>{item.title}</span>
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
