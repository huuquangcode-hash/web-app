import "server-only"

import { AlignmentType, Document, Header, HeadingLevel, LevelFormat, Packer, PageNumber, Paragraph, TableOfContents, TextRun } from "docx"

import { maxMindMapDepth, mindOutline, type MindMap } from "../data/mind-map"

const headings = Array.from({ length: maxMindMapDepth }, (_, index) => `Heading${index + 1}`)
const font = { font: "Times New Roman", color: "000000", size: 26 }
const twips = (mm: number) => Math.round(mm * 1440 / 25.4)
const outlineNumbering = "mind-map-outline"
const bodyParagraph = (text: string) => new Paragraph({
  text, alignment: AlignmentType.JUSTIFIED,
  indent: { firstLine: twips(10) },
  spacing: { after: 120, line: 300 },
})
const headingStyle = (level: number) => ({
  run: { ...font, bold: true, size: level === 0 ? 28 : 26 },
  paragraph: { outlineLevel: level, keepNext: true, keepLines: true, spacing: { before: 160, after: 100 } },
})

export function createMindMapWord(map: MindMap) {
  const outline = mindOutline(map.branches)
  const hasHeadings = outline.some(({ heading }) => heading !== null)
  const document = new Document({
    title: map.title,
    features: { updateFields: true },
    styles: {
      default: {
        document: { run: font, paragraph: { spacing: { after: 120, line: 300 } } },
        title: { run: { ...font, size: 28, bold: true }, paragraph: { alignment: AlignmentType.CENTER, spacing: { before: 0, after: 240 }, keepNext: true } },
        heading1: headingStyle(0), heading2: headingStyle(1), heading3: headingStyle(2),
        heading4: headingStyle(3), heading5: headingStyle(4), heading6: headingStyle(5),
      },
      paragraphStyles: [
        ...headings.slice(6).map((id, index) => ({
          id, name: `Heading ${index + 7}`, basedOn: "Normal", next: "Normal", quickFormat: true,
          ...headingStyle(index + 6),
        })),
        ...headings.map((_, level) => ({
          id: `TOC${level + 1}`, name: `toc ${level + 1}`, basedOn: "Normal",
          run: font, paragraph: { indent: { left: level * 160 }, spacing: { after: 60, line: 300 } },
        })),
      ],
    },
    numbering: {
      config: [{
        reference: outlineNumbering,
        levels: headings.map((_, level) => ({
          level, format: level === 0 ? LevelFormat.UPPER_ROMAN : LevelFormat.DECIMAL,
          text: level === 0 ? "%1." : Array.from({ length: level }, (_, index) => `%${index + 2}`).join(".") + ".",
          alignment: AlignmentType.LEFT,
          style: { paragraph: { indent: { left: 480 + level * 320, hanging: 480 } } },
        })),
      }],
    },
    sections: [{
      properties: {
        titlePage: true,
        page: {
          size: { width: twips(210), height: twips(297) },
          margin: { top: twips(20), bottom: twips(20), left: twips(30), right: twips(20), header: twips(10) },
          pageNumbers: { start: 1 },
        },
      },
      headers: {
        first: new Header({ children: [new Paragraph("")] }),
        default: new Header({ children: [
          new Paragraph({ alignment: AlignmentType.CENTER, children: [new TextRun({ ...font, children: [PageNumber.CURRENT] })] }),
        ] }),
      },
      children: [
        new Paragraph({ heading: HeadingLevel.TITLE, text: map.title }),
        ...(hasHeadings ? [
          new Paragraph({
            alignment: AlignmentType.CENTER, keepNext: true, spacing: { before: 0, after: 120 },
            children: [new TextRun({ ...font, size: 28, bold: true, text: "MỤC LỤC" })],
          }),
          new TableOfContents("Mục lục", { hyperlink: true, headingStyleRange: `1-${maxMindMapDepth}`, beginDirty: true }),
        ] : []),
        ...outline.flatMap(({ branch, heading }) => [
          heading
            ? new Paragraph({ style: headings[heading.depth - 1], text: branch.title, numbering: { reference: outlineNumbering, level: heading.depth - 1 } })
            : bodyParagraph(branch.title.trimStart()),
          ...branch.body.split(/\r?\n/).filter(Boolean).map(bodyParagraph),
        ]),
      ],
    }],
  })
  return Packer.toArrayBuffer(document)
}
