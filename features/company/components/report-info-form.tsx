"use client"

import { useState, type FormEvent } from "react"

import { Button } from "@/components/ui/button"
import { Input } from "@/components/ui/input"
import { Label } from "@/components/ui/label"
import { Textarea } from "@/components/ui/textarea"

import type { ReportInfo } from "../data/report-schema"

export const emptyReportInfo: ReportInfo = { name: "", location: { province: "", district: "", ward: "" }, note: "" }

/** Thông tin chung của hồ sơ. Địa chỉ (tỉnh/huyện/xã) dùng cho module tra cứu địa danh ở giai đoạn 4. */
export function ReportInfoForm({ initial, submitLabel, busy, onSubmit, onCancel }: {
  initial: ReportInfo
  submitLabel: string
  busy: boolean
  onSubmit: (info: ReportInfo) => void
  onCancel?: () => void
}) {
  const [info, setInfo] = useState(initial)
  const setLocation = (key: keyof ReportInfo["location"], value: string) =>
    setInfo((current) => ({ ...current, location: { ...current.location, [key]: value } }))

  function submit(event: FormEvent) {
    event.preventDefault()
    onSubmit(info)
  }

  return (
    <form onSubmit={submit} className="grid gap-3 sm:grid-cols-3">
      <div className="grid gap-1.5 sm:col-span-3">
        <Label htmlFor="report-name">Tên dự án / hồ sơ thuyết minh</Label>
        <Input id="report-name" required maxLength={200} value={info.name}
          onChange={(event) => setInfo({ ...info, name: event.target.value })} />
      </div>
      <div className="grid gap-1.5">
        <Label htmlFor="report-province">Tỉnh/Thành phố</Label>
        <Input id="report-province" maxLength={100} value={info.location.province}
          onChange={(event) => setLocation("province", event.target.value)} />
      </div>
      <div className="grid gap-1.5">
        <Label htmlFor="report-district">Quận/Huyện</Label>
        <Input id="report-district" maxLength={100} value={info.location.district}
          onChange={(event) => setLocation("district", event.target.value)} />
      </div>
      <div className="grid gap-1.5">
        <Label htmlFor="report-ward">Phường/Xã</Label>
        <Input id="report-ward" maxLength={100} value={info.location.ward}
          onChange={(event) => setLocation("ward", event.target.value)} />
      </div>
      <div className="grid gap-1.5 sm:col-span-3">
        <Label htmlFor="report-note">Ghi chú</Label>
        <Textarea id="report-note" maxLength={1000} rows={2} value={info.note}
          onChange={(event) => setInfo({ ...info, note: event.target.value })} />
      </div>
      <div className="flex gap-2 sm:col-span-3">
        <Button type="submit" disabled={busy || !info.name.trim()}>{submitLabel}</Button>
        {onCancel && <Button type="button" variant="ghost" onClick={onCancel} disabled={busy}>Hủy</Button>}
      </div>
    </form>
  )
}
