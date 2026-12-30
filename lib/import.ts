import type { JSONContent } from "@tiptap/core";
import { generateJSON } from "@tiptap/html";
import mammoth from "mammoth";
import { marked } from "marked";
import { extensions, isValidContent } from "./editor-schema";
import { ACCEPTED_TYPES, MAX_FILE_BYTES } from "./limits";

export class ImportError extends Error {
  constructor(message: string, readonly status: number) {
    super(message);
  }
}

const paragraph = (text: string): JSONContent =>
  text ? { type: "paragraph", content: [{ type: "text", text }] } : { type: "paragraph" };

/** Turns an uploaded file into a title and editor content. */
export async function importFile(name: string, bytes: Buffer) {
  const extension = name.slice(name.lastIndexOf(".")).toLowerCase();
  if (!ACCEPTED_TYPES.includes(extension)) {
    throw new ImportError("Only .txt, .md and .docx files are supported.", 415);
  }
  if (bytes.length === 0) throw new ImportError("That file is empty.", 422);
  if (bytes.length > MAX_FILE_BYTES) throw new ImportError("Files can be up to 4 MB.", 413);

  let content: JSONContent;
  try {
    if (extension === ".docx") {
      // Mammoth drops underline unless told otherwise.
      const { value } = await mammoth.convertToHtml({ buffer: bytes }, { styleMap: ["u => u"] });
      content = generateJSON(value, extensions);
    } else {
      const text = new TextDecoder("utf-8", { fatal: true }).decode(bytes).replace(/\r\n?/g, "\n");
      content =
        extension === ".md"
          ? generateJSON(await marked.parse(text), extensions)
          : { type: "doc", content: text.replace(/\n$/, "").split("\n").map(paragraph) };
    }
  } catch {
    throw new ImportError("That file could not be read. It may be damaged or not really a " + extension + " file.", 422);
  }
  if (!content.content?.length) content = { type: "doc", content: [{ type: "paragraph" }] };
  if (!isValidContent(content)) throw new ImportError("That file could not be converted.", 422);

  const title = name.slice(0, -extension.length).trim().slice(0, 200) || "Imported document";
  return { title, content };
}
