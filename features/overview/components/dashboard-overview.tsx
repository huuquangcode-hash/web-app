import {
  ArrowRightIcon,
  BellRingIcon,
  BriefcaseBusinessIcon,
  CalendarDaysIcon,
  HouseIcon,
  ListTodoIcon,
  PencilRulerIcon,
  PuzzleIcon,
  SettingsIcon,
} from "lucide-react"
import Link from "next/link"

import { SiteHeader } from "@/components/site-header"
import { Card, CardContent } from "@/components/ui/card"
import { dashboardHref, dashboardNavigation } from "@/lib/dashboard-navigation"
import type { DashboardLinks } from "@/features/system/services/access-store"

import { getOverviewActivities } from "../services/overview-service"

const activityIcons = {
  "lich-cong-viec": CalendarDaysIcon,
  "cong-viec-cua-toi": ListTodoIcon,
  "thong-bao-nhac-viec": BellRingIcon,
}

const workspaceIcons = {
  personal: HouseIcon,
  task: ListTodoIcon,
  company: BriefcaseBusinessIcon,
  freelance: PencilRulerIcon,
  "tien-ich": PuzzleIcon,
  "quan-tri": SettingsIcon,
}

export function DashboardOverview({ links }: { links: DashboardLinks }) {
  const [overview, ...sections] = dashboardNavigation
  const visibleSections = sections.filter((section) => {
    if (section.id === "task") return links.task
    if (section.id === "quan-tri") return links.system.length > 0
    if (section.id === "tien-ich") return links.scopes.includes("personal")
    return links.scopes.includes(section.id)
  })

  return (
    <>
      <SiteHeader />
      <div className="mx-auto w-full max-w-6xl space-y-9 p-4 md:p-8">
        <div className="space-y-2">
          <h1 className="text-2xl font-semibold tracking-tight md:text-3xl">Dashboard tổng hợp</h1>
          <p className="text-sm text-muted-foreground">
            Theo dõi các công việc và hoạt động cần quan tâm trong một nơi.
          </p>
        </div>

        {links.task && <section aria-labelledby="activity-heading" className="space-y-3">
          <h2 id="activity-heading" className="text-base font-semibold">Việc cần theo dõi</h2>
          <div className="grid gap-3 @min-[42rem]/main:grid-cols-3">
            {getOverviewActivities().map(({ id, title, description }) => {
              const Icon = activityIcons[id]

              return (
                <Link key={id} href={dashboardHref(overview.id, id)} prefetch={false} className="group rounded-xl outline-offset-2">
                  <Card className="h-full transition-colors group-hover:bg-muted/45">
                    <CardContent className="flex h-full flex-col gap-3">
                      <div className="flex items-center justify-between">
                        <span className="rounded-lg bg-muted p-2 text-muted-foreground">
                          <Icon className="size-5" aria-hidden="true" />
                        </span>
                        <ArrowRightIcon className="size-4 text-muted-foreground" aria-hidden="true" />
                      </div>
                      <div>
                        <h3 className="font-semibold">{title}</h3>
                        <p className="mt-1 text-sm text-muted-foreground">{description}</p>
                      </div>
                    </CardContent>
                  </Card>
                </Link>
              )
            })}
          </div>
        </section>}

        <section aria-labelledby="workspace-heading" className="space-y-3">
          <h2 id="workspace-heading" className="text-base font-semibold">Các khu vực quản lý</h2>
          <div className="grid gap-3 sm:grid-cols-2">
            {visibleSections.map((section) => {
              const Icon = workspaceIcons[section.id]
              const item = section.id === "quan-tri" ? section.items.find(({ id }) => links.system.includes(id))! : section.items[0]

              return (
                <Link
                  key={section.id}
                  href={dashboardHref(section.id, item.id)}
                  prefetch={false}
                  className="flex items-center gap-3 rounded-xl border bg-card p-4 text-sm text-card-foreground outline-offset-2 transition-colors hover:bg-muted/45"
                >
                  <Icon className="size-5 shrink-0 text-muted-foreground" aria-hidden="true" />
                  <span className="flex-1 font-medium">{section.title}</span>
                  <ArrowRightIcon className="size-4 shrink-0 text-muted-foreground" aria-hidden="true" />
                </Link>
              )
            })}
          </div>
        </section>
      </div>
    </>
  )
}
