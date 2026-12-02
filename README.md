# Florem Hospital website and editor

This is the redesigned floremhospital.com plus a working editor at `/admin`. Florem's team uses it to:

- write, label and publish health articles, with Ob/Gyn (mother and child) and Blue (advanced care) articles in separate workspaces;
- answer call-back requests that patients send from the website form;
- keep the doctors on the website up to date;
- see how many people visit, where they come from and how many ask for a call back;
- publish the site and its articles in English, Hindi and Punjabi.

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
| `public/index.html`, `public/hi/`, `public/pa/` | The public site in English, Hindi and Punjabi. It loads articles from the database and falls back to the 13 built-in articles if the database can't be reached |
| `public/admin/` | The editor (`/admin`) |
| `api/router.js` | The one Vercel function. It loads `lib/routes.js` and reports any startup error as readable JSON |
| `lib/routes.js` | Every API route: sign-in, articles, versions, translations, labels, images, call-back requests, doctors, team, visit counting, insights, share pages and the sitemap |
| `lib/` | Database, auth, form check (CAPTCHA), sanitising, label suggestions, storage and share-page code. `lib/migrate.js` creates and updates the tables, and loads the 13 existing articles and 4 doctors on first run |
| `vercel.json` | Routes, security headers and function settings |
| `scripts/dev-server.mjs` | Runs everything locally with a built-in database. No accounts needed |
| `scripts/smoke-test.mjs` | 81 end-to-end API checks |
| `design-source/` | Template, styles, scripts and Hindi/Punjabi translations that the three public pages are built from (see "Changing the public site's design") |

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
   | `TURNSTILE_SITE_KEY` and `TURNSTILE_SECRET_KEY` | Recommended. Cloudflare Turnstile protects the call-back form from bots. It's free: in Cloudflare, open Turnstile, add a widget for `floremhospital.com`, and copy the two keys. Without them, the form asks a simple "What is 3 + 4?" question instead |
   | `QUERY_WEBHOOK_URL` | Optional. Posts every new call-back request to Slack, Google Chat, n8n, Zapier or Make, so the desk gets an alert |
   | `ANTHROPIC_API_KEY` | Optional. Lets "Suggest labels" ask Claude as well as matching keywords, and turns on "Draft with Claude" for Hindi and Punjabi article versions |
   | `ANTHROPIC_TRANSLATE_MODEL` | Optional. The Claude model used for translation drafts. Default `claude-sonnet-5-5` |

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
- **Call-back requests.** Every form submission lands here within seconds, with the patient's name, number, what they need, preferred doctor, best time to call and any note. Staff can call or WhatsApp from the row, set a status (New, Called, Booked, No answer, Closed) and add desk notes. The menu shows a count of new requests, which refreshes every minute. Admins can export everything to Excel and delete a request when a patient asks for their details to be removed.
- **Doctors.** Add, edit, reorder, hide or remove doctors, with a photo, speciality, qualifications, short introduction and OPD timings. Changes show on the website and in the form's "Preferred doctor" list within a minute.
- **Written by.** Every article names its author, chosen from the doctors list only. An article can't be published without one, and the doctor's name, speciality and photo appear on the article. A doctor who has written articles can't be removed until those articles are given another author (or you confirm removal, which clears the byline). **The 13 existing articles have no doctor yet; pick one the next time each is updated.**
- **Version history.** Every save keeps a version (the latest 80 per language). History shows who saved what and when, compares any version with the editor (added text in green, removed in red) and restores it into the editor. Nothing changes on the site until you save or publish again.
- **Hindi and Punjabi.** The tabs above the cover switch between English, हिन्दी and ਪੰਜਾਬੀ. Each language has its own title, summary and text, and is published separately; cover, labels and author are shared. "Start from the English text" copies the English in to translate over; "Draft with Claude" (if `ANTHROPIC_API_KEY` is set) writes a first draft. Readers of the Hindi or Punjabi site see the English article until that language is live. **Someone fluent should read every translation, especially medical advice, before it goes live.**
- **Insights.** Visits per day, pages viewed, call-back requests, taps on call, WhatsApp and directions, where visitors came from (Google, WhatsApp, Instagram and so on), phone versus desktop, language, and the most-read articles, for 7, 30, 90 or 365 days. Counting is cookieless: no banner is needed, nothing personal is stored, and visits are kept 13 months. Give access under Team.
- **Team.** Admins add people under Team and choose which workspaces they can use, and whether they can see call-back requests or edit doctors. Request access is off by default because it shows patients' phone numbers. New people get a temporary password, with a ready message to send on WhatsApp, and must set their own password at first sign-in. Switching someone off signs them out at once.

