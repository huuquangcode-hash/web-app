"use client"

import { MoonIcon, SunIcon } from "lucide-react"
import Link from "next/link"
import { usePathname } from "next/navigation"
import { useTheme } from "next-themes"
import type { ReactNode } from "react"

import { Breadcrumb, BreadcrumbItem, BreadcrumbLink, BreadcrumbList, BreadcrumbPage, BreadcrumbSeparator } from "@/components/ui/breadcrumb"
import { Button } from "@/components/ui/button"
import { Separator } from "@/components/ui/separator"
import { SidebarTrigger } from "@/components/ui/sidebar"
import { dashboardLocation } from "@/lib/dashboard-navigation"

function SiteHeader({ pathname, homeHref, awaitingAccess }: { pathname: string; homeHref: string; awaitingAccess: boolean }) {
  const { section, item } = dashboardLocation(pathname)
  const { resolvedTheme, setTheme } = useTheme()
  const home = pathname === "/dashboard"
  const overview = section?.id === "tong-quan"
  const title = home && awaitingAccess ? "Tài khoản đang chờ được cấp quyền"
    : pathname === "/dashboard/ho-so" ? "Tài khoản của tôi"
    : item?.title ?? "Trang không tìm thấy"

  return (
    <header className="flex h-(--header-height) shrink-0 items-center border-b bg-card">
      <div className="flex w-full min-w-0 items-center gap-1 px-3 md:gap-2 md:px-5">
        <SidebarTrigger className="-ml-1" />
        <Separator
          orientation="vertical"
          className="mx-1 data-[orientation=vertical]:h-4 md:mx-2"
        />
        <Breadcrumb aria-label="Vị trí hiện tại" className="min-w-0 flex-1">
          <BreadcrumbList className="flex-nowrap">
            <BreadcrumbItem className="shrink-0">
              {home ? <span>Tổng quan</span> : (
                <BreadcrumbLink asChild>
                  <Link href={overview ? "/dashboard" : homeHref} prefetch={false}>{overview ? "Tổng quan" : "Trang chủ"}</Link>
                </BreadcrumbLink>
              )}
            </BreadcrumbItem>
            {section && !overview && (
              <>
                <BreadcrumbSeparator className="shrink-0" />
                <BreadcrumbItem className="min-w-0 max-w-[24vw] sm:max-w-none">
                  <span className="truncate" title={section.title}>{section.title}</span>
                </BreadcrumbItem>
              </>
            )}
            <BreadcrumbSeparator className="shrink-0" />
            <BreadcrumbItem className="min-w-0">
              <BreadcrumbPage className="truncate font-medium" title={title}>{title}</BreadcrumbPage>
            </BreadcrumbItem>
          </BreadcrumbList>
        </Breadcrumb>
        <Button type="button" variant="ghost" size="icon-sm"
          aria-label="Chuyển giao diện sáng hoặc tối" title="Chuyển giao diện sáng hoặc tối"
          onClick={() => setTheme(resolvedTheme === "dark" ? "light" : "dark")}>
          <MoonIcon className="dark:hidden" aria-hidden="true" />
          <SunIcon className="hidden dark:block" aria-hidden="true" />
        </Button>
      </div>
    </header>
  )
}

export function DashboardViewport({ homeHref, awaitingAccess, children }: { homeHref: string; awaitingAccess: boolean; children: ReactNode }) {
  const pathname = usePathname()
  return (
    <>
      <SiteHeader pathname={pathname} homeHref={homeHref} awaitingAccess={awaitingAccess} />
      <div key={pathname} data-dashboard-scroll="" role="region" aria-label="Nội dung trang" tabIndex={0}
        className="min-h-0 min-w-0 flex-1 overflow-y-auto focus-visible:-outline-offset-2 focus-visible:outline-ring [--table-max-height:none]">
        {children}
      </div>
    </>
  )
}
