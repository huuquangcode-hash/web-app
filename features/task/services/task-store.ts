import "server-only"

import { randomUUID } from "node:crypto"
import { mkdirSync } from "node:fs"
import { dirname, resolve } from "node:path"
import { DatabaseSync } from "node:sqlite"

import { addDays, daysBetween, deadlineBucket, latestReminder, vietnamDay, vietnamInstant } from "../data/task-dates"
import { taskDemoExamples } from "../data/task-demo"
import { defaultCategories, type Attachment, type NamedItem, type Task, type TaskInput, type TaskNotification, type TaskWorkspace } from "../data/task-schema"

type TaskRow = Omit<Task, keyof TaskInput | "attachments"> & { payload: string }
type TaskOwner = { uid: string; name: string | null; email: string | null }
type Upload = { name: string; bytes: Uint8Array }

let database: DatabaseSync | undefined
const demo = process.env.TASK_DEMO_DATA === "1"

function getDatabase() {
  if (database) return database

  const path = resolve(/* turbopackIgnore: true */ (
    demo ? ".task-data/tasks-demo.sqlite" : process.env.TASK_DB_PATH || ".task-data/tasks.sqlite"
  ))
  mkdirSync(dirname(path), { recursive: true })
  const db = new DatabaseSync(path)
  db.exec(`
    PRAGMA busy_timeout = 5000;
    PRAGMA journal_mode = WAL;
    PRAGMA foreign_keys = ON;

    CREATE TABLE IF NOT EXISTS workspaces (
      owner TEXT PRIMARY KEY,
      warning_days INTEGER NOT NULL DEFAULT 3
    );
    CREATE TABLE IF NOT EXISTS task_options (
      owner TEXT NOT NULL REFERENCES workspaces(owner) ON DELETE CASCADE,
      kind TEXT NOT NULL,
      id TEXT NOT NULL,
      name TEXT NOT NULL,
      normalized_name TEXT NOT NULL,
      PRIMARY KEY (owner, kind, id),
      UNIQUE (owner, kind, normalized_name)
    );
    CREATE TABLE IF NOT EXISTS tasks (
      owner TEXT NOT NULL REFERENCES workspaces(owner) ON DELETE CASCADE,
      id TEXT NOT NULL,
      payload TEXT NOT NULL,
      created_by TEXT NOT NULL,
      created_at TEXT NOT NULL,
      updated_at TEXT NOT NULL,
      completed_at TEXT,
      PRIMARY KEY (owner, id)
    );
    CREATE TABLE IF NOT EXISTS task_attachments (
      owner TEXT NOT NULL,
      task_id TEXT NOT NULL,
      id TEXT NOT NULL,
      name TEXT NOT NULL,
      bytes BLOB NOT NULL,
      PRIMARY KEY (owner, id),
      FOREIGN KEY (owner, task_id) REFERENCES tasks(owner, id) ON DELETE CASCADE
    );
    CREATE INDEX IF NOT EXISTS task_attachments_by_task ON task_attachments(owner, task_id);
    CREATE TABLE IF NOT EXISTS task_notifications (
      owner TEXT NOT NULL,
      task_id TEXT NOT NULL,
      id TEXT NOT NULL,
      event_key TEXT NOT NULL,
      message TEXT NOT NULL,
      created_at TEXT NOT NULL,
      read_at TEXT,
      PRIMARY KEY (owner, id),
      UNIQUE (owner, task_id, event_key),
      FOREIGN KEY (owner, task_id) REFERENCES tasks(owner, id) ON DELETE CASCADE
    );
    CREATE INDEX IF NOT EXISTS task_notifications_by_time ON task_notifications(owner, created_at DESC);
  `)
  database = db
  return db
}

function transaction<T>(operation: (db: DatabaseSync) => T) {
  const db = getDatabase()
  db.exec("BEGIN IMMEDIATE")
  try {
    const result = operation(db)
    db.exec("COMMIT")
    return result
  } catch (error) {
    db.exec("ROLLBACK")
    throw error
  }
}

