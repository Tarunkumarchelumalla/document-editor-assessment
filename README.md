# Folio

A small document editor. Write rich text in the browser, import files, share documents with other people as viewers or editors, and comment on them.

**Stack:** Next.js (pages and API in one server, TypeScript), Supabase (Postgres, login and live updates), Cloudflare R2 (original uploads), Vercel (hosting).

## Demo

![One-minute demo: writing, importing, sharing and commenting as two people](demo/folio-demo.gif)

A sharper version is [on Google Drive](https://drive.google.com/file/d/1qYqXWE5p9d9YPrupkxijKIDw88-UB6-V/view) and in [demo/folio-demo.mp4](demo/folio-demo.mp4). It was recorded in the real app with two signed-in accounts, and is slightly sped up. It has captions and no sound.

**Contents**

- [Quickest way to try it](#quickest-way-to-try-it)
- [Features](#features)
- [Supported files](#supported-files)
- [Run locally](#run-locally)
- [Try the main flows](#try-the-main-flows)
- [Commands](#commands)
- [Tests and checks](#tests-and-checks)
- [Deploy](#deploy)
- [Troubleshooting](#troubleshooting)
- [Where things are](#where-things-are)

## Quickest way to try it

Open the live app: **https://document-editor-assessment.vercel.app** (nothing to install). The login page has a one-click button for each demo account:

| Email | Password |
|---|---|
| `alice@example.com` | `folio-demo-2026` |
| `bob@example.com` | `folio-demo-2026` |

To try sharing, sign in as Alice in one window and as Bob in a private window. You can also create your own account.

## Features

- Create, rename, edit and delete documents
- Bold, italic, underline, three heading sizes, bulleted and numbered lists
- Autosave, with retries when the connection drops and a warning if someone else saved first
- Import a file as a new document, and download the original later
- Share with another account as **View only** or **Can edit**, then change or remove access
- Separate lists for your own documents and those shared with you
- See who has access and who has the document open now
- Comment on selected text or the whole document, reply, resolve and reopen

What was left out, and why, is in [ARCHITECTURE.md](ARCHITECTURE.md).

## Supported files

`.txt`, `.md` and `.docx`, up to 4 MB. Each import becomes a new editable document. Headings, bold, italic, underline, lists and links are kept. Images are skipped, and tables become plain paragraphs. The old `.doc` format is not supported.

## Run locally

You need:

- [Node.js](https://nodejs.org) 24 (recommended), or 22.13 or later in the 22 series
- A free [Supabase](https://supabase.com) account
- Optional: a [Cloudflare](https://dash.cloudflare.com) account with R2 turned on, to keep original uploads

### 1. Get the code and install

```
git clone https://github.com/Tarunkumarchelumalla/document-editor-assessment.git
cd document-editor-assessment
npm install
```

Run every later command from this folder. If you downloaded the source instead, open the folder that contains `package.json` and run `npm install`.

### 2. Create the database

1. In Supabase, create a new project and wait until it is ready.
2. Open **SQL Editor** and start a new query.
3. Paste in all of `supabase/schema.sql` and choose **Run**.

Run it once, on a new project. It creates the tables, the access rules and the live presence rules.

### 3. Let new accounts sign in immediately

In Supabase, open **Authentication > Sign In / Providers > Email**, turn off **Confirm email** and save. This keeps the demo simple. A real product should leave it on. If you skip this step the demo accounts still work, but new accounts must confirm their email first.

### 4. Add your settings

Copy the example file.

macOS, Linux or Git Bash:

```
cp .env.example .env.local
```

Windows PowerShell:

```
Copy-Item .env.example .env.local
```

Open `.env.local` and fill it in:

| Setting | Needed | Where to find it |
|---|---|---|
| `SUPABASE_URL` | Yes | Your Supabase project's API settings. Looks like `https://abc.supabase.co` |
| `SUPABASE_ANON_KEY` | Yes | Supabase API keys: the `anon` or publishable key |
| `SUPABASE_SERVICE_ROLE_KEY` | For step 5 only | Supabase API keys: the `service_role` or secret key |
| `R2_ACCOUNT_ID` | No | Cloudflare R2 overview page |
| `R2_ACCESS_KEY_ID` | No | Created with an R2 API token |
| `R2_SECRET_ACCESS_KEY` | No | Shown once, when you create that token |
| `R2_BUCKET` | No | The name of your bucket |

For R2, create a private bucket, then an API token with **Object Read & Write** access to that bucket only. Without all four R2 values, import still works but the original file is not kept.

`.env.local` holds secrets. Git ignores it, and it should never be shared. The service role key bypasses every access rule: the app never uses it, only the script in the next step.

### 5. Create the demo accounts

```
npm run seed
```

This adds Alice, Bob and one document shared between them. It is safe to run again.

### 6. Start the app

```
npm run dev
```

Open http://localhost:3000. Press Ctrl+C in the terminal to stop.

To run the faster production version instead:

```
npm run build
npm start
```

## Try the main flows

1. **Write:** choose the Alice demo button, then **New document**. Give it a title, add a heading, some bold text and a list. Wait for **Saved**, then refresh. Everything is still there.
2. **Import:** go back to **Documents** and import `samples/sample.docx`. There are `.md` and `.txt` samples too.
3. **Share:** open a document, choose **Share**, enter `bob@example.com` and pick **View only**.
4. **Open as Bob:** in a private window, sign in as Bob. The document is under **Shared with me**, and Bob can read but not edit it.
5. **See who is here:** with both windows on the same document, each person sees the other's initials with a green ring.
6. **Comment:** as Bob, open the comments panel, select some text and comment. Alice sees it without refreshing and can reply or resolve it.
7. **Change access:** as Alice, change Bob to **Can edit**. Bob is told right away, and can edit after reloading.

## Commands

| Command | What it does |
|---|---|
| `npm run dev` | Starts the app for development |
| `npm run build` | Makes a production build |
| `npm start` | Runs the production build |
| `npm test` | Runs the automated tests |
| `npm run typecheck` | Checks the TypeScript types |
| `npm run seed` | Creates the demo accounts |
| `npm run check:live -- <url>` | Tests a running app end to end |
| `npm run deploy` | Deploys to Vercel |

## Tests and checks

`npm test` needs no accounts, keys or internet. It covers:

- **Access rules:** who can read, edit, share, comment and delete, run against the real `schema.sql` in an in-memory Postgres
- **File import:** each file type, plus damaged, empty, oversized and unsafe files
- **Comment highlights:** finding the commented text after a document changes

`npm run check:live` signs in to a running app as Alice and Bob and checks import, R2, sharing, permissions, comments, presence and save conflicts. Start the app first, then use a second terminal. It needs the demo accounts and all four R2 settings, and deletes the documents it creates. Without a URL it checks http://localhost:3000.

## Deploy

Finish the local setup first, because deploying copies the settings from `.env.local`.

```
npx vercel login
npm run deploy
```

This creates or updates a Vercel project named `folio-docs` (change the name in `scripts/deploy.mjs` to use another), copies the Supabase and R2 settings, and deploys. It never sends `SUPABASE_SERVICE_ROLE_KEY`. Vercel prints the live URL at the end. Then check it:

```
npm run check:live -- https://your-app.vercel.app
```

`vercel.json` runs the server in Dublin, close to this project's database. If your Supabase project is elsewhere, change `dub1` to a nearby [Vercel region](https://vercel.com/docs/regions).

## Troubleshooting

| Problem | Fix |
|---|---|
| `Set SUPABASE_URL and SUPABASE_ANON_KEY` | `.env.local` is missing or incomplete. Fill it in, then restart the app |
| `.env.local` not found when running a script | Do step 4, and run the command from the project folder |
| The demo buttons don't sign in | Run `npm run seed` |
| A new account can't sign in | Turn off **Confirm email** (step 3), or confirm the email |
| `relation already exists` when running the schema | It has already been run on this Supabase project. Use a new project for a clean start |
| Sharing says the person can't be found | They need an account first. There are no email invitations |
| Import works, but there is no original to download | Check all four `R2_` values, and that the token can write to that bucket |
| Port 3000 is in use | Run `npm run dev -- -p 3001` and open http://localhost:3001 |
| Nothing loads after a long break | Supabase pauses unused free projects. Open the project in Supabase and restore it |

## Where things are

| Path | What |
|---|---|
| `app/` | Pages: login, document list and editor |
| `app/api/` | API routes |
| `components/` | Interface: editor, toolbar, sharing, comments |
| `components/use-autosave.ts` | Saving, retries and conflict handling |
| `components/use-people.ts` | Who has access and who is here |
| `lib/import.ts` | File to document conversion |
| `lib/editor-schema.ts` | The formatting a document can contain |
| `lib/quote.ts` | Finds the text a comment is about |
| `lib/r2.ts` | Storing original uploads |
| `supabase/schema.sql` | Tables and access rules |
| `tests/` | Automated tests |
| `scripts/` | Demo accounts, live checks and deploy |
| `samples/` | Files to try importing |
| `demo/` | One-minute product demo, as video and GIF |
| `screenshots/` | What the app looks like |

More detail: [architecture note](ARCHITECTURE.md), [AI workflow note](AI_WORKFLOW.md), [submission checklist](SUBMISSION.md).
