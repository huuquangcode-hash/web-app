import { DatabaseSync } from "node:sqlite"
import { basename } from "node:path"
import { applicationDefault, cert, initializeApp } from "firebase-admin/app"
import { getFirestore } from "firebase-admin/firestore"

import { taskBlobChunkBytes, taskDocumentKey, taskNotificationSortKey, taskWorkspacesCollection } from "../features/task/data/task-documents.ts"

const args = process.argv.slice(2)
const apply = args.includes("--apply")
const [source] = args.filter((arg) => arg !== "--apply")
if (!source || /tasks-demo\.sqlite$/i.test(basename(source))) {
  throw new Error("Chỉ định tệp SQLite chứa dữ liệu thật. Ví dụ: npm run tasks:import-sqlite -- .task-data/tasks.sqlite")
}

const sqlite = new DatabaseSync(source, { readOnly: true })
try {
  const workspaceRows = sqlite.prepare("SELECT * FROM workspaces").all()
  const originalTasks = sqlite.prepare("SELECT * FROM tasks WHERE id NOT LIKE 'TASK-MAU-%'")
  const taskCount = sqlite.prepare("SELECT COUNT(*) AS count FROM tasks WHERE id NOT LIKE 'TASK-MAU-%'").get().count
  const [attachmentCount, notificationCount] = ["task_attachments", "task_notifications"].map((table) =>
    sqlite.prepare(`SELECT COUNT(*) AS count FROM ${table} WHERE task_id NOT LIKE 'TASK-MAU-%'`).get().count
  )
  console.log({ workspaces: workspaceRows.length, tasks: taskCount, attachments: attachmentCount, notifications: notificationCount })
  if (apply) await importData(workspaceRows, originalTasks)
  else console.log("Chế độ kiểm tra. Thêm --apply để ghi dữ liệu vào Firestore.")
} finally {
  sqlite.close()
}

async function importData(workspaceRows, originalTasks) {
  const expectedProjectId = process.env.FIREBASE_EXPECTED_PROJECT_ID?.trim() || "web-app-8d1b9"
  const projectId = process.env.NEXT_PUBLIC_FIREBASE_PROJECT_ID
  if (!projectId || projectId !== expectedProjectId) throw new Error(`Cần NEXT_PUBLIC_FIREBASE_PROJECT_ID=${expectedProjectId}`)
  const rawAccount = process.env.FIREBASE_SERVICE_ACCOUNT_JSON
  const emulator = process.env.FIRESTORE_EMULATOR_HOST
  if (!emulator && !rawAccount && !process.env.GOOGLE_APPLICATION_CREDENTIALS) {
    throw new Error("Thiếu thông tin xác thực Firestore.")
  }
  const account = !emulator && rawAccount ? JSON.parse(rawAccount) : undefined
  if (account && account.project_id !== projectId) throw new Error("Service account không thuộc project đã cấu hình.")
  const credential = emulator ? undefined : account ? cert(account) : applicationDefault()
  const db = getFirestore(initializeApp(credential ? { projectId, credential } : { projectId }))

  const optionRows = sqlite.prepare("SELECT * FROM task_options WHERE owner = ? ORDER BY rowid")
  const attachments = sqlite.prepare("SELECT * FROM task_attachments WHERE owner = ? AND task_id = ?")
  const notifications = sqlite.prepare("SELECT * FROM task_notifications WHERE owner = ? AND task_id = ? ORDER BY created_at")
  const optionsByOwner = new Map()

  for (const row of workspaceRows) {
    const workspace = db.collection(taskWorkspacesCollection).doc(row.owner)
    await createIfMissing(workspace, { warningDays: row.warning_days })
    const remapped = new Map()
    for (const option of optionRows.iterate(row.owner)) {
      const collection = workspace.collection(option.kind === "category" ? "categories" : "members")
      const matches = await collection.where("normalizedName", "==", option.normalized_name).limit(1).get()
      const target = matches.empty ? collection.doc(option.id) : matches.docs[0].ref
      await createIfMissing(target, { id: target.id, name: option.name, normalizedName: option.normalized_name })
      remapped.set(option.id, target.id)
    }
    optionsByOwner.set(row.owner, remapped)
  }

  for (const row of originalTasks.iterate()) {
    const workspace = db.collection(taskWorkspacesCollection).doc(row.owner)
    const task = workspace.collection("tasks").doc(row.id)
    if (!(await task.get()).exists) {
      const files = Array.from(attachments.iterate(row.owner, row.id))
      const batch = db.batch()
      for (const file of files) {
        await stageBlob(db, workspace, file)
        batch.create(workspace.collection("attachments").doc(file.id), {
          taskId: row.id, blobId: file.id, name: file.name, size: file.bytes.byteLength,
        })
      }
      const input = JSON.parse(row.payload)
      const options = optionsByOwner.get(row.owner)
      batch.create(task, {
        ...input,
        categoryId: options?.get(input.categoryId) ?? input.categoryId,
        assigneeId: options?.get(input.assigneeId) ?? input.assigneeId,
        createdBy: row.created_by, createdAt: row.created_at, updatedAt: row.updated_at, completedAt: row.completed_at,
        attachments: files.map((file) => ({ id: file.id, name: file.name, size: file.bytes.byteLength })),
      })
      await batch.commit()
    }
    for (const notice of notifications.iterate(row.owner, row.id)) {
      const ref = workspace.collection("notifications").doc(taskDocumentKey(row.id, notice.event_key))
      await createIfMissing(ref, {
        taskId: row.id, message: notice.message, createdAt: notice.created_at, readAt: notice.read_at,
        sortKey: taskNotificationSortKey(notice.created_at, notice.read_at),
      })
    }
  }
  console.log("Hoàn tất nhập Firestore.")
}

async function createIfMissing(ref, data) {
  try {
    await ref.create(data)
  } catch (error) {
    if (error.code !== 6) throw error
  }
}

async function stageBlob(db, workspace, file) {
  const blob = workspace.collection("blobs").doc(file.id)
  if ((await blob.get()).exists) return
  const batch = db.batch()
  const chunkCount = Math.ceil(file.bytes.byteLength / taskBlobChunkBytes)
  batch.create(blob, { references: 1, chunkCount })
  for (let index = 0; index < chunkCount; index++) {
    const start = index * taskBlobChunkBytes
    batch.create(blob.collection("chunks").doc(String(index)), {
      bytes: Buffer.from(file.bytes.subarray(start, start + taskBlobChunkBytes)),
    })
  }
  await batch.commit()
}