function normalizeName(name: string) {
  return name.normalize("NFKC").toLocaleLowerCase("vi-VN")
}

function ensureWorkspace(db: DatabaseSync, owner: string, now = new Date()) {
  const created = db.prepare("INSERT OR IGNORE INTO workspaces (owner) VALUES (?)").run(owner)
  if (!created.changes) return

  const insert = db.prepare("INSERT INTO task_options VALUES (?, 'category', ?, ?, ?)")
  defaultCategories.forEach((name, index) => insert.run(owner, `category-${index + 1}`, name, normalizeName(name)))
  if (demo) {
    const insertTask = db.prepare("INSERT INTO tasks VALUES (?, ?, ?, ?, ?, ?, ?)")
    const timestamp = now.toISOString()
    const today = vietnamDay(now)
    const createdAt = vietnamInstant(`${addDays(today, -4)}T08:00`)
    taskDemoExamples(today).forEach((task, index) => {
      const completedAt = task.status === "done" ? vietnamInstant(`${task.deadline}T16:00`) : null
      insertTask.run(owner, `TASK-MAU-${index + 1}`, JSON.stringify(task), "Dữ liệu mẫu", createdAt, timestamp, completedAt)
    })
  }
}

const taskFields = "id, payload, created_by AS createdBy, created_at AS createdAt, updated_at AS updatedAt, completed_at AS completedAt"

function getTaskRow(db: DatabaseSync, owner: string, id: string) {
  return db.prepare(`SELECT ${taskFields} FROM tasks WHERE owner = ? AND id = ?`).get(owner, id) as TaskRow | undefined
}

function getTaskRows(db: DatabaseSync, owner: string) {
  return db.prepare(`SELECT ${taskFields} FROM tasks WHERE owner = ? ORDER BY created_at DESC`).all(owner) as TaskRow[]
}

function taskInput(row: TaskRow): TaskInput {
  return JSON.parse(row.payload) as TaskInput
}

function materializeReminders(db: DatabaseSync, owner: string, rows: TaskRow[], now: Date) {
  const today = vietnamDay(now)
  const timestamp = now.toISOString()
  const insert = db.prepare(`INSERT OR IGNORE INTO task_notifications
    (owner, task_id, id, event_key, message, created_at) VALUES (?, ?, ?, ?, ?, ?)`)
  let created = 0

  for (const row of rows) {
    const task = taskInput(row)
    if (task.status === "done") continue

    const notify = (key: string, message: string) => {
      created += Number(insert.run(owner, row.id, randomUUID(), key, message, timestamp).changes)
    }

    if (task.deadline && task.deadline < today) {
      notify(`overdue:${task.deadline}`, `Công việc quá hạn: ${task.title}`)
    }
    if (task.deadline && task.deadline >= today) {
      for (const days of new Set(task.reminderDays)) {
        const reminderDay = addDays(task.deadline, -Number(days))
        const trigger = vietnamInstant(`${reminderDay}T08:00`)
        if (trigger <= timestamp && (trigger >= row.createdAt || reminderDay === today)) {
          notify(`deadline:${task.deadline}:${days}`, `Nhắc trước hạn ${days} ngày: ${task.title}`)
        }
      }
    }

    const custom = latestReminder(task, now)
    if (custom) notify(`custom:${task.reminderAt}:${task.repeat}:${custom}`, `Nhắc việc: ${task.title}`)
  }

  return created
}

export function processTaskReminders(now = new Date()) {
  const owners = getDatabase().prepare("SELECT owner FROM workspaces").all() as { owner: string }[]
  return owners.reduce((count, { owner }) => count + transaction((db) =>
    materializeReminders(db, owner, getTaskRows(db, owner), now)
  ), 0)
}

