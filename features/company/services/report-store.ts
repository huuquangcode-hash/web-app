import "server-only"

import type { DocumentData, DocumentReference } from "firebase-admin/firestore"

import type { Access, Target } from "@/features/system/data/access"
import { logTransaction, writeAudit } from "@/features/system/services/access-store"
import { getAppFirestore } from "@/lib/firestore-admin"
import type { FirebaseProfile } from "@/lib/firebase-session"

import { canUseReports, reportPermissions } from "../data/report-access"
import { pagesByCategory } from "../data/report-progress"
import {
  defaultResidentialCategories, reportLimits,
  type DrawingFact, type PageFacts, type PageFactsSummary, type Report, type ReportCommand, type ReportDetail, type ReportDrawing,
  type ReportList, type ReportSection, type SectionReview,
} from "../data/report-schema"
import type { ReviewFact } from "../data/section-review"

export class ReportError extends Error {
  constructor(message: string, readonly status: number) {
    super(message)
  }
}

type StoredReport = Report & { drawingCount: number }

const reportTarget = (record?: string): Target => ({ scope: "company", ...(record && { record }) })

function reports() {
  return getAppFirestore().collection("companyReports")
}

function drawings(reportRef: DocumentReference) {
  return reportRef.collection("drawings")
}

/** Số liệu agent chuyên biệt trích từ từng trang: `facts/{drawingId}_{page}`. */
function factDocs(reportRef: DocumentReference) {
  return reportRef.collection("facts")
}

/** Kết quả agent đối chiếu của từng mục đề cương: `reviews/{sectionId}`. */
function reviewDocs(reportRef: DocumentReference) {
  return reportRef.collection("reviews")
}

const factDocId = (drawingId: string, page: number) => `${drawingId}_${page}`
/** Độ dài tối đa của tiêu đề trang gửi kèm mỗi số liệu cho agent đối chiếu. */
const sheetTitleLength = 160

function requirePermission(access: Access, permission: "read" | "create" | "update" | "delete") {
  if (!canUseReports(access, permission)) throw new ReportError("Bạn chưa được cấp quyền cho thao tác này.", 403)
}

/** Hồ sơ thuyết minh là dữ liệu riêng: chỉ chủ sở hữu được đọc và sửa. */
function ownReport(data: DocumentData | undefined, access: Access): StoredReport {
  if (!data || data.ownerUid !== access.uid) throw new ReportError("Không tìm thấy hồ sơ thuyết minh.", 404)
  return data as StoredReport
}

function publicReport(stored: StoredReport): Report {
  const report: Partial<StoredReport> = { ...stored }
  delete report.drawingCount
  return report as Report
}

function checkOutline(outline: ReportSection[], categories: Report["categories"]) {
  const ids = new Set(outline.map(({ id }) => id))
  if (ids.size !== outline.length) throw new ReportError("Đề cương có mục bị trùng mã.", 400)
  const known = new Set(categories.map(({ id }) => id))
  if (outline.some(({ categoryId }) => categoryId && !known.has(categoryId))) {
    throw new ReportError("Đề cương liên kết tới hạng mục không còn tồn tại.", 400)
  }
  const bodyLength = outline.reduce((total, { body }) => total + (body?.length ?? 0), 0)
  if (bodyLength > reportLimits.outlineBody) {
    throw new ReportError(`Nội dung mẫu của cả đề cương tối đa ${reportLimits.outlineBody.toLocaleString("vi-VN")} ký tự.`, 400)
  }
}

export async function listReports(access: Access): Promise<ReportList> {
  requirePermission(access, "read")
  const snapshot = await reports().where("ownerUid", "==", access.uid).limit(reportLimits.reports).get()
  const list = snapshot.docs.map((doc) => {
    const report = doc.data() as StoredReport
    return {
      id: doc.id, kind: report.kind, name: report.name, location: report.location,
      createdAt: report.createdAt, updatedAt: report.updatedAt,
      sectionCount: report.outline.length, drawingCount: report.drawingCount ?? 0,
    }
  })
  list.sort((a, b) => b.updatedAt.localeCompare(a.updatedAt) || a.id.localeCompare(b.id))
  return { reports: list, ...reportPermissions(access) }
}

