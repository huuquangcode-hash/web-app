import {
  AlignmentType, BorderStyle, Document, Header, LineRuleType, PageNumber, Paragraph, Table, TableCell, TableRow, TextRun, WidthType,
  type IBorderOptions, type IRunOptions,
} from "docx"

import { referenceLabel, referenceNumbers, referenceText, type PlaceSourceSummary } from "../data/place-sources"
import { projectFields, type ProjectFieldKey, type ProjectInfo } from "../data/project-info"
import type { Report } from "../data/report-schema"
import { templateDraft, type DraftParagraph, type SectionDraft } from "../data/section-draft"

/**
 * Xuất thuyết minh ra Word (.docx) theo thể thức Nghị định 30/2020/NĐ-CP đã chốt: Times New Roman 14 pt, giãn dòng 1,5,
 * cách đoạn 6 pt, thụt đầu dòng 1 cm; khổ A4, lề trên/dưới 20 mm, trái 30 mm, phải 15 mm; có trang bìa; số trang ở giữa đầu
 * trang từ trang thứ hai của phần nội dung. Phần cần bổ sung: chữ đỏ FF0000 nghiêng; mục 🔴 có tiêu đề đỏ đậm.
 * Toàn bộ văn bản là Unicode.
 */

const font = "Times New Roman"
const size = 28 // nửa point: 14 pt
const red = "FF0000"
const mm = (value: number) => Math.round((value / 25.4) * 1440)
const page = {
  size: { width: 11906, height: 16838 },
  margin: { top: mm(20), bottom: mm(20), left: mm(30), right: mm(15), header: mm(10), footer: mm(10) },
}
const bodySpacing = { line: 360, lineRule: LineRuleType.AUTO, after: 120 }
const firstLineIndent = 567 // 1 cm

const run = (text: string, options: Omit<IRunOptions, "text"> = {}) => new TextRun({ text, font, size, ...options })
const flagged = (text: string, options: Omit<IRunOptions, "text"> = {}) => run(text, { ...options, color: red, italics: true })

function centered(children: TextRun[], after = 120) {
  return new Paragraph({ alignment: AlignmentType.CENTER, spacing: { line: 300, lineRule: LineRuleType.AUTO, after }, children })
}

/** Giá trị thông tin dự án; thiếu thì ghi chỗ cần bổ sung bằng chữ đỏ nghiêng. */
function projectRun(project: ProjectInfo, key: ProjectFieldKey, options: Omit<IRunOptions, "text"> = {}, upper = false) {
  const value = project[key]?.value
  return value ? run(upper ? value.toLocaleUpperCase("vi-VN") : value, options) : flagged(`[Bổ sung ${projectFields[key].toLocaleLowerCase("vi-VN")}]`, options)
}

const noBorder: IBorderOptions = { style: BorderStyle.NONE, size: 0, color: "FFFFFF" }
const noBorders = { top: noBorder, bottom: noBorder, left: noBorder, right: noBorder, insideHorizontal: noBorder, insideVertical: noBorder }

function signatureCell(title: string, name: TextRun) {
  return new TableCell({
    width: { size: 50, type: WidthType.PERCENTAGE },
    borders: { top: noBorder, bottom: noBorder, left: noBorder, right: noBorder },
    children: [
      centered([run(title, { bold: true })], 0),
      centered([run("(Ký, ghi rõ họ tên, đóng dấu)", { italics: true, size: 26 })], 1800),
      centered([name], 0),
    ],
  })
}

function coverPage(project: ProjectInfo) {
  const designPhase = project.designPhase?.value
  return [
    centered([projectRun(project, "investor", { bold: true }, true)]),
    centered([projectRun(project, "consultant", { bold: true }, true)], 2400),
    centered([run("THUYẾT MINH", { bold: true, size: 40 })]),
    centered([designPhase ? run(designPhase.toLocaleUpperCase("vi-VN"), { bold: true, size: 32 }) : flagged("[Bổ sung bước thiết kế]", { bold: true, size: 32 })], 1200),
    centered([run("CÔNG TRÌNH: ", { bold: true }), projectRun(project, "projectName", { bold: true }, true)]),
    centered([run("ĐỊA ĐIỂM: ", { bold: true }), projectRun(project, "location")], 2400),
    new Table({
      width: { size: 100, type: WidthType.PERCENTAGE },
      borders: noBorders,
      rows: [new TableRow({
        children: [
          signatureCell("ĐẠI DIỆN CHỦ ĐẦU TƯ", projectRun(project, "investor", { bold: true }, true)),
          signatureCell("ĐƠN VỊ TƯ VẤN THIẾT KẾ", projectRun(project, "consultant", { bold: true }, true)),
        ],
      })],
    }),
    centered([run("……………, tháng …… năm ……", { italics: true })], 0),
  ]
}

function documentHeading(project: ProjectInfo) {
  const designPhase = project.designPhase?.value
  return [
    centered([run("CỘNG HÒA XÃ HỘI CHỦ NGHĨA VIỆT NAM", { bold: true, size: 26 })], 0),
    centered([run("Độc lập - Tự do - Hạnh phúc", { bold: true, underline: {} })], 480),
    centered([run("THUYẾT MINH ", { bold: true, size: 32 }),
      designPhase ? run(designPhase.toLocaleUpperCase("vi-VN"), { bold: true, size: 32 }) : flagged("[Bổ sung bước thiết kế]", { bold: true, size: 32 })]),
    centered([run("CÔNG TRÌNH: ", { bold: true }), projectRun(project, "projectName", { bold: true }, true)], 360),
  ]
}

