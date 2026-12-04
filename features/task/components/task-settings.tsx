"use client"

import { zodResolver } from "@hookform/resolvers/zod"
import { PencilIcon, Trash2Icon } from "lucide-react"
import { useId, useRef, useState } from "react"
import { useForm } from "react-hook-form"

import { AlertDialog, AlertDialogAction, AlertDialogCancel, AlertDialogContent, AlertDialogDescription, AlertDialogFooter, AlertDialogHeader, AlertDialogTitle } from "@/components/ui/alert-dialog"
import { Badge } from "@/components/ui/badge"
import { Button } from "@/components/ui/button"
import { Card, CardContent } from "@/components/ui/card"
import { Field, FieldError, FieldLabel } from "@/components/ui/field"
import { Input } from "@/components/ui/input"

import { optionNameSchema, warningSchema, type TaskCommand } from "../data/task-commands"
import type { NamedItem, TaskWorkspace } from "../data/task-schema"

function OptionList({ title, label, entries, kind, execute, busy, create, update = false, remove = false }: {
  title: string
  label: string
  entries: NamedItem[]
  kind: "category" | "member"
  execute: (command: TaskCommand) => Promise<boolean>
  busy: boolean
  create: boolean
  update?: boolean
  remove?: boolean
}) {
  const id = useId()
  const [editing, setEditing] = useState<NamedItem | null>(null)
  const [deleting, setDeleting] = useState<NamedItem | null>(null)
  const input = useRef<HTMLInputElement>(null)
  const deleteTrigger = useRef<HTMLButtonElement>(null)
  const { register, handleSubmit, reset, formState: { errors, isSubmitting } } = useForm({
    resolver: zodResolver(optionNameSchema), defaultValues: { name: "" },
  })
  const nameInput = register("name")

  function clearEdit() {
    setEditing(null)
    reset({ name: "" })
  }

  return (
    <Card>
      <CardContent className="space-y-3">
        <h2 className="font-semibold">{title}</h2>
        <ul className={kind === "category" ? "divide-y" : "flex flex-wrap gap-2"}>
          {entries.map((entry) => (
            <li key={entry.id} className={kind === "category" ? "flex min-h-9 items-center gap-2 py-1" : undefined}>
              <Badge variant="secondary" className="min-w-0 max-w-full shrink" title={entry.name}>
                <span className="truncate">{entry.name}</span>
              </Badge>
              {kind === "category" && (
                <div className="ml-auto flex shrink-0 gap-1">
                  {update && <Button type="button" variant="ghost" size="icon-sm" disabled={busy} aria-label={`Sửa ${entry.name}`} onClick={() => {
                    setEditing(entry)
                    reset({ name: entry.name })
                    input.current?.focus()
                  }}><PencilIcon /></Button>}
                  {remove && <Button type="button" variant="ghost" size="icon-sm" disabled={busy} className="text-destructive" aria-label={`Xóa ${entry.name}`} onClick={(event) => {
                    deleteTrigger.current = event.currentTarget
                    setDeleting(entry)
                  }}><Trash2Icon /></Button>}
                </div>
              )}
            </li>
          ))}
        </ul>
        {(create || editing) && <form onSubmit={handleSubmit(async ({ name }) => {
          const command: TaskCommand = editing
            ? { action: "rename-category", id: editing.id, name }
            : { action: "option", kind, name }
          if (await execute(command)) clearEdit()
        })}>
          <Field>
            <FieldLabel htmlFor={id}>{editing ? "Sửa tên danh mục" : label}</FieldLabel>
            <div className="flex items-center gap-2">
              <Input id={id} {...nameInput} aria-invalid={!!errors.name} ref={(element) => {
                input.current = element
                nameInput.ref(element)
              }} />
              <Button type="submit" disabled={isSubmitting || busy}>{editing ? "Lưu" : "Thêm"}</Button>
              {editing && <Button type="button" variant="outline" disabled={busy} onClick={clearEdit}>Hủy</Button>}
            </div>
            <FieldError>{errors.name?.message}</FieldError>
          </Field>
        </form>}
        <AlertDialog open={!!deleting} onOpenChange={(open) => { if (!open && !busy) setDeleting(null) }}>
          <AlertDialogContent onCloseAutoFocus={(event) => {
            event.preventDefault()
            if (deleteTrigger.current?.isConnected) deleteTrigger.current.focus()
            else input.current?.focus()
          }}>
            <AlertDialogHeader>
              <AlertDialogTitle>Xóa danh mục {deleting?.name}?</AlertDialogTitle>
              <AlertDialogDescription>Các công việc thuộc danh mục này sẽ hiển thị là Chưa phân loại.</AlertDialogDescription>
            </AlertDialogHeader>
            <AlertDialogFooter>
              <AlertDialogCancel disabled={busy}>Hủy</AlertDialogCancel>
              <AlertDialogAction variant="destructive" disabled={busy} onClick={async (event) => {
                event.preventDefault()
                if (deleting && await execute({ action: "delete-category", id: deleting.id })) {
                  if (editing?.id === deleting.id) clearEdit()
                  setDeleting(null)
                }
              }}>Xác nhận xóa</AlertDialogAction>
            </AlertDialogFooter>
          </AlertDialogContent>
        </AlertDialog>
      </CardContent>
    </Card>
  )
}

export function WarningSettings({ days, execute }: { days: number; execute: (command: TaskCommand) => Promise<boolean> }) {
  const id = useId()
  const { register, handleSubmit, formState: { errors, isSubmitting } } = useForm({
    resolver: zodResolver(warningSchema), defaultValues: { days },
  })
  return (
    <form onSubmit={handleSubmit(async (values) => { await execute({ action: "settings", ...values }) })}>
      <Field className="max-w-sm">
        <FieldLabel htmlFor={id}>Cảnh báo trong bao nhiêu ngày tới</FieldLabel>
        <div className="flex items-center gap-2">
          <Input id={id} type="number" min={1} max={90} {...register("days", { valueAsNumber: true })} aria-invalid={!!errors.days} />
          <Button type="submit" variant="outline" disabled={isSubmitting}>Lưu khoảng cảnh báo</Button>
        </div>
        <FieldError>{errors.days?.message}</FieldError>
      </Field>
    </form>
  )
}

export function TaskSettings({ workspace, execute, busy, permissions }: {
  workspace: TaskWorkspace; execute: (command: TaskCommand) => Promise<boolean>; busy: boolean
  permissions: { create: boolean; update: boolean; delete: boolean; members: boolean; settings: boolean }
}) {
  return (
    <div className="grid gap-4 md:grid-cols-2">
      <OptionList title="Danh mục" label="Tên danh mục mới" entries={workspace.sharedOverview?.categories ?? workspace.categories} kind="category" execute={execute} busy={busy} create={permissions.create} update={permissions.update} remove={permissions.delete} />
      <OptionList title="Người thực hiện" label="Tên thành viên gia đình" entries={[{ id: "self", name: "Bản thân" }, ...workspace.members]} kind="member" execute={execute} busy={busy} create={permissions.members} />
      {permissions.settings && <Card>
        <CardContent><WarningSettings key={workspace.warningDays} days={workspace.warningDays} execute={execute} /></CardContent>
      </Card>}
    </div>
  )
}
