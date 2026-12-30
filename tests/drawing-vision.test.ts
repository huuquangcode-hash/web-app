import { describe, expect, it } from "vitest"

import { cleanReadings, visionRequest } from "@/features/company/data/drawing-vision"
import { cleanClassifications, classifyRequest } from "@/features/company/data/page-classifier"
import { reportCommand } from "@/features/company/data/report-schema"

describe("drawing-vision", () => {
  it("keeps only readings for requested pages, once each, trimmed", () => {
    const readings = cleanReadings({
      readings: [
        { page: 62, title: "  HẠNG MỤC:   THOÁT NƯỚC MƯA ", drawingCode: "", isSeparator: true },
        { page: 62, title: "trùng", drawingCode: "", isSeparator: false },
        { page: 99, title: "trang không được hỏi", drawingCode: "", isSeparator: false },
        { page: 64, title: "TỔNG MẶT BẰNG THOÁT NƯỚC MƯA", drawingCode: " MBTNM ", isSeparator: false },
      ],
    }, [62, 64])
    expect(readings).toEqual([
      { page: 62, title: "HẠNG MỤC: THOÁT NƯỚC MƯA", drawingCode: "", isSeparator: true },
      { page: 64, title: "TỔNG MẶT BẰNG THOÁT NƯỚC MƯA", drawingCode: "MBTNM", isSeparator: false },
    ])
    expect(cleanReadings({ wrong: true }, [1])).toEqual([])
  })

  it("validates the batch request (size and base64)", () => {
    expect(visionRequest.safeParse({ pages: [{ page: 1, image: "QUJD" }] }).success).toBe(true)
    expect(visionRequest.safeParse({ pages: [{ page: 1, image: "data:image/jpeg;base64,QUJD" }] }).success).toBe(false)
    expect(visionRequest.safeParse({ pages: Array.from({ length: 4 }, (_, index) => ({ page: index + 1, image: "QUJD" })) }).success).toBe(false)
  })

  it("accepts the save-page-vision command", () => {
    expect(reportCommand.safeParse({
      action: "save-page-vision", reportId: "r1", drawingId: "d1",
      readings: [{ page: 62, vision: { title: "HẠNG MỤC: THOÁT NƯỚC MƯA", drawingCode: "", isSeparator: true, model: "m", readAt: "2026-12-29T10:00:00.000Z" } }],
    }).success).toBe(true)
  })

  it("keeps only grounded classifications into known categories", () => {
    const request = classifyRequest.parse({
      categories: [{ id: "giao-thong", name: "Giao thông", keywords: [] }, { id: "thoat-nuoc-mua", name: "Thoát nước mưa", keywords: [] }],
      pages: [
        { page: 2, title: "MẶT CẮT NGANG ĐIỂN HÌNH TUYẾN 1 | KẾT CẤU 1 - MẶT ĐƯỜNG LÀM MỚI", section: "CÁC BẢN VẼ ĐIỂN HÌNH" },
        { page: 7, title: "CỐNG TRÒN D600", section: "CÁC BẢN VẼ ĐIỂN HÌNH" },
        { page: 18, title: "MẶT BẰNG HỐ GA HÀO KỸ THUẬT", section: "CÁC BẢN VẼ ĐIỂN HÌNH" },
        { page: 19, title: "MẶT CẮT I-I | 1/2 MẶT CẮT A-A", section: "CÁC BẢN VẼ ĐIỂN HÌNH" },
      ],
    })
    expect(cleanClassifications({
      results: [
        { page: 2, categoryId: "giao-thong", evidence: "mặt đường làm mới" },
        { page: 2, categoryId: "thoat-nuoc-mua", evidence: "trùng" },
        { page: 7, categoryId: "thoat-nuoc-mua", evidence: "cống thoát nước mưa" }, // căn cứ không có trong tiêu đề
        { page: 18, categoryId: "hao-ky-thuat", evidence: "HÀO KỸ THUẬT" }, // hạng mục ngoài danh sách
        { page: 19, categoryId: "thoat-nuoc-mua", evidence: "CÁC BẢN VẼ ĐIỂN HÌNH" }, // căn cứ lấy từ section, không phải tiêu đề trang
        { page: 99, categoryId: "giao-thong", evidence: "x" },
      ],
    }, request)).toEqual([
      { page: 2, categoryId: "giao-thong", evidence: "mặt đường làm mới" },
      { page: 7, categoryId: "", evidence: "" },
      { page: 18, categoryId: "", evidence: "" },
      { page: 19, categoryId: "", evidence: "" },
    ])
  })

  it("accepts the save-page-router command", () => {
    expect(reportCommand.safeParse({
      action: "save-page-router", reportId: "r1", drawingId: "d1",
      results: [{ page: 2, router: { categoryId: "", evidence: "", model: "m", readAt: "2026-12-29T10:00:00.000Z" } }],
    }).success).toBe(true)
  })
})
