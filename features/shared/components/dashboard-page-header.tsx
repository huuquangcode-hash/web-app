"use client"

import { createContext, useContext, useState, type ReactNode } from "react"
import { createPortal } from "react-dom"

const PageActionsTarget = createContext<HTMLDivElement | null>(null)

export function DashboardPageHeader({ title, actions, children }: { title: string; actions?: ReactNode; children: ReactNode }) {
  const [target, setTarget] = useState<HTMLDivElement | null>(null)
  return (
    <PageActionsTarget.Provider value={target}>
      <div className="flex shrink-0 flex-wrap items-center justify-between gap-x-3 gap-y-2">
        <h1 className="min-w-0 text-2xl font-semibold tracking-tight wrap-anywhere md:text-3xl">{title}</h1>
        <div ref={setTarget} className="ml-auto flex flex-wrap items-center justify-end gap-2 empty:hidden">{actions}</div>
      </div>
      {children}
    </PageActionsTarget.Provider>
  )
}

export function DashboardPageActions({ children }: { children: ReactNode }) {
  const target = useContext(PageActionsTarget)
  return target ? createPortal(children, target) : null
}
