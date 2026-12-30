import { Extension, type Editor } from "@tiptap/core";
import { Plugin, PluginKey, type EditorState } from "@tiptap/pm/state";
import { Decoration, DecorationSet } from "@tiptap/pm/view";
import { locate, type Quote } from "@/lib/quote";

type Anchor = Quote & { id: string };
type Highlights = { anchors: Anchor[]; activeId: string | null; showSelection: boolean };

const key = new PluginKey<Highlights>("comment-highlights");
const NONE: Highlights = { anchors: [], activeId: null, showSelection: false };

function decorate(state: EditorState) {
  const { anchors, activeId, showSelection } = key.getState(state) ?? NONE;
  const decorations = locate(state.doc, anchors).flatMap((range, index) => {
    if (!range) return [];
    const { id } = anchors[index];
    const name = id === activeId ? "commented active" : "commented";
    return Decoration.inline(range.from, range.to, { class: name, "data-comment": id });
  });
  const { from, to } = state.selection;
  // Typing a comment moves focus away, which hides the browser's own selection.
  if (showSelection && from !== to) decorations.push(Decoration.inline(from, to, { class: "commented active" }));
  return DecorationSet.create(state.doc, decorations);
}

/** Highlights commented text without changing the document. */
export const CommentHighlights = Extension.create({
  name: "commentHighlights",
  addProseMirrorPlugins: () => [
    new Plugin<Highlights>({
      key,
      state: { init: () => NONE, apply: (transaction, value) => transaction.getMeta(key) ?? value },
      props: { decorations: decorate },
    }),
  ],
});

export function setHighlights(editor: Editor, highlights: Highlights) {
  editor.view.dispatch(editor.state.tr.setMeta(key, highlights));
}
