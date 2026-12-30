"use client";

import Link from "next/link";
import { useRouter } from "next/navigation";
import { useEffect, useMemo, useState } from "react";
import { EditorContent, useEditor, useEditorState } from "@tiptap/react";
import { api, messageOf } from "@/lib/client";
import { extensions } from "@/lib/editor-schema";
import { locate, quoteAt } from "@/lib/quote";
import type { DocumentDetail } from "@/lib/types";
import { CommentHighlights, setHighlights } from "./comment-highlights";
import { CommentsPanel } from "./comments-panel";
import { Icon } from "./icon";
import { PeopleButton } from "./people-button";
import { ShareDialog } from "./share-dialog";
import { Toolbar } from "./toolbar";
import { useAutosave, type SaveState } from "./use-autosave";
import { useComments } from "./use-comments";
import { usePeople, type RealtimeConfig } from "./use-people";

const editorExtensions = [...extensions, CommentHighlights];

type PageProps = { id: string; userId: string; realtime: RealtimeConfig };

/** Loads the document in the browser so back/forward never shows a stale cached copy. */
export function DocumentPage({ id, userId, realtime }: PageProps) {
  const [document, setDocument] = useState<DocumentDetail>();
  const [error, setError] = useState("");

  useEffect(() => {
    let current = true;
    api<DocumentDetail>(`/api/documents/${id}`).then(
      (loaded) => current && setDocument(loaded),
      (reason) => current && setError(messageOf(reason)),
    );
    return () => {
      current = false;
    };
  }, [id]);

  if (error) {
    return (
      <main className="message">
        <h1>Can&apos;t open this document</h1>
        <p className="muted">{error}</p>
        <Link className="button primary" href="/">Back to documents</Link>
      </main>
    );
  }
  if (!document) return <main className="message muted" role="status">Opening…</main>;
  return <DocumentEditor document={document} userId={userId} realtime={realtime} />;
}

type EditorProps = Omit<PageProps, "id"> & { document: DocumentDetail };

