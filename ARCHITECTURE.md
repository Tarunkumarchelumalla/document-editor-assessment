# Architecture note

## Shape

One Next.js app serves the pages and the API. The browser talks to this app for everything except live presence, which connects to Supabase Realtime directly. The app talks to Supabase as the signed-in user, and to a private R2 bucket.

| Data | Stored in | Why |
|---|---|---|
| Accounts | Supabase Auth | No custom password handling |
| Titles, content, shares, comments | Supabase Postgres | Content is small JSON, saved often, and sits next to its access rules |
| Original uploads | Cloudflare R2 | Binary files that are written once and rarely read |

## What I prioritized

**1. Access rules in the database.** Row level security decides who can read, edit, delete and share. The API passes along the user's own session and holds no admin key, so a mistake in a route can't expose someone else's document. Column permissions also stop an editor from making themselves the owner. The tests run these exact rules.

**2. Not losing work.** The editor saves shortly after typing stops, one request at a time, and retries after network or server failures. Each save names the version it started from. If someone else saved first, the server refuses the save and the editor says so, instead of silently overwriting their work.

**3. One definition of a document.** The editor, file import and API share one schema (`lib/editor-schema.ts`). Imported files can only produce content the editor supports, and the API rejects anything else. Scripts and unsafe links don't survive import.

**4. Knowing who you are working with.** Everyone on a document can see who has access and who has it open now. Presence uses one private Supabase Realtime channel per document, and the database refuses anyone without access. The browser only announces a user id, and names and roles always come from the API. If the owner changes or removes someone's access, that person's open page tells them immediately.

**5. Comments that stay out of the document.** A comment stores the text it is about, and the editor finds and highlights that text. Comments never touch the saved content, so view-only people can comment, and commenting can't cause a save conflict. If the text is edited away, the comment stays and says so. The database decides who can comment, resolve and delete.

## Tradeoffs

- **Content is JSON, not HTML.** Formatting round-trips exactly and there is no stored HTML to sanitize. Reading it outside the app needs a converter.
- **Presence, not live cursors.** Cursors only make sense when both people see the same text, so they belong with live merging.
- **People on a document see each other's emails.** That is what makes the access list useful, and strangers still see nothing.
- **Comments find text by matching it.** If the same words appear several times and earlier ones are removed, a highlight can move to another match. Tracking exact positions needs the live merging that CRDTs provide.
- **Conflicts are detected, not merged.** Live merging needs a different design (CRDTs and a socket server).
- **Sharing needs an existing account.** Email invitations were cut to avoid setting up email delivery.
- **R2 is optional at runtime.** If keeping the original fails, the user still gets their document.
- **The 4 MB limit** stays below Vercel's request size limit. Larger files would need direct-to-R2 uploads.

## Left out on purpose

Live co-typing and cursors, version history, export, folders and search.

## Next 2 to 4 hours

1. Version history, building on the existing version number
2. Browser tests for editing and sharing
3. Export to Markdown
4. Email invitations for people without an account
