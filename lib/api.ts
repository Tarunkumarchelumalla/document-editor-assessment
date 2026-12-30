import type { SupabaseClient, User } from "@supabase/supabase-js";
import { NextResponse } from "next/server";
import { z } from "zod";
import { getSession } from "./supabase";

/** Throw from a route to answer with a message that is safe to show the user. */
export class ApiError extends Error {
  constructor(readonly status: number, message: string) {
    super(message);
  }
}

type Context = { supabase: SupabaseClient; user: User; id: string };
// Next.js resolves params to undefined for routes without a dynamic segment.
type RouteParams = { params: Promise<{ id?: string } | undefined> };

/** Wraps a route with sign-in, id validation and one consistent error format. */
export function route(handler: (request: Request, context: Context) => Promise<Response>) {
  return async (request: Request, { params }: RouteParams) => {
    try {
      const { supabase, user } = await getSession();
      if (!user) throw new ApiError(401, "Please sign in again.");
      const id = (await params)?.id ?? "";
      if (id && !z.guid().safeParse(id).success) throw notFound();
      return await handler(request, { supabase, user, id });
    } catch (error) {
      if (error instanceof ApiError) {
        return NextResponse.json({ error: error.message }, { status: error.status });
      }
      console.error(error);
      return NextResponse.json({ error: "Something went wrong. Please try again." }, { status: 500 });
    }
  };
}

/** Same answer for "missing" and "not yours", so ids can't be probed. */
export const notFound = () => new ApiError(404, "Document not found, or you no longer have access.");

export async function readBody<T>(request: Request, schema: z.ZodType<T>): Promise<T> {
  const parsed = schema.safeParse(await request.json().catch(() => null));
  if (!parsed.success) throw new ApiError(400, parsed.error.issues[0]?.message ?? "Invalid request.");
  return parsed.data;
}
