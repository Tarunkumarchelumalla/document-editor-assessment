"use client";

import type { ComponentProps } from "react";
import { useEditorState, type Editor } from "@tiptap/react";
import { Icon } from "./icon";

type IconName = ComponentProps<typeof Icon>["name"];

export function Toolbar({ editor, onComment }: { editor: Editor; onComment: () => void }) {
  const active = useEditorState({
    editor,
    selector: ({ editor }) => ({
      bold: editor.isActive("bold"),
      italic: editor.isActive("italic"),
      underline: editor.isActive("underline"),
      bulletList: editor.isActive("bulletList"),
      orderedList: editor.isActive("orderedList"),
      level: editor.isActive("heading") ? Number(editor.getAttributes("heading").level) : 0,
      canUndo: editor.can().undo(),
      canRedo: editor.can().redo(),
    }),
  });
  const run = () => editor.chain().focus();

  const button = (label: string, icon: IconName, onClick: () => void, pressed?: boolean, disabled = false) => (
    <button
      type="button"
      className="tool"
      title={label}
      aria-label={label}
      aria-pressed={pressed}
      disabled={disabled}
      // Keep the text selection when the button is clicked.
      onMouseDown={(event) => event.preventDefault()}
      onClick={onClick}
    >
      <Icon name={icon} />
    </button>
  );

  return (
    <div className="toolbar" role="toolbar" aria-label="Formatting">
      <select
        aria-label="Text style"
        value={active.level}
        onChange={(event) => {
          const level = Number(event.target.value);
          if (level === 1 || level === 2 || level === 3) run().setHeading({ level }).run();
          else run().setParagraph().run();
        }}
      >
        <option value={0}>Normal text</option>
        <option value={1}>Heading 1</option>
        <option value={2}>Heading 2</option>
        <option value={3}>Heading 3</option>
      </select>
      <span className="divider" />
      {button("Bold (Ctrl+B)", "bold", () => run().toggleBold().run(), active.bold)}
      {button("Italic (Ctrl+I)", "italic", () => run().toggleItalic().run(), active.italic)}
      {button("Underline (Ctrl+U)", "underline", () => run().toggleUnderline().run(), active.underline)}
      <span className="divider" />
      {button("Bulleted list", "bullets", () => run().toggleBulletList().run(), active.bulletList)}
      {button("Numbered list", "numbers", () => run().toggleOrderedList().run(), active.orderedList)}
      <span className="divider" />
      {button("Undo (Ctrl+Z)", "undo", () => run().undo().run(), undefined, !active.canUndo)}
      {button("Redo (Ctrl+Y)", "redo", () => run().redo().run(), undefined, !active.canRedo)}
      <span className="divider" />
      {button("Comment on selection", "comment", onComment)}
    </div>
  );
}
