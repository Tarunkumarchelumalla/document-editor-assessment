import { getSchema } from "@tiptap/core";
import { describe, expect, it } from "vitest";
import { extensions } from "@/lib/editor-schema";
import { locate, quoteAt } from "@/lib/quote";

const schema = getSchema(extensions);
const doc = (...paragraphs: string[]) =>
  schema.nodeFromJSON({
    type: "doc",
    content: paragraphs.map((text) => ({ type: "paragraph", content: text ? [{ type: "text", text }] : [] })),
  });

describe("comment quotes", () => {
  it("round-trips a selection, including repeated words", () => {
    const node = doc("one two one");
    expect(quoteAt(node, 9, 12)).toEqual({ quote: "one", occurrence: 1 });
    expect(locate(node, [{ quote: "one", occurrence: 1 }])).toEqual([{ from: 9, to: 12 }]);
  });

  it("spans paragraphs and ignores surrounding spaces", () => {
    const node = doc("first line", "", "second line");
    const quote = quoteAt(node, 6, 21)!;
    expect(quote.quote).toBe("line\n\nsecond");
    const [range] = locate(node, [quote]);
    expect(node.textBetween(range!.from, range!.to, "|")).toBe("line||second");
  });

  it("follows text that moves, and reports text that is gone", () => {
    const quote = quoteAt(doc("ship it"), 1, 5)!;
    expect(locate(doc("New intro", "ship it"), [quote])).toEqual([{ from: 12, to: 16 }]);
    expect(locate(doc("something else"), [quote])).toEqual([null]);
  });

  it("gives nothing for an empty selection", () => {
    expect(quoteAt(doc("a b"), 2, 2)).toBeNull();
    expect(quoteAt(doc("a b"), 2, 3)).toBeNull();
  });
});
