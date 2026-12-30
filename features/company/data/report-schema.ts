import { z } from "zod"

import type { PlaceSourceSummary } from "./place-sources"
import { projectInfoInput, type LegalDocSummary, type ProjectInfo, type TitleBlockReading } from "./project-info"

/** Loại nguồn dữ liệu của một mục đề cương thuyết minh. */
export const reportSourceKinds = {
  PL: "Pháp lý",
  DD: "Địa danh - tự nhiên",
  KT: "Giải pháp kỹ thuật",
  SL: "Số liệu/khối lượng",
  CH: "Nội dung chuẩn hoá",
} as const
export type ReportSourceKind = keyof typeof reportSourceKinds
export const reportSourceKindKeys = Object.keys(reportSourceKinds) as ReportSourceKind[]

export const reportKinds = { "khu-dan-cu": "Khu dân cư" } as const
export type ReportKind = keyof typeof reportKinds

/** Hạng mục mặc định của thuyết minh khu dân cư (theo danh sách người dùng cung cấp). */
/** Từ khóa bổ sung lấy theo tiêu đề thực tế của bộ bản vẽ và thuyết minh mẫu trong `_input/` (KDC TĐC Yên Trung). */
export const defaultResidentialCategories: ReportCategory[] = [
  { id: "san-nen", name: "San nền", keywords: ["San nền"] },
  { id: "giao-thong", name: "Giao thông", keywords: ["Giao thông", "Đường giao thông"] },
  { id: "thoat-nuoc-mua", name: "Thoát nước mưa", keywords: ["Thoát nước mưa", "Thoát nước mặt", "Mương thoát nước"] },
  { id: "thoat-nuoc-thai", name: "Thoát nước thải", keywords: ["Thoát nước thải", "Thoát nước sinh hoạt", "Nước thải"] },
  { id: "cap-nuoc", name: "Cấp nước", keywords: ["Cấp nước"] },
  { id: "cap-dien", name: "Cấp điện", keywords: ["Cấp điện", "Trung thế", "Hạ thế", "Trạm biến áp"] },
  { id: "chieu-sang", name: "Chiếu sáng", keywords: ["Chiếu sáng"] },
  { id: "hao-ky-thuat", name: "Hào kỹ thuật", keywords: ["Hào kỹ thuật"] },
  { id: "dam-bao-giao-thong", name: "Đảm bảo giao thông", keywords: ["Đảm bảo giao thông"] },
]

export const reportLimits = {
  reports: 100,
  sections: 400,
  categories: 30,
  keywords: 12,
  drawings: 12,
  pages: 2000,
  overrides: 2000,
  titleText: 240,
  /** Nội dung mẫu của một mục (chữ, không gồm bảng). */
  sectionBody: 20_000,
  /** Tổng nội dung mẫu của cả đề cương (giới hạn 1 MB của một document Firestore). */
  outlineBody: 600_000,
  /** Số liệu agent chuyên biệt trích được trên một trang bản vẽ. */
  factsPerPage: 80,
} as const

const id = z.string().regex(/^[a-zA-Z0-9_-]{1,64}$/, "Mã không hợp lệ.")
const shortText = (max: number) => z.string().trim().max(max, `Tối đa ${max} ký tự.`)
const name = z.string().trim().min(1, "Hãy nhập tên.").max(200, "Tối đa 200 ký tự.")

export const reportLocationInput = z.object({
  province: shortText(100),
  district: shortText(100),
  ward: shortText(100),
})

export const reportInfoInput = z.object({
  name,
  location: reportLocationInput,
  note: shortText(1000),
})

export const reportCategoryInput = z.object({
  id,
  name: z.string().trim().min(1, "Hãy nhập tên hạng mục.").max(100, "Tối đa 100 ký tự."),
  keywords: z.array(z.string().trim().min(1).max(100)).max(reportLimits.keywords, `Tối đa ${reportLimits.keywords} từ khóa.`),
})

