import "server-only"

import type { DocumentData, DocumentReference } from "firebase-admin/firestore"

import type { Access, Target } from "@/features/system/data/access"
import { logTransaction, writeAudit } from "@/features/system/services/access-store"
import { getAppFirestore } from "@/lib/firestore-admin"
import type { FirebaseProfile } from "@/lib/firebase-session"

import { checkQuantityRange } from "../data/excel-quantities"
import { placeLimits, type PlaceSource, type PlaceSourceSummary } from "../data/place-sources"
import {
  checkProjectInfo, projectCandidates, sourceLimits,
  type LegalDoc, type LegalDocSummary, type LegalPage, type TitleBlockReading,
} from "../data/project-info"
import { draftMode, type DraftMode, type DraftParagraph, type SectionDraft } from "../data/section-draft"
import { canUseReports, reportPermissions } from "../data/report-access"
import { pagesByCategory } from "../data/report-progress"
import {
  defaultResidentialCategories, quantityLimits, reportLimits,
  type DrawingFact, type PageFacts, type PageFactsSummary, type QuantityRange, type QuantityRangeSummary, type Report, type ReportCommand,
  type ReportDetail, type ReportDrawing, type ReportList, type ReportSection, type SectionReview,
} from "../data/report-schema"
import { reviewSource, type ReviewFact } from "../data/section-review"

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

/** Vùng ô Excel khối lượng (nguồn SL) người dùng đã chọn: `quantities/{rangeId}`. */
function quantityDocs(reportRef: DocumentReference) {
  return reportRef.collection("quantities")
}

/** Văn bản pháp lý (nguồn PL) đã đọc: `legalDocs/{docId}`, chỉ lưu kết quả chép, không lưu file. */
function legalDocs(reportRef: DocumentReference) {
  return reportRef.collection("legalDocs")
}

/** Khung tên trang bản vẽ đã đọc: `titleBlocks/{drawingId}_{page}`. */
function titleBlockDocs(reportRef: DocumentReference) {
  return reportRef.collection("titleBlocks")
}

/** Bản soạn từng mục (agent tổng hợp hoặc người dùng sửa): `drafts/{sectionId}`. */
function draftDocs(reportRef: DocumentReference) {
  return reportRef.collection("drafts")
}

/** Nguồn DD (địa danh – tự nhiên): `placeSources/{sourceId}`. */
function placeSourceDocs(reportRef: DocumentReference) {
  return reportRef.collection("placeSources")
}

const placeSummaryFields = ["id", "kind", "title", "url", "note", "accessedAt", "legacy", "chars"] as const

function legalSummary(doc: LegalDoc): LegalDocSummary {
  const { pages, ...rest } = doc
  return {
    ...rest, pagesRead: pages.length, header: pages.find((page) => page.header)?.header ?? null,
    itemCount: pages.reduce((total, page) => total + page.items.length, 0),
  }
}

const quantitySummaryFields = ["id", "fileName", "sheet", "range", "categoryId", "missingCells", "missingCount", "count", "savedAt"] as const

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
  const [factSnapshot, reviewSnapshot, quantitySnapshot, legalSnapshot, titleSnapshot, placeSnapshot] = await Promise.all([
    factDocs(ref).select("drawingId", "page", "count", "model", "readAt").get(),
    reviewDocs(ref).get(),
    quantityDocs(ref).select(...quantitySummaryFields).get(),
    legalDocs(ref).get(),
    titleBlockDocs(ref).get(),
    placeSourceDocs(ref).select(...placeSummaryFields).get(),
  ])
  const factPages = factSnapshot.docs.map((doc) => doc.data() as PageFactsSummary)
  const reviews = reviewSnapshot.docs.map((doc) => doc.data() as SectionReview)
  const quantities = quantitySnapshot.docs.map((doc) => doc.data() as QuantityRangeSummary)
    .sort((a, b) => a.savedAt.localeCompare(b.savedAt) || a.id.localeCompare(b.id))
  const legal = legalSnapshot.docs.map((doc) => legalSummary(doc.data() as LegalDoc))
    .sort((a, b) => a.readAt.localeCompare(b.readAt) || a.id.localeCompare(b.id))
  const titleBlocks = titleSnapshot.docs.map((doc) => doc.data() as TitleBlockReading)
    .sort((a, b) => a.drawingId.localeCompare(b.drawingId) || a.page - b.page)
  const placeSources = placeSnapshot.docs.map((doc) => doc.data() as PlaceSourceSummary)
    .sort((a, b) => a.accessedAt.localeCompare(b.accessedAt) || a.id.localeCompare(b.id))
  return {
    report: publicReport(report), drawings: list, factPages, reviews, quantities, legalDocs: legal, titleBlocks, placeSources,
    ...reportPermissions(access),
  }
}

