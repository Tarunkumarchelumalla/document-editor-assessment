// End-to-end check of a running app as Alice and Bob. Cleans up after itself.
// Usage: npm run check:live -- https://your-app.vercel.app
import assert from "node:assert/strict";
import { readFile } from "node:fs/promises";
import { createServerClient } from "@supabase/ssr";
import { DEMO_PASSWORD } from "../lib/demo.mjs";

const base = process.argv[2] ?? "http://localhost:3000";
const { SUPABASE_URL, SUPABASE_ANON_KEY } = process.env;

/** Signs in and returns a function that calls the app with that person's cookies. */
async function signIn(email) {
  const jar = new Map();
  const supabase = createServerClient(SUPABASE_URL, SUPABASE_ANON_KEY, {
    cookies: {
      getAll: () => [...jar].map(([name, value]) => ({ name, value })),
      setAll: (list) => list.forEach(({ name, value }) => jar.set(name, value)),
    },
  });
  const { error } = await supabase.auth.signInWithPassword({ email, password: DEMO_PASSWORD });
  if (error) throw error;
  const call = async (method, path, body) => {
    const isForm = body instanceof FormData;
    const response = await fetch(base + path, {
      method,
      redirect: "manual",
      headers: {
        cookie: [...jar].map(([name, value]) => `${name}=${encodeURIComponent(value)}`).join("; "),
        ...(body && !isForm ? { "content-type": "application/json" } : {}),
      },
      body: isForm ? body : body && JSON.stringify(body),
    });
    const bytes = Buffer.from(await response.arrayBuffer());
    let json;
    try { json = JSON.parse(bytes); } catch { /* not every response is JSON */ }
    return { status: response.status, json, bytes, text: bytes.toString() };
  };
  return Object.assign(call, { supabase });
}

/** Joins a document's presence channel. Resolves with the channel, or null if refused. */
async function join({ supabase }, id, key) {
  await supabase.realtime.setAuth();
  const channel = supabase.channel(`document:${id}`, { config: { private: true, presence: { key } } });
  const joined = await new Promise((resolve) => {
    channel.on("presence", { event: "sync" }, () => {}).subscribe((status) => resolve(status === "SUBSCRIBED"));
  });
  if (joined) await channel.track({ at: Date.now() });
  else await supabase.removeChannel(channel);
  return joined ? channel : null;
}

async function until(condition, message) {
  for (let tries = 0; tries < 50; tries++) {
    if (condition()) return;
    await new Promise((resolve) => setTimeout(resolve, 100));
  }
  assert.fail(message);
}

async function step(name, run) {
  await run();
  console.log("ok  ", name);
}

const [alice, bob] = await Promise.all([signIn("alice@example.com"), signIn("bob@example.com")]);
const docx = await readFile(new URL("../samples/sample.docx", import.meta.url));
const upload = (name, data) => {
  const form = new FormData();
  form.set("file", new File([data], name));
  return alice("POST", "/api/import", form);
};

const imported = await upload("Agenda é.docx", docx);
assert.equal(imported.status, 201, imported.text);
const path = `/api/documents/${imported.json.id}`;
const title = `Check ${Date.now()}`;