function headingParagraph(section: Report["outline"][number], missing: boolean) {
  const text = [section.number, section.title].filter(Boolean).join(" ")
  const options: Omit<IRunOptions, "text"> = { bold: true, italics: section.level >= 3, ...(missing && { color: red }) }
  return new Paragraph({
    keepNext: true,
    alignment: AlignmentType.JUSTIFIED,
    spacing: { ...bodySpacing, before: section.level <= 2 ? 120 : 60 },
    children: [run(text, options)],
  })
}

/** `label`: số trích dẫn của đoạn DD (vd. "[1, 2]"), ghi cuối đoạn. */
function bodyParagraph({ runs }: DraftParagraph, label = "") {
  return new Paragraph({
    alignment: AlignmentType.JUSTIFIED,
    spacing: bodySpacing,
    indent: { firstLine: firstLineIndent },
    children: [
      ...runs.map(({ text, bold, italic, flag }) => (flag ? flagged : run)(text, { bold: Boolean(bold), italics: Boolean(italic) || Boolean(flag) })),
      ...(label ? [run(` ${label}`)] : []),
    ],
  })
}

/** Danh mục tài liệu tham khảo cuối thuyết minh, theo thứ tự trích lần đầu. */
function bibliography(numbers: ReadonlyMap<string, number>, sources: readonly PlaceSourceSummary[]) {
  if (!numbers.size) return []
  const byId = new Map(sources.map((source) => [source.id, source]))
  const entries = [...numbers].sort((a, b) => a[1] - b[1]).flatMap(([id, number]) => byId.get(id) ? [[number, byId.get(id)!] as const] : [])
  return [
    new Paragraph({ keepNext: true, alignment: AlignmentType.CENTER, spacing: { ...bodySpacing, before: 240 }, children: [run("TÀI LIỆU THAM KHẢO", { bold: true })] }),
    ...entries.map(([number, source]) => new Paragraph({
      alignment: AlignmentType.JUSTIFIED,
      spacing: bodySpacing,
      indent: { left: firstLineIndent, hanging: firstLineIndent },
      children: [run(`[${number}] ${referenceText(source)}`)],
    })),
  ]
}

/** Nội dung một mục: bản soạn đã lưu; mục chưa soạn mà có văn mẫu thì chép văn mẫu tô đỏ để không mất ý. */
function sectionContent(section: Report["outline"][number], draft: SectionDraft | undefined) {
  if (draft) return draft.paragraphs
  return templateDraft("template-flagged", section.body ?? "")
}

export function buildReportDocument(
  report: Pick<Report, "outline" | "project">, drafts: ReadonlyMap<string, SectionDraft>, sources: readonly PlaceSourceSummary[] = [],
) {
  const project = report.project ?? {}
  const numbers = referenceNumbers(report.outline, drafts, new Set(sources.map(({ id }) => id)))
  const body: (Paragraph | Table)[] = [...documentHeading(project)]
  for (const section of report.outline) {
    const draft = drafts.get(section.id)
    const missing = draft?.mode === "missing-drawing" || draft?.mode === "missing-quantities"
    body.push(headingParagraph(section, missing))
    for (const paragraph of sectionContent(section, draft)) body.push(bodyParagraph(paragraph, referenceLabel(paragraph.refs, numbers)))
  }
  body.push(...bibliography(numbers, sources))
  return new Document({
    creator: "Hữu Quang's Home",
    title: project.projectName?.value ? `Thuyết minh - ${project.projectName.value}` : "Thuyết minh",
    styles: { default: { document: { run: { font, size }, paragraph: { spacing: bodySpacing } } } },
    sections: [
      { properties: { page, verticalAlign: "center" }, children: coverPage(project) },
      {
        properties: { page: { ...page, pageNumbers: { start: 1 } }, titlePage: true },
        headers: {
          first: new Header({ children: [] }),
          default: new Header({ children: [new Paragraph({ alignment: AlignmentType.CENTER, children: [new TextRun({ children: [PageNumber.CURRENT], font, size: 26 })] })] }),
        },
        children: body,
      },
    ],
  })
}

/** Tạo file Word trên trình duyệt và tải về. */
export async function downloadReportDocx(
  report: Pick<Report, "name" | "outline" | "project">, drafts: ReadonlyMap<string, SectionDraft>, sources: readonly PlaceSourceSummary[] = [],
) {
  const { Packer } = await import("docx")
  const blob = await Packer.toBlob(buildReportDocument(report, drafts, sources))
  const url = URL.createObjectURL(blob)
  const link = document.createElement("a")
  link.href = url
  link.download = `Thuyet minh - ${report.name.replace(/[\\/:*?"<>|]+/g, " ").trim().slice(0, 120) || "khu dan cu"}.docx`
  document.body.append(link)
  link.click()
  link.remove()
  setTimeout(() => URL.revokeObjectURL(url), 10_000)
}