const commandPermission = (command: ReportCommand) =>
  command.action === "create-report" ? "create"
    : command.action === "delete-report" || command.action === "delete-drawing" || command.action === "delete-quantity-range" ||
      command.action === "delete-legal-doc" || command.action === "delete-title-blocks" ? "delete"
      : "update"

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
        const [reviewSnapshot, draftSnapshot] = await Promise.all([transaction.get(reviewDocs(ref)), transaction.get(draftDocs(ref).select())])
        for (const doc of [...reviewSnapshot.docs, ...draftSnapshot.docs]) if (!kept.has(doc.id)) transaction.delete(doc.ref)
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
        const quantities = await transaction.get(quantityDocs(ref).select("categoryId"))
        for (const doc of quantities.docs) {
          const categoryId = doc.get("categoryId") as string
          if (categoryId && !ids.has(categoryId)) transaction.update(doc.ref, { categoryId: "" })
        }
        transaction.update(ref, { categories: command.categories, outline, updatedAt: now })
        break
      }
      case "save-quantity-range": {
        if (!report.categories.some(({ id }) => id === command.quantity.categoryId)) {
          throw new ReportError("Vùng ô liên kết tới hạng mục không còn tồn tại.", 400)
        }
        const problem = checkQuantityRange(command.quantity)
        if (problem) throw new ReportError(problem, 400)
        const existing = await transaction.get(quantityDocs(ref).select())
        if (existing.size >= quantityLimits.ranges) {
          throw new ReportError(`Mỗi hồ sơ lưu tối đa ${quantityLimits.ranges} vùng ô Excel.`, 409)
        }
        const rangeRef = quantityDocs(ref).doc()
        const stored: QuantityRange & { count: number } = {
          ...command.quantity, id: rangeRef.id, count: command.quantity.items.length, savedAt: now,
        }
        transaction.create(rangeRef, stored)
        transaction.update(ref, { updatedAt: now })
        break
      }
      case "save-project": {
        const [legalSnapshot, titleSnapshot] = await Promise.all([transaction.get(legalDocs(ref)), transaction.get(titleBlockDocs(ref))])
        const names = new Map((await transaction.get(drawingRefs.select("fileName"))).docs.map((doc) => [doc.id, doc.get("fileName") as string]))
        const candidates = projectCandidates(
          titleSnapshot.docs.map((doc) => doc.data() as TitleBlockReading),
          legalSnapshot.docs.map((doc) => doc.data() as LegalDoc),
          (drawingId) => names.get(drawingId) ?? "",
        )
        const problem = checkProjectInfo(command.project, candidates)
        if (problem) throw new ReportError(problem, 400)
        const project = Object.fromEntries(Object.entries(command.project).filter(([, value]) => value))
        transaction.update(ref, { project, updatedAt: now })
        break
      }
      case "delete-legal-doc": {
        const docRef = legalDocs(ref).doc(command.docId)
        if (!(await transaction.get(docRef)).exists) throw new ReportError("Không tìm thấy văn bản pháp lý.", 404)
        transaction.delete(docRef)
        transaction.update(ref, { updatedAt: now })
        break
      }
      case "delete-title-blocks": {
        const blocks = await transaction.get(titleBlockDocs(ref).where("drawingId", "==", command.drawingId))
        for (const doc of blocks.docs) transaction.delete(doc.ref)
        transaction.update(ref, { updatedAt: now })
        break
      }
      case "delete-quantity-range": {
        const rangeRef = quantityDocs(ref).doc(command.rangeId)
        if (!(await transaction.get(rangeRef)).exists) throw new ReportError("Không tìm thấy vùng ô Excel.", 404)
        transaction.delete(rangeRef)
        transaction.update(ref, { updatedAt: now })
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
        const [facts, blocks] = await Promise.all([
          transaction.get(factDocs(ref).where("drawingId", "==", command.drawingId)),
          transaction.get(titleBlockDocs(ref).where("drawingId", "==", command.drawingId)),
        ])
        for (const doc of [...facts.docs, ...blocks.docs]) transaction.delete(doc.ref)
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

/** Số liệu của một vùng ô Excel đã lưu (xem lại trên giao diện). */
export async function getQuantityRange(access: Access, reportId: string, rangeId: string): Promise<QuantityRange> {
  requirePermission(access, "read")
  const ref = reports().doc(reportId)
  ownReport((await ref.get()).data(), access)
  const stored = (await quantityDocs(ref).doc(rangeId).get()).data() as QuantityRange | undefined
  if (!stored) throw new ReportError("Không tìm thấy vùng ô Excel.", 404)
  return stored
}

/** Số liệu bản vẽ (KT) và Excel (SL) của một hạng mục, kèm tiêu đề trang để agent biết đối tượng của số liệu. */
async function categorySources(ref: DocumentReference, report: StoredReport, list: readonly ReportDrawing[], categoryId: string) {
  const pages = categoryId ? pagesByCategory(list, report.categories).get(categoryId) ?? [] : []
  const wanted = new Set(pages.map(({ drawingId, page }) => factDocId(drawingId, page)))
  const sheets = new Map(list.flatMap((drawing) => drawing.pages.map((item) => [
    factDocId(drawing.id, item.page), (item.vision?.title || item.titleText).slice(0, sheetTitleLength),
  ] as const)))
  const [snapshot, quantitySnapshot] = await Promise.all([
    wanted.size ? factDocs(ref).get() : Promise.resolve(null),
    categoryId ? quantityDocs(ref).where("categoryId", "==", categoryId).get() : Promise.resolve(null),
  ])
  const facts: ReviewFact[] = []
  let readPages = 0
  for (const doc of snapshot?.docs ?? []) {
    if (!wanted.has(doc.id)) continue
    readPages++
    const stored = doc.data() as PageFacts
    const sheet = sheets.get(doc.id) ?? ""
    for (const fact of stored.facts) facts.push({ ...fact, id: `f${facts.length + 1}`, drawingId: stored.drawingId, page: stored.page, sheet })
  }
  const quantities: ReviewFact[] = []
  for (const doc of quantitySnapshot?.docs ?? []) {
    const stored = doc.data() as QuantityRange
    for (const { cell, ...item } of stored.items) {
      quantities.push({ ...item, id: `q${quantities.length + 1}`, drawingId: stored.id, page: 0, sheet: stored.sheet, cell, origin: "SL" })
    }
  }
  return { pageCount: pages.length, readPages, facts, quantities }
}

/**
 * Dữ liệu cho agent đối chiếu một mục: nội dung mẫu, số liệu bản vẽ (KT) và số liệu Excel khối lượng (SL) của hạng mục
 * đã gắn. Nguồn chính: bản vẽ với mục KT, Excel với mục SL; nguồn còn lại dùng để phát hiện hai nguồn lệch nhau.
 */
export async function loadReviewContext(access: Access, reportId: string, sectionId: string) {
  const { ref, report, drawings: list } = await loadOwned(access, reportId)
  const section = report.outline.find(({ id }) => id === sectionId)
  if (!section) throw new ReportError("Không tìm thấy mục đề cương.", 404)
  const primary = reviewSource(section)
  if (!primary || !section.categoryId) throw new ReportError("Mục này chưa gắn nguồn KT hoặc SL và hạng mục.", 400)
  if (!section.body?.trim()) throw new ReportError("Mục này chưa có nội dung mẫu. Hãy nhập lại đề cương từ file Word mẫu.", 400)
  const category = report.categories.find(({ id }) => id === section.categoryId)
  const sources = await categorySources(ref, report, list, section.categoryId)
  if (primary === "KT" && !sources.pageCount) throw new ReportError(`Bộ bản vẽ không có trang nào của hạng mục “${category?.name ?? ""}”.`, 400)
  if (primary === "SL" && !sources.quantities.length) {
    throw new ReportError(`Chưa có số liệu Excel khối lượng của hạng mục “${category?.name ?? ""}”. Hãy chọn vùng ô ở tab Khối lượng (Excel).`, 400)
  }
  return { ref, section, primary, ...sources, categoryName: category?.name ?? "" }
}

/** Kiểm tra trước khi agent đọc khung tên: bộ bản vẽ và trang có thật, không vượt giới hạn số trang đã đọc. */
export async function checkTitleBlockPages(access: Access, reportId: string, drawingId: string, pages: readonly number[]) {
  const { ref, drawings: list } = await loadOwned(access, reportId)
  const drawing = list.find(({ id }) => id === drawingId)
  if (!drawing) throw new ReportError("Không tìm thấy bộ bản vẽ.", 404)
  if (pages.some((page) => !drawing.pages.some((item) => item.page === page))) throw new ReportError("Trang cần đọc không có trong bộ bản vẽ.", 400)
  const existing = await titleBlockDocs(ref).select().get()
  const ids = new Set(existing.docs.map((doc) => doc.id))
  const added = pages.filter((page) => !ids.has(factDocId(drawingId, page))).length
  if (ids.size + added > sourceLimits.titleBlocks) throw new ReportError(`Mỗi hồ sơ đọc khung tên tối đa ${sourceLimits.titleBlocks} trang.`, 409)
}

export async function saveTitleBlocks(
  user: FirebaseProfile, access: Access, reportId: string, drawingId: string, pages: readonly LegalPage[], model: string,
) {
  const { ref } = await loadOwned(access, reportId)
  const now = new Date().toISOString()
  await ref.firestore.runTransaction(async (transaction) => {
    for (const { page, items } of pages) {
      const stored: TitleBlockReading = { drawingId, page, items, model, readAt: now }
      transaction.set(titleBlockDocs(ref).doc(factDocId(drawingId, page)), stored)
    }
    transaction.update(ref, { updatedAt: now })
    logTransaction(transaction, user.uid, "company.report.read-title-block", ref.id, reportTarget(ref.id), "success")
  })
}

/** Kiểm tra trước khi agent đọc văn bản pháp lý: văn bản đang đọc dở có thật, không vượt giới hạn. */
export async function checkLegalPages(access: Access, reportId: string, docId: string | undefined, pageCount: number, pages: readonly number[]) {
  const { ref } = await loadOwned(access, reportId)
  if (pages.some((page) => page > pageCount)) throw new ReportError("Trang cần đọc không có trong văn bản.", 400)
  if (docId) {
    const stored = (await legalDocs(ref).doc(docId).get()).data() as LegalDoc | undefined
    if (!stored) throw new ReportError("Không tìm thấy văn bản pháp lý.", 404)
    const read = new Set(stored.pages.map(({ page }) => page))
    if (read.size + pages.filter((page) => !read.has(page)).length > sourceLimits.legalPages) {
      throw new ReportError(`Mỗi văn bản đọc tối đa ${sourceLimits.legalPages} trang.`, 409)
    }
  } else {
    const count = await legalDocs(ref).count().get()
    if (count.data().count >= sourceLimits.legalDocs) throw new ReportError(`Mỗi hồ sơ lưu tối đa ${sourceLimits.legalDocs} văn bản pháp lý.`, 409)
  }
}

/** Lưu kết quả đọc một lô trang của văn bản pháp lý (tạo văn bản mới ở lô đầu); trả về mã văn bản. */
export async function saveLegalPages(
  user: FirebaseProfile, access: Access, reportId: string,
  target: { docId?: string; fileName: string; pageCount: number }, pages: readonly LegalPage[], model: string,
) {
  const { ref } = await loadOwned(access, reportId)
  const now = new Date().toISOString()
  const docRef = target.docId ? legalDocs(ref).doc(target.docId) : legalDocs(ref).doc()
  await ref.firestore.runTransaction(async (transaction) => {
    const stored = (await transaction.get(docRef)).data() as LegalDoc | undefined
    if (target.docId && !stored) throw new ReportError("Không tìm thấy văn bản pháp lý.", 404)
    const byPage = new Map((stored?.pages ?? []).map((page) => [page.page, page]))
    for (const page of pages) byPage.set(page.page, page)
    const doc: LegalDoc = {
      id: docRef.id, fileName: target.fileName, pageCount: target.pageCount,
      pages: [...byPage.values()].sort((a, b) => a.page - b.page), model, readAt: stored?.readAt ?? now, updatedAt: now,
    }
    transaction.set(docRef, doc)
    transaction.update(ref, { updatedAt: now })
    logTransaction(transaction, user.uid, "company.report.read-legal", ref.id, reportTarget(ref.id), "success")
  })
  return docRef.id
}

/** Toàn bộ kết quả đọc khung tên và văn bản pháp lý (chọn thông tin dự án trên giao diện). */
export async function listSources(access: Access, reportId: string) {
  requirePermission(access, "read")
  const ref = reports().doc(reportId)
  ownReport((await ref.get()).data(), access)
  const [legal, blocks] = await Promise.all([legalDocs(ref).get(), titleBlockDocs(ref).get()])
  return {
    legalDocs: legal.docs.map((doc) => doc.data() as LegalDoc).sort((a, b) => a.readAt.localeCompare(b.readAt) || a.id.localeCompare(b.id)),
    titleBlocks: blocks.docs.map((doc) => doc.data() as TitleBlockReading).sort((a, b) => a.drawingId.localeCompare(b.drawingId) || a.page - b.page),
  }
}

/** Dữ liệu cho agent tổng hợp soạn một mục: cách soạn, nguồn theo loại mục, thông tin dự án. */
export async function loadDraftContext(access: Access, reportId: string, sectionId: string) {
  const { ref, report, drawings: list } = await loadOwned(access, reportId)
  const section = report.outline.find(({ id }) => id === sectionId)
  if (!section) throw new ReportError("Không tìm thấy mục đề cương.", 404)
  const usesData = section.sources.includes("KT") || section.sources.includes("SL")
  const [sources, legalSnapshot, placeSnapshot] = await Promise.all([
    categorySources(ref, report, usesData ? list : [], usesData ? section.categoryId : ""),
    legalDocs(ref).get(),
    section.sources.includes("DD") ? placeSourceDocs(ref).get() : Promise.resolve(null),
  ])
  const legal = legalSnapshot.docs.map((doc) => doc.data() as LegalDoc)
  const places = (placeSnapshot?.docs ?? []).map((doc) => doc.data() as PlaceSource)
    .sort((a, b) => a.accessedAt.localeCompare(b.accessedAt) || a.id.localeCompare(b.id))
  const mode: DraftMode = draftMode(section, {
    drawingPages: sources.pageCount, quantities: sources.quantities.length, legalDocs: legal.length, placeSources: places.length,
  })
  const category = report.categories.find(({ id }) => id === section.categoryId)
  return { ref, section, mode, ...sources, legal, places, project: report.project ?? {}, categoryName: category?.name ?? "" }
}

export async function saveDraft(user: FirebaseProfile, ref: DocumentReference, draft: SectionDraft, action: "draft" | "save-draft") {
  const now = new Date().toISOString()
  await ref.firestore.runTransaction(async (transaction) => {
    transaction.set(draftDocs(ref).doc(draft.sectionId), draft)
    transaction.update(ref, { updatedAt: now })
    logTransaction(transaction, user.uid, `company.report.${action}`, ref.id, reportTarget(ref.id), "success")
  })
}

export async function listDrafts(access: Access, reportId: string): Promise<SectionDraft[]> {
  requirePermission(access, "read")
  const ref = reports().doc(reportId)
  ownReport((await ref.get()).data(), access)
  const snapshot = await draftDocs(ref).get()
  return snapshot.docs.map((doc) => doc.data() as SectionDraft)
}

/** Lưu bản người dùng đã sửa trong editor; giữ cách soạn và nguồn của bản agent. */
export async function saveEditedDraft(user: FirebaseProfile, access: Access, reportId: string, sectionId: string, paragraphs: DraftParagraph[]) {
  const { ref, report } = await loadOwned(access, reportId)
  if (!report.outline.some(({ id }) => id === sectionId)) throw new ReportError("Không tìm thấy mục đề cương.", 404)
  const stored = (await draftDocs(ref).doc(sectionId).get()).data() as SectionDraft | undefined
  const now = new Date().toISOString()
  const draft: SectionDraft = {
    sectionId, mode: stored?.mode ?? "template-flagged", paragraphs, sourceCount: stored?.sourceCount ?? 0,
    ...(stored?.model && { model: stored.model }), generatedAt: stored?.generatedAt ?? now, editedAt: now,
  }
  await saveDraft(user, ref, draft, "save-draft")
  return draft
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

/** Kiểm tra trước khi tải trang ngoài: hồ sơ của người dùng, có quyền sửa và còn chỗ thêm nguồn. */
export async function checkPlaceSourceRoom(access: Access, reportId: string) {
  const { ref } = await loadOwned(access, reportId)
  const count = (await placeSourceDocs(ref).count().get()).data().count
  if (count >= placeLimits.sources) throw new ReportError(`Mỗi hồ sơ lưu tối đa ${placeLimits.sources} nguồn địa danh.`, 409)
}

/** Thêm một nguồn DD (đã tải về/đã đọc ở máy chủ hoặc trình duyệt). */
export async function addPlaceSource(user: FirebaseProfile, access: Access, reportId: string, source: Omit<PlaceSource, "id" | "legacy">) {
  const { ref } = await loadOwned(access, reportId)
  const sourceRef = placeSourceDocs(ref).doc()
  await ref.firestore.runTransaction(async (transaction) => {
    const existing = await transaction.get(placeSourceDocs(ref).select("url"))
    if (existing.size >= placeLimits.sources) throw new ReportError(`Mỗi hồ sơ lưu tối đa ${placeLimits.sources} nguồn địa danh.`, 409)
    if (source.url && existing.docs.some((doc) => doc.get("url") === source.url)) throw new ReportError("Nguồn này đã có trong hồ sơ.", 409)
    const stored: PlaceSource & { chars: number } = {
      ...source, id: sourceRef.id, legacy: false, text: source.text.slice(0, placeLimits.text), chars: Math.min(source.text.length, placeLimits.text),
    }
    transaction.create(sourceRef, stored)
    transaction.update(ref, { updatedAt: new Date().toISOString() })
    logTransaction(transaction, user.uid, "company.report.add-place-source", ref.id, reportTarget(ref.id), "success")
  })
}

export async function changePlaceSource(
  user: FirebaseProfile, access: Access, reportId: string, sourceId: string, change: { legacy: boolean } | "delete",
) {
  const { ref } = await loadOwned(access, reportId)
  if (change === "delete") requirePermission(access, "delete")
  const sourceRef = placeSourceDocs(ref).doc(sourceId)
  await ref.firestore.runTransaction(async (transaction) => {
    if (!(await transaction.get(sourceRef)).exists) throw new ReportError("Không tìm thấy nguồn địa danh.", 404)
    if (change === "delete") transaction.delete(sourceRef)
    else transaction.update(sourceRef, { legacy: change.legacy })
    transaction.update(ref, { updatedAt: new Date().toISOString() })
    logTransaction(transaction, user.uid, `company.report.${change === "delete" ? "delete" : "update"}-place-source`, ref.id, reportTarget(ref.id), "success")
  })
}
