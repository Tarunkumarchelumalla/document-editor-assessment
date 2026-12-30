export const ACCEPTED_TYPES = [".txt", ".md", ".docx"];
// Vercel rejects request bodies over 4.5 MB, so stay under that.
export const MAX_FILE_BYTES = 4 * 1024 * 1024;
export const MAX_CONTENT_CHARS = 2_000_000;
