import type { JSONContent } from "@tiptap/core";
import { useCallback, useEffect, useRef, useState } from "react";
import { api, messageOf, RequestError } from "@/lib/client";

type Changes = { title?: string; content?: JSONContent };
export type SaveState = { status: "saved" | "saving" | "retrying" | "conflict" | "blocked"; message?: string };

const TYPING_PAUSE_MS = 800;
const RETRY_MS = 4000;

/**
 * Saves changes shortly after typing stops, one request at a time. Every save names
 * the version it was based on, so the server can refuse to overwrite newer work.
 */
export function useAutosave(id: string, initialVersion: number) {
  const [state, setState] = useState<SaveState>({ status: "saved" });
  const pending = useRef<Changes>({});
  const inFlight = useRef<Promise<void> | null>(null);
  const version = useRef(initialVersion);
  const timer = useRef<ReturnType<typeof setTimeout>>(undefined);
  const stopped = useRef(false);

  /** Resolves true once everything is saved. */
  const flush = useCallback(async (): Promise<boolean> => {
    clearTimeout(timer.current);
    if (inFlight.current) await inFlight.current;
    if (stopped.current) return false;
    if (Object.keys(pending.current).length === 0) return true;
    // Another caller may have started a save while this one waited.
    if (inFlight.current) return flush();

    const changes = pending.current;
    pending.current = {};
    let ok = false;
    inFlight.current = (async () => {
      try {
        const saved = await api<{ version: number }>(`/api/documents/${id}`, "PATCH", {
          ...changes,
          version: version.current,
        });
        version.current = saved.version;
        ok = true;
      } catch (error) {
        pending.current = { ...changes, ...pending.current };
        const status = error instanceof RequestError ? error.status : 0;
        if (status >= 400 && status < 500) {
          // Trying again can't fix these, so stop and tell the user.
          stopped.current = true;
          setState({ status: status === 409 ? "conflict" : "blocked", message: messageOf(error) });
        } else {
          setState({ status: "retrying", message: messageOf(error) });
          clearTimeout(timer.current);
          timer.current = setTimeout(() => void flush(), RETRY_MS);
        }
      }
    })();
    await inFlight.current;
    inFlight.current = null;
    if (!ok) return false;
    if (Object.keys(pending.current).length > 0) return flush();
    setState({ status: "saved" });
    return true;
  }, [id]);

  const change = useCallback(
    (changes: Changes) => {
      pending.current = { ...pending.current, ...changes };
      if (stopped.current) return;
      setState({ status: "saving" });
      clearTimeout(timer.current);
      timer.current = setTimeout(() => void flush(), TYPING_PAUSE_MS);
    },
    [flush],
  );

  useEffect(() => {
    const warn = (event: BeforeUnloadEvent) => {
      if (inFlight.current || Object.keys(pending.current).length > 0) event.preventDefault();
    };
    window.addEventListener("beforeunload", warn);
    return () => {
      window.removeEventListener("beforeunload", warn);
      void flush();
    };
  }, [flush]);

  return { state, change, flush };
}
