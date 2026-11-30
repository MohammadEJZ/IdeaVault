import * as React from "react";
import { useEditor, EditorContent, type Editor as TipTapEditor } from "@tiptap/react";
import StarterKit from "@tiptap/starter-kit";
import TaskList from "@tiptap/extension-task-list";
import TaskItem from "@tiptap/extension-task-item";
import Table from "@tiptap/extension-table";
import TableRow from "@tiptap/extension-table-row";
import TableCell from "@tiptap/extension-table-cell";
import TableHeader from "@tiptap/extension-table-header";
import Image from "@tiptap/extension-image";
import Link from "@tiptap/extension-link";
import Placeholder from "@tiptap/extension-placeholder";
import TextAlign from "@tiptap/extension-text-align";
import Underline from "@tiptap/extension-underline";
import {
  AlignCenter,
  AlignLeft,
  AlignRight,
  Bold,
  CheckSquare,
  Code,
  Code2,
  Heading1,
  Heading2,
  Heading3,
  ImagePlus,
  Italic,
  Link2,
  List,
  ListOrdered,
  Minus,
  Quote,
  Redo2,
  Strikethrough,
  Table2,
  Underline as UnderlineIcon,
  Undo2,
} from "lucide-react";
import { cn } from "@/lib/utils";
import { htmlToMd, mdToHtml } from "@/lib/markdown";
import { Tooltip } from "@/components/ui/overlays";
import { t } from "@/lib/i18n";

interface Props {
  initialMarkdown: string;
  onChange: (markdown: string) => void;
  onReady?: (editor: TipTapEditor) => void;
  fontSize: number;
  fontFamily: string;
  placeholder?: string;
  resolveImages: (html: string) => string;
  onAddImage: () => void;
  editable?: boolean;
  /** bump this to force the editor to reload content from markdown */
  revision: number;
}