export const reportSectionInput = z.object({
  id,
  level: z.number().int().min(1).max(4),
  number: shortText(20),
  title: z.string().trim().min(1, "Mục đề cương chưa có tiêu đề.").max(300, "Tiêu đề mục tối đa 300 ký tự."),
  sources: z.array(z.enum(reportSourceKindKeys as [ReportSourceKind, ...ReportSourceKind[]])).max(reportSourceKindKeys.length),
  categoryId: z.union([id, z.literal("")]),
  /** Nội dung mẫu của mục, nhập từ file Word thuyết minh tham chiếu; agent đối chiếu so số liệu trong đoạn này. */
  body: z.string().max(reportLimits.sectionBody, `Nội dung mỗi mục tối đa ${reportLimits.sectionBody} ký tự.`).optional(),
})

export const drawingPageInput = z.object({
  page: z.number().int().min(1).max(reportLimits.pages),
  /** Số đoạn chữ riêng của trang (đã loại khung tên lặp lại trên nhiều trang). */
  itemCount: z.number().int().min(0).max(1_000_000),
  /** Tổng số đoạn chữ pdf.js trích được, kể cả khung tên. 0 = trang không có lớp chữ. */
  rawItemCount: z.number().int().min(0).max(1_000_000).optional(),
  chars: z.number().int().min(0).max(10_000_000),
  readable: z.boolean(),
  encodings: z.array(z.enum(["unicode", "tcvn3", "vni", "ascii"])).max(4),
  titleText: z.string().max(reportLimits.titleText),
  /** Cỡ chữ tiêu đề lớn nhất của phần chữ riêng (đơn vị PDF). */
  titleHeight: z.number().min(0).max(10_000).optional(),
  /** Kết quả agent router đọc ảnh trang (chỉ cho trang không đọc được lớp chữ). */
  vision: z.object({
    title: z.string().max(reportLimits.titleText),
    drawingCode: z.string().max(60),
    isSeparator: z.boolean(),
    model: z.string().max(80),
    readAt: z.iso.datetime(),
  }).optional(),
  /**
   * Kết quả agent router phân loại trang theo tiêu đề (trang mà tiêu đề không khớp từ khóa hạng mục).
   * `categoryId` rỗng: tiêu đề không đủ căn cứ để xếp vào hạng mục nào.
   */
  router: z.object({
    categoryId: z.union([id, z.literal("")]),
    /** Cụm chữ trong tiêu đề làm căn cứ phân loại. */
    evidence: z.string().max(120),
    model: z.string().max(80),
    readAt: z.iso.datetime(),
  }).optional(),
})

export const drawingOverrideInput = z.discriminatedUnion("mode", [
  z.object({ page: z.number().int().min(1).max(reportLimits.pages), mode: z.literal("separator"), categoryId: z.union([id, z.literal("")]) }),
  z.object({ page: z.number().int().min(1).max(reportLimits.pages), mode: z.literal("assign"), categoryId: z.union([id, z.literal("")]) }),
  z.object({ page: z.number().int().min(1).max(reportLimits.pages), mode: z.literal("not-separator") }),
])

export const drawingInput = z.object({
  fileName: z.string().trim().min(1).max(255),
  fileSize: z.number().int().min(0).max(2_000_000_000),
  pageCount: z.number().int().min(1).max(reportLimits.pages),
  pages: z.array(drawingPageInput).max(reportLimits.pages),
})

/** Một số liệu thiết kế trên bản vẽ, chép nguyên văn (agent chuyên biệt theo hạng mục). */
export const drawingFact = z.object({
  name: z.string().trim().min(1).max(200),
  value: z.string().trim().min(1).max(60),
  unit: z.string().trim().max(20),
  quote: z.string().trim().min(1).max(300),
})
export type DrawingFact = z.infer<typeof drawingFact>

/** Nguồn SL: vùng ô Excel khối lượng (xem `excel-quantities.ts`). */
export const quantityLimits = {
  /** Số vùng ô mỗi hồ sơ. */
  ranges: 60,
  /** Số ô tối đa của một vùng (giữ việc xử lý trên trình duyệt nhẹ). */
  rangeCells: 60_000,
  /** Số liệu mỗi vùng (giới hạn 1 MB của một document Firestore). */
  items: 1500,
  /** Số địa chỉ ô thiếu giá trị được lưu để hiển thị. */
  missingCells: 300,
} as const

