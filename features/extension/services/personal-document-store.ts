import "server-only"

import { getAppFirestore } from "@/lib/firestore-admin"

import type { PersonalDocument, PersonalDocumentCommand, PersonalDocumentInput, PersonalDocumentSummary } from "../data/personal-document"
import { ExtensionError } from "./extension-request"

const documents = (uid: string) => getAppFirestore().collection("extensionWorkspaces").doc(uid).collection("personalDocuments")

function summarize({ id, title, preview, updatedAt, revision }: PersonalDocument): PersonalDocumentSummary {
  return { id, title, preview, updatedAt, revision }
}

function documentFields({ title, content }: PersonalDocumentInput) {
  const snippet = content.replace(/\s+/gu, " ")
  const preview = snippet.length > 180 ? `${snippet.slice(0, 180).toWellFormed()}…` : snippet
  return { title, content, preview, updatedAt: new Date().toISOString() }
}

export async function listPersonalDocuments(uid: string): Promise<PersonalDocumentSummary[]> {
  const result = await documents(uid).orderBy("updatedAt", "desc").select("title", "preview", "updatedAt", "revision").get()
  return result.docs.map((doc) => ({ ...doc.data(), id: doc.id }) as PersonalDocumentSummary)
}

export async function readPersonalDocument(uid: string, id: string): Promise<PersonalDocument> {
  const doc = await documents(uid).doc(id).get()
  if (!doc.exists) throw new ExtensionError("Không tìm thấy tài liệu.", 404)
  return { ...doc.data(), id: doc.id } as PersonalDocument
}

export async function changePersonalDocument(uid: string, command: PersonalDocumentCommand) {
  const collection = documents(uid)
  if (command.action === "create") {
    const ref = collection.doc()
    const data = { id: ref.id, ...documentFields(command.input), revision: 1 }
    await ref.create(data)
    return { document: summarize(data) }
  }

  const ref = collection.doc(command.id)
  return collection.firestore.runTransaction(async (tx) => {
    const existing = await tx.get(ref)
    if (!existing.exists) throw new ExtensionError("Không tìm thấy tài liệu.", 404)
    if (existing.get("revision") !== command.revision) {
      throw new ExtensionError("Tài liệu đã thay đổi. Hãy tải lại danh sách để mở bản mới nhất.", 409)
    }
    if (command.action === "delete") {
      tx.delete(ref)
      return { deletedId: ref.id }
    }
    const data = { id: ref.id, ...documentFields(command.input), revision: command.revision + 1 }
    tx.set(ref, data)
    return { document: summarize(data) }
  })
}
