import type { DraftParagraph, DraftRun } from "./section-draft"

/**
 * Chuyển nội dung một mục giữa dạng lưu trữ (đoạn → run) và tài liệu JSON của editor TipTap.
 * Chỉ dùng đoạn văn, chữ đậm, nghiêng và dấu "cần bổ sung" (flag, tô đỏ nghiêng); mọi định dạng khác bị bỏ.
 */

type Mark = { type: string; attrs?: Record<string, unknown> }
export type EditorNode = { type: string; text?: string; marks?: Mark[]; content?: EditorNode[]; attrs?: Record<string, unknown> }

/** `label` cho biết nhãn trích dẫn của đoạn (vd. "[1, 2]") để editor hiển thị; nhãn không được lưu lại. */
export function draftToDoc(paragraphs: readonly DraftParagraph[], label: (refs: readonly string[]) => string = () => ""): EditorNode {
  const content = paragraphs.map(({ runs, refs }) => {
    const nodes = runs.filter(({ text }) => text).map((run) => {
      const marks: Mark[] = []
      if (run.bold) marks.push({ type: "bold" })
      if (run.italic) marks.push({ type: "italic" })
      if (run.flag) marks.push({ type: "flag", attrs: { note: run.note ?? null } })
      return { type: "text", text: run.text, ...(marks.length && { marks }) }
    })
    const attrs = refs?.length ? { attrs: { refs: [...refs], refLabel: label(refs) || null } } : {}
    return { type: "paragraph", ...attrs, ...(nodes.length && { content: nodes }) }
  })
  return { type: "doc", content: content.length ? content : [{ type: "paragraph" }] }
}

const sameFormat = (a: DraftRun, b: DraftRun) =>
  Boolean(a.bold) === Boolean(b.bold) && Boolean(a.italic) === Boolean(b.italic) && Boolean(a.flag) === Boolean(b.flag) && a.note === b.note

/** Đoạn trống bị bỏ; xuống dòng mềm trong đoạn được tách thành đoạn mới; run liền nhau cùng định dạng được gộp. */
export function docToDraft(doc: EditorNode): DraftParagraph[] {
  const paragraphs: DraftParagraph[] = []
  const visit = (node: EditorNode) => {
    if (node.type !== "paragraph") {
      for (const child of node.content ?? []) visit(child)
      return
    }
    let runs: DraftRun[] = []
    const refs = Array.isArray(node.attrs?.refs) ? (node.attrs.refs as unknown[]).filter((ref): ref is string => typeof ref === "string") : []
    const flush = () => {
      const trimmed = trimRuns(runs)
      if (trimmed.length) paragraphs.push({ runs: trimmed, ...(refs.length && { refs }) })
      runs = []
    }
    for (const child of node.content ?? []) {
      if (child.type === "hardBreak") {
        flush()
        continue
      }
      if (child.type !== "text" || !child.text) continue
      const marks = child.marks ?? []
      const flag = marks.find(({ type }) => type === "flag")
      const note = typeof flag?.attrs?.note === "string" && flag.attrs.note ? flag.attrs.note.slice(0, 300) : undefined
      const run: DraftRun = {
        text: child.text,
        ...(marks.some(({ type }) => type === "bold") && { bold: true }),
        ...(marks.some(({ type }) => type === "italic") && { italic: true }),
        ...(flag && { flag: true }),
        ...(flag && note && { note }),
      }
      const previous = runs.at(-1)
      if (previous && sameFormat(previous, run)) previous.text += run.text
      else runs.push(run)
    }
    flush()
  }
  visit(doc)
  return paragraphs
}

function trimRuns(runs: DraftRun[]): DraftRun[] {
  const result = runs.map((run) => ({ ...run }))
  while (result.length && !result[0].text.trim()) result.shift()
  while (result.length && !result.at(-1)!.text.trim()) result.pop()
  if (!result.length) return []
  result[0].text = result[0].text.replace(/^\s+/, "")
  result[result.length - 1].text = result[result.length - 1].text.replace(/\s+$/, "")
  return result
}