export const quantityItem = drawingFact.extend({ cell: z.string().regex(/^[A-Z]{1,3}\d{1,7}$/) })
/** Một số liệu khối lượng: giá trị như Excel hiển thị, chép kèm cả dòng chứa nó (quote) và địa chỉ ô. */
export type QuantityItem = DrawingFact & { cell: string }

/** Lệnh lưu một vùng ô (máy chủ kiểm tra lại: ô nằm trong vùng, giá trị nằm trong câu trích như một số độc lập). */
export const quantityRangeInput = z.object({
  fileName: z.string().trim().min(1).max(255),
  sheet: z.string().trim().min(1).max(100),
  range: z.string().regex(/^[A-Z]{1,3}\d{1,7}:[A-Z]{1,3}\d{1,7}$/, "Vùng ô không hợp lệ."),
  categoryId: id,
  items: z.array(quantityItem).max(quantityLimits.items, `Mỗi vùng tối đa ${quantityLimits.items} số liệu.`),
  missingCells: z.array(z.string().regex(/^[A-Z]{1,3}\d{1,7}$/)).max(quantityLimits.missingCells),
  missingCount: z.number().int().min(0).max(quantityLimits.rangeCells),
})
export type QuantityRangeInput = z.infer<typeof quantityRangeInput>

export type QuantityRange = QuantityRangeInput & { id: string; savedAt: string }
export type QuantityRangeSummary = Omit<QuantityRange, "items"> & { count: number }

const overrides = z.array(drawingOverrideInput).max(reportLimits.overrides)
  .refine((items) => new Set(items.map(({ page }) => page)).size === items.length, "Mỗi trang chỉ có một điều chỉnh.")

export const reportCommand = z.discriminatedUnion("action", [
  z.object({ action: z.literal("create-report"), kind: z.enum(["khu-dan-cu"]), info: reportInfoInput }),
  z.object({ action: z.literal("update-report"), reportId: id, info: reportInfoInput }),
  z.object({ action: z.literal("delete-report"), reportId: id }),
  z.object({
    action: z.literal("save-outline"), reportId: id,
    outline: z.array(reportSectionInput).max(reportLimits.sections, `Đề cương tối đa ${reportLimits.sections} mục.`),
  }),
  z.object({
    action: z.literal("save-categories"), reportId: id,
    categories: z.array(reportCategoryInput).min(1, "Cần ít nhất một hạng mục.").max(reportLimits.categories, `Tối đa ${reportLimits.categories} hạng mục.`),
  }),
  z.object({ action: z.literal("save-drawing"), reportId: id, drawing: drawingInput, overrides }),
  z.object({ action: z.literal("save-drawing-overrides"), reportId: id, drawingId: id, overrides }),
  z.object({ action: z.literal("delete-drawing"), reportId: id, drawingId: id }),
  z.object({
    action: z.literal("save-page-vision"), reportId: id, drawingId: id,
    readings: z.array(z.object({ page: z.number().int().min(1).max(reportLimits.pages), vision: drawingPageInput.shape.vision.unwrap() }))
      .min(1).max(reportLimits.pages),
  }),
  z.object({
    action: z.literal("set-review-finding"), reportId: id, sectionId: id,
    findingId: z.string().regex(/^r\d{1,4}$/), applied: z.boolean(),
  }),
  z.object({ action: z.literal("save-quantity-range"), reportId: id, quantity: quantityRangeInput }),
  z.object({ action: z.literal("delete-quantity-range"), reportId: id, rangeId: id }),
  /** Thông tin dự án đã xác nhận (trang bìa, phần khái quát); giá trị từ khung tên/văn bản phải khớp kết quả agent đã đọc. */
  z.object({ action: z.literal("save-project"), reportId: id, project: projectInfoInput }),
  z.object({ action: z.literal("delete-legal-doc"), reportId: id, docId: id }),
  z.object({ action: z.literal("delete-title-blocks"), reportId: id, drawingId: id }),
  z.object({
    action: z.literal("save-page-router"), reportId: id, drawingId: id,
    results: z.array(z.object({ page: z.number().int().min(1).max(reportLimits.pages), router: drawingPageInput.shape.router.unwrap() }))
      .min(1).max(reportLimits.pages),
  }),
])

