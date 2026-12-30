import { NextResponse } from "next/server";
import { z } from "zod";
import { ApiError, notFound, readBody, route } from "@/lib/api";
import { listPeople } from "@/lib/documents";

export const GET = route(async (_request, { supabase, id }) => {
  const people = await listPeople(supabase, id);
  if (!people) throw notFound();
  return NextResponse.json(people, { headers: { "Cache-Control": "no-store" } });
});

const shareSchema = z.object({
  email: z.string().trim().pipe(z.email("Enter a valid email address.")),
  role: z.enum(["viewer", "editor"]),
});

const SHARE_ERRORS: Record<string, ApiError> = {
  not_owner: new ApiError(403, "Only the owner can share this document."),
  user_not_found: new ApiError(404, "No account uses that email. Ask them to sign up first."),
  cannot_share_with_self: new ApiError(400, "You already own this document."),
};

export const POST = route(async (request, { supabase, id }) => {
  const { email, role } = await readBody(request, shareSchema);
  const { error } = await supabase.rpc("share_document", { doc: id, person_email: email, new_role: role });
  if (error) throw SHARE_ERRORS[error.message] ?? error;
  return new Response(null, { status: 204 });
});

export const DELETE = route(async (request, { supabase, id }) => {
  const { userId } = await readBody(request, z.object({ userId: z.guid() }));
  const { data, error } = await supabase
    .from("document_shares")
    .delete()
    .eq("document_id", id)
    .eq("user_id", userId)
    .select("user_id");
  if (error) throw error;
  if (!data.length) throw notFound();
  return new Response(null, { status: 204 });
});
