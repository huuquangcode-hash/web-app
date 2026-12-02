"use client"

import { zodResolver } from "@hookform/resolvers/zod"
import { useId, type ReactNode } from "react"
import { Controller, useForm, useWatch } from "react-hook-form"

import { Alert } from "@/components/ui/alert"
import { Button } from "@/components/ui/button"
import { DatePicker } from "@/components/ui/date-picker"
import { Input } from "@/components/ui/input"
import { Label } from "@/components/ui/label"
import { NativeSelect, NativeSelectOption } from "@/components/ui/native-select"

import { familyMemberInput, generations, generationLabels, genderLabels, licenseKeys, licenseLabels, newFamilyMember, type FamilyMember, type FamilyMemberInput } from "../data/family"

const contactFields = [
  { key: "name", label: "Họ và tên", type: "text", maxLength: 120 },
  { key: "role", label: "Vai trò trong gia phả", type: "text", maxLength: 80, placeholder: "Ví dụ ông ngoại, con gái, cháu trai" },
  { key: "relationship", label: "Quan hệ với chủ webapp", type: "text", maxLength: 100 },
  { key: "email", label: "Email", type: "email", maxLength: 254 },
  { key: "phone", label: "Số điện thoại", type: "tel", maxLength: 35 },
  { key: "alternatePhone", label: "Số điện thoại khác", type: "tel", maxLength: 35 },
] as const

export function FamilyField({ label, id, children }: { label: string; id: string; children: ReactNode }) {
  return <div className="grid min-w-0 gap-1.5"><Label htmlFor={id}>{label}</Label>{children}</div>
}

