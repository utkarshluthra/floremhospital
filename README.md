# Florem Hospital website with health library editor

This is the redesigned floremhospital.com plus a working blog system. Florem's team signs in at `/admin`, writes articles with images, labels them, and publishes, edits, unpublishes or deletes them. Ob/Gyn articles (mother and child) and Blue articles (advanced care) live in separate workspaces with their own labels, and the public site shows them in separate sections.

Everything runs as one Vercel project:

| Part | What it uses |
|---|---|
| Website and editor screens | Static files in `public/`, served by Vercel's CDN |
| Backend | One serverless function, `api/router.js` |
| Database | Neon Postgres, added through Vercel's Storage tab |
| Images | Vercel Blob, also added through the Storage tab |

## Folder guide

| Path | What it is |
|---|---|
| `public/index.html` | The public site. It loads articles from the database and falls back to the 13 built-in articles if the database can't be reached |
| `public/admin/` | The editor (`/admin`) |
| `api/router.js` | Every API route: sign-in, articles, labels, image uploads, team, share pages and the sitemap |
| `lib/` | Database, auth, sanitising, label suggestions, storage and share-page code. `lib/migrate.js` creates the tables and loads the 13 existing articles on first run |
| `vercel.json` | Routes, security headers and function settings |
| `scripts/dev-server.mjs` | Runs everything locally with a built-in database. No accounts needed |
| `scripts/smoke-test.mjs` | 45 end-to-end API checks |
| `design-source/` | Template, styles and scripts that `public/index.html` is built from (see "Changing the public site's design") |

## Deploy on Vercel (about 15 minutes)

**Plan:** use Vercel Pro. Vercel's Hobby plan is for personal, non-commercial projects only, and a hospital website counts as commercial use.

1. **Put the code on GitHub.** Create a private repository and push this folder to it. Don't commit `node_modules`, `.devdata` or `.env`; `.gitignore` already excludes them.
2. **Import the project.** In Vercel, choose Add New, then Project, then the repository. Leave the framework preset as Other and the build settings empty; `vercel.json` handles the rest. Deploy. The first deploy will show "No database is connected", which is expected.
3. **Add the database.** In the project, open Storage, choose Create Database, then Neon (Postgres). Pick the Singapore region, which is the closest to India and matches where `vercel.json` runs the function (`sin1`). Connect it to Production, Preview and Development. Vercel adds `DATABASE_URL` for you.
4. **Add image storage.** In Storage, choose Create, then Blob. Set access to **Public**; this can't be changed later, and article images must be public. Connect it to the project.
5. **Add these environment variables** under Settings, Environment Variables (all environments):

   | Name | Value |
   |---|---|
   | `SESSION_SECRET` | A long random string. Generate one with `openssl rand -hex 32` |
   | `ADMIN_EMAIL` | Email for the first admin account |
   | `ADMIN_PASSWORD` | That admin's starting password, at least 10 characters |
   | `ADMIN_NAME` | Optional, for example `Dr. Josan` |
   | `ANTHROPIC_API_KEY` | Optional. Lets "Suggest labels" ask Claude as well as matching keywords |

6. **Redeploy** (Deployments, then the latest one, then Redeploy).
7. **Check it.** Open `/api/health`. Every value should be `true`. Then open `/admin` and sign in with the admin email and password. On the first request, the database tables, starter labels and the 13 existing articles are created automatically.
8. **Connect the domain.** Under Settings, Domains, add `www.floremhospital.com` and `floremhospital.com`, then update the DNS records where the domain is registered (currently pointed at Wix) to the values Vercel shows.

After the admin account exists, the `ADMIN_*` variables aren't used again. You can remove `ADMIN_PASSWORD` from Vercel once you've signed in and changed your password.

## Using the editor

