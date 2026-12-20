import "server-only"

import { randomUUID } from "node:crypto"
import { FieldPath, FieldValue, type DocumentReference, type QueryDocumentSnapshot, type Transaction } from "firebase-admin/firestore"

import { getAppFirestore } from "@/lib/firestore-admin"
import { getSystemSettings, logTransaction } from "@/features/system/services/access-store"

import { addDays, daysBetween, deadlineBucket, latestReminder, vietnamDay, vietnamInstant } from "../data/task-dates"
import {
  taskDocumentKey, taskNotificationSortKey, taskWorkspacesCollection,
  type TaskDocument, type TaskNotificationDocument, type TaskOptionDocument, type TaskWorkspaceDocument,
} from "../data/task-documents"
import { defaultCategories, type TaskInput, type TaskWorkspace } from "../data/task-schema"
import { cleanTaskBlobs, copyAttachmentLinks, readAttachment, readAttachmentLinks, removeAttachmentLinks, writeAttachment, type TaskUpload } from "./task-attachments"

type TaskActor = { uid: string; name: string | null; email: string | null }
type OptionKind = "category" | "member"

function workspaceRef(owner: string) {
  return getAppFirestore().collection(taskWorkspacesCollection).doc(owner)
}

function optionsCollection(workspace: DocumentReference, kind: OptionKind) {
  return workspace.collection(kind === "category" ? "categories" : "members")
}

async function ensureWorkspace(workspace: DocumentReference): Promise<TaskWorkspaceDocument> {
  const existing = await workspace.get()
  if (existing.exists) return existing.data() as TaskWorkspaceDocument

  return getAppFirestore().runTransaction(async (tx) => {
    const current = await tx.get(workspace)
    if (current.exists) return current.data() as TaskWorkspaceDocument
    const settings = { warningDays: 3 } satisfies TaskWorkspaceDocument
    tx.create(workspace, settings)
    defaultCategories.forEach((name, index) => {
      const id = `category-${index + 1}`
      tx.create(optionsCollection(workspace, "category").doc(id), { id, name, normalizedName: normalizeName(name) })
    })
    return settings
  })
}

function normalizeName(name: string) {
  return name.normalize("NFKC").toLocaleLowerCase("vi-VN")
}

const autoReminderDays = "3"
const reminderFallbackIntervalMs = 30 * 60_000

type ReminderEvent = { key: string; message: string; triggerAt: string }
type ReminderCandidate = {
  taskRef: DocumentReference
  updatedAt: string
  triggerAt: string
  ref: DocumentReference
  data: TaskNotificationDocument
}

function reminderEvents(task: TaskDocument, today: string, now: Date): ReminderEvent[] {
  const events: ReminderEvent[] = []
  if (task.status === "done") return events
  const timestamp = now.toISOString()
  if (task.deadline && task.deadline < today) {
    events.push({
      key: `overdue:${task.deadline}`,
      message: `Công việc quá hạn: ${task.title}`,
      triggerAt: vietnamInstant(`${addDays(task.deadline, 1)}T00:00`),
    })
  }
  if (task.deadline && task.deadline >= today) {
    // Every open task with a deadline is reminded automatically once it is within 3 days of the deadline,
    // even when it was created inside that window; "3" shares its key with the per-task option to avoid duplicates.
    for (const days of new Set([autoReminderDays, ...task.reminderDays])) {
      const reminderDay = addDays(task.deadline, -Number(days))
      const trigger = vietnamInstant(`${reminderDay}T08:00`)
      const automatic = days === autoReminderDays
      if (trigger <= timestamp && (automatic || trigger >= task.createdAt || reminderDay === today)) {
        const remaining = daysBetween(today, task.deadline)
        const message = automatic && remaining < Number(days)
          ? `${remaining === 0 ? "Đến hạn hôm nay" : `Còn ${remaining} ngày đến hạn`}: ${task.title}`
          : `Nhắc trước hạn ${days} ngày: ${task.title}`
        events.push({ key: `deadline:${task.deadline}:${days}`, message, triggerAt: trigger })
      }
    }
  }
  const custom = latestReminder(task, now)
  if (custom) events.push({ key: `custom:${task.reminderAt}:${task.repeat}:${custom}`, message: `Nhắc việc: ${task.title}`, triggerAt: custom })
  return events
}