try {
  await step("import keeps title and formatting", async () => {
    const { json } = await alice("GET", path);
    assert.equal(json.title, "Agenda é");
    assert.equal(json.role, "owner");
    assert.deepEqual(json.content.content.map((node) => node.type), ["heading", "paragraph", "bulletList", "orderedList"]);
  });
  await step("original file downloads byte for byte", async () => {
    const file = await alice("GET", `${path}/original`);
    assert.equal(file.status, 200, file.text);
    assert.ok(file.bytes.equals(docx));
  });
  await step("originals are kept for every file type", async () => {
    const names = ["sample.txt", "sample.md", "sample.docx"].flatMap((name) => [name, name, name]);
    await Promise.all(names.map(async (name) => {
      const data = await readFile(new URL(`../samples/${name}`, import.meta.url));
      const { json: { id } } = await upload(name, data);
      const file = await alice("GET", `/api/documents/${id}/original`);
      await alice("DELETE", `/api/documents/${id}`);
      assert.equal(file.status, 200, `${name}: original was not kept`);
      assert.ok(file.bytes.equals(data), `${name}: original differs`);
    }));
  });
  await step("bad uploads are refused", async () => {
    assert.equal((await upload("photo.png", "x")).status, 415);
    assert.equal((await upload("fake.docx", "x")).status, 422);
  });
  await step("rename saves, and a stale save is refused", async () => {
    const { json } = await alice("GET", path);
    const first = await alice("PATCH", path, { title, version: json.version });
    assert.equal(first.status, 200, first.text);
    assert.equal((await alice("PATCH", path, { title: "stale", version: json.version })).status, 409);
  });
  await step("invalid content is refused", async () => {
    const { json } = await alice("GET", path);
    assert.equal((await alice("PATCH", path, { content: { type: "script" }, version: json.version })).status, 400);
    assert.equal((await alice("PATCH", path, { title: " ", version: json.version })).status, 400);
  });
  await step("a stranger cannot open, edit, download, share or delete", async () => {
    assert.equal((await bob("GET", path)).status, 404);
    assert.equal((await bob("PATCH", path, { title: "x", version: 1 })).status, 404);
    assert.equal((await bob("GET", `${path}/original`)).status, 404);
    assert.equal((await bob("POST", `${path}/shares`, { email: "bob@example.com", role: "editor" })).status, 403);
    assert.equal((await bob("DELETE", path)).status, 404);
    assert.equal((await bob("GET", `${path}/shares`)).status, 404);
    assert.equal((await bob("GET", `${path}/comments`)).status, 404);
    assert.equal((await bob("POST", `${path}/comments`, { body: "hi" })).status, 404);
    assert.equal(await join(bob, imported.json.id, "bob"), null);
    assert.ok(!(await bob("GET", "/")).text.includes(title));
  });
  await step("sharing with an unknown email explains itself", async () => {
    const { status, json } = await alice("POST", `${path}/shares`, { email: "nobody@example.com", role: "viewer" });
    assert.equal(status, 404);
    assert.match(json.error, /sign up/);
  });
  await step("a viewer can read and sees it on the dashboard, but cannot edit", async () => {
    assert.equal((await alice("POST", `${path}/shares`, { email: "Bob@example.com", role: "viewer" })).status, 204);
    const { json } = await bob("GET", path);
    assert.equal(json.role, "viewer");
    assert.equal(json.ownerEmail, "alice@example.com");
    assert.ok((await bob("GET", "/")).text.includes(title));
    assert.equal((await bob("PATCH", path, { title: "x", version: json.version })).status, 403);
  });
  await step("a viewer can comment, and people reply, resolve and delete within limits", async () => {
    const comments = `${path}/comments`;
    const bobs = await bob("POST", comments, { body: " Which door? ", quote: "Doors open", occurrence: 0 });
    assert.equal(bobs.status, 201, bobs.text);
    const alices = await alice("POST", comments, { body: "Looks good" });
    assert.equal((await alice("POST", comments, { body: "The front", parentId: bobs.json.id })).status, 201);
    assert.equal((await bob("POST", comments, { body: "  " })).status, 400);
    assert.equal((await bob("PATCH", comments, { commentId: alices.json.id, resolved: true })).status, 403);
    assert.equal((await bob("DELETE", comments, { commentId: alices.json.id })).status, 403);
    assert.equal((await bob("PATCH", comments, { commentId: bobs.json.id, resolved: true })).status, 204);
    const { json } = await bob("GET", comments);
    assert.deepEqual(
      json.map(({ authorEmail, body, quote, resolved }) => [authorEmail, body, quote, resolved]),
      [
        ["bob@example.com", "Which door?", "Doors open", true],
        ["alice@example.com", "Looks good", null, false],
        ["alice@example.com", "The front", null, false],
      ],
    );
    assert.equal((await alice("DELETE", comments, { commentId: bobs.json.id })).status, 204);
    assert.equal((await alice("GET", comments)).json.length, 1);
  });
  await step("an editor can edit but not delete", async () => {
    await alice("POST", `${path}/shares`, { email: "bob@example.com", role: "editor" });
    const { json } = await bob("GET", path);
    assert.equal((await bob("PATCH", path, { content: json.content, version: json.version })).status, 200);
    assert.equal((await bob("DELETE", path)).status, 403);
  });
  await step("both see who has access and who is here", async () => {
    for (const person of [alice, bob]) {
      const { json } = await person("GET", `${path}/shares`);
      assert.deepEqual(json.map(({ email, role }) => `${email} ${role}`), ["alice@example.com owner", "bob@example.com editor"]);
    }
    const [a, b] = await Promise.all([join(alice, imported.json.id, "alice"), join(bob, imported.json.id, "bob")]);
    assert.ok(a && b, "both should be allowed to join");
    const here = (channel) => Object.keys(channel.presenceState()).sort().join();
    await until(() => here(a) === "alice,bob" && here(b) === "alice,bob", "they should see each other");
    await bob.supabase.removeChannel(b);
    await until(() => here(a) === "alice", "Alice should see Bob leave");
    await alice.supabase.removeChannel(a);
  });
  await step("removing access takes effect", async () => {
    const { json: shares } = await alice("GET", `${path}/shares`);
    assert.equal((await alice("DELETE", `${path}/shares`, { userId: shares[1].userId })).status, 204);
    assert.equal((await bob("GET", path)).status, 404);
  });
} finally {
  await step("the owner can delete", async () => {
    assert.equal((await alice("DELETE", path)).status, 204);
    assert.equal((await alice("GET", path)).status, 404);
  });
}
console.log("All live checks passed on", base);
process.exit(0); // Realtime keeps its socket open.
