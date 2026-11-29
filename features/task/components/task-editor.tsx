"use client"

import { zodResolver } from "@hookform/resolvers/zod"
import { useId, useState, type ReactNode } from "react"
import { useForm, useWatch } from "react-hook-form"

import { Button } from "@/components/ui/button"
import { Checkbox } from "@/components/ui/checkbox"
import { Field, FieldError, FieldGroup, FieldLabel, FieldLegend, FieldSet } from "@/components/ui/field"
import { Input } from "@/components/ui/input"
import { NativeSelect, NativeSelectOption } from "@/components/ui/native-select"
import { Sheet, SheetContent, SheetDescription, SheetHeader, SheetTitle } from "@/components/ui/sheet"
import { Textarea } from "@/components/ui/textarea"

import { maxAttachmentBytes, maxAttachmentCount } from "../data/task-commands"
import { addDays, daysBetween, formatInstant } from "../data/task-dates"
import { blankTask, priorities, repeats, statuses, taskSchema, type NamedItem, type TaskInput, type TaskView } from "../data/task-schema"

export type ScheduleAnchor = "startDate" | "deadline"
export type TaskEditorSelection = { task?: TaskView; day?: string; reschedule?: ScheduleAnchor }

export function TaskEditor({ selection, categories, members, today, busy, onClose, onSave, onDelete, onCopy }: {
  selection: TaskEditorSelection
  categories: NamedItem[]
  members: NamedItem[]
  today: string
  busy: boolean
  onClose: () => void
  onSave: (input: TaskInput, files: File[], removed: string[]) => Promise<void>
  onDelete: () => Promise<void>
  onCopy: () => Promise<void>
}) {
  const { task, day, reschedule } = selection
  const prefix = useId()
  const [files, setFiles] = useState<File[]>([])
  const [removed, setRemoved] = useState<string[]>([])
  const [confirmDelete, setConfirmDelete] = useState(false)
  const { register, control, setValue, getValues, handleSubmit, formState: { errors } } = useForm<TaskInput>({
    resolver: zodResolver(taskSchema),
    defaultValues: task ? taskSchema.parse(task) : { ...blankTask, startDate: day ?? "" },
  })
  const reminderDays = useWatch({ control, name: "reminderDays" })
  const [fileError, setFileError] = useState("")
  const attachments = task?.attachments.filter((file) => !removed.includes(file.id)) ?? []

  function field(key: keyof TaskInput, label: string, input: ReactNode, wide = false) {
    return (
      <Field className={wide ? "sm:col-span-2" : undefined} data-invalid={!!errors[key]}>
        <FieldLabel htmlFor={`${prefix}-${key}`}>{label}</FieldLabel>
        {input}
        <FieldError>{errors[key]?.message}</FieldError>
      </Field>
    )
  }

  function shiftSchedule(target: string) {
    if (!reschedule || !/^\d{4}-\d{2}-\d{2}$/.test(target)) return
    const current = getValues()
    const anchor = current[reschedule]
    if (!anchor) return
    const offset = daysBetween(anchor, target)
    if (current.startDate) setValue("startDate", addDays(current.startDate, offset), { shouldDirty: true })
    if (current.deadline) setValue("deadline", addDays(current.deadline, offset), { shouldDirty: true })
  }

  async function save(input: TaskInput) {
    if (attachments.length + files.length > maxAttachmentCount) {
      setFileError("Mỗi công việc được đính kèm tối đa 4 tệp.")
      return
    }
    if (!fileError) await onSave(input, files, removed)
  }

  return (
    <Sheet open onOpenChange={(open) => { if (!open && !busy) onClose() }}>
      <SheetContent className="gap-0 overflow-y-auto data-[side=right]:w-full data-[side=right]:sm:max-w-xl" showCloseButton={false}>
        <SheetHeader className="border-b">
          <SheetTitle>{task ? "Chi tiết công việc" : "Tạo công việc"}</SheetTitle>
          <SheetDescription>{task ? task.id : "Nhập thông tin để thêm vào kế hoạch."}</SheetDescription>
        </SheetHeader>
        <form className="space-y-5 p-4" noValidate onSubmit={handleSubmit(save)}>
          <fieldset disabled={busy} className="space-y-5">
            {reschedule && task?.[reschedule] && (
              <Field>
                <FieldLabel htmlFor={`${prefix}-move`}>Chuyển lịch sang ngày</FieldLabel>
                <Input id={`${prefix}-move`} type="date" defaultValue={task[reschedule]} onInput={(event) => shiftSchedule(event.currentTarget.value)} />
                <p className="text-xs text-muted-foreground">
                  {reschedule === "deadline" ? "Mốc chuyển lịch là deadline." : "Mốc chuyển lịch là ngày bắt đầu."}
                </p>
              </Field>
            )}
            <FieldGroup className="grid grid-cols-1 gap-4 sm:grid-cols-2">
              {field("title", "Tên công việc", <Input id={`${prefix}-title`} {...register("title")} aria-invalid={!!errors.title} />, true)}
              {field("description", "Mô tả", <Textarea id={`${prefix}-description`} {...register("description")} />, true)}
              {field("categoryId", "Danh mục", <NativeSelect className="w-full" id={`${prefix}-categoryId`} {...register("categoryId")}>
                <NativeSelectOption value="">Chưa phân loại</NativeSelectOption>
                {categories.map((item) => <NativeSelectOption key={item.id} value={item.id}>{item.name}</NativeSelectOption>)}
              </NativeSelect>)}
              {field("assigneeId", "Người thực hiện", <NativeSelect className="w-full" id={`${prefix}-assigneeId`} {...register("assigneeId")}>
                <NativeSelectOption value="">Bản thân</NativeSelectOption>
                {members.map((item) => <NativeSelectOption key={item.id} value={item.id}>{item.name}</NativeSelectOption>)}
              </NativeSelect>)}
              {field("startDate", "Ngày bắt đầu", <Input type="date" id={`${prefix}-startDate`} {...register("startDate")} />)}
              {field("deadline", "Deadline", <Input type="date" id={`${prefix}-deadline`} {...register("deadline")} aria-invalid={!!errors.deadline} />)}
              {field("priority", "Mức ưu tiên", <NativeSelect className="w-full" id={`${prefix}-priority`} {...register("priority")}>
                {Object.entries(priorities).map(([value, label]) => <NativeSelectOption key={value} value={value}>{label}</NativeSelectOption>)}
              </NativeSelect>)}
              {field("status", "Trạng thái", <NativeSelect className="w-full" id={`${prefix}-status`} {...register("status")}>
                {Object.entries(statuses).map(([value, label]) => <NativeSelectOption key={value} value={value}>{label}</NativeSelectOption>)}
              </NativeSelect>)}
              {field("progress", "Tiến độ (%)", <Input id={`${prefix}-progress`} type="number" min={0} max={100} {...register("progress", { valueAsNumber: true })} />)}
              {field("notes", "Ghi chú", <Textarea id={`${prefix}-notes`} {...register("notes")} />, true)}
            </FieldGroup>

            <FieldSet className="gap-3 rounded-lg border p-3">
              <FieldLegend variant="label">Nhắc việc</FieldLegend>
              <div className="flex flex-wrap gap-4">
                {(["1", "3", "7"] as const).map((days) => (
                  <FieldLabel key={days} htmlFor={`${prefix}-days-${days}`} className="flex items-center gap-2 font-normal">
                    <Checkbox id={`${prefix}-days-${days}`} checked={reminderDays.includes(days)} onCheckedChange={(checked) => {
                      setValue("reminderDays", checked === true ? [...reminderDays, days] : reminderDays.filter((item) => item !== days), { shouldValidate: true })
                    }} />
                    Trước hạn {days} ngày
                  </FieldLabel>
                ))}
              </div>
              <FieldGroup className="grid gap-3 sm:grid-cols-2">
                {field("reminderAt", "Thời điểm tùy chỉnh (giờ Việt Nam)", <Input id={`${prefix}-reminderAt`} type="datetime-local" {...register("reminderAt")} />)}
                {field("repeat", "Lặp lại", <NativeSelect className="w-full" id={`${prefix}-repeat`} {...register("repeat")}>
                  {Object.entries(repeats).map(([value, label]) => <NativeSelectOption key={value} value={value}>{label}</NativeSelectOption>)}
                </NativeSelect>)}
              </FieldGroup>
            </FieldSet>

            <Field>
              <FieldLabel htmlFor={`${prefix}-files`}>Tệp đính kèm</FieldLabel>
              <Input id={`${prefix}-files`} type="file" multiple onChange={(event) => {
                const selected = Array.from(event.target.files ?? [])
                const invalid = selected.length > maxAttachmentCount || selected.some((file) => !file.size || file.size > maxAttachmentBytes)
                setFiles(invalid ? [] : selected)
                setFileError(invalid ? "Chọn tối đa 4 tệp, mỗi tệp từ 1 byte đến 5 MB." : "")
                if (invalid) event.target.value = ""
              }} />
              <FieldError>{fileError}</FieldError>
              {attachments.map((file) => (
                <div key={file.id} className="flex items-center gap-2 text-sm">
                  <a className="flex-1 truncate underline" href={`/api/tasks/attachments/${file.id}`}>{file.name}</a>
                  <Button type="button" variant="ghost" size="sm" onClick={() => {
                    setRemoved((ids) => [...ids, file.id])
                    setFileError("")
                  }}>Bỏ tệp</Button>
                </div>
              ))}
            </Field>

            {task && (
              <dl className="grid gap-2 border-t pt-3 text-xs text-muted-foreground sm:grid-cols-2">
                <div><dt>Người tạo</dt><dd className="break-words text-foreground">{task.createdBy}</dd></div>
                <div><dt>Ngày hoàn thành</dt><dd className="text-foreground">{formatInstant(task.completedAt)}</dd></div>
                <div><dt>Ngày tạo</dt><dd className="text-foreground">{formatInstant(task.createdAt)}</dd></div>
                <div><dt>Cập nhật lần cuối</dt><dd className="text-foreground">{formatInstant(task.updatedAt)}</dd></div>
              </dl>
            )}

            <div className="flex flex-wrap gap-2">
              <Button type="submit">Lưu công việc</Button>
              <Button type="button" variant="outline" onClick={onClose}>Đóng</Button>
              {task && <Button type="button" variant="outline" onClick={() => void onCopy()}>Sao chép</Button>}
              {task && <Button type="button" variant="outline" onClick={() => {
                setValue("status", task.status === "done" ? "todo" : "done")
                setValue("progress", task.status === "done" ? 0 : 100)
                void handleSubmit(save)()
              }}>{task.status === "done" ? "Mở lại" : "Đánh dấu hoàn thành"}</Button>}
              {task && <Button type="button" variant="ghost" className="text-destructive" onClick={() => setConfirmDelete(true)}>Xóa</Button>}
            </div>
            {confirmDelete && (
              <div role="alert" className="flex flex-wrap items-center gap-2 rounded-lg border border-destructive/40 p-3 text-sm">
                <span className="grow">Xóa công việc và các tệp đính kèm?</span>
                <Button type="button" variant="destructive" onClick={() => void onDelete()}>Xác nhận xóa</Button>
                <Button type="button" variant="outline" onClick={() => setConfirmDelete(false)}>Hủy</Button>
              </div>
            )}
          </fieldset>
          {busy && <p role="status" className="text-sm text-muted-foreground">Đang cập nhật…</p>}
          {selection.reschedule && <p className="text-xs text-muted-foreground">Hôm nay: {today}</p>}
        </form>
      </SheetContent>
    </Sheet>
  )
}