function buildReminderCandidates(workspace: DocumentReference, rows: QueryDocumentSnapshot[], now: Date): ReminderCandidate[] {
  const today = vietnamDay(now)
  const timestamp = now.toISOString()
  const notifications = workspace.collection("notifications")
  return rows.flatMap((row) => {
    const task = row.data() as TaskDocument
    return (task.deletedAt ? [] : reminderEvents(task, today, now)).map(({ key, message, triggerAt }) => ({
      taskRef: row.ref,
      updatedAt: task.updatedAt,
      triggerAt,
      ref: notifications.doc(taskDocumentKey(row.id, key)),
      data: { taskId: row.id, message, createdAt: timestamp, readAt: null, sortKey: taskNotificationSortKey(timestamp, null) } satisfies TaskNotificationDocument,
    }))
  })
}

async function materializeCandidates(candidates: ReminderCandidate[]) {
  if (!candidates.length) return 0
  const db = getAppFirestore()
  let created = 0
  for (let start = 0; start < candidates.length; start += 100) {
    const batch = candidates.slice(start, start + 100)
    const present = await db.getAll(...batch.map(({ ref }) => ref), { fieldMask: [] })
    const missing = batch.filter((_, index) => !present[index].exists)
    if (!missing.length) continue

    created += await db.runTransaction(async (tx) => {
      const taskRefs = [...new Map(missing.map(({ taskRef }) => [taskRef.id, taskRef])).values()]
      const [tasks, events] = await Promise.all([
        tx.getAll(...taskRefs, { fieldMask: ["updatedAt"] }),
        tx.getAll(...missing.map(({ ref }) => ref), { fieldMask: [] }),
      ])
      const versions = new Map(tasks.map((task) => [task.id, task.get("updatedAt")]))
      let count = 0
      missing.forEach(({ taskRef, ref, updatedAt, data }, index) => {
        if (events[index].exists || versions.get(taskRef.id) !== updatedAt) return
        tx.create(ref, data)
        count++
      })
      return count
    })
  }
  return created
}

async function materializeReminders(workspace: DocumentReference, rows: QueryDocumentSnapshot[], now: Date) {
  return materializeCandidates(buildReminderCandidates(workspace, rows, now))
}

export async function processTaskReminders(now = new Date()) {
  const workspaces = await getAppFirestore().collection(taskWorkspacesCollection).listDocuments()
  let created = 0
  const reminders = await remindersEnabled()
  for (const workspace of workspaces) {
    const [tasks, expired] = await Promise.all([
      workspace.collection("tasks").where("status", "in", ["todo", "doing", "paused"]).get(),
      workspace.collection("blobs").where("references", "==", 0).limit(100).get(),
    ])
    if (reminders) {
      const added = await materializeReminders(workspace, tasks.docs, now)
      created += added
      if (added > 0) await workspace.set({ lastReminderScanAt: now.toISOString() }, { merge: true })
    }
    if (!expired.empty) await cleanTaskBlobs(expired.docs.map((doc) => ({ ref: doc.ref, chunkCount: doc.get("chunkCount") })))
  }
  return created
}

async function remindersEnabled() {
  const settings = await Promise.all([getSystemSettings("system"), getSystemSettings("personal")])
  return settings.every((value) => value?.notifications !== false)
}

