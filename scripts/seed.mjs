// Creates the two demo accounts and one shared document. Safe to run again.
import { createClient } from "@supabase/supabase-js";
import { DEMO_EMAILS, DEMO_PASSWORD } from "../lib/demo.mjs";

const { SUPABASE_URL, SUPABASE_ANON_KEY, SUPABASE_SERVICE_ROLE_KEY } = process.env;
if (!SUPABASE_URL || !SUPABASE_ANON_KEY || !SUPABASE_SERVICE_ROLE_KEY) {
  console.error("Fill in the three SUPABASE_ values in .env.local first.");
  process.exit(1);
}
const password = DEMO_PASSWORD;
const people = DEMO_EMAILS;
const options = { auth: { persistSession: false } };

const admin = createClient(SUPABASE_URL, SUPABASE_SERVICE_ROLE_KEY, options);
for (const email of people) {
  const { error } = await admin.auth.admin.createUser({ email, password, email_confirm: true });
  if (error && error.code !== "email_exists") throw error;
  console.log(error ? "exists " : "created", email);
}

const check = ({ data, error }) => {
  if (error) throw error;
  return data;
};
// Everything below runs as Alice, through the same access rules as the app.
const alice = createClient(SUPABASE_URL, SUPABASE_ANON_KEY, options);
const { user } = check(await alice.auth.signInWithPassword({ email: people[0], password }));
const owned = check(await alice.from("documents").select("id").eq("owner_id", user.id).limit(1));
if (owned.length === 0) {
  const text = (value, ...marks) => ({ type: "text", text: value, marks: marks.map((type) => ({ type })) });
  const content = {
    type: "doc",
    content: [
      { type: "heading", attrs: { level: 1 }, content: [text("Welcome to Folio")] },
      {
        type: "paragraph",
        content: [text("Alice owns this document and Bob "), text("can edit", "bold"), text(" it.")],
      },
    ],
  };
  const doc = check(
    await alice.from("documents").insert({ title: "Welcome to Folio", content }).select("id").single(),
  );
  check(await alice.rpc("share_document", { doc: doc.id, person_email: people[1], new_role: "editor" }));
  console.log("created shared welcome document");
}
