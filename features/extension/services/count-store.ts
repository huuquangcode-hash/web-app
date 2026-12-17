import "server-only"

import { getAppFirestore } from "@/lib/firestore-admin"

import type { ExtensionCounts } from "../data/extension-schema"

// Sidebar item id → collection under extensionWorkspaces/{uid}.
const collections = { "ghi-chu": "notes", "so-do-tu-duy": "mindMaps", "tai-lieu-cua-toi": "personalDocuments", "google-drive": "driveAccounts" }

export async function countExtensionItems(uid: string, allowed: (item: string) => boolean): Promise<ExtensionCounts> {
  const workspace = getAppFirestore().collection("extensionWorkspaces").doc(uid)
  return Object.fromEntries(await Promise.all(Object.entries(collections).filter(([item]) => allowed(item))
    .map(async ([item, name]) => [item, (await workspace.collection(name).count().get()).data().count] as const)))
}
