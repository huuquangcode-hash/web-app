"use client"

import { zodResolver } from "@hookform/resolvers/zod"
import { useId, useState, type ReactNode } from "react"
import { Controller, useForm, useWatch } from "react-hook-form"

import { AlertDialog, AlertDialogAction, AlertDialogCancel, AlertDialogContent, AlertDialogDescription, AlertDialogFooter, AlertDialogHeader, AlertDialogTitle, AlertDialogTrigger } from "@/components/ui/alert-dialog"
import { Button } from "@/components/ui/button"
import { Checkbox } from "@/components/ui/checkbox"
import { DatePicker } from "@/components/ui/date-picker"
import { Field, FieldError, FieldGroup, FieldLabel, FieldLegend, FieldSet } from "@/components/ui/field"
import { Input } from "@/components/ui/input"
import { NativeSelect, NativeSelectOption } from "@/components/ui/native-select"
import { Sheet, SheetContent, SheetDescription, SheetHeader, SheetTitle } from "@/components/ui/sheet"
import { Textarea } from "@/components/ui/textarea"

import { isValidTaskUpload, maxAttachmentCount, taskUploadLimitMessage } from "../data/task-commands"
import { addDays, daysBetween, formatInstant } from "../data/task-dates"
import { blankTask, priorities, repeats, statuses, taskSchema, type NamedItem, type TaskInput, type TaskView } from "../data/task-schema"

export type ScheduleAnchor = "startDate" | "deadline"
export type TaskEditorSelection = { task?: TaskView; day?: string; reschedule?: ScheduleAnchor }

