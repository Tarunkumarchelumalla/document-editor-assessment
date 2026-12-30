import { readFileSync } from "node:fs";
import type { JSONContent } from "@tiptap/core";
import { describe, expect, it } from "vitest";
import { isValidContent } from "@/lib/editor-schema";
import { importFile } from "@/lib/import";

const sample = (name: string) => readFileSync(new URL(`../samples/${name}`, import.meta.url));
const types = (content: JSONContent) => content.content?.map((node) => node.type);

function marksOf(content: JSONContent, text: string): string[] | undefined {
  if (content.text === text) return content.marks?.map((mark) => mark.type) ?? [];
  for (const child of content.content ?? []) {
    const found = marksOf(child, text);
    if (found) return found;
  }
}

describe("importFile", () => {
  it("keeps Word formatting", async () => {
    const { title, content } = await importFile("sample.docx", sample("sample.docx"));
    expect(title).toBe("sample");
    expect(types(content)).toEqual(["heading", "paragraph", "bulletList", "orderedList"]);
    expect(marksOf(content, "9:00")).toEqual(["bold"]);
    expect(marksOf(content, "provided")).toEqual(["italic"]);
    expect(marksOf(content, "reply by Friday")).toEqual(["underline"]);
  });

  it("keeps Markdown formatting", async () => {
    const { content } = await importFile("sample.md", sample("sample.md"));
    expect(types(content)).toEqual(["heading", "paragraph", "bulletList", "orderedList"]);
    expect(marksOf(content, "every")).toEqual(["bold"]);
  });

  it("keeps every line of plain text, without treating it as HTML", async () => {
    const { content } = await importFile("a.TXT", Buffer.from("one\r\n\r\n<b>two</b>\r\n"));
    expect(content.content).toEqual([
      { type: "paragraph", content: [{ type: "text", text: "one" }] },
      { type: "paragraph" },
      { type: "paragraph", content: [{ type: "text", text: "<b>two</b>" }] },
    ]);
  });

  it("drops scripts and unsafe links", async () => {
    const md = Buffer.from("<script>alert(1)</script>\n\n[click](javascript:alert(1)) safe");
    const { content } = await importFile("bad.md", md);
    expect(JSON.stringify(content)).not.toMatch(/javascript:|alert\(1\)/);
    expect(JSON.stringify(content)).toContain("safe");
  });

  it.each([
    ["photo.png", Buffer.from("x"), 415],
    ["empty.txt", Buffer.alloc(0), 422],
    ["fake.docx", Buffer.from("not a zip"), 422],
    ["binary.txt", Buffer.from([0xff, 0xfe, 0x00]), 422],
    ["huge.txt", Buffer.alloc(4 * 1024 * 1024 + 1, 97), 413],
  ])("rejects %s", async (name, bytes, status) => {
    await expect(importFile(name, bytes)).rejects.toMatchObject({ status });
  });
});

describe("isValidContent", () => {
  it("accepts editor documents and rejects anything else", () => {
    expect(isValidContent({ type: "doc", content: [{ type: "paragraph" }] })).toBe(true);
    for (const bad of [null, {}, "text", { type: "paragraph" }, { type: "doc", content: [{ type: "script" }] }]) {
      expect(isValidContent(bad)).toBe(false);
    }
  });
});
