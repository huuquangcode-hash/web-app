import "server-only"

import { randomUUID } from "node:crypto"

import { can, canSeeFreelanceOwnShare, isSystemAdmin, type Access } from "@/features/system/data/access"
import { logTransaction } from "@/features/system/services/access-store"
import { getAppFirestore } from "@/lib/firestore-admin"
import type { FirebaseProfile } from "@/lib/firebase-session"

import { canWriteFreelance, freelanceProjectTarget, freelanceScope, readableFreelanceProjects } from "../data/freelance-access"
import { partnerSharePoints, vietnamDay } from "../data/freelance-calculations"
import { maxEntryCount, type FreelanceCommand, type FreelanceProject, type FreelanceWorkspace, type ProjectView } from "../data/freelance-schema"

export class FreelanceError extends Error {
  constructor(message: string, readonly status: number) {
    super(message)
  }
}

function projectCollection() {
  return getAppFirestore().collection("freelanceProjects")
}

function withPermissions(project: FreelanceProject, access: Access): ProjectView {
  const target = freelanceProjectTarget(project.id)
  return {
    ...project,
    canCreateEntry: canWriteFreelance(access, "create", target),
    canUpdate: canWriteFreelance(access, "update", target),
    canDelete: canWriteFreelance(access, "delete", target),
  }
}

export async function getFreelanceWorkspace(access: Access): Promise<FreelanceWorkspace> {
  const collection = projectCollection()
  const readable = readableFreelanceProjects(access)
  if (readable?.length === 0) throw new FreelanceError("Bạn chưa được cấp quyền xem FREELANCE.", 403)
  const docs = readable
    ? await collection.firestore.getAll(...readable.map((id) => collection.doc(id)))
    : (await collection.get()).docs
  const projects = docs.flatMap((doc) => doc.exists
    ? [withPermissions({ ...doc.data(), id: doc.id } as FreelanceProject, access)] : [])
  projects.sort((a, b) => b.createdAt.localeCompare(a.createdAt) || a.id.localeCompare(b.id))
  return {
    projects, uid: access.uid, canCreate: canWriteFreelance(access, "create", freelanceScope) && readable === null,
    showOwnerShare: isSystemAdmin(access) || canSeeFreelanceOwnShare(access), today: vietnamDay(),
  }
}

function upsert<T extends { id: string }>(items: T[], input: Omit<T, "id">, id?: string) {
  if (!id) {
    if (items.length >= maxEntryCount) throw new FreelanceError(`Mỗi dự án lưu tối đa ${maxEntryCount} mục cho danh sách này.`, 409)
    return [...items, { ...input, id: randomUUID() } as T]
  }
  if (!items.some((item) => item.id === id)) throw new FreelanceError("Không tìm thấy mục cần sửa.", 404)
  return items.map((item) => item.id === id ? { ...item, ...input } : item)
}

function projectChanges(project: FreelanceProject, command: Exclude<FreelanceCommand, { action: "create-project" | "delete-project" }>) {
  const today = vietnamDay()
  switch (command.action) {
    case "save-project":
      if (command.input.amount === 0 && project.payments.some(({ agreedPercent }) => agreedPercent)) {
        throw new FreelanceError("Giá trị thỏa thuận dự án phải lớn hơn 0 khi đã có đợt thỏa thuận theo tỷ lệ.", 400)
      }
      return command.input
    case "save-partner": {
      const partners = upsert(project.partners, command.input, command.entryId)
      if (partnerSharePoints(partners) > 10_000) throw new FreelanceError("Tổng tỷ lệ chia của các cộng sự không được vượt 100%.", 400)
      return { partners }
    }
    case "save-work":
      return { work: upsert(project.work, command.input, command.entryId) }
    case "save-payment": {
      if (command.input.status === "received" && command.input.day > today) throw new FreelanceError("Ngày đã nhận tiền không được ở tương lai.", 400)
      if (command.input.agreedPercent && project.amount <= 0) throw new FreelanceError("Hãy nhập giá trị thỏa thuận đã gồm VAT của dự án trước khi nhập tỷ lệ đợt.", 400)
      const previous = project.payments.find(({ id }) => id === command.entryId)
      const { agreedAmount, agreedPercent, ...input } = command.input
      const legacyPlannedAmount = previous?.status === "planned" && !previous.agreedAmount && !previous.agreedPercent && input.status === "received"
        ? previous.amount : 0
      const hasNewAgreement = agreedAmount !== undefined || agreedPercent !== undefined
      const payment = {
        ...input,
        agreedAmount: hasNewAgreement ? agreedAmount || (agreedPercent ? 0 : legacyPlannedAmount) : previous?.agreedAmount || legacyPlannedAmount,
        agreedPercent: hasNewAgreement ? agreedPercent || 0 : previous?.agreedPercent || 0,
      }
      return { payments: upsert(project.payments, payment, command.entryId) }
    }
    case "save-submission":
      if (command.input.submitted > today) throw new FreelanceError("Ngày nộp thực tế không được ở tương lai.", 400)
      return { submissions: upsert(project.submissions, command.input, command.entryId) }
    case "delete-entry": {
      const entries = project[command.kind]
      if (!entries.some(({ id }) => id === command.entryId)) throw new FreelanceError("Không tìm thấy mục cần xóa.", 404)
      return { [command.kind]: entries.filter(({ id }) => id !== command.entryId) }
    }
  }
}

export async function changeFreelanceProject(user: FirebaseProfile, access: Access, command: FreelanceCommand) {
  const projects = projectCollection()
  const creating = command.action === "create-project"
  const target = creating ? freelanceScope : freelanceProjectTarget(command.projectId)
  const permission = command.action === "delete-project" || command.action === "delete-entry" ? "delete"
    : creating || ("entryId" in command && !command.entryId) ? "create" : "update"
  if (!can(access, "read", target) || !canWriteFreelance(access, permission, target)) {
    throw new FreelanceError("Bạn chưa được cấp quyền cho thao tác này.", 403)
  }
  const ref = creating ? projects.doc() : projects.doc(command.projectId)
  return projects.firestore.runTransaction(async (transaction) => {
    const now = new Date().toISOString()
    if (creating) {
      const project: FreelanceProject = {
        ...command.input, id: ref.id, ownerUid: user.uid, ownerName: user.name ?? user.email ?? "Người tạo dự án",
        createdAt: now, updatedAt: now, revision: 1, partners: [], payments: [], work: [], submissions: [],
      }
      transaction.create(ref, project)
      logTransaction(transaction, user.uid, "freelance.create-project", ref.id, freelanceProjectTarget(ref.id), "success")
      return { project: withPermissions(project, access) }
    }

    const snapshot = await transaction.get(ref)
    if (!snapshot.exists) throw new FreelanceError("Không tìm thấy dự án.", 404)
    const project = { ...snapshot.data(), id: snapshot.id } as FreelanceProject
    if (project.revision !== command.revision) {
      throw new FreelanceError("Dự án đã được cập nhật ở nơi khác. Hãy tải lại trước khi lưu.", 409)
    }
    logTransaction(transaction, user.uid, `freelance.${command.action}`, ref.id, target, "success")
    if (command.action === "delete-project") {
      transaction.delete(ref)
      return { projectId: ref.id }
    }
    const patch = { ...projectChanges(project, command), revision: project.revision + 1, updatedAt: now }
    transaction.update(ref, patch)
    return { project: withPermissions({ ...project, ...patch }, access) }
  })
}