export async function getTaskWorkspace(owner: string, now = new Date(), access: {
  read: string[] | null; restore: string[] | null; purge?: string[] | null; readOnly?: boolean; syncReminders?: boolean
} = { read: null, restore: [] }): Promise<TaskWorkspace> {
  const workspace = workspaceRef(owner)
  const today = vietnamDay(now)
  const settings = access.readOnly
    ? (await workspace.get()).data() as TaskWorkspaceDocument | undefined
    : await ensureWorkspace(workspace)
  const tasks = workspace.collection("tasks")
  const [visible, categories, members] = await Promise.all([
    access.read === null
      ? tasks.orderBy("createdAt", "desc").get().then((rows) => rows.docs)
      : Promise.all(splitBatches(access.read).map((ids) => tasks.where(FieldPath.documentId(), "in", ids).get()))
        .then((rows) => rows.flatMap((row) => row.docs).sort((a, b) => String(b.get("createdAt")).localeCompare(String(a.get("createdAt"))))),
    optionsCollection(workspace, "category").get(),
    optionsCollection(workspace, "member").get(),
  ])
  const visibleIds = new Set(visible.filter((row) => !row.get("deletedAt")).map((row) => row.id))
  if (!access.readOnly && access.syncReminders !== false && visible.length) {
    const candidates = buildReminderCandidates(workspace, visible, now)
    if (candidates.length) {
      const lastScan = settings?.lastReminderScanAt
      const lastScanMs = lastScan ? Date.parse(lastScan) : Number.NaN
      const fullScanDue = !Number.isFinite(lastScanMs) ||
        now.getTime() - lastScanMs >= reminderFallbackIntervalMs ||
        vietnamDay(new Date(lastScanMs)) !== today
      const pending = fullScanDue
        ? candidates
        : candidates.filter(({ triggerAt, updatedAt }) => triggerAt > lastScan! || updatedAt > lastScan!)
      if (pending.length && await remindersEnabled()) {
        await materializeCandidates(pending)
        if (access.read === null) {
          await workspace.set({ lastReminderScanAt: now.toISOString() }, { merge: true })
        }
      }
    }
  }
  const notifications = workspace.collection("notifications")
  const matching = access.read === null ? [notifications] :
    splitBatches([...visibleIds]).map((ids) => notifications.where("taskId", "in", ids))
  const reads = await Promise.all(matching.map((query) => Promise.all([
    query.orderBy("sortKey", "desc").limit(100).get(),
    query.where("readAt", "==", null).count().get(),
  ])))
  const notices = reads.flatMap(([page]) => page.docs)
    .sort((a, b) => String(b.get("sortKey")).localeCompare(String(a.get("sortKey")))).slice(0, 100)
  const namedOptions = (docs: QueryDocumentSnapshot[]) => docs.map((doc) => {
    const { id, name } = doc.data() as TaskOptionDocument
    return { id, name }
  })
  const categoryRefs = new Set(visible.filter((row) => visibleIds.has(row.id)).map((row) => row.get("categoryId")))
  const memberRefs = new Set(visible.filter((row) => visibleIds.has(row.id)).map((row) => row.get("assigneeId")))
  const allowedCategories = access.read === null ? categories.docs : categories.docs.filter((row) => categoryRefs.has(row.id))
  const allowedMembers = access.read === null ? members.docs : members.docs.filter((row) => memberRefs.has(row.id))
  const categoryIds = new Set(allowedCategories.map((category) => category.id))
  return {
    today,
    warningDays: settings?.warningDays ?? 3,
    tasks: visible.flatMap((row) => {
      const task = row.data() as TaskDocument
      if (task.deletedAt) return []
      return [{
        id: row.id, ...task,
        categoryId: categoryIds.has(task.categoryId) ? task.categoryId : "",
        deadlineBucket: deadlineBucket(task, today),
        daysUntilDeadline: task.deadline ? daysBetween(today, task.deadline) : null,
      }]
    }),
    trash: visible.flatMap((row) => {
      const { title, deletedAt } = row.data() as TaskDocument
      if (!deletedAt) return []
      const canRestore = access.restore === null || access.restore.includes(row.id)
      const canPurge = access.purge === null || !!access.purge?.includes(row.id)
      return canRestore || canPurge ? [{ id: row.id, title, deletedAt, canRestore, canPurge }] : []
    }),
    categories: namedOptions(allowedCategories),
    members: namedOptions(allowedMembers),
    notifications: notices.map((doc) => {
      const { taskId, message, createdAt, readAt } = doc.data() as TaskNotificationDocument
      return { id: doc.id, taskId, message, createdAt, readAt }
    }),
    unreadCount: reads.reduce((total, [, count]) => total + count.data().count, 0),
  }
}