export function getTaskWorkspace(owner: string, now = new Date()): TaskWorkspace {
  return transaction((db) => {
    ensureWorkspace(db, owner, now)
    const rows = getTaskRows(db, owner)
    materializeReminders(db, owner, rows, now)
    const today = vietnamDay(now)
    const options = db.prepare("SELECT id, name, kind FROM task_options WHERE owner = ? ORDER BY rowid").all(owner) as (NamedItem & { kind: string })[]
    const files = db.prepare("SELECT task_id AS taskId, id, name, length(bytes) AS size FROM task_attachments WHERE owner = ?").all(owner) as (Attachment & { taskId: string })[]
    const attachmentsByTask = new Map<string, Attachment[]>()
    for (const { taskId, ...file } of files) {
      const attachments = attachmentsByTask.get(taskId) ?? []
      attachments.push(file)
      attachmentsByTask.set(taskId, attachments)
    }

    const tasks = rows.map(({ payload, ...row }) => {
      const task = JSON.parse(payload) as TaskInput
      return {
        ...row, ...task, attachments: attachmentsByTask.get(row.id) ?? [],
        deadlineBucket: deadlineBucket(task, today),
        daysUntilDeadline: task.deadline ? daysBetween(today, task.deadline) : null,
      }
    })

    const notifications = db.prepare(`SELECT id, task_id AS taskId, message, created_at AS createdAt, read_at AS readAt
      FROM task_notifications WHERE owner = ? ORDER BY read_at IS NOT NULL, created_at DESC LIMIT 100`).all(owner) as TaskNotification[]
    const unread = db.prepare("SELECT COUNT(*) AS total FROM task_notifications WHERE owner = ? AND read_at IS NULL").get(owner) as { total: number }
    const settings = db.prepare("SELECT warning_days AS warningDays FROM workspaces WHERE owner = ?").get(owner) as { warningDays: number }

    return {
      today, demo, tasks, notifications, unreadCount: unread.total, warningDays: settings.warningDays,
      categories: options.filter(({ kind }) => kind === "category").map(({ id, name }) => ({ id, name })),
      members: options.filter(({ kind }) => kind === "member").map(({ id, name }) => ({ id, name })),
    }
  })
}

export class TaskStoreError extends Error {
  constructor(message: string, readonly status = 400) { super(message) }
}

function requireTask(db: DatabaseSync, owner: string, id: string, updatedAt?: string) {
  const row = getTaskRow(db, owner, id)
  if (!row) throw new TaskStoreError("Không tìm thấy công việc.", 404)
  if (updatedAt && row.updatedAt !== updatedAt) {
    throw new TaskStoreError("Công việc đã thay đổi. Tải lại dữ liệu trước khi lưu.", 409)
  }
  return row
}

function checkOption(db: DatabaseSync, owner: string, kind: string, id: string) {
  if (id && !db.prepare("SELECT 1 FROM task_options WHERE owner = ? AND kind = ? AND id = ?").get(owner, kind, id)) {
    throw new TaskStoreError("Danh mục hoặc người thực hiện không hợp lệ.")
  }
}