export function FamilyMemberForm({ member, members, today, editable, busy, save }: {
  member: FamilyMember | null; members: FamilyMember[]; today: string; editable: boolean; busy: boolean
  save: (input: FamilyMemberInput) => Promise<boolean>
}) {
  const uid = useId()
  const form = useForm<FamilyMemberInput>({
    resolver: zodResolver(familyMemberInput),
    defaultValues: member ?? newFamilyMember(),
  })
  const generation = useWatch({ control: form.control, name: "generation" })
  const parents = useWatch({ control: form.control, name: "parentIds" })
  const candidates = members.filter((item) => item.id !== member?.id && item.generation === generation - 1)
  const spouseCandidates = members.filter((item) => item.id !== member?.id && item.generation === generation &&
    (!item.spouseId || item.spouseId === member?.id))
  const currentYear = Number(today.slice(0, 4))
  const birthYear = Number(form.getValues("birthDate").slice(0, 4)) || currentYear
  const errors = form.formState.errors
  const validationError = Object.keys(errors).length > 0

  return (
    <form noValidate className="space-y-4" onSubmit={form.handleSubmit(async (values) => {
      if (await save(values)) form.reset(values)
    })}>
      <fieldset disabled={busy} className="grid min-w-0 gap-3 sm:grid-cols-2">
        {contactFields.map(({ key, label, ...input }) => <FamilyField key={key} id={`${uid}-${key}`} label={label}>
          <Input id={`${uid}-${key}`} {...input} readOnly={!editable} aria-invalid={!!errors[key]} {...form.register(key)} />
        </FamilyField>)}
        <FamilyField id={`${uid}-birth`} label="Ngày sinh">
          <Controller control={form.control} name="birthDate" render={({ field }) => <DatePicker id={`${uid}-birth`}
            value={field.value} onChange={field.onChange} today={today} disabled={!editable}
            yearRange={{ start: Math.min(currentYear - 125, birthYear), end: currentYear }} />} />
        </FamilyField>
        <FamilyField id={`${uid}-gender`} label="Giới tính">
          <NativeSelect id={`${uid}-gender`} className="w-full" disabled={!editable} {...form.register("gender")}>
            {Object.entries(genderLabels).map(([value, title]) => <NativeSelectOption key={value} value={value}>{title}</NativeSelectOption>)}
          </NativeSelect>
        </FamilyField>
        <FamilyField id={`${uid}-generation`} label="Thế hệ">
          <NativeSelect id={`${uid}-generation`} className="w-full" value={generation} disabled={!editable}
            onChange={(event) => {
              const value = generations.find((item) => item === Number(event.target.value))
              if (value) {
                form.setValue("generation", value)
                form.setValue("parentIds", [])
                form.setValue("spouseId", "")
              }
            }}>
            {generations.map((value) => <NativeSelectOption key={value} value={value}>{generationLabels[value]}</NativeSelectOption>)}
          </NativeSelect>
        </FamilyField>
        <FamilyField id={`${uid}-order`} label="Thứ tự trong thế hệ">
          <Controller control={form.control} name="siblingOrder" render={({ field }) => <Input id={`${uid}-order`}
            type="number" min={1} max={100} step={1} value={field.value ?? ""} readOnly={!editable} placeholder="Tự sắp theo vai"
            aria-describedby={`${uid}-order-help`} aria-invalid={!!errors.siblingOrder}
            onChange={(event) => field.onChange(event.target.value === "" ? null : event.target.valueAsNumber)} />} />
          <p id={`${uid}-order-help`} className="text-xs text-muted-foreground">Nhập 1, 2, 3… cho người đứng trước trong mỗi cặp.</p>
        </FamilyField>
        <FamilyField id={`${uid}-spouse`} label="Vợ / Chồng">
          <Controller control={form.control} name="spouseId" render={({ field }) => <NativeSelect id={`${uid}-spouse`} className="w-full"
            value={field.value ?? ""} onChange={field.onChange} disabled={!editable}>
            <NativeSelectOption value="">Chưa liên kết</NativeSelectOption>
            {spouseCandidates.map(({ id, name }) => <NativeSelectOption key={id} value={id}>{name}</NativeSelectOption>)}
          </NativeSelect>} />
        </FamilyField>
        {generation > 1 && [0, 1].map((slot) => <FamilyField id={`${uid}-parent-${slot}`} key={slot} label={slot === 0 ? "Cha hoặc mẹ" : "Cha hoặc mẹ thứ hai"}>
          <NativeSelect id={`${uid}-parent-${slot}`} className="w-full" value={parents[slot] ?? ""} disabled={!editable || (slot === 1 && !parents[0])}
            onChange={(event) => {
              const next = [...parents]
              next[slot] = event.target.value
              form.setValue("parentIds", next.filter(Boolean))
            }}>
            <NativeSelectOption value="">Chưa liên kết</NativeSelectOption>
            {candidates.filter(({ id }) => id !== parents[1 - slot]).map(({ id, name }) => <NativeSelectOption key={id} value={id}>{name}</NativeSelectOption>)}
          </NativeSelect>
        </FamilyField>)}
        <h3 className="mt-2 font-semibold sm:col-span-2">Giấy tờ cá nhân</h3>
        {licenseKeys.map((key) => <div key={key} className="grid gap-3 rounded-lg border p-3 sm:col-span-2 sm:grid-cols-2">
          <FamilyField id={`${uid}-${key}`} label={licenseLabels[key]}>
            <Input id={`${uid}-${key}`} maxLength={60} readOnly={!editable} {...form.register(`${key}.number`)} />
          </FamilyField>
          <FamilyField id={`${uid}-${key}-date`} label={`Ngày hết hạn ${licenseLabels[key]}`}>
            <Controller control={form.control} name={`${key}.expiresOn`} render={({ field }) => <DatePicker id={`${uid}-${key}-date`}
              value={field.value} onChange={field.onChange} today={today} disabled={!editable} />} />
          </FamilyField>
        </div>)}
      </fieldset>
      {validationError && <Alert role="alert" variant="destructive">{errors.name?.message || (errors.email ? "Địa chỉ email không hợp lệ." : "Kiểm tra lại thông tin hồ sơ.")}</Alert>}
      {editable && <Button type="submit" disabled={busy}>{member ? "Lưu hồ sơ" : "Tạo thành viên"}</Button>}
    </form>
  )
}
