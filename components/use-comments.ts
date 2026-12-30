import { useCallback, useEffect, useState } from "react";
import { api, messageOf } from "@/lib/client";
import type { Comment } from "@/lib/types";

export type NewComment = { body: string; parentId?: string; quote?: string; occurrence?: number };

/** Loads comments again whenever `signal` changes, which is how other people's comments arrive. */
export function useComments(documentId: string, signal: number, announce: () => Promise<void>) {
  const path = `/api/documents/${documentId}/comments`;
  const [comments, setComments] = useState<Comment[]>();
  const [error, setError] = useState("");

  const reload = useCallback(async () => {
    try {
      setComments(await api<Comment[]>(path));
      setError("");
    } catch (reason) {
      setError(messageOf(reason));
    }
  }, [path]);

  useEffect(() => {
    void reload();
  }, [reload, signal]);

  /** Resolves true if it worked, so forms know whether to clear. */
  const send = useCallback(
    async (method: "POST" | "PATCH" | "DELETE", body: object) => {
      try {
        await api(path, method, body);
      } catch (reason) {
        setError(messageOf(reason));
        return false;
      }
      await reload();
      await announce();
      return true;
    },
    [path, reload, announce],
  );

  return {
    comments,
    error,
    add: (comment: NewComment) => send("POST", comment),
    resolve: (commentId: string, resolved: boolean) => send("PATCH", { commentId, resolved }),
    remove: (commentId: string) => send("DELETE", { commentId }),
  };
}
