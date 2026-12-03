import type { ReactNode } from "react"

import { SiteHeader } from "@/components/site-header"
import { Card, CardContent } from "@/components/ui/card"
import { cn } from "@/lib/utils"

import { DashboardPageHeader } from "./dashboard-page-header"

export function DashboardModulePage({
  section,
  title,
  children,
  actions,
  unframed = false,
  fillHeight = false,
}: {
  section?: string
  title: string
  children?: ReactNode
  actions?: ReactNode
  unframed?: boolean
  fillHeight?: boolean
}) {
  const wide = Boolean(section)
  return (
    <>
      <SiteHeader section={section} />
      <div data-dashboard-wide={wide ? "" : undefined} className={cn(
        wide ? "w-full min-w-0 p-2 md:px-3 md:py-5" : "mx-auto w-full max-w-6xl p-4 md:p-8",
        fillHeight ? "flex h-[calc(100dvh-var(--header-height))] min-h-56 flex-col gap-3 md:h-[calc(100dvh-var(--header-height)-1rem)]" : "space-y-3",
      )}>
        <DashboardPageHeader title={title} actions={actions}>
          {unframed ? children : <Card size={wide ? "sm" : "default"} className={cn("min-w-0", fillHeight && "min-h-0 flex-1")}>
            <CardContent className={cn("min-w-0", fillHeight ? "flex min-h-0 flex-1 flex-col" : "space-y-3")}>
              {children || <p className="text-muted-foreground">Chưa có dữ liệu để hiển thị.</p>}
            </CardContent>
          </Card>}
        </DashboardPageHeader>
      </div>
    </>
  )
}
