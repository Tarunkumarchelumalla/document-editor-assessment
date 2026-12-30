import { NextResponse } from "next/server";
import { ApiError, route } from "@/lib/api";
import { importFile, ImportError } from "@/lib/import";
import { MAX_FILE_BYTES } from "@/lib/limits";
import { putOriginal, r2Configured } from "@/lib/r2";

export const POST = route(async (request, { supabase }) => {
  const form = await request.formData().catch(() => null);
  const file = form?.get("file");
  if (!(file instanceof File)) throw new ApiError(400, "Choose a file to upload.");
  if (file.size > MAX_FILE_BYTES) throw new ApiError(413, "Files can be up to 4 MB.");

  const bytes = Buffer.from(await file.arrayBuffer());
  const imported = await importFile(file.name, bytes).catch((error) => {
    throw error instanceof ImportError ? new ApiError(error.status, error.message) : error;
  });

  const { data, error } = await supabase.from("documents").insert(imported).select("id").single();
  if (error) throw error;

  // Keeping the original is a bonus: if it fails, the user still gets their document.
  if (r2Configured()) {
    try {
      await putOriginal(data.id, bytes);
      const { error: linkError } = await supabase
        .from("documents")
        .update({ source_name: file.name.slice(-255) })
        .eq("id", data.id);
      if (linkError) throw linkError;
    } catch (reason) {
      console.error("Could not keep original", data.id, reason);
    }
  }
  return NextResponse.json(data, { status: 201 });
});