export async function getReport(access: Access, reportId: string): Promise<ReportDetail> {
  requirePermission(access, "read")
  const ref = reports().doc(reportId)
  const report = ownReport((await ref.get()).data(), access)
  const drawingDocs = await drawings(ref).limit(reportLimits.drawings).get()
  const list = drawingDocs.docs.map((doc) => ({ ...doc.data(), id: doc.id }) as ReportDrawing)
  list.sort((a, b) => a.parsedAt.localeCompare(b.parsedAt) || a.id.localeCompare(b.id))
  const [factSnapshot, reviewSnapshot] = await Promise.all([
    factDocs(ref).select("drawingId", "page", "count", "model", "readAt").get(),
    reviewDocs(ref).get(),
  ])
  const factPages = factSnapshot.docs.map((doc) => doc.data() as PageFactsSummary)
  const reviews = reviewSnapshot.docs.map((doc) => doc.data() as SectionReview)
  return { report: publicReport(report), drawings: list, factPages, reviews, ...reportPermissions(access) }
}

const commandPermission = (command: ReportCommand) =>
  command.action === "create-report" ? "create"
    : command.action === "delete-report" || command.action === "delete-drawing" ? "delete" : "update"

/** Thực hiện lệnh và trả về mã hồ sơ cần tải lại (null khi hồ sơ đã bị xóa). */
export async function changeReport(user: FirebaseProfile, access: Access, command: ReportCommand): Promise<string | null> {
  requirePermission(access, "read")
  requirePermission(access, commandPermission(command))
  const collection = reports()
  const now = new Date().toISOString()

  if (command.action === "create-report") {
    const existing = await collection.where("ownerUid", "==", access.uid).count().get()
    if (existing.data().count >= reportLimits.reports) {
      throw new ReportError(`Mỗi tài khoản lưu tối đa ${reportLimits.reports} hồ sơ thuyết minh.`, 409)
    }
    const ref = collection.doc()
    const report: StoredReport = {
      ...command.info, id: ref.id, kind: command.kind, ownerUid: user.uid, outline: [],
      categories: defaultResidentialCategories, createdAt: now, updatedAt: now, drawingCount: 0,
    }
    await collection.firestore.runTransaction(async (transaction) => {
      transaction.create(ref, report)
      logTransaction(transaction, user.uid, "company.report.create", ref.id, reportTarget(ref.id), "success")
    })
    return ref.id
  }

  const ref = collection.doc(command.reportId)

  if (command.action === "delete-report") {
    ownReport((await ref.get()).data(), access)
    await collection.firestore.recursiveDelete(ref)
    await writeAudit(user.uid, "company.report.delete", ref.id, reportTarget(ref.id), "success")
    return null
  }

  await collection.firestore.runTransaction(async (transaction) => {
    const report = ownReport((await transaction.get(ref)).data(), access)
    const drawingRefs = drawings(ref)
    switch (command.action) {
      case "update-report":
        transaction.update(ref, { ...command.info, updatedAt: now })
        break
      case "save-outline": {
        checkOutline(command.outline, report.categories)
        // Kết quả đối chiếu của mục đã bị xóa khỏi đề cương không còn ý nghĩa.
        const kept = new Set(command.outline.map(({ id }) => id))
        const reviewSnapshot = await transaction.get(reviewDocs(ref))
        for (const doc of reviewSnapshot.docs) if (!kept.has(doc.id)) transaction.delete(doc.ref)
        transaction.update(ref, { outline: command.outline, updatedAt: now })
        break
      }
      case "set-review-finding": {
        const reviewRef = reviewDocs(ref).doc(command.sectionId)
        const review = (await transaction.get(reviewRef)).data() as SectionReview | undefined
        const finding = review?.findings.find(({ id }) => id === command.findingId)
        if (!review || !finding || finding.status !== "fixed") throw new ReportError("Không tìm thấy thay đổi cần áp dụng.", 404)
        const findings = review.findings.map((item) => item.id === command.findingId ? { ...item, applied: command.applied } : item)
        transaction.update(reviewRef, { findings, updatedAt: now })
        transaction.update(ref, { updatedAt: now })
        break
      }
      case "save-categories": {
        const ids = new Set(command.categories.map(({ id }) => id))
        if (ids.size !== command.categories.length) throw new ReportError("Hạng mục bị trùng mã.", 400)
        // Bỏ liên kết hạng mục đã xóa khỏi đề cương thay vì để lại tham chiếu treo.
        const outline = report.outline.map((section) =>
          section.categoryId && !ids.has(section.categoryId) ? { ...section, categoryId: "" } : section)
        transaction.update(ref, { categories: command.categories, outline, updatedAt: now })
        break
      }
      case "save-drawing": {
        if ((report.drawingCount ?? 0) >= reportLimits.drawings) {
          throw new ReportError(`Mỗi hồ sơ lưu tối đa ${reportLimits.drawings} bộ bản vẽ.`, 409)
        }
        if (command.drawing.pages.length !== command.drawing.pageCount) {
          throw new ReportError("Số trang phân tích không khớp với số trang của bản vẽ.", 400)
        }
        const drawingRef = drawingRefs.doc()
        const drawing: ReportDrawing = {
          ...command.drawing, id: drawingRef.id, overrides: command.overrides, parsedAt: now, updatedAt: now,
        }
        transaction.create(drawingRef, drawing)
        transaction.update(ref, { drawingCount: (report.drawingCount ?? 0) + 1, updatedAt: now })
        break
      }
      case "save-drawing-overrides": {
        const drawingRef = drawingRefs.doc(command.drawingId)
        const drawing = (await transaction.get(drawingRef)).data() as ReportDrawing | undefined
        if (!drawing) throw new ReportError("Không tìm thấy bộ bản vẽ.", 404)
        if (command.overrides.some(({ page }) => page > drawing.pageCount)) {
          throw new ReportError("Điều chỉnh tham chiếu tới trang không có trong bản vẽ.", 400)
        }
        transaction.update(drawingRef, { overrides: command.overrides, updatedAt: now })
        transaction.update(ref, { updatedAt: now })
        break
      }
      case "save-page-vision": {
        const drawingRef = drawingRefs.doc(command.drawingId)
        const drawing = (await transaction.get(drawingRef)).data() as ReportDrawing | undefined
        if (!drawing) throw new ReportError("Không tìm thấy bộ bản vẽ.", 404)
        const readings = new Map(command.readings.map(({ page, vision }) => [page, vision]))
        // Kết quả đọc ảnh chỉ áp cho trang không có lớp chữ riêng; trang có chữ giữ nguyên dữ liệu trích từ PDF.
        if ([...readings.keys()].some((page) => !drawing.pages.some((item) => item.page === page && !item.readable))) {
          throw new ReportError("Kết quả đọc ảnh tham chiếu tới trang không cần đọc ảnh.", 400)
        }
        const pages = drawing.pages.map((page) => readings.has(page.page) ? { ...page, vision: readings.get(page.page) } : page)
        transaction.update(drawingRef, { pages, updatedAt: now })
        transaction.update(ref, { updatedAt: now })
        break
      }
      case "save-page-router": {
        const drawingRef = drawingRefs.doc(command.drawingId)
        const drawing = (await transaction.get(drawingRef)).data() as ReportDrawing | undefined
        if (!drawing) throw new ReportError("Không tìm thấy bộ bản vẽ.", 404)
        const known = new Set(report.categories.map(({ id }) => id))
        const results = new Map(command.results.map(({ page, router }) => [page, router]))
        if ([...results.keys()].some((page) => !drawing.pages.some((item) => item.page === page))) {
          throw new ReportError("Kết quả phân loại tham chiếu tới trang không có trong bộ bản vẽ.", 400)
        }
        if ([...results.values()].some(({ categoryId }) => categoryId && !known.has(categoryId))) {
          throw new ReportError("Kết quả phân loại tham chiếu tới hạng mục không còn tồn tại.", 400)
        }
        const pages = drawing.pages.map((page) => results.has(page.page) ? { ...page, router: results.get(page.page) } : page)
        transaction.update(drawingRef, { pages, updatedAt: now })
        transaction.update(ref, { updatedAt: now })
        break
      }
      case "delete-drawing": {
        const drawingRef = drawingRefs.doc(command.drawingId)
        if (!(await transaction.get(drawingRef)).exists) throw new ReportError("Không tìm thấy bộ bản vẽ.", 404)
        const facts = await transaction.get(factDocs(ref).where("drawingId", "==", command.drawingId))
        for (const doc of facts.docs) transaction.delete(doc.ref)
        transaction.delete(drawingRef)
        transaction.update(ref, { drawingCount: Math.max(0, (report.drawingCount ?? 1) - 1), updatedAt: now })
        break
      }
    }
    logTransaction(transaction, user.uid, `company.report.${command.action}`, ref.id, reportTarget(ref.id), "success")
  })
  return ref.id
}