function splitBatches(ids: string[]) {
  const batches: string[][] = []
  for (let i = 0; i < ids.length; i += 30) batches.push(ids.slice(i, i + 30))
  return batches
}

export class TaskStoreError extends Error {
  constructor(message: string, readonly status = 400) { super(message) }
}

function nextTaskTimestamp(previous?: string) {
  return new Date(Math.max(Date.now(), previous ? Date.parse(previous) + 1 : 0)).toISOString()
}

async function requireTask(tx: Transaction, ref: DocumentReference, updatedAt?: string) {
  const task = (await tx.get(ref)).data() as TaskDocument | undefined
  if (!task || task.deletedAt) throw new TaskStoreError("Không tìm thấy công việc.", 404)
  if (updatedAt && task.updatedAt !== updatedAt) {
    throw new TaskStoreError("Công việc đã thay đổi. Tải lại dữ liệu trước khi lưu.", 409)
  }
  return task
}

async function checkOption(tx: Transaction, workspace: DocumentReference, kind: OptionKind, id: string) {
  if (id && !(await tx.get(optionsCollection(workspace, kind).doc(id))).exists) {
    throw new TaskStoreError("Danh mục hoặc người thực hiện không hợp lệ.")
  }
}

export async function saveTask(owner: string, actor: TaskActor, input: TaskInput, uploads: TaskUpload[], removed: string[], id?: string, updatedAt?: string) {
  const workspace = workspaceRef(owner)
  await ensureWorkspace(workspace)
  const ref = workspace.collection("tasks").doc(id ?? `TASK-${randomUUID().toUpperCase()}`)
  const expired = await getAppFirestore().runTransaction(async (tx) => {
    const [existing] = await Promise.all([
      id ? requireTask(tx, ref, updatedAt) : undefined,
      checkOption(tx, workspace, "category", input.categoryId),
      checkOption(tx, workspace, "member", input.assigneeId),
    ])
    const files = existing?.attachments ?? []
    const keep = files.filter((file) => !removed.includes(file.id))
    if (keep.length + uploads.length > 4) throw new TaskStoreError("Mỗi công việc được đính kèm tối đa 4 tệp.")
    const links = await readAttachmentLinks(tx, workspace, ref.id, files.filter((file) => removed.includes(file.id)))
    const expired = await removeAttachmentLinks(tx, workspace, links)
    const attachments = [...keep, ...uploads.map((file) => writeAttachment(tx, workspace, ref.id, file))]
    const now = nextTaskTimestamp(existing?.updatedAt)
    const completedAt = input.status === "done" ? existing?.completedAt ?? now : null
    const data = {
      ...input, progress: completedAt ? 100 : input.progress, attachments,
      createdBy: existing?.createdBy ?? actor.email ?? actor.name ?? actor.uid,
      createdAt: existing?.createdAt ?? now, updatedAt: now, completedAt,
    } satisfies TaskDocument
    tx.set(ref, data)
    return expired
  })
  if (expired.length) await cleanTaskBlobs(expired)
  return ref.id
}

