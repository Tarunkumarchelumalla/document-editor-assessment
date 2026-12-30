import { NextResponse } from "next/server";
import { route } from "@/lib/api";

export const POST = route(async (_request, { supabase }) => {
  const { data, error } = await supabase
    .from("documents")
    .insert({ title: "Untitled document" })
    .select("id")
    .single();
  if (error) throw error;
  return NextResponse.json(data, { status: 201 });
});
