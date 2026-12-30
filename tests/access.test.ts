import { readFileSync } from "node:fs";
import { PGlite } from "@electric-sql/pglite";
import { beforeAll, beforeEach, describe, expect, it } from "vitest";

/**
 * Runs the real supabase/schema.sql in an in-process Postgres, with small stand-ins
 * for the parts Supabase provides, and checks the access rules as different users.
 */
const ALICE = "00000000-0000-4000-8000-00000000000a";
const BOB = "00000000-0000-4000-8000-00000000000b";
const CAROL = "00000000-0000-4000-8000-00000000000c";

let db: PGlite;
let doc: string;

/** Runs one statement as a signed-in user, the way Supabase's API does. */
async function as<T = Record<string, unknown>>(user: string, sql: string, params: unknown[] = []) {
  return db.transaction(async (tx) => {
    await tx.query("select set_config('test.uid', $1, true)", [user]);
    await tx.exec("set local role authenticated");
    const result = await tx.query<T>(sql, params);
    return { rows: result.rows, changed: result.affectedRows ?? 0 };
  });
}

const share = (user: string, email: string, role: string) =>
  as(user, "select public.share_document($1, $2, $3)", [doc, email, role]);
const canRead = async (user: string) =>
  (await as(user, "select id from public.documents where id = $1", [doc])).rows.length === 1;
const rename = async (user: string) =>
  (await as(user, "update public.documents set title = 'Changed' where id = $1", [doc])).changed;

beforeAll(async () => {
  db = new PGlite();
  await db.exec(`
    create role anon; create role authenticated;
    create schema auth; grant usage on schema auth to authenticated;
    create schema realtime; grant usage on schema realtime to authenticated;
    create table realtime.messages (extension text);
    alter table realtime.messages enable row level security;
    grant select, insert on realtime.messages to authenticated;
    create function realtime.topic() returns text language sql stable
      as $$ select current_setting('test.topic', true) $$;
    create table auth.users (id uuid primary key, email text);
    create function auth.uid() returns uuid language sql stable
      as $$ select nullif(current_setting('test.uid', true), '')::uuid $$;
  `);
  await db.exec(readFileSync(new URL("../supabase/schema.sql", import.meta.url), "utf8"));
  await db.query("insert into auth.users values ($1,'Alice@example.com'), ($2,'bob@example.com'), ($3,'carol@example.com')", [ALICE, BOB, CAROL]);
});

beforeEach(async () => {
  const created = await as<{ id: string }>(ALICE, "insert into public.documents (title) values ('Plan') returning id");
  doc = created.rows[0].id;
});