export function RichText({
  initialMarkdown,
  onChange,
  onReady,
  fontSize,
  fontFamily,
  placeholder,
  resolveImages,
  onAddImage,
  editable = true,
  revision,
}: Props) {
  const onChangeRef = React.useRef(onChange);
  onChangeRef.current = onChange;
  const resolveRef = React.useRef(resolveImages);
  resolveRef.current = resolveImages;
  const skipNext = React.useRef(false);

  const editor = useEditor({
    extensions: [
      StarterKit.configure({ heading: { levels: [1, 2, 3, 4] } }),
      Underline,
      TaskList,
      TaskItem.configure({ nested: true }),
      Table.configure({ resizable: false }),
      TableRow,
      TableHeader,
      TableCell,
      Image.configure({ allowBase64: true, inline: false }),
      Link.configure({ openOnClick: false, autolink: true, HTMLAttributes: { rel: "noopener noreferrer" } }),
      Placeholder.configure({ placeholder: placeholder ?? "" }),
      TextAlign.configure({ types: ["heading", "paragraph"] }),
    ],
    content: resolveRef.current(mdToHtml(initialMarkdown)),
    editable,
    editorProps: {
      attributes: {
        class: "prose-vault bidi focus:outline-none min-h-[40vh]",
        spellcheck: "false",
      },
    },
    onUpdate: ({ editor: ed }) => {
      if (skipNext.current) {
        skipNext.current = false;
        return;
      }
      onChangeRef.current(htmlToMd(ed.getHTML()));
    },
  });

  React.useEffect(() => {
    onReady?.(editor as TipTapEditor);
    return () => {
      // nothing to detach; TipTap manages its own lifecycle
    };
  }, [editor, onReady]);

  // Reload content when a different idea is opened.
  React.useEffect(() => {
    if (!editor) return;
    skipNext.current = true;
    editor.commands.setContent(resolveImages(mdToHtml(initialMarkdown)), false);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [revision]);

  if (!editor) {
    return <div className="h-40 animate-pulse rounded-lg bg-muted/40" />;
  }

  const fontStyle: React.CSSProperties = {
    fontSize: `${fontSize}px`,
    fontFamily:
      fontFamily === "serif"
        ? 'Georgia, "Vazirmatn Variable", serif'
        : fontFamily === "mono"
          ? '"JetBrains Mono", "Cascadia Code", monospace'
          : undefined,
  };

  return (
    <div className="flex min-h-0 flex-1 flex-col">
      <EditorToolbar editor={editor} onAddImage={onAddImage} />
      <div className="min-h-0 flex-1 overflow-y-auto px-1 py-3">
        <div style={fontStyle} onClick={() => editor.commands.focus()}>
          <EditorContent editor={editor} />
        </div>
      </div>
    </div>
  );
}

function EditorToolbar({ editor, onAddImage }: { editor: TipTapEditor; onAddImage: () => void }) {
  const [, force] = React.useReducer((x) => x + 1, 0);
  React.useEffect(() => {
    editor.on("transaction", force);
    return () => {
      editor.off("transaction", force);
    };
  }, [editor]);

  const setLink = () => {
    const prev = editor.getAttributes("link").href as string | undefined;
    const url = window.prompt("Link URL", prev ?? "https://");
    if (url === null) return;
    if (url === "") {
      editor.chain().focus().extendMarkRange("link").unsetLink().run();
      return;
    }
    editor.chain().focus().extendMarkRange("link").setLink({ href: url }).run();
  };

  return (
    <div className="sticky top-0 z-10 flex flex-wrap items-center gap-0.5 rounded-lg border border-border bg-surface/95 px-1 py-1 backdrop-blur">
      <TbBtn active={editor.isActive("bold")} onClick={() => editor.chain().focus().toggleBold().run()} label={t("Bold")} shortcut="Ctrl B">
        <Bold className="h-3.5 w-3.5" />
      </TbBtn>
      <TbBtn active={editor.isActive("italic")} onClick={() => editor.chain().focus().toggleItalic().run()} label={t("Italic")} shortcut="Ctrl I">
        <Italic className="h-3.5 w-3.5" />
      </TbBtn>
      <TbBtn active={editor.isActive("underline")} onClick={() => editor.chain().focus().toggleUnderline().run()} label={t("Underline")} shortcut="Ctrl U">
        <UnderlineIcon className="h-3.5 w-3.5" />
      </TbBtn>
      <TbBtn active={editor.isActive("strike")} onClick={() => editor.chain().focus().toggleStrike().run()} label={t("Strikethrough")}>
        <Strikethrough className="h-3.5 w-3.5" />
      </TbBtn>
      <Divider />
      <TbBtn active={editor.isActive("heading", { level: 1 })} onClick={() => editor.chain().focus().toggleHeading({ level: 1 }).run()} label={t("Heading 1")}>
        <Heading1 className="h-3.5 w-3.5" />
      </TbBtn>
      <TbBtn active={editor.isActive("heading", { level: 2 })} onClick={() => editor.chain().focus().toggleHeading({ level: 2 }).run()} label={t("Heading 2")}>
        <Heading2 className="h-3.5 w-3.5" />
      </TbBtn>
      <TbBtn active={editor.isActive("heading", { level: 3 })} onClick={() => editor.chain().focus().toggleHeading({ level: 3 }).run()} label={t("Heading 3")}>
        <Heading3 className="h-3.5 w-3.5" />
      </TbBtn>
      <Divider />
      <TbBtn active={editor.isActive("bulletList")} onClick={() => editor.chain().focus().toggleBulletList().run()} label={t("Bullet list")}>
        <List className="h-3.5 w-3.5" />
      </TbBtn>
      <TbBtn active={editor.isActive("orderedList")} onClick={() => editor.chain().focus().toggleOrderedList().run()} label={t("Numbered list")}>
        <ListOrdered className="h-3.5 w-3.5" />
      </TbBtn>
      <TbBtn active={editor.isActive("taskList")} onClick={() => editor.chain().focus().toggleTaskList().run()} label={t("Checklist")}>
        <CheckSquare className="h-3.5 w-3.5" />
      </TbBtn>
      <TbBtn active={editor.isActive("blockquote")} onClick={() => editor.chain().focus().toggleBlockquote().run()} label={t("Quote")}>
        <Quote className="h-3.5 w-3.5" />
      </TbBtn>
      <Divider />
      <TbBtn active={editor.isActive("code")} onClick={() => editor.chain().focus().toggleCode().run()} label={t("Inline code")}>
        <Code className="h-3.5 w-3.5" />
      </TbBtn>
      <TbBtn active={editor.isActive("codeBlock")} onClick={() => editor.chain().focus().toggleCodeBlock().run()} label={t("Code block")}>
        <Code2 className="h-3.5 w-3.5" />
      </TbBtn>
      <TbBtn active={editor.isActive("link")} onClick={setLink} label={t("Link")}>
        <Link2 className="h-3.5 w-3.5" />
      </TbBtn>
      <TbBtn active={false} onClick={onAddImage} label={t("Insert image")}>
        <ImagePlus className="h-3.5 w-3.5" />
      </TbBtn>
      <TbBtn
        active={false}
        onClick={() => editor.chain().focus().insertTable({ rows: 3, cols: 3, withHeaderRow: true }).run()}
        label={t("Insert table")}
      >
        <Table2 className="h-3.5 w-3.5" />
      </TbBtn>
      <TbBtn active={false} onClick={() => editor.chain().focus().setHorizontalRule().run()} label={t("Divider")}>
        <Minus className="h-3.5 w-3.5" />
      </TbBtn>
      <Divider />
      <TbBtn active={editor.isActive({ textAlign: "left" })} onClick={() => editor.chain().focus().setTextAlign("left").run()} label={t("Align left")}>
        <AlignLeft className="h-3.5 w-3.5" />
      </TbBtn>
      <TbBtn active={editor.isActive({ textAlign: "center" })} onClick={() => editor.chain().focus().setTextAlign("center").run()} label={t("Align center")}>
        <AlignCenter className="h-3.5 w-3.5" />
      </TbBtn>
      <TbBtn active={editor.isActive({ textAlign: "right" })} onClick={() => editor.chain().focus().setTextAlign("right").run()} label={t("Align right")}>
        <AlignRight className="h-3.5 w-3.5" />
      </TbBtn>
      <div className="ml-auto flex items-center gap-0.5">
        <TbBtn active={false} onClick={() => editor.chain().focus().undo().run()} label={t("Undo")} shortcut="Ctrl Z" disabled={!editor.can().undo()}>
          <Undo2 className="h-3.5 w-3.5" />
        </TbBtn>
        <TbBtn active={false} onClick={() => editor.chain().focus().redo().run()} label={t("Redo")} disabled={!editor.can().redo()}>
          <Redo2 className="h-3.5 w-3.5" />
        </TbBtn>
      </div>
    </div>
  );
}

function TbBtn({
  children,
  onClick,
  active,
  label,
  shortcut,
  disabled,
}: {
  children: React.ReactNode;
  onClick: () => void;
  active?: boolean;
  label: string;
  shortcut?: string;
  disabled?: boolean;
}) {
  return (
    <Tooltip label={label} shortcut={shortcut} delay={600}>
      <button
        type="button"
        onClick={onClick}
        disabled={disabled}
        aria-label={label}
        aria-pressed={active}
        className={cn(
          "flex h-7 w-7 items-center justify-center rounded-md text-muted-foreground transition-colors",
          "hover:bg-accent hover:text-foreground disabled:opacity-35 disabled:hover:bg-transparent",
          active && "bg-primary-soft text-primary"
        )}
      >
        {children}
      </button>
    </Tooltip>
  );
}

function Divider() {
  return <span className="mx-0.5 h-5 w-px bg-border" />;
}