## The call-back form

The form asks for the patient's name, mobile number, what they need, a preferred doctor (optional), the best time to call, an optional note, and consent to be called or messaged on WhatsApp. Bots are kept out by Cloudflare Turnstile (or the built-in question), a hidden trap field, a limit of 6 requests an hour from one network, and a one-time-use check. If the same number asks again within 12 hours while the first request is still open, no duplicate is created.

## Hindi and Punjabi site

The whole site is also at `/hi/` and `/pa/`, with a language switch in the top bar, the menu and the footer that keeps the reader on the same page. Each version has its own address, so Google can show it to people searching in that language (the pages link to each other with `hreflang`). Articles appear in the reader's language once that version is published, and in English until then. Share links work per language too: `/hi/blog/<article-address>` shows the Hindi title in WhatsApp previews.

The site's fixed text (about 780 strings) was translated into simple, everyday Hindi and Punjabi, keeping familiar English words such as ICU, NICU, OPD and scan. **It should be read by a fluent staff member before launch.** Corrections go in `design-source/i18n/translations.tsv` (one line per string: English, Hindi, Punjabi), then a rebuild (see below).

## Privacy policy

`/privacy` (and the footer link) explains what the site collects, why, how long it's kept, who can see it, and how to ask for a copy or deletion, following India's DPDP Act 2023. The form's consent line links to it. **Before launch, Florem must confirm two things in it:** the name and contact of the person who handles privacy complaints (the Grievance Officer; currently the hospital email and phone), and the 6-month retention period for call-back requests (the editor doesn't delete requests automatically, so the desk has to export and delete closed requests on that schedule).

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
- Patient details from the form are visible only to admins and staff given request access. Network addresses are stored only as one-way hashes, for rate limiting.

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

The three public pages are generated from `design-source/` by `design-source/build/build_site.py`. The script expects the original photos in a folder; those photos are in the earlier full package (`florem-redesign.zip`, under `source/assets/original-images`). Point `FLOREM_RAW` at that folder, then run these from `design-source/build/`:

```bash
python3 ../i18n/build_json.py                      # only after editing translations.tsv
python3 build_site.py ../../public/index.html en
python3 build_site.py ../../public/hi/index.html hi
python3 build_site.py ../../public/pa/index.html pa
```

The build lists any English text that has no translation yet; add those lines to `translations.tsv`. Article content no longer needs a rebuild, because it comes from the editor.

## What Florem owns, and what can be delegated

**Florem must decide or own:**

- Who gets admin access, who edits Ob/Gyn versus Blue, and who on the desk sees call-back requests. Keep at least two admins so no one gets locked out.
- How fast the desk calls back, and who checks the inbox on Sundays and at night. The form says "our desk will call you", so someone has to.
- How long patient requests are kept. Under India's data protection law (the DPDP Act), personal data should be deleted once it's no longer needed. A simple rule like "export and delete closed requests every 3 months" is enough.
- Photos and correct details for every doctor listed.
- A medical review rule, for example "no article goes live without a named reviewer". The editor has a "Medically reviewed by" field shown on the article, but doesn't enforce it.
- The Vercel Pro account and billing, owned by the hospital rather than a vendor.
- Checking the 13 existing articles and their automatically assigned labels.

**A developer can handle:**

- Steps 1 to 8 of the deployment, and the DNS change.
- Creating the Cloudflare Turnstile keys and the alert webhook (for example, a WhatsApp or Slack alert through n8n).
- Reviewing the Hindi and Punjabi wording with a fluent staff member, and entering their corrections.
- Translating the 13 existing articles (Claude drafts, then a fluent review).

## Known limits

- Images stay in storage when the article using them is deleted, so they can be reused.
- The public library has world, category and label filters, but no text search.
- Insights counts real browsers only, so its numbers will be a little lower than Google Analytics would show; ad blockers that block all requests to `/api/t` hide those visits.
- Doctor names, qualifications and article text written in the editor are shown as entered; the site doesn't translate them automatically.
- Changes can take up to a minute to appear on the site because of caching.
