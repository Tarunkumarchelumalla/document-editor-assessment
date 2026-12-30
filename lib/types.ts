import type { JSONContent } from "@tiptap/core";

export type ShareRole = "viewer" | "editor";
export type Role = "owner" | ShareRole;

export type DocumentDetail = {
  id: string;
  title: string;
  content: JSONContent;
  version: number;
  sourceName: string | null;
  ownerEmail: string;
  role: Role;
};

export type DocumentSummary = {
  id: string;
  title: string;
  updatedAt: string;
  sourceName: string | null;
  /** Emails of everyone it is shared with, apart from the reader. */
  sharedWith: string[];
  preview: PreviewLine[];
  ownerEmail: string;
  role: Role;
};

/** One of the first few lines, for the page preview on the dashboard. */
export type PreviewLine = { heading: boolean; text: string };

/** Someone who can open a document, including its owner. */
export type Person = { userId: string; email: string; role: Role };

export type Comment = {
  id: string;
  /** Set on replies. */
  parentId: string | null;
  authorId: string;
  authorEmail: string | null;
  body: string;
  quote: string | null;
  occurrence: number;
  resolved: boolean;
  createdAt: string;
};
