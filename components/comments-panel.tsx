"use client";

import { useEffect, useRef, useState, type FormEvent, type ReactNode } from "react";
import type { Quote } from "@/lib/quote";
import type { Comment, Role } from "@/lib/types";
import { Avatar } from "./avatar";
import { Icon } from "./icon";
import { LocalTime } from "./local-time";
import type { useComments } from "./use-comments";

type Props = ReturnType<typeof useComments> & {
  userId: string;
  role: Role;
  /** The selected text a new comment would be about. */
  draft: Quote | null;
  /** Threads whose quoted text is no longer in the document. */
  missing: ReadonlySet<string>;
  activeId: string | null;
  onActivate: (id: string) => void;
  onClearDraft: () => void;
  onClose: () => void;
};

export function CommentsPanel(props: Props) {
  const { comments, error, add, draft, activeId, onClearDraft, onClose } = props;
  const [showResolved, setShowResolved] = useState(false);
  const threads = comments?.filter((comment) => !comment.parentId) ?? [];
  const open = threads.filter((thread) => !thread.resolved);
  const resolved = threads.filter((thread) => thread.resolved);

  const thread = (comment: Comment) => (
    <Thread
      key={comment.id}
      {...props}
      thread={comment}
      replies={comments!.filter((reply) => reply.parentId === comment.id)}
      active={comment.id === activeId}
    />
  );

  return (
    <aside className="comments" aria-label="Comments">
      <div className="dialog-head">
        <h2>Comments</h2>
        <button className="tool" aria-label="Close comments" onClick={onClose}>
          <Icon name="close" />
        </button>
      </div>
      <Composer
        label="New comment"
        placeholder={draft ? "Comment on the selected text" : "Comment on the whole document"}
        button="Comment"
        onSend={async (body) => {
          const sent = await add({ body, ...draft });
          if (sent) onClearDraft();
          return sent;
        }}
      >
        {draft ? (
          <span className="quote">
            <span>{draft.quote}</span>
            <button type="button" className="link" onClick={onClearDraft}>Clear</button>
          </span>
        ) : (
          <span className="muted">Select text in the document to comment on just that part.</span>
        )}
      </Composer>
      {error && <p className="error" role="alert">{error}</p>}
      {!comments && !error && <p className="muted">Loading…</p>}
      {comments && open.length === 0 && <p className="muted">No open comments.</p>}
      {open.map(thread)}
      {resolved.length > 0 && (
        <button className="link" aria-expanded={showResolved} onClick={() => setShowResolved(!showResolved)}>
          {showResolved ? "Hide" : "Show"} resolved ({resolved.length})
        </button>
      )}
      {showResolved && resolved.map(thread)}
    </aside>
  );
}

type ThreadProps = Props & { thread: Comment; replies: Comment[]; active: boolean };

function Thread({ thread, replies, active, userId, role, missing, onActivate, add, resolve, remove }: ThreadProps) {
  const element = useRef<HTMLElement>(null);
  const canResolve = role !== "viewer" || thread.authorId === userId;

  useEffect(() => {
    if (active) element.current?.scrollIntoView({ block: "nearest", behavior: "smooth" });
  }, [active]);

  const message = (comment: Comment) => (
    <div className="comment" key={comment.id}>
      <Avatar email={comment.authorEmail ?? "?"} />
      <div>
        <p className="comment-head">
          <strong className="title">
            {comment.authorId === userId ? "You" : (comment.authorEmail ?? "Former collaborator")}
          </strong>
          <span className="muted"><LocalTime value={comment.createdAt} /></span>
        </p>
        <p className="comment-body">{comment.body}</p>
      </div>
      {(comment.authorId === userId || role === "owner") && (
        <button
          className="tool small"
          title="Delete"
          aria-label={`Delete comment: ${comment.body.slice(0, 40)}`}
          onClick={() => {
            const question = comment.parentId || !replies.length ? "Delete this comment?" : "Delete this comment and its replies?";
            if (window.confirm(question)) void remove(comment.id);
          }}
        >
          <Icon name="trash" size={15} />
        </button>
      )}
    </div>
  );

  return (
    <section ref={element} className="thread" data-active={active} data-resolved={thread.resolved}>
      {thread.quote &&
        (missing.has(thread.id) ? (
          <span className="quote"><span>{thread.quote}</span><small className="muted">This text has changed</small></span>
        ) : (
          <button className="quote" title="Show in document" onClick={() => onActivate(thread.id)}>
            <span>{thread.quote}</span>
          </button>
        ))}
      {message(thread)}
      {replies.map(message)}
      {!thread.resolved && (
        <Composer
          label="Reply"
          placeholder="Reply"
          button="Reply"
          compact
          onSend={(body) => add({ body, parentId: thread.id })}
        />
      )}
      {canResolve && (
        <button className="link" onClick={() => void resolve(thread.id, !thread.resolved)}>
          {thread.resolved ? "Reopen" : "Resolve"}
        </button>
      )}
    </section>
  );
}

type ComposerProps = {
  label: string;
  placeholder: string;
  button: string;
  compact?: boolean;
  children?: ReactNode;
  onSend: (body: string) => Promise<boolean>;
};

function Composer({ label, placeholder, button, compact = false, children, onSend }: ComposerProps) {
  const [body, setBody] = useState("");
  const [busy, setBusy] = useState(false);

  async function submit(event?: FormEvent) {
    event?.preventDefault();
    if (!body.trim() || busy) return;
    setBusy(true);
    if (await onSend(body)) setBody("");
    setBusy(false);
  }

  return (
    <form className="composer" onSubmit={submit}>
      {children}
      <textarea
        aria-label={label}
        placeholder={placeholder}
        rows={compact ? 1 : 3}
        maxLength={2000}
        value={body}
        onChange={(event) => setBody(event.target.value)}
        onKeyDown={(event) => {
          if (event.key === "Enter" && (event.ctrlKey || event.metaKey)) void submit();
        }}
      />
      {(!compact || body.trim()) && (
        <button className="button primary" disabled={busy || !body.trim()}>{busy ? "Sending…" : button}</button>
      )}
    </form>
  );
}
