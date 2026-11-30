"use client"

import { useMemo } from "react"

import { Combobox, ComboboxContent, ComboboxEmpty, ComboboxInput, ComboboxItem, ComboboxList } from "@/components/ui/combobox"

import type { NamedItem } from "../data/task-schema"

export function TaskCategoryFilter({ categories, label, value, onChange }: {
  categories: NamedItem[]
  label: string
  value: string
  onChange: (value: string) => void
}) {
  const selected = useMemo(() => categories.find((item) => item.id === value) ?? null, [categories, value])
  return (
    <Combobox
      items={categories}
      value={selected}
      onValueChange={(item) => onChange(item?.id ?? "")}
      itemToStringLabel={(item) => item.name}
      itemToStringValue={(item) => item.id}
    >
      <ComboboxInput aria-label={label} placeholder="Mọi danh mục" className="w-44 max-w-full" showClear />
      <ComboboxContent>
        <ComboboxEmpty>Không tìm thấy danh mục.</ComboboxEmpty>
        <ComboboxList>
          {(item: NamedItem) => <ComboboxItem key={item.id} value={item}>{item.name}</ComboboxItem>}
        </ComboboxList>
      </ComboboxContent>
    </Combobox>
  )
}
