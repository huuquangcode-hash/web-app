import Link from "next/link"

import { Separator } from "@/components/ui/separator"
import { SidebarTrigger } from "@/components/ui/sidebar"

export function SiteHeader({ section }: { section?: string }) {
  return (
    <header className="flex h-(--header-height) shrink-0 items-center gap-2 border-b transition-[width,height] ease-linear group-has-data-[collapsible=icon]/sidebar-wrapper:h-(--header-height)">
      <div className="flex w-full items-center gap-1 px-4 lg:gap-2 lg:px-6">
        <SidebarTrigger className="-ml-1" />
        <Separator
          orientation="vertical"
          className="mx-2 data-[orientation=vertical]:h-4"
        />
        {section ? (
          <nav aria-label="Vị trí hiện tại" className="flex min-w-0 items-center gap-2 text-sm">
            <Link href="/dashboard" prefetch={false} className="shrink-0 text-muted-foreground hover:underline">
              Tổng quan
            </Link>
            <span aria-hidden="true" className="text-muted-foreground">/</span>
            <span className="truncate font-medium">{section}</span>
          </nav>
        ) : (
          <span className="text-sm font-medium">Tổng quan</span>
        )}
      </div>
    </header>
  )
}