export async function setTaskCompleted(owner: string, id: string, updatedAt: string, completed: boolean) {
  const ref = workspaceRef(owner).collection("tasks").doc(id)
  await getAppFirestore().runTransaction(async (tx) => {
    const task = await requireTask(tx, ref, updatedAt)
    if ((task.status === "done") === completed) return
    const now = nextTaskTimestamp(task.updatedAt)
    tx.update(ref, {
      status: completed ? "done" : "todo",
      progress: completed ? 100 : 0,
      completedAt: completed ? now : null,
      updatedAt: now,
    })
  })
}

export async function deleteTask(owner: string, id: string, updatedAt: string, actor: string) {
  const workspace = workspaceRef(owner)
  const ref = workspace.collection("tasks").doc(id)
  const db = getAppFirestore()
  await db.runTransaction(async (tx) => {
    const task = (await tx.get(ref)).data() as TaskDocument | undefined
    if (!task || task.deletedAt) return
    if (task.updatedAt !== updatedAt) throw new TaskStoreError("Công việc đã thay đổi. Tải lại dữ liệu trước khi lưu.", 409)
    const now = nextTaskTimestamp(task.updatedAt)
    tx.update(ref, { deletedAt: now, updatedAt: now })
    logTransaction(tx, actor, "task.delete", id, { scope: "personal", record: id }, "success")
  })
  const notices = workspace.collection("notifications").where("taskId", "==", id)
  for (;;) {
    const page = await notices.limit(200).get()
    if (page.empty) break
    const batch = db.batch()
    page.docs.forEach((doc) => batch.delete(doc.ref))
    await batch.commit()
  }
}

export async function restoreTask(owner: string, id: string, actor: string) {
  const ref = workspaceRef(owner).collection("tasks").doc(id)
  await getAppFirestore().runTransaction(async (tx) => {
    const task = (await tx.get(ref)).data() as TaskDocument | undefined
    if (!task?.deletedAt) throw new TaskStoreError("Không tìm thấy công việc trong thùng rác.", 404)
    tx.update(ref, { deletedAt: null, updatedAt: nextTaskTimestamp(task.updatedAt) })
    logTransaction(tx, actor, "task.restore", id, { scope: "personal", record: id }, "success")
  })
}

export async function purgeTask(owner: string, id: string, deletedAt: string, actor: string) {
  const workspace = workspaceRef(owner)
  const ref = workspace.collection("tasks").doc(id)
  const notices = workspace.collection("notifications").where("taskId", "==", id).limit(200)
  const db = getAppFirestore()
  for (;;) {
    const result = await db.runTransaction(async (tx) => {
      const task = (await tx.get(ref)).data() as TaskDocument | undefined
      if (!task) return { done: true, expired: null } as const
      if (!task.deletedAt || task.deletedAt !== deletedAt) {
        throw new TaskStoreError("Công việc đã thay đổi hoặc đã được khôi phục. Hãy tải lại Thùng rác.", 409)
      }
      const page = await tx.get(notices)
      if (!page.empty) {
        for (const notice of page.docs) tx.delete(notice.ref)
        return { done: false } as const
      }
      const links = await readAttachmentLinks(tx, workspace, id, task.attachments ?? [])
      const expired = await removeAttachmentLinks(tx, workspace, links)
      tx.delete(ref)
      logTransaction(tx, actor, "task.purge", id, { scope: "personal", record: id }, "success")
      return { done: true, expired } as const
    })
    if (result.done) {
      if (result.expired?.length) await cleanTaskBlobs(result.expired)
      return
    }
  }
}

export async function copyTask(owner: string, actor: TaskActor, id: string) {
  const workspace = workspaceRef(owner)
  const tasks = workspace.collection("tasks")
  const ref = tasks.doc(`TASK-${randomUUID().toUpperCase()}`)
  await getAppFirestore().runTransaction(async (tx) => {
    const source = await requireTask(tx, tasks.doc(id))
    const links = await readAttachmentLinks(tx, workspace, id, source.attachments)
    const category = source.categoryId && await tx.get(optionsCollection(workspace, "category").doc(source.categoryId))
    const now = new Date().toISOString()
    tx.create(ref, {
      ...source, title: `${source.title.slice(0, 149)} (Bản sao)`,
      categoryId: category && category.exists ? source.categoryId : "",
      status: "todo", progress: 0, reminderDays: [], reminderAt: "", repeat: "none",
      createdBy: actor.email ?? actor.name ?? actor.uid, createdAt: now, updatedAt: now, completedAt: null,
      attachments: copyAttachmentLinks(tx, workspace, ref.id, links),
    } satisfies TaskDocument)
  })
  return ref.id
}

