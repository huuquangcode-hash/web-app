import type { ReactNode } from "react"

import { SiteHeader } from "@/components/site-header"
import { Card, CardContent } from "@/components/ui/card"

export function DashboardModulePage({
  section,
  title,
  children,
}: {
  section?: string
  title: string
  children?: ReactNode
}) {
  return (
    <>
      <SiteHeader section={section} />
      <div className="mx-auto w-full max-w-6xl space-y-6 p-4 md:p-8">
        <h1 className="text-2xl font-semibold tracking-tight md:text-3xl">{title}</h1>
        <Card>
          <CardContent>
            {children || <p className="text-muted-foreground">Chưa có dữ liệu để hiển thị.</p>}
          </CardContent>
        </Card>
      </div>
    </>
  )
}