/** Hồ sơ, bộ bản vẽ và trang thuộc từng hạng mục, cho agent chuyên biệt và agent đối chiếu. */
async function loadOwned(access: Access, reportId: string) {
  requirePermission(access, "read")
  requirePermission(access, "update")
  const ref = reports().doc(reportId)
  const report = ownReport((await ref.get()).data(), access)
  const drawingDocs = await drawings(ref).limit(reportLimits.drawings).get()
  const list = drawingDocs.docs.map((doc) => ({ ...doc.data(), id: doc.id }) as ReportDrawing)
  return { ref, report, drawings: list }
}

/** Kiểm tra trước khi agent chuyên biệt đọc trang: hồ sơ của người dùng, bộ bản vẽ và trang có thật. */
export async function checkFactPages(access: Access, reportId: string, drawingId: string, pages: readonly number[]) {
  const { drawings: list } = await loadOwned(access, reportId)
  const drawing = list.find(({ id }) => id === drawingId)
  if (!drawing) throw new ReportError("Không tìm thấy bộ bản vẽ.", 404)
  if (pages.some((page) => !drawing.pages.some((item) => item.page === page))) {
    throw new ReportError("Trang cần đọc không có trong bộ bản vẽ.", 400)
  }
}

/** Lưu số liệu đã trích (ghi đè kết quả cũ của trang) và ghi nhật ký. */
export async function saveFacts(
  user: FirebaseProfile, access: Access, reportId: string, drawingId: string,
  results: readonly { page: number; facts: DrawingFact[] }[], model: string,
) {
  const { ref } = await loadOwned(access, reportId)
  const now = new Date().toISOString()
  await ref.firestore.runTransaction(async (transaction) => {
    for (const { page, facts } of results) {
      const stored: PageFacts & { count: number } = { drawingId, page, facts, count: facts.length, model, readAt: now }
      transaction.set(factDocs(ref).doc(factDocId(drawingId, page)), stored)
    }
    transaction.update(ref, { updatedAt: now })
    logTransaction(transaction, user.uid, "company.report.extract-facts", ref.id, reportTarget(ref.id), "success")
  })
}

