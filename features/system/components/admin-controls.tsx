"use client"

import { useState, type ReactNode } from "react"

import { AlertDialog, AlertDialogAction, AlertDialogCancel, AlertDialogContent, AlertDialogDescription, AlertDialogFooter, AlertDialogHeader, AlertDialogTitle, AlertDialogTrigger } from "@/components/ui/alert-dialog"
import { Button } from "@/components/ui/button"
import { Input } from "@/components/ui/input"
import { Label } from "@/components/ui/label"

import { scopes, type AdminCommand, type Target } from "../data/access"

export type Execute = (command: AdminCommand) => Promise<boolean>
export type AdminControls = { uid: string; manageAccounts: boolean; purgeAccounts: boolean; manageRoles: boolean; audit: boolean; grantTargets: Target[] }

export const dateLabel = (value: string) => value ? new Intl.DateTimeFormat("vi-VN", {
  dateStyle: "short", timeStyle: "short", timeZone: "Asia/Ho_Chi_Minh",
}).format(new Date(value)) : "—"

export function targetLabel(target: Target) {
  return [scopes[target.scope], target.project && `Dự án ${target.project}`, target.record && `Bản ghi ${target.record}`].filter(Boolean).join(" / ")
}

export function TextField({ label, name, value, type = "text", required = false }: {
  label: string; name: string; value?: string; type?: string; required?: boolean
}) {
  return <Label className="grid gap-2">{label}<Input name={name} type={type} defaultValue={value} required={required} /></Label>
}

export function ConfirmButton({ label, title, description, disabled, action, destructive = false, confirmLabel = "Xác nhận" }: {
  label: ReactNode; title: string; description: string; disabled?: boolean; action: () => Promise<boolean>; destructive?: boolean; confirmLabel?: string
}) {
  const [open, setOpen] = useState(false)
  return (
    <AlertDialog open={open} onOpenChange={setOpen}>
      <AlertDialogTrigger asChild><Button variant={destructive ? "destructive" : "outline"} size="sm" disabled={disabled}>{label}</Button></AlertDialogTrigger>
      <AlertDialogContent>
        <AlertDialogHeader><AlertDialogTitle>{title}</AlertDialogTitle><AlertDialogDescription>{description}</AlertDialogDescription></AlertDialogHeader>
        <AlertDialogFooter>
          <AlertDialogCancel disabled={disabled}>Hủy</AlertDialogCancel>
          <AlertDialogAction disabled={disabled} variant={destructive ? "destructive" : "default"} onClick={(event) => {
            event.preventDefault()
            void action().then((ok) => { if (ok) setOpen(false) })
          }}>{confirmLabel}</AlertDialogAction>
        </AlertDialogFooter>
      </AlertDialogContent>
    </AlertDialog>
  )
}
