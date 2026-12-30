# Submission

| Item | Where |
|---|---|
| Live app | TODO: add URL |
| Walkthrough video | `VIDEO_URL.txt` |
| Source code | This folder |
| Setup and run instructions | `README.md` |
| Architecture note | `ARCHITECTURE.md` |
| AI workflow note | `AI_WORKFLOW.md` |
| Sample files to import | `samples/` |
| Screenshots | `screenshots/` |

## Test accounts

- `alice@example.com` / `folio-demo-2026`
- `bob@example.com` / `folio-demo-2026`

You can also create your own account.

## Suggested review path

1. On the login page, choose the **Alice** demo button. Then create a document, format it, and refresh.
2. Import `samples/sample.docx`.
3. Share it with Bob as **View only**.
4. In a private window, sign in as Bob and open it under **Shared with me**.
5. As Alice, change Bob to **Can edit**, then reload as Bob and edit.
6. Keep both windows open on the same document to see who is here now. Click the initials for the full list.
7. As Bob, select some text, open the comments panel and comment. Alice sees it without reloading.

## Status

**Built:** login, create, rename, edit, autosave, delete, import, original file download, sharing with viewer and editor roles, a list of who has access, a live view of who has the document open, and comments with replies, resolving and highlights.

**Not included:** live co-typing and cursors, version history, export, and invitations for people without an account.

**Known limits:** images are skipped on import and tables become paragraphs. If two people edit at once, the second is told to reload rather than having changes merged.

**Next 2 to 4 hours:** version history, browser tests, Markdown export, email invitations.