export function saveTask(owner: TaskOwner, input: TaskInput, uploads: Upload[], removed: string[], id?: string, updatedAt?: string) {
  return transaction((db) => {
    ensureWorkspace(db, owner.uid)
    checkOption(db, owner.uid, "category", input.categoryId)
    checkOption(db, owner.uid, "member", input.assigneeId)
    const existing = id ? requireTask(db, owner.uid, id, updatedAt) : null
    const taskId = existing?.id ?? `TASK-${randomUUID().toUpperCase()}`
    const now = new Date(Math.max(Date.now(), existing ? Date.parse(existing.updatedAt) + 1 : 0)).toISOString()
    const completedAt = input.status === "done" ? existing?.completedAt ?? now : null
    const payload = JSON.stringify({ ...input, progress: completedAt ? 100 : input.progress })

    if (existing) {
      db.prepare("UPDATE tasks SET payload = ?, updated_at = ?, completed_at = ? WHERE owner = ? AND id = ?")
        .run(payload, now, completedAt, owner.uid, taskId)
    } else {
      db.prepare("INSERT INTO tasks VALUES (?, ?, ?, ?, ?, ?, ?)")
        .run(owner.uid, taskId, payload, owner.email ?? owner.name ?? owner.uid, now, now, completedAt)
    }

    const remove = db.prepare("DELETE FROM task_attachments WHERE owner = ? AND task_id = ? AND id = ?")
    removed.forEach((fileId) => remove.run(owner.uid, taskId, fileId))
    const files = db.prepare("SELECT COUNT(*) AS total FROM task_attachments WHERE owner = ? AND task_id = ?").get(owner.uid, taskId) as { total: number }
    if (files.total + uploads.length > 4) throw new TaskStoreError("Mỗi công việc được đính kèm tối đa 4 tệp.")
    const attach = db.prepare("INSERT INTO task_attachments VALUES (?, ?, ?, ?, ?)")
    uploads.forEach((file) => attach.run(owner.uid, taskId, randomUUID(), file.name, file.bytes))
    return taskId
  })
}

export function deleteTask(owner: string, id: string, updatedAt: string) {
  transaction((db) => {
    requireTask(db, owner, id, updatedAt)
    db.prepare("DELETE FROM tasks WHERE owner = ? AND id = ?").run(owner, id)
  })
}

export function copyTask(owner: TaskOwner, id: string) {
  return transaction((db) => {
    const source = taskInput(requireTask(db, owner.uid, id))
    const name = `${source.title.slice(0, 149)} (Bản sao)`
    const taskId = `TASK-${randomUUID().toUpperCase()}`
    const now = new Date().toISOString()
    const payload = JSON.stringify({ ...source, title: name, status: "todo", progress: 0, reminderDays: [], reminderAt: "", repeat: "none" })
    db.prepare("INSERT INTO tasks VALUES (?, ?, ?, ?, ?, ?, NULL)").run(owner.uid, taskId, payload, owner.email ?? owner.name ?? owner.uid, now, now)
    const files = db.prepare("SELECT name, bytes FROM task_attachments WHERE owner = ? AND task_id = ?").all(owner.uid, id) as Upload[]
    const attach = db.prepare("INSERT INTO task_attachments VALUES (?, ?, ?, ?, ?)")
    files.forEach((file) => attach.run(owner.uid, taskId, randomUUID(), file.name, file.bytes))
    return taskId
  })
}

export function addTaskOption(owner: string, kind: "category" | "member", name: string) {
  transaction((db) => {
    ensureWorkspace(db, owner)
    const result = db.prepare("INSERT OR IGNORE INTO task_options VALUES (?, ?, ?, ?, ?)")
      .run(owner, kind, randomUUID(), name, normalizeName(name))
    if (!result.changes) throw new TaskStoreError("Tên này đã tồn tại.", 409)
  })
}

export function setTaskWarningDays(owner: string, days: number) {
  transaction((db) => {
    ensureWorkspace(db, owner)
    db.prepare("UPDATE workspaces SET warning_days = ? WHERE owner = ?").run(days, owner)
  })
}

export function markTaskNotifications(owner: string, id?: string) {
  const now = new Date().toISOString()
  const db = getDatabase()
  if (id) {
    db.prepare("UPDATE task_notifications SET read_at = ? WHERE owner = ? AND id = ? AND read_at IS NULL").run(now, owner, id)
  } else {
    db.prepare("UPDATE task_notifications SET read_at = ? WHERE owner = ? AND read_at IS NULL").run(now, owner)
  }
}

export function getTaskAttachment(owner: string, id: string) {
  return getDatabase().prepare("SELECT name, bytes FROM task_attachments WHERE owner = ? AND id = ?").get(owner, id) as Upload | undefined
}
