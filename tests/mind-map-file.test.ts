import { describe, expect, it } from "vitest"

import { mindMapCommand } from "@/features/extension/data/mind-map"
import { parseMindMapFile, streamMindMapFile } from "@/features/extension/data/mind-map-file"

async function readStreamText(stream: ReadableStream<Uint8Array>) {
  const reader = stream.getReader()
  const chunks: Uint8Array[] = []
  while (true) {
    const { done, value } = await reader.read()
    if (done) break
    if (value) chunks.push(value)
  }
  const total = chunks.reduce((sum, chunk) => sum + chunk.length, 0)
  const merged = new Uint8Array(total)
  let offset = 0
  for (const chunk of chunks) {
    merged.set(chunk, offset)
    offset += chunk.length
  }
  return new TextDecoder("utf-8").decode(merged)
}

describe("MindFlow .mindmap file import and export", () => {
  it("imports long branch titles (>160 chars) and node colors while automatically stripping embedded images", async () => {
    const longPrompt =
      "2.PROMPT: Tôi cần tạo 1 tính năng điểm danh học sinh trong phân hệ lms. Đường dẫn tôi mong muốn: lms/attendance . Phần hệ là features/lms . Trong đó features/lms/components thuộc lms và features/lms/services là nơi chứa các service để tương tác firebase firestore. Data Họ và tên học viên; mã số; trạng thái điểm danh (vắng/Có mặt/Vắng có phép); ngày điểm danh; môn học điểm danh"
    const sampleJpeg = "data:image/jpeg;base64,/9j/4AAQSkZJRgABAQAAAQABAAD/2wBDAA=="

    const studioPayload = JSON.stringify({
      format: "mindmap",
      version: "1.0",
      generator: "MindFlow Interactive Studio",
      title: "WEBAPP",
      layoutMode: "tree-right",
      theme: "modern",
      root: {
        id: "root",
        text: "WEBAPP",
        isCollapsed: false,
        children: [
          {
            id: "node-long",
            text: longPrompt,
            color: "#9333EA",
            children: [],
          },
          {
            id: "node-img",
            text: "Quy trình tạo ra sản phẩm",
            color: "#E11D48",
            image: sampleJpeg,
            children: [],
          },
          {
            id: "node-bad-color",
            text: "Nhánh màu không hợp lệ",
            color: "not-a-hex",
            children: [],
          },
        ],
      },
    })

    const parsed = parseMindMapFile(studioPayload)
    expect(parsed.title).toBe("WEBAPP")
    expect(parsed.layout).toBe("right")
    expect(parsed.branches).toHaveLength(3)
    expect(parsed.branches[0].title).toBe(longPrompt)
    expect(parsed.branches[0].color).toBe("#9333EA")
    expect(parsed.branches[1].color).toBe("#E11D48")
    // Embedded images and invalid colors are stripped automatically
    expect("image" in parsed.branches[1]).toBe(false)
    expect(parsed.branches[2].color).toBeUndefined()

    const cmd = mindMapCommand.safeParse({ action: "create", input: parsed })
    expect(cmd.success).toBe(true)

    const exportedText = await readStreamText(streamMindMapFile(parsed))
    const reimported = parseMindMapFile(exportedText)
    expect(reimported.branches[0].title).toBe(longPrompt)
    expect(reimported.branches[0].color).toBe("#9333EA")
    expect("image" in reimported.branches[1]).toBe(false)
  })
})
