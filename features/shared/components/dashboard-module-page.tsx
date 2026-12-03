import type { ReactNode } from "react"

import { SiteHeader } from "@/components/site-header"
import { Card, CardContent } from "@/components/ui/card"

import { DashboardPageHeader } from "./dashboard-page-header"

export function DashboardModulePage({
  section,
  title,
  children,
  actions,
  unframed = false,
}: {
  section?: string
  title: string
  children?: ReactNode
  actions?: ReactNode
  unframed?: boolean
}) {
  const wide = Boolean(section)
  return (
    <>
      <SiteHeader section={section} />
      <div data-dashboard-wide={wide ? "" : undefined} className={wide ? "w-full min-w-0 space-y-3 p-2 md:px-3 md:py-5" : "mx-auto w-full max-w-6xl space-y-3 p-4 md:p-8"}>
        <DashboardPageHeader title={title} actions={actions}>
          {unframed ? children : <Card size={wide ? "sm" : "default"} className="min-w-0">
            <CardContent className="min-w-0 space-y-3">
              {children || <p className="text-muted-foreground">Chưa có dữ liệu để hiển thị.</p>}
            </CardContent>
          </Card>}
        </DashboardPageHeader>
      </div>
    </>
  )
}
