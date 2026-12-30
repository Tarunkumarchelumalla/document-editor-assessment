import { getSchema, type JSONContent } from "@tiptap/core";
import StarterKit from "@tiptap/starter-kit";

/** One definition of what a document may contain, shared by the editor, import and API. */
export const extensions = [
  StarterKit.configure({ heading: { levels: [1, 2, 3] }, link: { openOnClick: false } }),
];

const schema = getSchema(extensions);

export function isValidContent(value: unknown): value is JSONContent {
  try {
    const node = schema.nodeFromJSON(value);
    node.check();
    return node.type.name === "doc";
  } catch {
    return false;
  }
}
