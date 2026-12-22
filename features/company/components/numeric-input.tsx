"use client"

import { useRef, type ChangeEvent, type FocusEvent, type KeyboardEvent, type MouseEvent } from "react"

import { Input } from "@/components/ui/input"
import { cn } from "@/lib/utils"

type NumericInputProps = {
  id?: string
  value: string
  onValueChange: (value: string) => void
  onEnter?: () => void
  placeholder?: string
  className?: string
  allowDecimal?: boolean
  prominent?: boolean
  "aria-label"?: string
}

/**
 * Ô nhập số mượt (không có nút tăng/giảm spinner), tự động bôi đen toàn bộ khi chọn
 * để gõ đè nhanh, kèm thuộc tính hạn chế popup dịch/AI của trình duyệt.
 */
export function NumericInput({
  id,
  value,
  onValueChange,
  onEnter,
  placeholder,
  className,
  allowDecimal = true,
  prominent = false,
  "aria-label": ariaLabel,
}: NumericInputProps) {
  const justFocusedRef = useRef(false)

  function handleChange(event: ChangeEvent<HTMLInputElement>) {
    const raw = event.target.value
    const pattern = allowDecimal ? /^[0-9.,]*$/ : /^[0-9]*$/
    if (pattern.test(raw)) {
      onValueChange(raw)
    }
  }

  function handleFocus(event: FocusEvent<HTMLInputElement>) {
    justFocusedRef.current = true
    const target = event.currentTarget
    // Chọn toàn bộ giá trị ở frame tiếp theo để gõ lại ngay mà không kích hoạt sự kiện mouse-drag selection
    requestAnimationFrame(() => {
      if (document.activeElement === target) {
        target.select()
      }
    })
  }

  function handleMouseUp(event: MouseEvent<HTMLInputElement>) {
    if (justFocusedRef.current) {
      event.preventDefault()
      event.stopPropagation()
      justFocusedRef.current = false
    }
  }

  function handleKeyDown(event: KeyboardEvent<HTMLInputElement>) {
    if (event.key === "Enter") {
      onEnter?.()
    }
  }

  return (
    <Input
      id={id}
      type="text"
      inputMode={allowDecimal ? "decimal" : "numeric"}
      autoComplete="off"
      autoCorrect="off"
      autoCapitalize="off"
      spellCheck={false}
      translate="no"
      data-ms-editor="false"
      data-gramm="false"
      data-gramm_editor="false"
      data-enable-grammarly="false"
      value={value}
      onChange={handleChange}
      onFocus={handleFocus}
      onMouseUp={handleMouseUp}
      onKeyDown={handleKeyDown}
      placeholder={placeholder}
      aria-label={ariaLabel}
      className={cn(
        "notranslate tabular-nums",
        prominent &&
          "h-10 border-primary/50 bg-card text-base font-semibold shadow-xs focus-visible:border-primary focus-visible:ring-primary/30",
        className,
      )}
    />
  )
}