describe("document access", () => {
  it("keeps a new document private to its owner", async () => {
    expect(await canRead(ALICE)).toBe(true);
    expect(await canRead(BOB)).toBe(false);
    expect(await rename(BOB)).toBe(0);
  });

  it("lets a viewer read but not change", async () => {
    await share(ALICE, "bob@example.com", "viewer");
    expect(await canRead(BOB)).toBe(true);
    expect(await rename(BOB)).toBe(0);
    expect(await canRead(CAROL)).toBe(false);
  });

  it("lets an editor change but not delete, share, or take ownership", async () => {
    await share(ALICE, " BOB@example.com ", "editor");
    expect(await rename(BOB)).toBe(1);
    expect((await as(BOB, "delete from public.documents where id = $1", [doc])).changed).toBe(0);
    await expect(share(BOB, "carol@example.com", "viewer")).rejects.toThrow("not_owner");
    await expect(
      as(BOB, "update public.documents set owner_id = $1 where id = $2", [BOB, doc]),
    ).rejects.toThrow("permission denied");
  });

  it("changes a role in place, and removes access when revoked", async () => {
    await share(ALICE, "bob@example.com", "editor");
    await share(ALICE, "bob@example.com", "viewer");
    expect(await rename(BOB)).toBe(0);
    const remove = "delete from public.document_shares where document_id = $1 and user_id = $2";
    expect((await as(BOB, remove, [doc, BOB])).changed).toBe(0);
    expect((await as(ALICE, remove, [doc, BOB])).changed).toBe(1);
    expect(await canRead(BOB)).toBe(false);
  });

  it("blocks people from granting themselves access", async () => {
    await expect(
      as(BOB, "insert into public.document_shares values ($1, $2, 'editor')", [doc, BOB]),
    ).rejects.toThrow("permission denied");
    await expect(share(BOB, "bob@example.com", "editor")).rejects.toThrow("not_owner");
  });

  it("explains invalid shares", async () => {
    await expect(share(ALICE, "nobody@example.com", "viewer")).rejects.toThrow("user_not_found");
    await expect(share(ALICE, "alice@example.com", "viewer")).rejects.toThrow("cannot_share_with_self");
    await expect(share(ALICE, "bob@example.com", "admin")).rejects.toThrow("bad_role");
  });

  it("only reveals emails of people you share with", async () => {
    const emails = async (user: string) =>
      (await as<{ email: string }>(user, "select email from public.profiles order by email")).rows.map((r) => r.email);
    await share(ALICE, "bob@example.com", "viewer");
    expect(await emails(BOB)).toEqual(["alice@example.com", "bob@example.com"]);
    expect(await emails(CAROL)).toEqual(["carol@example.com"]);
  });

  it("shows everyone on a document who else has access, until they are removed", async () => {
    const roles = async (user: string) =>
      (await as<{ email: string }>(user, `select p.email from public.document_shares s
        join public.profiles p on p.id = s.user_id where s.document_id = $1 order by p.email`, [doc])).rows.map((r) => r.email);
    await share(ALICE, "bob@example.com", "viewer");
    expect(await roles(CAROL)).toEqual([]);
    await share(ALICE, "carol@example.com", "editor");
    expect(await roles(BOB)).toEqual(["bob@example.com", "carol@example.com"]);
    await as(ALICE, "delete from public.document_shares where document_id = $1 and user_id = $2", [doc, BOB]);
    expect(await roles(BOB)).toEqual([]);
  });

  it("only lets people on a document join its presence channel", async () => {
    const join = (user: string, topic: string, extension = "presence") =>
      db.transaction(async (tx) => {
        await tx.query("select set_config('test.uid', $1, true), set_config('test.topic', $2, true)", [user, topic]);
        await tx.exec("set local role authenticated");
        await tx.query("insert into realtime.messages values ($1)", [extension]);
      });
    await share(ALICE, "bob@example.com", "viewer");
    await join(ALICE, `document:${doc}`);
    await join(BOB, `document:${doc}`);
    await expect(join(CAROL, `document:${doc}`)).rejects.toThrow("row-level security");
    await expect(join(ALICE, "document:not-an-id")).rejects.toThrow("row-level security");
    await expect(join(ALICE, `document:${doc}`, "broadcast")).rejects.toThrow("row-level security");
  });

  describe("comments", () => {
    const comment = async (user: string, parent: string | null = null, target = doc) =>
      (await as<{ id: string }>(user, "insert into public.comments (document_id, parent_id, body) values ($1, $2, 'Hi') returning id", [target, parent])).rows[0].id;
    const read = async (user: string) =>
      (await as(user, "select id from public.comments where document_id = $1", [doc])).rows.length;
    const resolve = async (user: string, id: string) =>
      (await as(user, "update public.comments set resolved = true where id = $1", [id])).changed;
    const remove = async (user: string, id: string) =>
      (await as(user, "delete from public.comments where id = $1", [id])).changed;

    it("lets everyone on the document comment and reply, and nobody else", async () => {
      await share(ALICE, "bob@example.com", "viewer");
      const thread = await comment(BOB);
      await comment(ALICE, thread);
      expect(await read(BOB)).toBe(2);
      expect(await read(CAROL)).toBe(0);
      await expect(comment(CAROL)).rejects.toThrow("row-level security");
    });

    it("keeps replies one level deep and on the same document", async () => {
      const thread = await comment(ALICE);
      const reply = await comment(ALICE, thread);
      await expect(comment(ALICE, reply)).rejects.toThrow("row-level security");
      const other = await as<{ id: string }>(ALICE, "insert into public.documents (title) values ('Other') returning id");
      await expect(comment(ALICE, thread, other.rows[0].id)).rejects.toThrow("row-level security");
    });

    it("limits who can resolve and delete", async () => {
      await share(ALICE, "bob@example.com", "viewer");
      const alices = await comment(ALICE);
      const bobs = await comment(BOB);
      expect(await resolve(BOB, alices)).toBe(0);
      expect(await remove(BOB, alices)).toBe(0);
      expect(await resolve(BOB, bobs)).toBe(1);
      await share(ALICE, "bob@example.com", "editor");
      expect(await resolve(BOB, alices)).toBe(1);
      expect(await remove(BOB, alices)).toBe(0);
      expect(await remove(ALICE, bobs)).toBe(1);
    });

    it("stops people from rewriting comments or posting as someone else", async () => {
      const thread = await comment(ALICE);
      await expect(as(ALICE, "update public.comments set body = 'x' where id = $1", [thread])).rejects.toThrow("permission denied");
      await expect(
        as(ALICE, "insert into public.comments (document_id, author_id, body) values ($1, $2, 'x')", [doc, BOB]),
      ).rejects.toThrow("permission denied");
    });

    it("ends with access", async () => {
      await share(ALICE, "bob@example.com", "editor");
      const bobs = await comment(BOB);
      await as(ALICE, "delete from public.document_shares where document_id = $1", [doc]);
      expect(await read(BOB)).toBe(0);
      expect(await remove(BOB, bobs)).toBe(0);
      expect(await read(ALICE)).toBe(1);
    });
  });

  it("refuses a save based on an old version", async () => {
    const save = (version: number) =>
      as(ALICE, "update public.documents set title = 'Saved' where id = $1 and version = $2", [doc, version]);
    expect((await save(1)).changed).toBe(1);
    expect((await save(1)).changed).toBe(0);
    expect((await save(2)).changed).toBe(1);
  });
});