export function TaskEditor({ selection, categories, members, today, busy, editable, canCopy, canDelete, canDownload, canRemoveFile, onClose, onSave, onDelete, onCopy }: {
  selection: TaskEditorSelection
  categories: NamedItem[]
  members: NamedItem[]
  today: string
  busy: boolean
  editable: boolean
  canCopy: boolean
  canDelete: boolean
  canDownload: boolean
  canRemoveFile: boolean
  onClose: () => void
  onSave: (input: TaskInput, files: File[], removed: string[]) => Promise<void>
  onDelete: () => Promise<void>
  onCopy: () => Promise<void>
}) {
  const { task, day, reschedule } = selection
  const prefix = useId()
  const [files, setFiles] = useState<File[]>([])
  const [removed, setRemoved] = useState<string[]>([])
  const { register, control, setValue, getValues, handleSubmit, formState: { errors } } = useForm<TaskInput>({
    resolver: zodResolver(taskSchema),
    defaultValues: task ? taskSchema.parse(task) : { ...blankTask, startDate: day ?? "" },
  })
  const reminderDays = useWatch({ control, name: "reminderDays" })
  const scheduleDate = useWatch({ control, name: reschedule ?? "startDate" })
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

  function dateField(key: ScheduleAnchor, label: string) {
    return field(key, label, (
      <Controller
        name={key}
        control={control}
        render={({ field: input }) => (
          <DatePicker
            {...input}
            id={`${prefix}-${key}`}
            today={today}
            aria-invalid={!!errors[key]}
          />
        )}
      />
    ))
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
    if (!editable) return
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
          <fieldset disabled={busy || !editable} className="space-y-5">
            {reschedule && scheduleDate && (
              <Field>
                <FieldLabel htmlFor={`${prefix}-move`}>Chuyển lịch sang ngày</FieldLabel>
                <DatePicker id={`${prefix}-move`} value={scheduleDate} today={today} onChange={shiftSchedule} clearable={false} />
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
              {dateField("startDate", "Ngày bắt đầu")}
              {dateField("deadline", "Deadline")}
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
                    <Checkbox id={`${prefix}-days-${days}`} checked={days === "3" || reminderDays.includes(days)} disabled={days === "3"} onCheckedChange={(checked) => {
                      setValue("reminderDays", checked === true ? [...reminderDays, days] : reminderDays.filter((item) => item !== days), { shouldValidate: true })
                    }} />
                    Trước hạn {days} ngày{days === "3" && " (tự động)"}
                  </FieldLabel>
                ))}
              </div>
              <p className="text-xs text-muted-foreground">Mọi công việc có deadline đều được tự động nhắc khi còn 3 ngày đến hạn.</p>
              <FieldGroup className="grid gap-3 sm:grid-cols-2">
                {field("reminderAt", "Thời điểm tùy chỉnh (giờ Việt Nam)", (
                  <Controller
                    name="reminderAt"
                    control={control}
                    render={({ field: input }) => {
                      const [date, time] = input.value.split("T")
                      return (
                        <div className="flex flex-wrap items-center gap-2">
                          <DatePicker
                            id={`${prefix}-reminderAt`}
                            ref={input.ref}
                            value={date}
                            today={today}
                            onBlur={input.onBlur}
                            onChange={(value) => input.onChange(value ? `${value}T${time || "08:00"}` : "")}
                            aria-invalid={!!errors.reminderAt}
                            className="flex-1"
                          />
                          <Input
                            type="time"
                            aria-label="Giờ nhắc việc"
                            aria-invalid={!!errors.reminderAt}
                            className="w-auto"
                            value={time ?? ""}
                            disabled={!date}
                            onBlur={input.onBlur}
                            onInput={(event) => input.onChange(`${date}T${event.currentTarget.value}`)}
                          />
                        </div>
                      )
                    }}
                  />
                ))}
                {field("repeat", "Lặp lại", <NativeSelect className="w-full" id={`${prefix}-repeat`} {...register("repeat")}>
                  {Object.entries(repeats).map(([value, label]) => <NativeSelectOption key={value} value={value}>{label}</NativeSelectOption>)}
                </NativeSelect>)}
              </FieldGroup>
            </FieldSet>

            <Field>
              <FieldLabel htmlFor={`${prefix}-files`}>Tệp đính kèm</FieldLabel>
              <Input id={`${prefix}-files`} type="file" multiple onChange={(event) => {
                const selected = Array.from(event.target.files ?? [])
                const invalid = !isValidTaskUpload(selected)
                setFiles(invalid ? [] : selected)
                setFileError(invalid ? taskUploadLimitMessage : "")
                if (invalid) event.target.value = ""
              }} />
              <FieldError>{fileError}</FieldError>
              {attachments.map((file) => (
                <div key={file.id} className="flex items-center gap-2 text-sm">
                  {canDownload ? <a className="flex-1 truncate underline" href={`/api/tasks/attachments/${file.id}`}>{file.name}</a> : <span className="flex-1 truncate">{file.name}</span>}
                  {editable && canRemoveFile && <Button type="button" variant="ghost" size="sm" onClick={() => {
                    setRemoved((ids) => [...ids, file.id])
                    setFileError("")
                  }}>Bỏ tệp</Button>}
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

          </fieldset>
          <fieldset disabled={busy} className="flex flex-wrap gap-2">
              {editable && <Button type="submit">Lưu công việc</Button>}
              <Button type="button" variant="outline" onClick={onClose}>Đóng</Button>
              {task && canCopy && <Button type="button" variant="outline" onClick={() => void onCopy()}>Sao chép</Button>}
              {task && editable && <Button type="button" variant="outline" onClick={() => {
                setValue("status", task.status === "done" ? "todo" : "done")
                setValue("progress", task.status === "done" ? 0 : 100)
                void handleSubmit(save)()
              }}>{task.status === "done" ? "Mở lại" : "Đánh dấu hoàn thành"}</Button>}
              {task && canDelete && (
                <AlertDialog>
                  <AlertDialogTrigger asChild>
                    <Button type="button" variant="destructive">Xóa</Button>
                  </AlertDialogTrigger>
                  <AlertDialogContent>
                    <AlertDialogHeader>
                      <AlertDialogTitle>Xóa công việc?</AlertDialogTitle>
                      <AlertDialogDescription>Công việc và các tệp đính kèm sẽ được chuyển vào thùng rác.</AlertDialogDescription>
                    </AlertDialogHeader>
                    <AlertDialogFooter>
                      <AlertDialogCancel>Hủy</AlertDialogCancel>
                      <AlertDialogAction variant="destructive" onClick={() => void onDelete()}>Xác nhận xóa</AlertDialogAction>
                    </AlertDialogFooter>
                  </AlertDialogContent>
                </AlertDialog>
              )}
          </fieldset>
          {busy && <p role="status" className="text-sm text-muted-foreground">Đang cập nhật…</p>}
        </form>
      </SheetContent>
    </Sheet>
  )
}
