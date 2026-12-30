import { NextResponse } from "next/server";
import { z } from "zod";
import { ApiError, notFound, readBody, route } from "@/lib/api";
import { getDocument } from "@/lib/documents";
import { isValidContent } from "@/lib/editor-schema";
import { MAX_CONTENT_CHARS } from "@/lib/limits";
import { deleteOriginal } from "@/lib/r2";

export const GET = route(async (_request, { supabase, user, id }) => {
  const document = await getDocument(supabase, user.id, id);
  if (!document) throw notFound();
  return NextResponse.json(document, { headers: { "Cache-Control": "no-store" } });
});

const patchSchema = z
  .object({
    version: z.number().int().positive(),
    title: z.string().trim().min(1, "Title can't be empty.").max(200, "Title is too long.").optional(),
    content: z.unknown().optional(),
  })
  .refine((body) => body.title !== undefined || body.content !== undefined, "Nothing to save.");

export const PATCH = route(async (request, { supabase, user, id }) => {
  const { version, title, content } = await readBody(request, patchSchema);
  if (content !== undefined) {
    if (!isValidContent(content)) throw new ApiError(400, "Invalid document content.");
    if (JSON.stringify(content).length > MAX_CONTENT_CHARS) {
      throw new ApiError(413, "This document is too large to save.");
    }
  }

  // Matching on version means a save based on an old copy changes nothing.
  const { data, error } = await supabase
    .from("documents")
    .update({ title, content })
    .eq("id", id)
    .eq("version", version)
    .select("version")
    .maybeSingle();
  if (error) throw error;
  if (data) return NextResponse.json(data);

  const current = await getDocument(supabase, user.id, id);
  if (!current) throw notFound();
  if (current.role === "viewer") throw new ApiError(403, "You have view-only access.");
  throw new ApiError(409, "Someone else changed this document.");
});

export const DELETE = route(async (_request, { supabase, user, id }) => {
  const document = await getDocument(supabase, user.id, id);
  if (!document) throw notFound();
  if (document.role !== "owner") throw new ApiError(403, "Only the owner can delete this document.");
  const { error } = await supabase.from("documents").delete().eq("id", id);
  if (error) throw error;
  if (document.sourceName) {
    // The document is already gone, so a leftover file shouldn't fail the request.
    await deleteOriginal(id).catch((reason) => console.error("Could not delete original", id, reason));
  }
  return new Response(null, { status: 204 });
});
