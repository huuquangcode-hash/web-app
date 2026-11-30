"use client"

import { zodResolver } from "@hookform/resolvers/zod"
import { Controller, useForm, useWatch, type FieldValues, type Path } from "react-hook-form"
import type { ZodType } from "zod"

import { Alert } from "@/components/ui/alert"
import { Button } from "@/components/ui/button"
import { DatePicker } from "@/components/ui/date-picker"
import { Field, FieldLabel } from "@/components/ui/field"
import { Input } from "@/components/ui/input"
import { NativeSelect, NativeSelectOption } from "@/components/ui/native-select"
import { Textarea } from "@/components/ui/textarea"

import { disciplines, paymentKinds, paymentStatuses, projectStatuses, sourceTypes, submissionStatuses, workStatuses,
  type Partner, type Payment, type ProjectInput, type Submission, type Work } from "../data/freelance-schema"
import { allocateDong, formatShare } from "../data/freelance-calculations"

type FieldSpec<T extends FieldValues> = { name: Path<T>; label: string } & (
  { kind?: "text" | "textarea" | "date"; optional?: boolean } |
  { kind: "number"; max?: number; step?: number; optional?: boolean } |
  { kind: "select"; options: Record<string, string> }
)

export const projectFields: FieldSpec<ProjectInput>[] = [
  { name: "name", label: "Tên dự án" },
  { name: "discipline", label: "Lĩnh vực thiết kế", kind: "select", options: disciplines },
  { name: "status", label: "Trạng thái", kind: "select", options: projectStatuses },
  { name: "investor", label: "Chủ đầu tư" },
  { name: "contractor", label: "Thầu chính" },
  { name: "amount", label: "Giá trị thỏa thuận đã gồm VAT (₫)", kind: "number" },
  { name: "description", label: "Phạm vi thiết kế", kind: "textarea" },
]

export const partnerFields: FieldSpec<Omit<Partner, "id">>[] = [
  { name: "name", label: "Tên cộng sự" },
  { name: "role", label: "Vai trò hoặc phần việc" },
  { name: "share", label: "Tỷ lệ chia (%)", kind: "number", step: 0.01, max: 100 },
]

export const workFields: FieldSpec<Omit<Work, "id">>[] = [
  { name: "name", label: "Hạng mục công việc" },
  { name: "assignee", label: "Người phụ trách" },
  { name: "due", label: "Hạn hoàn thành", kind: "date", optional: true },
  { name: "status", label: "Trạng thái", kind: "select", options: workStatuses },
  { name: "detail", label: "Nội dung chi tiết", kind: "textarea" },
]

export const paymentFields: FieldSpec<Omit<Payment, "id">>[] = [
  { name: "name", label: "Tên đợt" },
  { name: "kind", label: "Loại đợt", kind: "select", options: paymentKinds },
  { name: "status", label: "Tình trạng", kind: "select", options: paymentStatuses },
  { name: "day", label: "Ngày dự kiến hoặc ngày đã nhận", kind: "date" },
  { name: "payer", label: "Bên thỏa thuận", kind: "select", options: { "": "Chưa chọn", ...sourceTypes } },
  { name: "agreedAmount", label: "Số tiền thỏa thuận đã gồm VAT (₫)", kind: "number", optional: true },
  { name: "agreedPercent", label: "Hoặc tỷ lệ thỏa thuận (%)", kind: "number", max: 100, step: 0.01, optional: true },
  { name: "amount", label: "Tiền thực nhận đã gồm VAT (₫)", kind: "number" },
  { name: "personalAmount", label: "Phần riêng thực nhận đã gồm VAT (₫)", kind: "number" },
  { name: "note", label: "Ghi chú", kind: "textarea" },
]

export const submissionFields: FieldSpec<Omit<Submission, "id">>[] = [
  { name: "name", label: "Tên hồ sơ" },
  { name: "source", label: "Bên yêu cầu", kind: "select", options: sourceTypes },
  { name: "requester", label: "Tên đơn vị hoặc đầu mối" },
  { name: "due", label: "Hạn nộp", kind: "date" },
  { name: "status", label: "Tình trạng", kind: "select", options: submissionStatuses },
  { name: "submitted", label: "Ngày nộp thực tế", kind: "date", optional: true },
  { name: "detail", label: "Yêu cầu hồ sơ", kind: "textarea" },
]

export function FreelanceForm<T extends FieldValues>({ schema, fields, initial, today, sharePoints, save }: {
  schema: ZodType<T, T>
  fields: FieldSpec<T>[]
  initial: T
  today: string
  sharePoints?: number
  save: (value: T) => Promise<string | undefined>
}) {
  const form = useForm<T>({ resolver: zodResolver(schema), values: initial })
  const { control, formState: { isSubmitting, errors }, handleSubmit, setError } = form
  const status = useWatch({ control, name: "status" as Path<T> })
  const visibleFields = sharePoints === undefined || status === "received"
    ? fields : fields.filter(({ name }) => name !== "amount" && name !== "personalAmount")

  async function submit(value: T) {
    const error = await save(value)
    if (error) setError("root", { message: error })
  }

  return (
    <form className="space-y-4 px-4 pb-5" noValidate onSubmit={handleSubmit(submit)}>
      {visibleFields.map((spec) => (
        <Controller key={spec.name} control={control} name={spec.name} render={({ field, fieldState }) => {
          const id = `freelance-${spec.name}`
          const feedback = fieldState.error?.message
          const props = { id, disabled: isSubmitting, "aria-invalid": !!feedback, "aria-describedby": feedback ? `${id}-error` : undefined }
          return (
            <Field data-invalid={!!feedback}>
              <FieldLabel htmlFor={id}>{spec.label}</FieldLabel>
              {spec.kind === "date" ? (
                <DatePicker {...props} ref={field.ref} value={String(field.value ?? "")} onChange={field.onChange} today={today} clearable={spec.optional} />
              ) : spec.kind === "select" ? (
                <NativeSelect {...field} {...props} value={String(field.value ?? "")}>
                  {Object.entries(spec.options).map(([value, label]) => <NativeSelectOption value={value} key={value}>{label}</NativeSelectOption>)}
                </NativeSelect>
              ) : spec.kind === "textarea" ? (
                <Textarea {...field} {...props} value={String(field.value ?? "")} rows={3} />
              ) : spec.kind === "number" ? (
                <Input {...field} {...props} type="number" value={Number.isFinite(field.value) && (!spec.optional || field.value !== 0) ? Number(field.value) : ""}
                  min={0} max={spec.max ?? 1_000_000_000_000} step={spec.step ?? 1}
                  onChange={(event) => field.onChange(spec.optional && !event.target.value ? 0 : event.target.valueAsNumber)} />
              ) : <Input {...field} {...props} value={String(field.value ?? "")} />}
              {feedback && <p id={`${id}-error`} role="alert" className="text-sm text-destructive">{feedback}</p>}
              {spec.name === "personalAmount" && sharePoints !== undefined && (
                <Button variant="outline" size="sm" type="button" className="self-start" disabled={isSubmitting} onClick={() => {
                  const current = Number(form.getValues("amount" as Path<T>))
                  if (Number.isSafeInteger(current) && current >= 0) {
                    field.onChange(allocateDong(current, sharePoints))
                  }
                }}>
                  Điền theo tỷ lệ {formatShare(sharePoints / 100)}
                </Button>
              )}
            </Field>
          )
        }} />
      ))}
      {errors.root?.message && <Alert variant="destructive">{errors.root.message}</Alert>}
      <Button disabled={isSubmitting}>{isSubmitting ? "Đang lưu…" : "Lưu"}</Button>
    </form>
  )
}
