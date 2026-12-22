import { z } from "zod"

export const companyFileCategories = {
  "hop-dong": "Hợp đồng & phụ lục",
  "khao-sat": "Hồ sơ khảo sát",
  "thiet-ke-giao-thong": "Thiết kế giao thông",
  "thiet-ke-htkt": "Thiết kế hạ tầng kỹ thuật",
  "tham-dinh": "Thẩm tra & thẩm định",
  "ban-giao": "Hồ sơ bàn giao",
  "thanh-toan": "Thanh toán & quyết toán",
  khac: "Tài liệu khác",
} as const

export const companyFileKinds = {
  "drive-file": "Tệp Google Drive",
  "drive-folder": "Thư mục Google Drive",
  "external-link": "Liên kết ngoài",
} as const

export type CompanyFileCategory = keyof typeof companyFileCategories
export type CompanyFileKind = keyof typeof companyFileKinds

const driveFileIdPattern = /^[a-zA-Z0-9_-]{10,128}$/
const driveAccountIdPattern = /^[a-f0-9]{64}$/

/** Extracts a Google Drive file/folder ID from common drive.google.com or docs.google.com HTTPS URLs. */
export function parseGoogleDriveReference(rawUrl: string): { kind: CompanyFileKind; driveFileId: string | null } {
  const parsed = URL.parse(rawUrl.trim())
  if (!parsed || parsed.protocol !== "https:") return { kind: "external-link", driveFileId: null }

  const host = parsed.hostname.toLowerCase()
  if (host === "drive.google.com") {
    const folderMatch = parsed.pathname.match(/\/folders\/([a-zA-Z0-9_-]{10,128})/)
    if (folderMatch) return { kind: "drive-folder", driveFileId: folderMatch[1] }

    const fileMatch = parsed.pathname.match(/\/file\/d\/([a-zA-Z0-9_-]{10,128})/)
    if (fileMatch) return { kind: "drive-file", driveFileId: fileMatch[1] }

    const queryId = parsed.searchParams.get("id")
    if (queryId && driveFileIdPattern.test(queryId)) return { kind: "drive-file", driveFileId: queryId }
  }

  if (host === "docs.google.com") {
    const docMatch = parsed.pathname.match(/\/(?:document|spreadsheets|presentation|forms)\/d\/([a-zA-Z0-9_-]{10,128})/)
    if (docMatch) return { kind: "drive-file", driveFileId: docMatch[1] }
  }

  return { kind: "external-link", driveFileId: null }
}

const httpsUrl = z.url("Đường dẫn tệp không hợp lệ.")
  .max(2048, "Đường dẫn tối đa 2048 ký tự.")
  .refine((value) => URL.parse(value)?.protocol === "https:", "Đường dẫn phải dùng giao thức HTTPS.")

export const companyFileRefInput = z.object({
  title: z.string().trim().min(1, "Nhập tên hồ sơ hoặc tệp.").max(180, "Tên tối đa 180 ký tự."),
  category: z.enum(Object.keys(companyFileCategories) as [CompanyFileCategory, ...CompanyFileCategory[]]),
  url: httpsUrl,
  documentCode: z.string().trim().max(80, "Mã hiệu hồ sơ tối đa 80 ký tự.").default(""),
  revision: z.string().trim().max(40, "Phiên bản tối đa 40 ký tự.").default(""),
  note: z.string().trim().max(500, "Ghi chú tối đa 500 ký tự.").default(""),
  driveAccountId: z.string().regex(driveAccountIdPattern, "Mã tài khoản Google Drive không hợp lệ.").optional(),
  driveFileId: z.string().regex(driveFileIdPattern, "Mã tệp Google Drive không hợp lệ.").optional(),
  mimeType: z.string().trim().max(160).optional(),
})

export type CompanyFileRefInput = z.infer<typeof companyFileRefInput>

export type CompanyFileRef = CompanyFileRefInput & {
  id: string
  kind: CompanyFileKind
  createdAt: string
  updatedAt: string
  createdBy: string
}
