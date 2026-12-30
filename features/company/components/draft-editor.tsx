"use client"

import { Extension, Mark, mergeAttributes } from "@tiptap/core"
import { EditorContent, useEditor, useEditorState } from "@tiptap/react"
import StarterKit from "@tiptap/starter-kit"
import { BoldIcon, EraserIcon, HighlighterIcon, ItalicIcon, Redo2Icon, Undo2Icon } from "lucide-react"

import { Button } from "@/components/ui/button"
import { cn } from "@/lib/utils"

import { docToDraft, draftToDoc, type EditorNode } from "../data/draft-doc"
import type { DraftParagraph } from "../data/section-draft"

/** Dấu "cần bổ sung/kiểm tra": chữ đỏ FF0000 nghiêng, giữ ghi chú lý do (hiện khi rê chuột). */
const Flag = Mark.create({
  name: "flag",
  inclusive: false,
  addAttributes() {
    return {
      note: {
        default: null,
        parseHTML: (element) => element.getAttribute("data-note"),
        renderHTML: (attributes) => attributes.note ? { "data-note": attributes.note, title: attributes.note } : {},
      },
    }
  },
  parseHTML() {
    return [{ tag: "span[data-flag]" }]
  },
  renderHTML({ HTMLAttributes }) {
    return ["span", mergeAttributes(HTMLAttributes, { "data-flag": "", class: "italic text-[#FF0000]" }), 0]
  },
})

/** Nguồn DD của đoạn (giữ khi sửa) và nhãn [n] chỉ để hiển thị. */
const ParagraphRefs = Extension.create({
  name: "paragraphRefs",
  addGlobalAttributes() {
    return [{
      types: ["paragraph"],
      attributes: {
        refs: {
          default: null,
          parseHTML: (element) => element.getAttribute("data-refs")?.split(",").filter(Boolean) ?? null,
          renderHTML: (attributes) => Array.isArray(attributes.refs) && attributes.refs.length ? { "data-refs": attributes.refs.join(",") } : {},
        },
        refLabel: {
          default: null,
          parseHTML: (element) => element.getAttribute("data-ref-label"),
          renderHTML: (attributes) => attributes.refLabel ? { "data-ref-label": attributes.refLabel } : {},
        },
      },
    }]
  },
})

const extensions = [
  StarterKit.configure({
    heading: false, bulletList: false, orderedList: false, listItem: false, listKeymap: false, blockquote: false,
    codeBlock: false, code: false, horizontalRule: false, strike: false, link: false, underline: false,
  }),
  Flag,
  ParagraphRefs,
]

/**
 * Editor nội dung một mục (TipTap). Chỉ có đoạn văn, đậm, nghiêng và tô đỏ "cần bổ sung".
 * Cha đặt `key` theo mục và phiên bản bản soạn để nạp lại nội dung khi đổi mục hoặc soạn lại.
 */
export function DraftEditor({ initial, editable, onChange, refLabel }: {
  initial: readonly DraftParagraph[]
  editable: boolean
  onChange: (paragraphs: DraftParagraph[]) => void
  /** Nhãn trích dẫn của một đoạn DD, vd. "[1, 2]". */
  refLabel?: (refs: readonly string[]) => string
}) {
  const editor = useEditor({
    extensions,
    content: draftToDoc(initial, refLabel),
    editable,
    immediatelyRender: false,
    editorProps: {
      attributes: {
        class: "min-h-64 max-h-[70vh] overflow-y-auto rounded-md border bg-background px-4 py-3 text-[15px] leading-relaxed outline-none " +
          "focus-visible:ring-2 focus-visible:ring-ring [&_p]:mb-2 [&_p]:text-justify [&_p]:indent-6 " +
          "[&_p[data-ref-label]]:after:ml-1 [&_p[data-ref-label]]:after:text-xs [&_p[data-ref-label]]:after:text-sky-700 " +
          "[&_p[data-ref-label]]:after:content-[attr(data-ref-label)] dark:[&_p[data-ref-label]]:after:text-sky-300",
      },
    },
    onUpdate: ({ editor: current }) => onChange(docToDraft(current.getJSON() as EditorNode)),
  })
  const state = useEditorState({
    editor,
    selector: ({ editor: current }) => current ? {
      bold: current.isActive("bold"), italic: current.isActive("italic"), flag: current.isActive("flag"),
      undo: current.can().undo(), redo: current.can().redo(),
    } : null,
  })

  if (!editor || !state) return <div className="min-h-64 rounded-md border bg-muted/30" />

  const tool = (label: string, active: boolean, disabled: boolean, onClick: () => void, icon: React.ReactNode) => (
    <Button type="button" size="xs" variant={active ? "secondary" : "ghost"} title={label} aria-label={label} aria-pressed={active}
      disabled={!editable || disabled} onClick={onClick}>
      {icon}
    </Button>
  )

  return (
    <div className="space-y-1.5">
      <div className={cn("flex flex-wrap items-center gap-1 rounded-md border bg-muted/30 p-1", !editable && "opacity-60")}>
        {tool("Đậm", state.bold, false, () => editor.chain().focus().toggleBold().run(), <BoldIcon />)}
        {tool("Nghiêng", state.italic, false, () => editor.chain().focus().toggleItalic().run(), <ItalicIcon />)}
        <span className="mx-1 h-4 w-px bg-border" />
        {tool("Tô đỏ: cần bổ sung/kiểm tra", state.flag, false,
          () => editor.chain().focus().setMark("flag", { note: "Người dùng đánh dấu cần bổ sung." }).run(), <HighlighterIcon className="text-[#FF0000]" />)}
        {tool("Bỏ tô đỏ (đã kiểm tra)", false, !state.flag && editor.state.selection.empty, () => editor.chain().focus().unsetMark("flag").run(), <EraserIcon />)}
        <span className="mx-1 h-4 w-px bg-border" />
        {tool("Hoàn tác", false, !state.undo, () => editor.chain().focus().undo().run(), <Undo2Icon />)}
        {tool("Làm lại", false, !state.redo, () => editor.chain().focus().redo().run(), <Redo2Icon />)}
      </div>
      <EditorContent editor={editor} />
    </div>
  )
}
