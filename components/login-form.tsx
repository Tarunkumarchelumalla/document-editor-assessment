"use client";

import { useActionState, useState } from "react";
import { DEMO_EMAILS } from "@/lib/demo.mjs";
import { authenticate, type LoginState } from "@/app/login/actions";
import { Avatar } from "./avatar";

export function LoginForm() {
  const [mode, setMode] = useState<"signin" | "signup">("signin");
  const [state, action, pending] = useActionState<LoginState, FormData>(authenticate, {});
  const signup = mode === "signup";
  return (
    <>
      <div>
        <h1>{signup ? "Create your account" : "Welcome back"}</h1>
        <p className="muted">Write, import and share documents.</p>
      </div>
      <form action={action} className="stack">
        <input type="hidden" name="mode" value={mode} />
        <label>
          Email
          <input name="email" type="email" autoComplete="email" required defaultValue={state.email} />
        </label>
        <label>
          Password
          <input
            name="password"
            type="password"
            autoComplete={signup ? "new-password" : "current-password"}
            minLength={signup ? 8 : undefined}
            required
          />
        </label>
        {state.error && <p className="error" role="alert">{state.error}</p>}
        {state.notice && <p className="notice" role="status">{state.notice}</p>}
        <button className="button primary" disabled={pending}>
          {pending ? "Please wait…" : signup ? "Create account" : "Sign in"}
        </button>
      </form>
      <button className="link" type="button" onClick={() => setMode(signup ? "signin" : "signup")}>
        {signup ? "I already have an account" : "Create an account"}
      </button>
      <form action={action} className="demo">
        <p className="muted">Just looking? Try a demo account:</p>
        <div>
          {DEMO_EMAILS.map((email) => (
            <button key={email} className="button" name="demo" value={email} disabled={pending}>
              <Avatar email={email} /> {email.split("@")[0]}
            </button>
          ))}
        </div>
      </form>
    </>
  );
}
