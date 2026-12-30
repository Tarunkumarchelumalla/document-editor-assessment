import { createBrowserClient } from "@supabase/ssr";
import type { RealtimeChannel } from "@supabase/supabase-js";
import { useCallback, useEffect, useRef, useState } from "react";
import { api, messageOf, RequestError } from "@/lib/client";
import type { Person } from "@/lib/types";

/** Supabase URL and public key. Safe in the browser: access rules decide what they can reach. */
export type RealtimeConfig = { url: string; key: string };

// Leaving a channel is asynchronous, and rejoining before it finishes would fail.
let leaving: Promise<unknown> = Promise.resolve();

/**
 * Who can open the document, and which of them have it open now. People announce
 * only their user id; names and roles always come from our API.
 */
export function usePeople(documentId: string, userId: string, { url, key }: RealtimeConfig) {
  const [people, setPeople] = useState<Person[]>([]);
  const [online, setOnline] = useState<ReadonlySet<string>>(new Set());
  // Goes up when anyone comes, leaves, or announces a change to sharing or comments.
  const [signal, setSignal] = useState(0);
  const [removed, setRemoved] = useState(false);
  const [error, setError] = useState("");
  const channel = useRef<RealtimeChannel>(undefined);

  const reload = useCallback(async () => {
    try {
      setPeople(await api<Person[]>(`/api/documents/${documentId}/shares`));
      setRemoved(false);
      setError("");
    } catch (reason) {
      if (reason instanceof RequestError && reason.status === 404) setRemoved(true);
      else setError(messageOf(reason));
    }
  }, [documentId]);

  useEffect(() => {
    let active = true;
    const client = createBrowserClient(url, key);
    void reload();
    void (async () => {
      await leaving;
      await client.realtime.setAuth();
      if (!active) return;
      const joined = client.channel(`document:${documentId}`, {
        config: { private: true, presence: { key: userId } },
      });
      channel.current = joined;
      joined
        .on("presence", { event: "sync" }, () => {
          setOnline(new Set(Object.keys(joined.presenceState())));
          setSignal((count) => count + 1);
          void reload();
        })
        .subscribe((status) => {
          if (status === "SUBSCRIBED") void joined.track({ at: Date.now() });
          // Never show someone as here when we can't tell. The client reconnects by itself.
          else setOnline(new Set());
        });
    })();
    return () => {
      active = false;
      if (channel.current) leaving = client.removeChannel(channel.current);
      channel.current = undefined;
    };
  }, [documentId, userId, url, key, reload]);

  /** Tells everyone else on the document to load the latest people and comments. */
  const announce = useCallback(async () => {
    await channel.current?.track({ at: Date.now() });
  }, []);

  return { people, online, signal, removed, error, reload, announce };
}