export type ReportLocation = z.infer<typeof reportLocationInput>
export type ReportInfo = z.infer<typeof reportInfoInput>
export type ReportCategory = z.infer<typeof reportCategoryInput>
export type ReportSection = z.infer<typeof reportSectionInput>
export type DrawingPage = z.infer<typeof drawingPageInput>
export type PageVision = NonNullable<DrawingPage["vision"]>
export type PageRouter = NonNullable<DrawingPage["router"]>
export type DrawingOverride = z.infer<typeof drawingOverrideInput>
export type DrawingInput = z.infer<typeof drawingInput>
export type ReportCommand = z.infer<typeof reportCommand>

export type ReportDrawing = DrawingInput & {
  id: string
  overrides: DrawingOverride[]
  parsedAt: string
  updatedAt: string
}

export type Report = ReportInfo & {
  id: string
  kind: ReportKind
  ownerUid: string
  outline: ReportSection[]
  categories: ReportCategory[]
  /** Thông tin dự án đang làm (không lấy từ thuyết minh mẫu). */
  project?: ProjectInfo
  createdAt: string
  updatedAt: string
}

export type ReportSummary = Pick<Report, "id" | "kind" | "name" | "location" | "createdAt" | "updatedAt"> & {
  sectionCount: number
  drawingCount: number
}

export type ReportPermissions = { canCreate: boolean; canUpdate: boolean; canDelete: boolean }
export type ReportList = ReportPermissions & { reports: ReportSummary[] }

/** Số liệu đã trích của một trang bản vẽ. */
export type PageFacts = { drawingId: string; page: number; facts: DrawingFact[]; model: string; readAt: string }
export type PageFactsSummary = Omit<PageFacts, "facts"> & { count: number }

/**
 * Kết quả đối chiếu một số liệu trong đoạn văn mẫu:
 * match = khớp nguồn chính; fixed = lệch, đã tự sửa theo nguồn chính (ghi nhật ký, hoàn tác được);
 * conflict = lệch nhưng không tự sửa (lệch ký hiệu/đơn vị, giá trị mẫu cũng có ở nguồn chính nên ghép cặp không chắc chắn,
 * hoặc bản vẽ và Excel lệch nhau), lý do ở `note`; no-source = nguồn chính không có số liệu tương ứng.
 */
export type ReviewFinding = {
  id: string
  start: number
  end: number
  before: string
  description: string
  status: "match" | "fixed" | "conflict" | "no-source"
  /** Lý do không tự sửa (conflict), hoặc giá trị ở nguồn phụ để tham khảo (no-source). */
  note?: string
  after?: string
  applied?: boolean
  /** Nguồn chính: bản vẽ với mục KT, Excel (`origin: "SL"`) với mục SL. */
  source?: FindingSource
  /** Nguồn phụ cùng đại lượng (Excel với mục KT, bản vẽ với mục SL). */
  other?: FindingSource
}

/** Nguồn của một số liệu: trang bản vẽ, hoặc ô Excel (`origin: "SL"`, `drawingId` = mã vùng ô). */
export type FindingSource = {
  drawingId: string; page: number; name: string; value: string; unit: string; quote: string
  origin?: "SL"; sheet?: string; cell?: string
}

export type SectionReview = {
  sectionId: string
  bodyHash: string
  findings: ReviewFinding[]
  factCount: number
  model: string
  reviewedAt: string
  updatedAt: string
}

export type ReportDetail = ReportPermissions & {
  report: Report
  drawings: ReportDrawing[]
  factPages: PageFactsSummary[]
  reviews: SectionReview[]
  /** Vùng ô Excel khối lượng (nguồn SL), không kèm số liệu. */
  quantities: QuantityRangeSummary[]
  /** Văn bản pháp lý đã đọc (nguồn PL), không kèm nội dung từng trang. */
  legalDocs: LegalDocSummary[]
  /** Khung tên các trang bản vẽ đã đọc. */
  titleBlocks: TitleBlockReading[]
  /** Nguồn DD (địa danh – tự nhiên), không kèm nội dung. */
  placeSources: PlaceSourceSummary[]
}
