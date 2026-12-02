import type { ReactNode } from "react"

import { SiteHeader } from "@/components/site-header"
import { Card, CardContent } from "@/components/ui/card"

export function DashboardModulePage({
  section,
  title,
  children,
  wide = false,
}: {
  section?: string
  title: string
  children?: ReactNode
  wide?: boolean
}) {
  return (
    <>
      <SiteHeader section={section} />
      <div data-dashboard-section={section} className={wide ? "w-full min-w-0 space-y-6 p-2 md:px-3 md:py-6" : "mx-auto w-full max-w-6xl space-y-6 p-4 md:p-8"}>
        <h1 className="text-2xl font-semibold tracking-tight md:text-3xl">{title}</h1>
        <Card size={wide ? "sm" : "default"} className="min-w-0">
          <CardContent>
            {children || <p className="text-muted-foreground">Chưa có dữ liệu để hiển thị.</p>}
          </CardContent>
        </Card>
      </div>
    </>
  )
}