function DocumentEditor({ document, userId, realtime }: EditorProps) {
  const router = useRouter();
  const canEdit = document.role !== "viewer";
  const [title, setTitle] = useState(document.title);
  const [sharing, setSharing] = useState(false);
  const { state, change, flush } = useAutosave(document.id, document.version);
  const { people, online, signal, removed, error, reload, announce } = usePeople(document.id, userId, realtime);
  const comments = useComments(document.id, signal, announce);
  const [commenting, setCommenting] = useState(false);
  const [activeId, setActiveId] = useState<string | null>(null);
  const role = people.find((person) => person.userId === userId)?.role ?? document.role;

  const editor = useEditor({
    extensions: editorExtensions,
    content: document.content,
    editable: canEdit,
    immediatelyRender: false,
    editorProps: { attributes: { "aria-label": "Document content", class: "prose" } },
    onUpdate: ({ editor }) => change({ content: editor.getJSON() }),
  });

  const threads = useMemo(
    () => comments.comments?.filter((comment) => !comment.parentId && !comment.resolved) ?? [],
    [comments.comments],
  );
  const anchors = useMemo(
    () => threads.flatMap(({ id, quote, occurrence }) => (quote ? [{ id, quote, occurrence }] : [])),
    [threads],
  );
  const draft = useEditorState({
    editor,
    selector: ({ editor }) =>
      editor && commenting ? quoteAt(editor.state.doc, editor.state.selection.from, editor.state.selection.to) : null,
  });
  const missingIds = useEditorState({
    editor,
    selector: ({ editor }) => {
      if (!editor || !commenting) return "";
      const ranges = locate(editor.state.doc, anchors);
      return anchors.filter((_, index) => !ranges[index]).map(({ id }) => id).join();
    },
  });
  const missing = useMemo(() => new Set(missingIds ? missingIds.split(",") : []), [missingIds]);

  useEffect(() => {
    if (editor) setHighlights(editor, { anchors, activeId: commenting ? activeId : null, showSelection: commenting });
  }, [editor, anchors, activeId, commenting]);

  function activate(id: string) {
    setActiveId(id);
    const element = editor?.view.dom.querySelector(`[data-comment="${id}"]`);
    if (!element) return;
    // On small screens the panel covers the document.
    if (window.matchMedia("(max-width: 1000px)").matches) setCommenting(false);
    element.scrollIntoView({ block: "center", behavior: "smooth" });
  }

  async function leave() {
    const saved = await flush();
    if (saved || window.confirm("Some changes aren't saved. Leave anyway?")) router.push("/");
  }

  return (
    <>
      <header className="topbar">
        <button className="button quiet" onClick={leave}>
          <Icon name="back" /> <span className="wide-only">Documents</span>
        </button>
        <input
          className="title-input"
          aria-label="Document title"
          value={title}
          maxLength={200}
          readOnly={!canEdit}
          onChange={(event) => {
            setTitle(event.target.value);
            if (event.target.value.trim()) change({ title: event.target.value.trim() });
          }}
          onBlur={() => {
            if (title.trim()) return;
            setTitle("Untitled document");
            change({ title: "Untitled document" });
          }}
          onKeyDown={(event) => event.key === "Enter" && editor?.commands.focus()}
        />
        {canEdit ? <SaveStatus state={state} /> : <span className="badge">View only</span>}
        {document.sourceName && (
          <a
            className="button original"
            href={`/api/documents/${document.id}/original`}
            title={`Download the original upload: ${document.sourceName}`}
          >
            <Icon name="download" size={16} /> <span className="title">{document.sourceName}</span>
          </a>
        )}
        <button
          className="button"
          aria-pressed={commenting}
          aria-label={`Comments, ${threads.length} open`}
          onClick={() => setCommenting(!commenting)}
        >
          <Icon name="comment" /> {threads.length}
        </button>
        <PeopleButton people={people} online={online} userId={userId} onClick={() => setSharing(true)} />
        {document.role === "owner" ? (
          <button className="button primary" onClick={() => setSharing(true)}>
            <Icon name="share" /> Share
          </button>
        ) : (
          <span className="muted account">Owned by {document.ownerEmail}</span>
        )}
      </header>
      {(removed || role !== document.role) && (
        <p className="banner" role="alert">
          {removed ? "You no longer have access to this document. " : "The owner changed your access. "}
          <button className="link" onClick={() => window.location.reload()}>Reload</button> to continue.
        </p>
      )}
      {(state.status === "conflict" || state.status === "blocked") && (
        <p className="banner" role="alert">
          {state.message} Your latest changes are not saved. Copy anything you need, then{" "}
          <button className="link" onClick={() => window.location.reload()}>reload</button>.
        </p>
      )}
      <div className="workspace">
        <div className="writing">
          {canEdit && editor && <Toolbar editor={editor} onComment={() => setCommenting(true)} />}
          <main
            className="page"
            onClick={(event) => {
              const id = (event.target as Element).closest<HTMLElement>("[data-comment]")?.dataset.comment;
              if (!id) return;
              setCommenting(true);
              setActiveId(id);
            }}
          >
            <EditorContent editor={editor} />
          </main>
        </div>
        {commenting && (
          <CommentsPanel
            {...comments}
            userId={userId}
            role={role}
            draft={draft}
            missing={missing}
            activeId={activeId}
            onActivate={activate}
            onClearDraft={() => editor?.commands.setTextSelection(editor.state.selection.to)}
            onClose={() => setCommenting(false)}
          />
        )}
      </div>
      {sharing && (
        <ShareDialog
          documentId={document.id}
          people={people}
          online={online}
          userId={userId}
          canManage={document.role === "owner"}
          loadError={error}
          onChanged={async () => {
            await reload();
            await announce();
          }}
          onClose={() => setSharing(false)}
        />
      )}
    </>
  );
}

const STATUS_TEXT: Record<SaveState["status"], string> = {
  saved: "Saved",
  saving: "Saving…",
  retrying: "Not saved, retrying…",
  conflict: "Not saved",
  blocked: "Not saved",
};

function SaveStatus({ state }: { state: SaveState }) {
  return <span className="muted status" role="status" data-status={state.status}>{STATUS_TEXT[state.status]}</span>;
}
