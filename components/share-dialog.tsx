"use client";

import { useEffect, useRef, useState, type FormEvent } from "react";
import { api, messageOf } from "@/lib/client";
import type { Person, ShareRole } from "@/lib/types";
import { Avatar } from "./avatar";
import { Icon } from "./icon";

type Props = {
  documentId: string;
  people: Person[];
  online: ReadonlySet<string>;
  userId: string;
  canManage: boolean;
  loadError: string;
  onChanged: () => Promise<void>;
  onClose: () => void;
};

const ROLE_TEXT = { owner: "Owner", editor: "Can edit", viewer: "View only" };

/** Everyone sees who has access. Only the owner can change it. */
export function ShareDialog({ documentId, people, online, userId, canManage, loadError, onChanged, onClose }: Props) {
  const dialog = useRef<HTMLDialogElement>(null);
  const emailInput = useRef<HTMLInputElement>(null);
  const [email, setEmail] = useState("");
  const [role, setRole] = useState<ShareRole>("editor");
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");

  useEffect(() => {
    dialog.current?.showModal();
    // showModal() focuses the first button, which would make Enter close the dialog.
    emailInput.current?.focus();
  }, []);

  async function update(method: "POST" | "DELETE", body: object) {
    setBusy(true);
    setError("");
    try {
      await api(`/api/documents/${documentId}/shares`, method, body);
      await onChanged();
      return true;
    } catch (reason) {
      setError(messageOf(reason));
      return false;
    } finally {
      setBusy(false);
    }
  }

  async function add(event: FormEvent) {
    event.preventDefault();
    if (await update("POST", { email, role })) setEmail("");
  }

  return (
    <dialog ref={dialog} onClose={onClose} aria-labelledby="share-heading">
      <div className="dialog-head">
        <h2 id="share-heading">{canManage ? "Share document" : "People with access"}</h2>
        <button className="tool" aria-label="Close" onClick={() => dialog.current?.close()}>
          <Icon name="close" />
        </button>
      </div>
      {canManage ? (
        <>
          <form className="share-form" onSubmit={add}>
            <input
              ref={emailInput}
              type="email"
              required
              aria-label="Email address"
              placeholder="Email address"
              value={email}
              onChange={(event) => setEmail(event.target.value)}
            />
            <RoleSelect label="Access" value={role} onChange={setRole} disabled={busy} />
            <button className="button primary" disabled={busy}>Add</button>
          </form>
          <p className="muted">They need an account. Everyone on the document can see this list.</p>
        </>
      ) : (
        <p className="muted">Only the owner can change who has access.</p>
      )}
      {(error || loadError) && <p className="error" role="alert">{error || loadError}</p>}
      <ul className="people">
        {people.map((person) => (
          <li key={person.userId}>
            <Avatar email={person.email} online={online.has(person.userId)} />
            <span className="person">
              <span className="title">
                {person.email}
                {person.userId === userId && " (you)"}
              </span>
              {online.has(person.userId) && <span className="here">Here now</span>}
            </span>
            {canManage && person.role !== "owner" ? (
              <>
                <RoleSelect
                  label={`Access for ${person.email}`}
                  value={person.role}
                  disabled={busy}
                  onChange={(next) => void update("POST", { email: person.email, role: next })}
                />
                <button
                  className="button quiet"
                  disabled={busy}
                  aria-label={`Remove ${person.email}`}
                  onClick={() => void update("DELETE", { userId: person.userId })}
                >
                  Remove
                </button>
              </>
            ) : (
              <span className="badge">{ROLE_TEXT[person.role]}</span>
            )}
          </li>
        ))}
      </ul>
    </dialog>
  );
}

type RoleSelectProps = {
  label: string;
  value: ShareRole;
  disabled: boolean;
  onChange: (role: ShareRole) => void;
};

function RoleSelect({ label, value, disabled, onChange }: RoleSelectProps) {
  return (
    <select
      aria-label={label}
      value={value}
      disabled={disabled}
      onChange={(event) => onChange(event.target.value as ShareRole)}
    >
      <option value="editor">Can edit</option>
      <option value="viewer">View only</option>
    </select>
  );
}
