import type { SupabaseClient } from "@supabase/supabase-js";
import type { JSONContent } from "@tiptap/core";
import type { DocumentDetail, DocumentSummary, Person, PreviewLine, Role, ShareRole } from "./types";

type Row = {
  owner_id: string;
  owner: { email: string } | null;
  document_shares: { user_id: string; role: ShareRole; profiles: { email: string } | null }[];
};

const RELATIONS =
  "owner_id, owner:profiles!documents_owner_id_fkey(email), document_shares(user_id, role, profiles(email))";

function roleOf(row: Row, userId: string): Role {
  if (row.owner_id === userId) return "owner";
  return row.document_shares.find((share) => share.user_id === userId)?.role ?? "viewer";
}

const textOf = (node: JSONContent): string => node.text ?? (node.content ?? []).map(textOf).join(" ");

function toPreview(blocks: (JSONContent | null)[]): PreviewLine[] {
  return blocks
    .flatMap((block) => (block?.type?.endsWith("List") ? (block.content ?? []) : (block ?? [])))
    .map((block) => ({ heading: block.type === "heading", text: textOf(block).trim().slice(0, 120) }))
    .filter((line) => line.text)
    .slice(0, 6);
}

// Only the first blocks are fetched, so the dashboard never loads whole documents.
const FIRST_BLOCKS = [0, 1, 2, 3].map((index) => `b${index}:content->content->${index}`).join(", ");
type Blocks = Record<"b0" | "b1" | "b2" | "b3", JSONContent | null>;

export async function listDocuments(supabase: SupabaseClient, userId: string): Promise<DocumentSummary[]> {
  const { data, error } = await supabase
    .from("documents")
    .select(`id, title, updated_at, source_name, ${FIRST_BLOCKS}, ${RELATIONS}`)
    .order("updated_at", { ascending: false })
    .overrideTypes<(Row & Blocks & { id: string; title: string; updated_at: string; source_name: string | null })[], { merge: false }>();
  if (error) throw error;
  return data.map((row) => ({
    id: row.id,
    title: row.title,
    updatedAt: row.updated_at,
    sourceName: row.source_name,
    sharedWith: row.document_shares
      .filter((share) => share.user_id !== userId)
      .map((share) => share.profiles?.email ?? ""),
    preview: toPreview([row.b0, row.b1, row.b2, row.b3]),
    ownerEmail: row.owner?.email ?? "",
    role: roleOf(row, userId),
  }));
}

export async function getDocument(
  supabase: SupabaseClient,
  userId: string,
  id: string,
): Promise<DocumentDetail | null> {
  const { data, error } = await supabase
    .from("documents")
    .select(`id, title, content, version, source_name, ${RELATIONS}`)
    .eq("id", id)
    .maybeSingle()
    .overrideTypes<
      Row & Pick<DocumentDetail, "id" | "title" | "content" | "version"> & { source_name: string | null },
      { merge: false }
    >();
  if (error) throw error;
  if (!data) return null;
  return {
    id: data.id,
    title: data.title,
    content: data.content,
    version: data.version,
    sourceName: data.source_name,
    ownerEmail: data.owner?.email ?? "",
    role: roleOf(data, userId),
  };
}

/** Everyone who can open the document, owner first. Null if the reader can't. */
export async function listPeople(supabase: SupabaseClient, id: string): Promise<Person[] | null> {
  const { data, error } = await supabase
    .from("documents")
    .select(RELATIONS)
    .eq("id", id)
    .maybeSingle()
    .overrideTypes<Row, { merge: false }>();
  if (error) throw error;
  if (!data) return null;
  const shared = data.document_shares.map((share) => ({
    userId: share.user_id,
    email: share.profiles?.email ?? "",
    role: share.role,
  }));
  shared.sort((a, b) => a.email.localeCompare(b.email));
  return [{ userId: data.owner_id, email: data.owner?.email ?? "", role: "owner" }, ...shared];
}
