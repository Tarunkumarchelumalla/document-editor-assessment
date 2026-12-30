import { notFound, route } from "@/lib/api";
import { getDocument } from "@/lib/documents";
import { getOriginal } from "@/lib/r2";

/** Streams the uploaded file through the app, so the bucket itself stays private. */
export const GET = route(async (_request, { supabase, user, id }) => {
  const document = await getDocument(supabase, user.id, id);
  if (!document?.sourceName) throw notFound();
  const file = await getOriginal(id);
  return new Response(file.body, {
    headers: {
      "Content-Type": "application/octet-stream",
      "Content-Disposition": `attachment; filename*=UTF-8''${encodeURIComponent(document.sourceName)}`,
      "Cache-Control": "private, no-store",
    },
  });
});
