"use client";

import { useEffect, useRef } from "react";
import { EditorContent, useEditor } from "@tiptap/react";
import StarterKit from "@tiptap/starter-kit";
import { Bold, Italic } from "lucide-react";
import { sanitizeHtml } from "@/lib/text";

/** Editor prosa (Tiptap). value adalah HTML; onChange dipanggil setiap kali isi diubah penulis. */
export function ProseEditor({
  value,
  onChange,
  editable = true,
}: {
  value: string;
  onChange?: (html: string) => void;
  editable?: boolean;
}) {
  const lastEmitted = useRef(value);
  const onChangeRef = useRef(onChange);
  useEffect(() => {
    onChangeRef.current = onChange;
  }, [onChange]);

  const editor = useEditor({
    extensions: [StarterKit],
    content: value,
    editable,
    immediatelyRender: false,
    editorProps: { attributes: { class: "prose-novel min-h-[40vh] px-1 py-2" } },
    onUpdate: ({ editor }) => {
      // Hanya perubahan dari penulis (editor sedang fokus); normalisasi otomatis Tiptap saat dimuat diabaikan.
      if (!editor.isFocused) return;
      const html = editor.getHTML();
      if (html === lastEmitted.current) return;
      lastEmitted.current = html;
      onChangeRef.current?.(html);
    },
  });

  // Isi diganti dari luar (mis. hasil revisi AI) -> perbarui editor tanpa memicu onChange.
  useEffect(() => {
    if (editor && value !== lastEmitted.current) {
      editor.commands.setContent(value, { emitUpdate: false });
      lastEmitted.current = value;
    }
  }, [editor, value]);

  useEffect(() => {
    editor?.setEditable(editable);
  }, [editor, editable]);

  return (
    <div>
      {editable && (
        <div className="sticky top-[var(--chapter-header-h,5.5rem)] z-[5] mb-2 flex gap-1 rounded-md bg-zinc-900/95 py-1 backdrop-blur">
          <button
            type="button"
            onClick={() => editor?.chain().focus().toggleBold().run()}
            className={`rounded p-1.5 ${editor?.isActive("bold") ? "bg-zinc-700 text-white" : "text-zinc-400 hover:bg-zinc-800"}`}
            aria-label="Tebal"
          >
            <Bold size={14} />
          </button>
          <button
            type="button"
            onClick={() => editor?.chain().focus().toggleItalic().run()}
            className={`rounded p-1.5 ${editor?.isActive("italic") ? "bg-zinc-700 text-white" : "text-zinc-400 hover:bg-zinc-800"}`}
            aria-label="Miring"
          >
            <Italic size={14} />
          </button>
        </div>
      )}
      <EditorContent editor={editor} />
    </div>
  );
}

/** Pratinjau prosa hanya-baca. */
export function ProseView({ html, className = "" }: { html: string; className?: string }) {
  return <div className={`prose-novel ${className}`} dangerouslySetInnerHTML={{ __html: sanitizeHtml(html) }} />;
}