- **Workspaces.** The two tiles at the top left switch between Ob/Gyn and Blue. The whole editor changes colour, matching the site, so it's always clear which section you're writing for.
- **Writing.** Use New article, add a cover photo with a description (alt text), then a title, a one-line summary and the article. The toolbar covers headings, an intro paragraph, bold, italic, links, lists, highlight boxes, quotes, images and dividers. Text pasted from Word or Google Docs is cleaned automatically.
- **Images.** Photos are resized in the browser before upload, so large phone photos upload quickly and pages stay light. Every upload is kept under Images for reuse.
- **Labels.** Each article has one category and up to five labels. The Suggest button reads the article and proposes labels based on each label's keywords. Edit labels and their keywords under Labels. Deleting a category asks where its articles should move.
- **Publishing.** Publish is blocked until the article has a title, summary, cover with alt text, category and at least 80 words; the editor lists anything missing. Pick a future publish date to schedule an article. Changes reach the public site within about a minute.
- **Preview.** Shows the article exactly as it will look on the site, including unsaved changes, without publishing.
- **Safety nets.** Unsaved work is backed up on the device and offered back if the browser closes. If two people edit the same article, the second save is stopped instead of silently overwriting the first. Deleted articles go to Trash and can be restored as drafts. Only admins can delete articles permanently.
- **Team.** Admins add people under Team and choose which workspaces they can use. New people get a temporary password, with a ready message to send on WhatsApp, and must set their own password at first sign-in. Switching someone off signs them out at once.

## Share links

Every live article has a clean address, `/blog/<article-address>`. WhatsApp, LinkedIn and Facebook previews show that article's own title, summary and cover photo. The article page has WhatsApp and Copy link buttons that use this address. `/sitemap.xml` lists every live article for Google.

## Security

- Passwords are hashed with scrypt. Sessions use signed, HTTP-only cookies that last 7 days. Changing a password, resetting it, or changing someone's access signs them out everywhere.
- After 5 failed sign-ins for one email, or 20 from one network, sign-in pauses for 15 minutes.
- Every change request must carry a custom header, which blocks forged requests from other sites.
- Article HTML is cleaned on the server, so scripts and unsafe attributes can't reach the public site.
- Uploads are checked by their file contents, not their name, and limited to 4 MB after compression.
- The editor sends a strict Content-Security-Policy and is hidden from search engines.
- Editors can only see and change articles in the workspaces they've been given.

## Run it locally

```bash
npm install
ADMIN_EMAIL=you@example.com ADMIN_PASSWORD=changeme1234 npm run dev
# open http://localhost:3000 and http://localhost:3000/admin
```

Data is stored in `.devdata/` (a built-in Postgres and an uploads folder). Delete that folder to start fresh. To run the API checks, start the server and run:

```bash
BASE=http://localhost:3000 ADMIN_EMAIL=you@example.com ADMIN_PASSWORD=changeme1234 npm test
```

To work against the real Vercel database and storage, run `vercel env pull .env.local`, load it into your shell, then run `npm run dev`.

## Changing the public site's design

`public/index.html` is generated from `design-source/` by `design-source/build/build_site.py`. The script expects the original photos in a folder (the `RAW` path at the top of the script); those photos are in the earlier full package (`florem-redesign.zip`, under `source/assets/original-images`). Set the paths, then run `python3 build_site.py ../../public/index.html`. Article content no longer needs a rebuild, because it comes from the editor.

## What Florem owns, and what can be delegated

**Florem must decide or own:**

- Who gets admin access, and who edits Ob/Gyn versus Blue. Keep at least two admins so no one gets locked out.
- A medical review rule, for example "no article goes live without a named reviewer". The editor has a "Medically reviewed by" field shown on the article, but doesn't enforce it.
- The Vercel Pro account and billing, owned by the hospital rather than a vendor.
- Checking the 13 existing articles and their automatically assigned labels.

**A developer can handle:**

- Steps 1 to 8 of the deployment, and the DNS change.
- Connecting the site's booking form, which still shows a confirmation without sending anything.
- Adding Hindi or Punjabi articles (the editor stores any language as written).

## Known limits

- Only the latest version of each article is kept. There is no edit history beyond the activity feed.
- Images stay in storage when the article using them is deleted, so they can be reused.
- The public library has world, category and label filters, but no text search.
- Changes can take up to a minute to appear on the site because of caching.
# floremhospital