/** Toàn bộ số liệu đã trích của hồ sơ (xem lại trên giao diện). */
export async function listFacts(access: Access, reportId: string): Promise<PageFacts[]> {
  requirePermission(access, "read")
  const ref = reports().doc(reportId)
  ownReport((await ref.get()).data(), access)
  const snapshot = await factDocs(ref).get()
  return snapshot.docs.map((doc) => {
    const { drawingId, page, facts, model, readAt } = doc.data() as PageFacts
    return { drawingId, page, facts, model, readAt }
  })
}

/** Dữ liệu cho agent đối chiếu một mục: nội dung mẫu và số liệu bản vẽ của hạng mục đã gắn. */
export async function loadReviewContext(access: Access, reportId: string, sectionId: string) {
  const { ref, report, drawings: list } = await loadOwned(access, reportId)
  const section = report.outline.find(({ id }) => id === sectionId)
  if (!section) throw new ReportError("Không tìm thấy mục đề cương.", 404)
  if (!section.sources.includes("KT") || !section.categoryId) throw new ReportError("Mục này chưa gắn nguồn KT và hạng mục bản vẽ.", 400)
  if (!section.body?.trim()) throw new ReportError("Mục này chưa có nội dung mẫu. Hãy nhập lại đề cương từ file Word mẫu.", 400)
  const pages = pagesByCategory(list, report.categories).get(section.categoryId) ?? []
  const category = report.categories.find(({ id }) => id === section.categoryId)
  if (!pages.length) throw new ReportError(`Bộ bản vẽ không có trang nào của hạng mục “${category?.name ?? ""}”.`, 400)
  const wanted = new Set(pages.map(({ drawingId, page }) => factDocId(drawingId, page)))
  // Tiêu đề trang cho agent đối chiếu biết đối tượng của số liệu (tuyến, nút giao, cấu kiện...).
  const sheets = new Map(list.flatMap((drawing) => drawing.pages.map((item) => [
    factDocId(drawing.id, item.page), (item.vision?.title || item.titleText).slice(0, sheetTitleLength),
  ] as const)))
  const snapshot = await factDocs(ref).get()
  const facts: ReviewFact[] = []
  for (const doc of snapshot.docs) {
    if (!wanted.has(doc.id)) continue
    const stored = doc.data() as PageFacts
    const sheet = sheets.get(doc.id) ?? ""
    for (const fact of stored.facts) facts.push({ ...fact, id: `f${facts.length + 1}`, drawingId: stored.drawingId, page: stored.page, sheet })
  }
  const readPages = snapshot.docs.filter((doc) => wanted.has(doc.id)).length
  return { ref, section, facts, pageCount: pages.length, readPages, categoryName: category?.name ?? "" }
}

/** Lưu kết quả đối chiếu (thay kết quả cũ) và ghi nhật ký các số đã tự sửa. */
export async function saveReview(user: FirebaseProfile, ref: DocumentReference, review: Omit<SectionReview, "updatedAt">) {
  const now = new Date().toISOString()
  await ref.firestore.runTransaction(async (transaction) => {
    transaction.set(reviewDocs(ref).doc(review.sectionId), { ...review, updatedAt: now })
    transaction.update(ref, { updatedAt: now })
    logTransaction(transaction, user.uid, "company.report.review", ref.id, reportTarget(ref.id), "success")
  })
}
