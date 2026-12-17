"use client"

import { useEffect, useState } from "react"

import type { ExtensionCounts } from "../data/extension-schema"
import { extensionCountsChanged, extensionFetch } from "../services/extension-client"

/** Sidebar counters for Tiện ích; loaded while the group is open and again after items are added or removed. */
export function useExtensionCounts(enabled: boolean) {
  const [counts, setCounts] = useState<ExtensionCounts>({})
  const [revision, reload] = useState(0)

  useEffect(() => {
    const changed = () => reload((value) => value + 1)
    window.addEventListener(extensionCountsChanged, changed)
    return () => window.removeEventListener(extensionCountsChanged, changed)
  }, [])

  useEffect(() => {
    if (!enabled) return
    const controller = new AbortController()
    void extensionFetch<{ counts: ExtensionCounts }>("counts", { signal: controller.signal })
      .then((result) => { if (!controller.signal.aborted) setCounts(result.counts) })
      // A missing or outdated counter must not block the menu; hide it instead.
      .catch(() => { if (!controller.signal.aborted) setCounts({}) })
    return () => controller.abort()
  }, [enabled, revision])

  return counts
}
