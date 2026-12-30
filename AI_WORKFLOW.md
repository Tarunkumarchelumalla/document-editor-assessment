# AI workflow note

## Tool

Claude Code (Claude Opus 5.6), used for planning, code, tests and documentation.

## Where it sped things up

- Turning the brief into a scoped plan with explicit cuts
- Writing the database rules, API, UI and tests in one consistent style
- Building a Word file fixture and an in-memory Postgres setup, so access rules are tested without a live database

## What was changed or rejected

- **Hosting and server:** the AI first proposed React with a separate Cloudflare Worker API. I chose a single Next.js server.
- **Storage:** I leaned towards putting documents in Cloudflare because of size. After weighing it up, content went in Postgres, because it is small and needs access rules, and only original uploads went in R2.
- **Live cursors:** I considered them, and chose a complete "who's here" and comments over a partial version of live editing.
- **File keys:** storing the R2 path on the document would have let someone point their document at another person's file. The path is derived from the document id instead.
- **Upload limit:** lowered from 5 MB to 4 MB to fit Vercel's request limit.

## Bugs in AI-written code that testing caught

- File import and new documents returned a server error, because the shared API wrapper assumed every route has an id. Type checking and the build both passed; only running the app showed it.
- In the share dialog, focus started on the Done button, so typing an email and pressing Enter closed the dialog instead of sharing.
- Some uploads to R2 failed because the file size was not sent. The app kept working, as designed, but the original was silently missing. A missing tag in the redesigned dashboard gave it away.
- On phones, tapping a comment's quote did nothing the first time, because the panel covered the text.
- Dashboard times would have shown the server's time zone once deployed.

## How it was verified

- Automated tests for the access rules, covering owner, editor, viewer and stranger, including attempts to self-grant access and take ownership
- Automated tests for importing each file type, plus damaged, empty, oversized and unsafe files
- Type checking and a production build
- An end-to-end script that uses the running app as Alice and Bob, against the real database and R2
- Working through the app in a browser: formatting, saving and reopening, losing the connection mid-edit, two people editing at once, sharing, comments, the view-only page, and a phone-sized layout