export async function addTaskOption(owner: string, kind: OptionKind, name: string) {
  const workspace = workspaceRef(owner)
  await ensureWorkspace(workspace)
  const options = optionsCollection(workspace, kind)
  const normalizedName = normalizeName(name)
  const id = randomUUID()
  await getAppFirestore().runTransaction(async (tx) => {
    await tx.get(workspace)
    const duplicates = await tx.get(options.where("normalizedName", "==", normalizedName).limit(1))
    if (!duplicates.empty) throw new TaskStoreError("Tên này đã tồn tại.", 409)
    tx.create(options.doc(id), { id, name, normalizedName })
    tx.update(workspace, { optionsRevision: FieldValue.increment(1) })
  })
}

export async function renameTaskCategory(owner: string, id: string, name: string) {
  const workspace = workspaceRef(owner)
  const options = optionsCollection(workspace, "category")
  const ref = options.doc(id)
  const normalizedName = normalizeName(name)
  await getAppFirestore().runTransaction(async (tx) => {
    await tx.get(workspace)
    const current = await tx.get(ref)
    if (!current.exists) throw new TaskStoreError("Không tìm thấy danh mục.", 404)
    const duplicates = await tx.get(options.where("normalizedName", "==", normalizedName).limit(2))
    if (duplicates.docs.some((entry) => entry.id !== id)) throw new TaskStoreError("Tên này đã tồn tại.", 409)
    tx.update(ref, { name, normalizedName })
    tx.update(workspace, { optionsRevision: FieldValue.increment(1) })
  })
}

export async function deleteTaskCategory(owner: string, id: string) {
  await optionsCollection(workspaceRef(owner), "category").doc(id).delete()
}

export async function setTaskWarningDays(owner: string, warningDays: number, actor: string) {
  const workspace = workspaceRef(owner)
  await ensureWorkspace(workspace)
  await getAppFirestore().runTransaction(async (tx) => {
    const previous = (await tx.get(workspace)).get("warningDays")
    tx.update(workspace, { warningDays })
    logTransaction(tx, actor, "task.settings", owner, { scope: "personal" }, "success", { before: previous ?? null, after: warningDays })
  })
}

export async function markTaskNotifications(owner: string, id?: string) {
  const notices = workspaceRef(owner).collection("notifications")
  const db = getAppFirestore()
  const now = new Date().toISOString()
  if (id) {
    await db.runTransaction(async (tx) => {
      const doc = await tx.get(notices.doc(id))
      const notice = doc.data() as TaskNotificationDocument | undefined
      if (!notice || notice.readAt) return
      tx.update(doc.ref, { readAt: now, sortKey: taskNotificationSortKey(notice.createdAt, now) })
    })
    return
  }

  const query = notices.where("sortKey", ">=", "1:").where("sortKey", "<=", `1:${now}`)
  for (;;) {
    const updated = await db.runTransaction(async (tx) => {
      const page = await tx.get(query.limit(200))
      page.docs.forEach((doc) => tx.update(doc.ref, {
        readAt: now,
        sortKey: taskNotificationSortKey(doc.get("createdAt"), now),
      }))
      return page.size
    })
    if (updated < 200) return
  }
}

export function getTaskAttachment(owner: string, id: string, allowed: (taskId: string) => boolean) {
  return readAttachment(workspaceRef(owner), id, allowed)
}
