"use client";

import Link from "next/link";
import { useRouter } from "next/navigation";
import { useRef, useState } from "react";
import { api, messageOf } from "@/lib/client";
import { ACCEPTED_TYPES, MAX_FILE_BYTES } from "@/lib/limits";
import type { DocumentSummary } from "@/lib/types";
import { Icon } from "./icon";
import { LocalTime } from "./local-time";

export function Dashboard({ documents }: { documents: DocumentSummary[] }) {
  const router = useRouter();
  const fileInput = useRef<HTMLInputElement>(null);
  const [busy, setBusy] = useState<"create" | "import" | null>(null);
  const [error, setError] = useState("");
  const [dragging, setDragging] = useState(false);

  const owned = documents.filter((item) => item.role === "owner");
  const shared = documents.filter((item) => item.role !== "owner");

  async function open(kind: "create" | "import", path: string, body?: FormData) {
    setBusy(kind);
    setError("");
    try {
      const { id } = await api<{ id: string }>(path, "POST", body);
      router.push(`/docs/${id}`);
    } catch (reason) {
      setError(messageOf(reason));
      setBusy(null);
    }
  }

  function upload(file: File) {
    if (!ACCEPTED_TYPES.some((type) => file.name.toLowerCase().endsWith(type))) {
      return setError("Only .txt, .md and .docx files are supported.");
    }
    if (file.size > MAX_FILE_BYTES) return setError("Files can be up to 4 MB.");
    const form = new FormData();
    form.set("file", file);
    void open("import", "/api/import", form);
  }

  async function remove(item: DocumentSummary) {
    if (!window.confirm(`Delete "${item.title}" for everyone? This can't be undone.`)) return;
    setError("");
    try {
      await api(`/api/documents/${item.id}`, "DELETE");
      router.refresh();
    } catch (reason) {
      setError(messageOf(reason));
    }
  }

  return (
    <main
      className="dashboard"
      onDragOver={(event) => {
        event.preventDefault();
        setDragging(true);
      }}
      onDragLeave={(event) => {
        if (!event.currentTarget.contains(event.relatedTarget as Node)) setDragging(false);
      }}
      onDrop={(event) => {
        event.preventDefault();
        setDragging(false);
        const file = event.dataTransfer.files[0];
        if (file && !busy) upload(file);
      }}
    >
      <div className="start">
        <button className="start-tile primary" disabled={!!busy} onClick={() => open("create", "/api/documents")}>
          <Icon name="plus" size={26} />
          <span>
            <strong>{busy === "create" ? "Creating…" : "New document"}</strong>
            <small>Start with a blank page</small>
          </span>
        </button>
        <button
          className="start-tile"
          data-dragging={dragging}
          disabled={!!busy}
          onClick={() => fileInput.current?.click()}
        >
          <Icon name="upload" size={26} />
          <span>
            <strong>{busy === "import" ? "Importing…" : dragging ? "Drop to import" : "Import a file"}</strong>
            <small>Choose or drop a .txt, .md or .docx, up to 4 MB. Images are skipped.</small>
          </span>
        </button>
        <input
          ref={fileInput}
          type="file"
          hidden
          aria-label="File to import"
          accept={ACCEPTED_TYPES.join(",")}
          onChange={(event) => {
            const file = event.target.files?.[0];
            event.target.value = "";
            if (file) upload(file);
          }}
        />
      </div>
      {error && <p className="error boxed" role="alert">{error}</p>}

      <DocumentGrid
        title="My documents"
        items={owned}
        empty="Nothing here yet. Create a document or import a file to start."
        onDelete={remove}
      />
      <DocumentGrid
        title="Shared with me"
        items={shared}
        empty="When someone shares a document with you, it shows up here."
      />
    </main>
  );
}

type GridProps = {
  title: string;
  items: DocumentSummary[];
  empty: string;
  onDelete?: (item: DocumentSummary) => void;
};

function DocumentGrid({ title, items, empty, onDelete }: GridProps) {
  return (
    <section>
      <h2>
        {title} <span className="count">{items.length}</span>
      </h2>
      {items.length === 0 && <p className="empty">{empty}</p>}
      <ul className="documents">
        {items.map((item) => (
          <li key={item.id}>
            <Link href={`/docs/${item.id}`} prefetch={false}>
              <span className="thumb" aria-hidden="true">
                {item.preview.map((line, index) => (
                  <span key={index} className={line.heading ? "thumb-heading" : undefined}>{line.text}</span>
                ))}
              </span>
              <span className="title">{item.title}</span>
              <span className="muted">
                <LocalTime value={item.updatedAt} />
              </span>
              {item.role !== "owner" && <span className="muted title">From {item.ownerEmail}</span>}
              {item.sharedWith.length > 0 && (
                <span className="muted title" title={item.sharedWith.join(", ")}>
                  {item.role === "owner" ? "Shared with " : "Also shared with "}
                  {item.sharedWith.length === 1 ? item.sharedWith[0] : `${item.sharedWith.length} people`}
                </span>
              )}
            </Link>
            <span className="tags">
              {item.sourceName && (
                <span className="badge file" title={`Imported from ${item.sourceName}`}>
                  {item.sourceName.split(".").pop()}
                </span>
              )}
              {item.role !== "owner" && (
                <span className="badge">{item.role === "editor" ? "Can edit" : "View only"}</span>
              )}
            </span>
            {onDelete && (
              <button className="delete" onClick={() => onDelete(item)} title="Delete" aria-label={`Delete ${item.title}`}>
                <Icon name="trash" size={16} />
              </button>
            )}
          </li>
        ))}
      </ul>
    </section>
  );
}
