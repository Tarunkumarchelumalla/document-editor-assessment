"use server";

import { redirect } from "next/navigation";
import { DEMO_EMAILS, DEMO_PASSWORD } from "@/lib/demo.mjs";
import { createClient } from "@/lib/supabase";

export type LoginState = { error?: string; notice?: string; email?: string };

export async function authenticate(_previous: LoginState, form: FormData): Promise<LoginState> {
  const demo = DEMO_EMAILS.find((address) => address === form.get("demo"));
  const email = demo ?? String(form.get("email") ?? "").trim();
  const password = demo ? DEMO_PASSWORD : String(form.get("password") ?? "");
  if (!email || !password) return { error: "Enter your email and password.", email };

  const { auth } = await createClient();
  if (!demo && form.get("mode") === "signup") {
    if (password.length < 8) return { error: "Use at least 8 characters for your password.", email };
    const { data, error } = await auth.signUp({ email, password });
    if (error) return { error: error.message, email };
    if (!data.session) return { notice: "Check your inbox to confirm your email, then sign in.", email };
  } else {
    const { error } = await auth.signInWithPassword({ email, password });
    if (error) return { error: error.message, email };
  }
  redirect("/");
}

export async function signOut() {
  const { auth } = await createClient();
  await auth.signOut({ scope: "local" });
  redirect("/login");
}
