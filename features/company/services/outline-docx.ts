import type { DocBlock } from "../data/outline-import"

/** Đọc các đoạn của file Word mẫu trên trình duyệt (file không gửi lên máy chủ). */
export async function readDocxBlocks(file: File): Promise<DocBlock[]> {
  const mammoth = await import("mammoth")
  const { value: html } = await mammoth.convertToHtml({ arrayBuffer: await file.arrayBuffer() })
  const document = new DOMParser().parseFromString(html, "text/html")
  return [...document.body.querySelectorAll("h1, h2, h3, h4, h5, h6, p, li")]
    // Bỏ đoạn nằm trong bảng: đề cương chỉ lấy từ tiêu đề và đoạn văn ngoài bảng.
    .filter((element) => !element.closest("table"))
    .map((element) => {
      const heading = /^H([1-6])$/.exec(element.tagName)
      // Mục danh sách lồng nhau: chỉ lấy chữ của chính mục, không lặp lại chữ của danh sách con.
      const own = element.cloneNode(true) as Element
      own.querySelectorAll("ol, ul").forEach((list) => list.remove())
      return { headingLevel: heading ? Number(heading[1]) : null, text: own.textContent ?? "" }
    })
}
