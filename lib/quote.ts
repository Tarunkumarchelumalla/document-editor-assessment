import type { Node } from "@tiptap/pm/model";

/**
 * Comments point at text by quoting it, not by marking the document. That lets
 * view-only people comment, and keeps comments out of the saved content.
 */
export type Quote = { quote: string; occurrence: number };

/** The document as plain text, with the editor position of every character. */
function flatten(doc: Node) {
  let text = "";
  const positions: number[] = [];
  doc.descendants((node, position) => {
    if (node.isTextblock && text) {
      text += "\n";
      positions.push(position);
    }
    if (node.isText) {
      for (let index = 0; index < node.text!.length; index++) positions.push(position + index);
      text += node.text;
    } else if (node.type.name === "hardBreak") {
      text += "\n";
      positions.push(position);
    }
  });
  return { text, positions };
}

function matches(text: string, quote: string) {
  const found: number[] = [];
  for (let at = text.indexOf(quote); at !== -1; at = text.indexOf(quote, at + 1)) found.push(at);
  return found;
}

/** Describes a selection, or null if it holds no text. */
export function quoteAt(doc: Node, from: number, to: number): Quote | null {
  if (from === to) return null;
  const { text, positions } = flatten(doc);
  let start = positions.findIndex((position) => position >= from);
  if (start === -1) return null;
  let end = positions.findIndex((position) => position >= to);
  if (end === -1) end = positions.length;
  while (start < end && /\s/.test(text[start])) start++;
  while (end > start && /\s/.test(text[end - 1])) end--;
  if (start === end) return null;
  const quote = text.slice(start, end);
  return { quote, occurrence: matches(text, quote).indexOf(start) };
}

/** Finds quotes in the current text. A quote whose text was edited away gives null. */
export function locate(doc: Node, quotes: Quote[]) {
  const { text, positions } = flatten(doc);
  return quotes.map(({ quote, occurrence }) => {
    const found = matches(text, quote);
    const start = found[Math.min(occurrence, found.length - 1)];
    if (start === undefined) return null;
    return { from: positions[start], to: positions[start + quote.length - 1] + 1 };
  });
}
