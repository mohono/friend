import Link from '@tiptap/extension-link';
import Placeholder from '@tiptap/extension-placeholder';
import Underline from '@tiptap/extension-underline';
import { EditorContent, useEditor, type Editor } from '@tiptap/react';
import StarterKit from '@tiptap/starter-kit';
import {
  Bold,
  Eraser,
  Code,
  Heading2,
  Heading3,
  Italic,
  Link2,
  List,
  ListOrdered,
  Quote,
  Redo2,
  Strikethrough,
  Underline as UnderlineIcon,
  Undo2,
} from 'lucide-react';
import { useEffect } from 'react';

export interface NoteEditorProps {
  initialHtml: string;
  placeholder?: string;
  onChange: (html: string) => void;
  /** Re-seeds the editor when a different note is opened. */
  noteId: number;
}

function extensions(placeholder: string) {
  return [
    StarterKit.configure({ heading: { levels: [2, 3] } }),
    Underline,
    Link.configure({ openOnClick: false, autolink: true }),
    Placeholder.configure({ placeholder }),
  ];
}

/**
 * Rich text with the direction the user expects: RTL paragraphs and Persian toolbar labels.
 * Saving is debounced by the caller, so typing never waits on the network.
 */
export function NoteEditor({
  initialHtml,
  placeholder = 'بنویسید…',
  onChange,
  noteId,
}: NoteEditorProps) {
  const editor = useEditor({
    extensions: extensions(placeholder),
    content: initialHtml,
    editorProps: {
      attributes: { class: 'yar-editor', dir: 'rtl', spellcheck: 'false' },
    },
    onUpdate: ({ editor: current }) => onChange(current.getHTML()),
  });

  // Opening a different note must swap content without recreating the editor.
  useEffect(() => {
    editor?.commands.setContent(initialHtml || '');
  }, [noteId]);

  if (!editor) return null;

  return (
    <div className="flex flex-col gap-2">
      <Toolbar editor={editor} />
      <EditorContent editor={editor} />
    </div>
  );
}

interface Tool {
  icon: typeof Bold;
  label: string;
  isActive: () => boolean;
  run: () => void;
}

function Toolbar({ editor }: { editor: Editor }) {
  const tools: Tool[] = [
    { icon: Bold, label: 'پررنگ', isActive: () => editor.isActive('bold'), run: () => editor.chain().focus().toggleBold().run() },
    { icon: Italic, label: 'کج', isActive: () => editor.isActive('italic'), run: () => editor.chain().focus().toggleItalic().run() },
    { icon: UnderlineIcon, label: 'خط زیر', isActive: () => editor.isActive('underline'), run: () => editor.chain().focus().toggleUnderline().run() },
    { icon: Strikethrough, label: 'خط خورده', isActive: () => editor.isActive('strike'), run: () => editor.chain().focus().toggleStrike().run() },
    { icon: Heading2, label: 'تیتر', isActive: () => editor.isActive('heading', { level: 2 }), run: () => editor.chain().focus().toggleHeading({ level: 2 }).run() },
    { icon: Heading3, label: 'زیرتیتر', isActive: () => editor.isActive('heading', { level: 3 }), run: () => editor.chain().focus().toggleHeading({ level: 3 }).run() },
    { icon: List, label: 'فهرست', isActive: () => editor.isActive('bulletList'), run: () => editor.chain().focus().toggleBulletList().run() },
    { icon: ListOrdered, label: 'شماره‌دار', isActive: () => editor.isActive('orderedList'), run: () => editor.chain().focus().toggleOrderedList().run() },
    { icon: Quote, label: 'نقل‌قول', isActive: () => editor.isActive('blockquote'), run: () => editor.chain().focus().toggleBlockquote().run() },
    { icon: Code, label: 'کد', isActive: () => editor.isActive('codeBlock'), run: () => editor.chain().focus().toggleCodeBlock().run() },
    {
      icon: Link2,
      label: 'پیوند',
      isActive: () => editor.isActive('link'),
      run: () => {
        const previous = editor.getAttributes('link').href as string | undefined;
        const href = window.prompt('نشانی پیوند', previous ?? 'https://');
        if (href === null) return;
        if (href === '') {
          editor.chain().focus().extendMarkRange('link').unsetLink().run();
          return;
        }
        editor.chain().focus().extendMarkRange('link').setLink({ href }).run();
      },
    },
  ];

  return (
    <div className="sticky top-16 z-10 -mx-1 flex flex-wrap items-center gap-0.5 rounded-xl border border-line bg-surface/95 px-1.5 py-1.5 backdrop-blur md:top-20">
      {tools.map((tool) => {
        const Icon = tool.icon;
        const active = tool.isActive();
        return (
          <button
            key={tool.label}
            type="button"
            onClick={tool.run}
            title={tool.label}
            aria-label={tool.label}
            aria-pressed={active}
            className={`grid size-8 place-items-center rounded-lg transition active:scale-95 ${
              active ? 'bg-brand-soft text-brand' : 'text-ink-faint hover:bg-surface-2 hover:text-ink'
            }`}
          >
            <Icon size={15} aria-hidden />
          </button>
        );
      })}

      <span className="mx-1 h-5 w-px bg-line" aria-hidden />

      <button
        type="button"
        onClick={() => editor.chain().focus().undo().run()}
        disabled={!editor.can().undo()}
        aria-label="واگرد"
        className="grid size-8 place-items-center rounded-lg text-ink-faint transition enabled:hover:bg-surface-2 enabled:hover:text-ink disabled:opacity-30"
      >
        <Undo2 size={15} aria-hidden />
      </button>
      <button
        type="button"
        onClick={() => editor.chain().focus().redo().run()}
        disabled={!editor.can().redo()}
        aria-label="ازنو"
        className="grid size-8 place-items-center rounded-lg text-ink-faint transition enabled:hover:bg-surface-2 enabled:hover:text-ink disabled:opacity-30"
      >
        <Redo2 size={15} aria-hidden />
      </button>
      <button
        type="button"
        onClick={() => editor.chain().focus().clearNodes().unsetAllMarks().run()}
        aria-label="پاک کردن قالب‌بندی"
        className="grid size-8 place-items-center rounded-lg text-ink-faint transition hover:bg-surface-2 hover:text-ink"
      >
        <Eraser size={15} aria-hidden />
      </button>
    </div>
  );
}
