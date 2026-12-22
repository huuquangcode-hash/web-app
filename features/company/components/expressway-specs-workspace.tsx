"use client"

import { BookOpenCheckIcon, BookOpenTextIcon, GitForkIcon, RouteIcon, Table2Icon } from "lucide-react"

import { Badge } from "@/components/ui/badge"
import { Tabs, TabsContent, TabsList, TabsTrigger } from "@/components/ui/tabs"

import { ExpresswayMainlinePanel, MainlineReferenceTables } from "./expressway-mainline-panel"
import { ExpresswayRampPanel, RampReferenceTables } from "./expressway-ramp-panel"

export function ExpresswaySpecsWorkspace() {
  return (
    <div className="space-y-4">
      <div className="flex flex-wrap items-center justify-between gap-2 rounded-lg border bg-card px-3.5 py-2.5 text-xs shadow-xs">
        <div className="flex flex-wrap items-center gap-2 text-muted-foreground">
          <BookOpenCheckIcon className="size-4 shrink-0 text-primary" />
          <span>Căn cứ thiết kế:</span>
          <Badge variant="secondary" className="bg-status-orange text-status-orange-foreground">
            QCVN 117:2024/BGTVT (Ưu tiên)
          </Badge>
          <Badge variant="outline">TCVN 5729:2012 (Đối chiếu &amp; Đường nhánh)</Badge>
        </div>
        <span className="text-muted-foreground">
          Hiệu lực QCVN từ 01/01/2025 · Số liệu đồng bộ trực tiếp từ hồ sơ tiêu chuẩn
        </span>
      </div>

      <Tabs defaultValue="mainline" className="gap-4">
        <TabsList className="flex h-auto w-full flex-wrap justify-start gap-1 p-1 sm:w-fit">
          <TabsTrigger value="mainline" className="px-3 py-1.5">
            <RouteIcon className="size-4" />
            Tuyến chính cao tốc
          </TabsTrigger>
          <TabsTrigger value="ramp" className="px-3 py-1.5">
            <GitForkIcon className="size-4" />
            Đường nhánh nút giao
          </TabsTrigger>
          <TabsTrigger value="mainline-standards" className="px-3 py-1.5">
            <BookOpenTextIcon className="size-4" />
            Tiêu chuẩn tuyến chính
          </TabsTrigger>
          <TabsTrigger value="ramp-standards" className="px-3 py-1.5">
            <Table2Icon className="size-4" />
            Tiêu chuẩn đường nhánh
          </TabsTrigger>
        </TabsList>

        <TabsContent value="mainline">
          <ExpresswayMainlinePanel />
        </TabsContent>

        <TabsContent value="ramp">
          <ExpresswayRampPanel />
        </TabsContent>

        <TabsContent value="mainline-standards">
          <MainlineReferenceTables />
        </TabsContent>

        <TabsContent value="ramp-standards">
          <RampReferenceTables />
        </TabsContent>
      </Tabs>
    </div>
  )
}
