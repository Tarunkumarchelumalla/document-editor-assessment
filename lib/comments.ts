import type { SupabaseClient } from "@supabase/supabase-js";
import type { Comment } from "./types";

type Row = {
  id: string;
  parent_id: string | null;
  author_id: string;
  body: string;
  quote: string | null;
  occurrence: number;
  resolved: boolean;
  created_at: string;
  author: { email: string } | null;
};

export async function listComments(supabase: SupabaseClient, documentId: string): Promise<Comment[]> {
  const { data, error } = await supabase
    .from("comments")
    .select("id, parent_id, author_id, body, quote, occurrence, resolved, created_at, author:profiles(email)")
    .eq("document_id", documentId)
    .order("created_at")
    .overrideTypes<Row[], { merge: false }>();
  if (error) throw error;
  return data.map((row) => ({
    id: row.id,
    parentId: row.parent_id,
    authorId: row.author_id,
    // People who lost access keep their comments, but their email is hidden again.
    authorEmail: row.author?.email ?? null,
    body: row.body,
    quote: row.quote,
    occurrence: row.occurrence,
    resolved: row.resolved,
    createdAt: row.created_at,
  }));
}
