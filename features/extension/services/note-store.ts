import "server-only"

import { getAppFirestore } from "@/lib/firestore-admin"

import type { Note, NoteCommand } from "../data/extension-schema"
import { ExtensionError } from "./extension-request"

const notes = (uid: string) => getAppFirestore().collection("extensionWorkspaces").doc(uid).collection("notes")

export async function listNotes(uid: string): Promise<Note[]> {
  const result = await notes(uid).orderBy("createdAt", "desc").get()
  return result.docs.map((doc) => ({ ...doc.data(), id: doc.id }) as Note)
}

export async function changeNote(uid: string, command: NoteCommand): Promise<Note | null> {
  const now = new Date().toISOString()
  if (command.action === "save" && !command.id) {
    const ref = notes(uid).doc()
    const note = { id: ref.id, ...command.input, createdAt: now, updatedAt: now, completed: false, completedAt: null }
    await ref.create(note)
    return note
  }

  const ref = notes(uid).doc(command.id!)
  return getAppFirestore().runTransaction(async (transaction) => {
    const doc = await transaction.get(ref)
    if (!doc.exists) throw new ExtensionError("Không tìm thấy ghi chú.", 404)
    if (command.action === "delete") {
      transaction.delete(ref)
      return null
    }
    const old = { ...doc.data(), id: doc.id } as Note
    const changes = command.action === "save" ? command.input : {
      completed: command.completed,
      completedAt: command.completed ? (old.completedAt ?? now) : null,
    }
    transaction.update(ref, { ...changes, updatedAt: now })
    return { ...old, ...changes, updatedAt: now }
  })
}
