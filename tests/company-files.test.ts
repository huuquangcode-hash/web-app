import { describe, expect, it } from "vitest"

import { companyFileRefInput, parseGoogleDriveReference } from "@/features/company/data/company-files"

describe("COMPANY Google Drive file references", () => {
  it("detects Google Drive files, folders, Docs URLs, and external links", () => {
    expect(parseGoogleDriveReference("https://drive.google.com/drive/folders/1AbCdEfGhIjKlMnOpQrStUv")).toEqual({
      kind: "drive-folder",
      driveFileId: "1AbCdEfGhIjKlMnOpQrStUv",
    })
    expect(parseGoogleDriveReference("https://drive.google.com/file/d/1XyZ9876543210AbCdEf/view?usp=sharing")).toEqual({
      kind: "drive-file",
      driveFileId: "1XyZ9876543210AbCdEf",
    })
    expect(parseGoogleDriveReference("https://drive.google.com/open?id=1OpenId1234567890")).toEqual({
      kind: "drive-file",
      driveFileId: "1OpenId1234567890",
    })
    expect(parseGoogleDriveReference("https://docs.google.com/spreadsheets/d/1SheetId1234567890/edit#gid=0")).toEqual({
      kind: "drive-file",
      driveFileId: "1SheetId1234567890",
    })
    expect(parseGoogleDriveReference("https://example.com/files/contract.pdf")).toEqual({
      kind: "external-link",
      driveFileId: null,
    })
  })

  it("validates HTTPS URLs and metadata constraints via companyFileRefInput", () => {
    const ok = companyFileRefInput.safeParse({
      title: "Hồ sơ TKBVTC - Thoát nước mưa",
      category: "thiet-ke-htkt",
      url: "https://drive.google.com/drive/folders/1AbCdEfGhIjKlMnOpQrStUv",
      documentCode: "HTKT-TNM-01",
      revision: "Rev.02",
    })
    expect(ok.success).toBe(true)

    const httpUrl = companyFileRefInput.safeParse({
      title: "Hợp đồng",
      category: "hop-dong",
      url: "http://drive.google.com/file/d/1AbCdEfGhIjKlMnOpQrStUv/view",
    })
    expect(httpUrl.success).toBe(false)

    const invalidCategory = companyFileRefInput.safeParse({
      title: "Hợp đồng",
      category: "unknown",
      url: "https://drive.google.com/file/d/1AbCdEfGhIjKlMnOpQrStUv/view",
    })
    expect(invalidCategory.success).toBe(false)
  })
})
