"use client"

import { Trash2Icon } from "lucide-react"
import type { ReactNode } from "react"

import { AlertDialog, AlertDialogAction, AlertDialogCancel, AlertDialogContent, AlertDialogDescription, AlertDialogFooter, AlertDialogHeader, AlertDialogTitle, AlertDialogTrigger } from "@/components/ui/alert-dialog"
import { Badge } from "@/components/ui/badge"
import { Button } from "@/components/ui/button"
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card"
import { Sheet, SheetContent, SheetDescription, SheetHeader, SheetTitle } from "@/components/ui/sheet"
import { cn } from "@/lib/utils"

import { formatDong, paymentAgreement } from "../data/freelance-calculations"
import { sourceTypes, type FreelanceProject, type Payment } from "../data/freelance-schema"

export function StatusBadge({ children, tone = "muted" }: { children: ReactNode; tone?: "muted" | "green" | "amber" | "red" | "blue" }) {
  const colors = {
    muted: "bg-status-neutral text-status-neutral-foreground",
    green: "bg-status-green text-status-green-foreground",
    amber: "bg-status-orange text-status-orange-foreground",
    red: "bg-status-red text-status-red-foreground",
    blue: "bg-status-blue text-status-blue-foreground",
  }
  return <Badge variant="secondary" className={colors[tone]}>{children}</Badge>
}

export function Metric({ label, children, detail, className, personal, personalLabel = "Phần của tôi" }: {
  label: string; children: ReactNode; detail?: string; className?: string; personal?: string; personalLabel?: string
}) {
  return <Card size="sm">
    <CardHeader><CardTitle className="text-sm font-normal text-muted-foreground">{label}</CardTitle></CardHeader>
    <CardContent>
      <p className={cn("text-lg font-semibold tabular-nums", className)}>
        {personal !== undefined && <span className="sr-only">Toàn đội </span>}{children}
      </p>
      {personal !== undefined && <p className="text-sm font-medium text-red-700 tabular-nums dark:text-red-300">
        <span className="sr-only">{personalLabel} </span>{personal}
      </p>}
      {detail && <p className="mt-1 text-xs text-muted-foreground">{detail}</p>}
    </CardContent>
  </Card>
}

export function EditorSheet({ title, description, open, busy, close, children }: {
  title: string; description: string; open: boolean; busy: boolean; close: () => void; children: ReactNode
}) {
  return (
    <Sheet open={open} onOpenChange={(next) => { if (!next && !busy) close() }}>
      <SheetContent className="overflow-y-auto sm:max-w-lg">
        <SheetHeader><SheetTitle>{title}</SheetTitle><SheetDescription>{description}</SheetDescription></SheetHeader>
        {children}
      </SheetContent>
    </Sheet>
  )
}

export function DeleteButton({ name, title, consequence, busy, remove, iconOnly = false }: {
  name: string; title: string; consequence: string; busy: boolean; remove: () => Promise<unknown>; iconOnly?: boolean
}) {
  return (
    <AlertDialog>
      <AlertDialogTrigger asChild>
        <Button size={iconOnly ? "icon-sm" : "sm"} variant="destructive" title={iconOnly ? "Xóa dự án" : undefined} disabled={busy}>
          {iconOnly ? <><Trash2Icon /><span className="sr-only">Xóa dự án</span></> : "Xóa"}
        </Button>
      </AlertDialogTrigger>
      <AlertDialogContent>
        <AlertDialogHeader><AlertDialogTitle>{title}</AlertDialogTitle>
          <AlertDialogDescription><strong>{name}</strong>. {consequence}</AlertDialogDescription>
        </AlertDialogHeader>
        <AlertDialogFooter><AlertDialogCancel>Hủy</AlertDialogCancel>
          <AlertDialogAction variant="destructive" onClick={() => void remove()}>Xác nhận xóa</AlertDialogAction>
        </AlertDialogFooter>
      </AlertDialogContent>
    </AlertDialog>
  )
}

export function NamedItem({ name, detail }: { name: string; detail?: string }) {
  return <div className="min-w-36 max-w-md whitespace-normal">
    <p className="font-medium wrap-anywhere">{name}</p>
    {detail && <p className="text-sm wrap-anywhere whitespace-pre-wrap text-muted-foreground">{detail}</p>}
  </div>
}

export function AgreedPayment({ payment, project }: { payment: Payment; project: FreelanceProject }) {
  const agreement = paymentAgreement(payment, project.amount)
  if (!agreement) return <span className="text-muted-foreground">—</span>
  const payer = payment.payer && sourceTypes[payment.payer]
  const company = payment.payer && project[payment.payer]
  return (
    <div className="min-w-32 whitespace-normal">
      <p className="font-medium tabular-nums">
        {agreement.amount === undefined ? agreement.percentage : formatDong(agreement.amount)}
        {agreement.amount !== undefined && agreement.percentage !== "—" && <span className="ml-1 text-muted-foreground">({agreement.percentage})</span>}
      </p>
      {payer && <p className="text-xs wrap-anywhere text-muted-foreground">{payer}{company && ` · ${company}`}</p>}
    </div>
  )
}
