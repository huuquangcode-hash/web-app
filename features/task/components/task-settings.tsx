"use client"

import { zodResolver } from "@hookform/resolvers/zod"
import { useId } from "react"
import { useForm } from "react-hook-form"

import { Badge } from "@/components/ui/badge"
import { Button } from "@/components/ui/button"
import { Card, CardContent } from "@/components/ui/card"
import { Field, FieldError, FieldLabel } from "@/components/ui/field"
import { Input } from "@/components/ui/input"

import { optionNameSchema, warningSchema, type TaskCommand } from "../data/task-commands"
import type { NamedItem, TaskWorkspace } from "../data/task-schema"

function OptionList({ title, label, entries, kind, execute }: {
  title: string
  label: string
  entries: NamedItem[]
  kind: "category" | "member"
  execute: (command: TaskCommand) => Promise<boolean>
}) {
  const id = useId()
  const { register, handleSubmit, reset, formState: { errors, isSubmitting } } = useForm({
    resolver: zodResolver(optionNameSchema), defaultValues: { name: "" },
  })
  return (
    <Card>
      <CardContent className="space-y-3">
        <h2 className="font-semibold">{title}</h2>
        <ul className="flex flex-wrap gap-2">
          {entries.map((entry) => <li key={entry.id}><Badge variant="secondary">{entry.name}</Badge></li>)}
        </ul>
        <form onSubmit={handleSubmit(async ({ name }) => {
          if (await execute({ action: "option", kind, name })) reset()
        })}>
          <Field>
            <FieldLabel htmlFor={id}>{label}</FieldLabel>
            <div className="flex items-center gap-2">
              <Input id={id} {...register("name")} aria-invalid={!!errors.name} />
              <Button type="submit" disabled={isSubmitting}>Thêm</Button>
            </div>
            <FieldError>{errors.name?.message}</FieldError>
          </Field>
        </form>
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

export function TaskSettings({ workspace, execute }: { workspace: TaskWorkspace; execute: (command: TaskCommand) => Promise<boolean> }) {
  return (
    <div className="grid gap-4 md:grid-cols-2">
      <OptionList title="Danh mục" label="Tên danh mục mới" entries={workspace.categories} kind="category" execute={execute} />
      <OptionList title="Người thực hiện" label="Tên thành viên gia đình" entries={[{ id: "self", name: "Bản thân" }, ...workspace.members]} kind="member" execute={execute} />
      <Card>
        <CardContent><WarningSettings key={workspace.warningDays} days={workspace.warningDays} execute={execute} /></CardContent>
      </Card>
    </div>
  )
}
