import { NextResponse } from "next/server";
import { z } from "zod";
import { ApiError, notFound, readBody, route } from "@/lib/api";
import { listComments } from "@/lib/comments";
import { getDocument } from "@/lib/documents";

const RLS_REFUSED = "42501";

export const GET = route(async (_request, { supabase, user, id }) => {
  const [document, comments] = await Promise.all([
    getDocument(supabase, user.id, id),
    listComments(supabase, id),
  ]);
  if (!document) throw notFound();
  return NextResponse.json(comments, { headers: { "Cache-Control": "no-store" } });
});

const createSchema = z.object({
  body: z.string().trim().min(1, "Write a comment first.").max(2000, "Comments can be up to 2,000 characters."),
  parentId: z.guid().optional(),
  quote: z.string().min(1).max(1000, "Select a shorter piece of text to comment on.").optional(),
  occurrence: z.number().int().min(0).optional(),
});

export const POST = route(async (request, { supabase, id }) => {
  const { body, parentId, quote, occurrence } = await readBody(request, createSchema);
  const { data, error } = await supabase
    .from("comments")
    .insert({
      document_id: id,
      body,
      ...(parentId ? { parent_id: parentId } : { quote, occurrence: occurrence ?? 0 }),
    })
    .select("id")
    .single();
  if (error?.code === RLS_REFUSED) {
    throw new ApiError(404, "That document or comment is no longer available.");
  }
  if (error) throw error;
  return NextResponse.json(data, { status: 201 });
});

export const PATCH = route(async (request, { supabase, id }) => {
  const { commentId, resolved } = await readBody(
    request,
    z.object({ commentId: z.guid(), resolved: z.boolean() }),
  );
  const { data, error } = await supabase
    .from("comments")
    .update({ resolved })
    .eq("id", commentId)
    .eq("document_id", id)
    .select("id");
  if (error) throw error;
  if (!data.length) throw new ApiError(403, "You can't change this comment, or it was deleted.");
  return new Response(null, { status: 204 });
});

export const DELETE = route(async (request, { supabase, id }) => {
  const { commentId } = await readBody(request, z.object({ commentId: z.guid() }));
  const { data, error } = await supabase
    .from("comments")
    .delete()
    .eq("id", commentId)
    .eq("document_id", id)
    .select("id");
  if (error) throw error;
  if (!data.length) throw new ApiError(403, "You can't delete this comment, or it is already gone.");
  return new Response(null, { status: 204 });
});
