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
| `scripts/staff-test.mjs` | Checks of staff roles, the Connect link and emergencies |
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
   | `TURNSTILE_SITE_KEY`, `TURNSTILE_SECRET_KEY` | Optional. Cloudflare Turnstile for the careers form |
   | `RESEND_API_KEY`, `HR_EMAIL`, `HR_FROM` | Optional. Email HR on every new application |
   | `ADMIN_PASSWORD` | That admin's starting password, at least 10 characters |
   | `ADMIN_NAME` | Optional, for example `Dr. Josan` |
   | `TURNSTILE_SITE_KEY` and `TURNSTILE_SECRET_KEY` | Recommended. Cloudflare Turnstile protects the call-back form from bots. It's free: in Cloudflare, open Turnstile, add a widget for `floremhospital.com`, and copy the two keys. Without them, the form asks a simple "What is 3 + 4?" question instead |
   | `CONNECT_URL`, `BRIDGE_SECRET` | Optional. The WhatsApp assistant (Florem Pregnancy Connect): its https address, and the shared secret of at least 32 characters that signs every request both ways. Use the same secret on Connect, and set Connect's `BRIDGE_URL` to `https://<this site>/api/bridge`. In AiSensy, set the webhook to `https://<this site>/api/webhook/whatsapp`; deliveries go on to Connect unchanged |
   | `PAYMENT_PROVIDER`, `PAYMENT_HOLD_MINUTES` | For local work only: `simulated` turns on a practice payment page. It is ignored on Vercel; a real provider is not chosen yet, so paid video times and payment for visits are not offered. The second is how long a time is held, 15 minutes if empty |
   | `QUERY_WEBHOOK_URL` | Optional. Posts every new call-back request to Slack, Google Chat, n8n, Zapier or Make, so the desk gets an alert |
   | `ANTHROPIC_API_KEY` | Optional. Lets "Suggest labels" ask Claude as well as matching keywords, and turns on "Draft with Claude" for Hindi and Punjabi article versions |
   | `ANTHROPIC_TRANSLATE_MODEL` | Optional. The Claude model used for translation drafts. Default `claude-sonnet-5-5` |

6. **Redeploy** (Deployments, then the latest one, then Redeploy).
7. **Check it.** Open `/api/health`: `ok` should be `true`. If it is not, the Vercel function logs say which setting is missing. Then open `/admin` and sign in with the admin email and password; `/api/health` now lists every setting. On the first request, the database tables, starter labels and the 13 existing articles are created automatically.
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
- **Emergencies.** Open emergencies and distress cases from the WhatsApp assistant, refreshed every 10 seconds, for on-call staff, clinical leads and admins. Alerts go to the emergency desk. The front desk sees medical emergencies only, without the patient's words. A case stays until someone records that she was called back or answered. A **DO NOT PHONE** card has no number: she may be hurt at home and is answered only in her chat, which opens from the card. Only a clinical lead can decide there that a call is safe again. **Could not reach** records the try, keeps the case open and reminds the emergency desk once. To write to her, take over the chat, and hand it back to the assistant afterwards. If the link is down, the screen says so and never shows an empty list.
- **Chats.** The newest 100 WhatsApp chats, for the same roles. An opened chat shows who wrote each message (private ones only to clinical leads and admins), who has the chat now, any open emergency, and her details and bookings beside it. **What she told us**, above the messages, lists what she already told the assistant, in her own words, so that she need not explain it again.
- **WhatsApp call-backs.** Women who asked for a call in the chat, for on-call staff, the front desk, doctors (their own patients) and admins. Record each try; after the second without an answer the request closes.
- **Bookings.** The day's appointments from WhatsApp, the phone and the desk. The front desk, on-call staff, clinical leads and admins can add one; a doctor sees their own diary only, with **Her chat** on a booking whose WhatsApp chat is among their newest 200. Staff can move or cancel a booking, or record that she came or did not come; a woman who booked on WhatsApp is told there. Two people can never get the same time. When a woman asks the WhatsApp assistant to remove her details, her future bookings are cancelled, her name, number, age and notes go, and the booking shows **Details removed at her request**; the date, doctor and money stay for the accounts. Her call-back requests from the website are deleted.
- **Give to a doctor.** A booking in the hospital's shared diary (code `FLRM`) belongs to no doctor yet. Choose this on the booking to put it in a doctor's own diary; that doctor can then see it, and her chat. She gets a message only if the time changes.
- **Diaries and hours.** A week at a glance: choose a day to take it off or change its hours; the screen then says how many bookings this leaves outside, and changes none of them. Each doctor who takes appointments, and the hospital itself, has a diary with a code, weekly hours, days off, slot length, fees and the doctor's speciality in one line, which every doctor open for booking needs. The WhatsApp assistant recommends a doctor by that line, and women read it there with the name and the fees; the shared diary `FLRM` is never shown as a doctor. Under Team, choose a doctor's diary to tie their sign-in to it.
- **Paying for a visit.** With a visit fee in the diary, a woman who booked on WhatsApp may pay there; the visit is booked either way. Bookings show **Paid on WhatsApp**, **Paid at Florem** or **Pay at Florem**. When the desk has the money, choose Paid at Florem: her link stops working, and a payment that still comes in is refunded. If such a visit is cancelled, Bookings reminds staff to give the money back until they record **Money given back**.
- **WhatsApp report.** Per doctor, the women whose first message came through their link, who booked, and both; counts from the assistant, and clicks, chats and bookings per link or ad, for clinical leads and admins.
- **Access log** (admins). Who saw or closed which case, and who changed someone's role, admins included.
- **Insights.** Visits per day, pages viewed, call-back requests, taps on call, WhatsApp and directions, where visitors came from (Google, WhatsApp, Instagram and so on), phone versus desktop, language, and the most-read articles, for 7, 30, 90 or 365 days. Counting is cookieless: no banner is needed, nothing personal is stored, and visits are kept 13 months. Give access under Team.
- **Doctors** see emergencies, chats, call-backs and bookings of their own patients only, once their sign-in is tied to a diary.
- **Hospital staff.** Under Team, choose Front desk, On-call, Doctor or Clinical lead instead of Editor. They get no articles, only the patient screens for their role. The nurse role was removed: anyone who had it shows as **No role** and can open nothing until an admin gives them one.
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
- After 5 failed sign-ins for one email from one network, 20 from one network, or 50 for one email from anywhere, sign-in pauses for 15 minutes.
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

## Careers page and Hiring dashboard (December 2026)

**Public side.** `/careers` lists open roles and takes applications: personal details, qualification, council registration, experience, notice period, expected salary, a cover note and a resume (PDF or Word, up to 3 MB). The page carries Google for Jobs data for every open role, so roles can appear in Google job search.

**Spam protection.** Every application passes a quick check before it is accepted. Out of the box this is a built-in signed arithmetic question (no third party), plus a hidden honeypot field, a minimum fill time and a limit of 5 applications per hour per connection. To switch to Cloudflare Turnstile, add `TURNSTILE_SITE_KEY` and `TURNSTILE_SECRET_KEY` (free at dash.cloudflare.com, Turnstile) and redeploy. Nothing else changes.

**Hiring dashboard.** Sign in at `/admin` and open **Applications**. You get:
- headline numbers (new, this week, total, open positions, average days to first action, target 2 days);
- a pipeline bar by stage, a 30-day chart and counts per role;
- a list view and a drag-and-drop board across eight stages: New, Screening, Shortlisted, Interview, Offer made, Hired, On hold, Not selected;
- filters by stage, role, department, owner, rating and date, plus search and sorting, and CSV export of whatever is filtered;
- bulk stage moves and, for admins, bulk delete;
- a candidate page with call, WhatsApp and email buttons, a resume viewer and download, a stage picker, a star rating, an owner, an interview time (with a ready WhatsApp confirmation), notes and a full history, and their other applications.

Opening a new application moves it to Screening automatically, so "New" always means "nobody has looked yet".

**Open roles.** Under **Open roles** HR adds, edits, pauses, closes or deletes roles. Only Open roles show on the site. A role with applications can't be deleted, only closed, so the history stays.

**Who can see it.** Admins always can. Under **Team**, tick **Hiring** for HR staff (it sits with the other permissions: call-back requests, doctors, insights). Resumes are stored in the database and are only served to signed-in hiring users; they are never public links.

**Optional HR email alert.** Add `RESEND_API_KEY` (resend.com) and `HR_EMAIL` (comma-separated) to get an email for every new application. `HR_FROM` sets the sender once your domain is verified in Resend.

**Data requests.** If a candidate asks for their data to be removed, an admin opens the application and uses **Delete application and resume**. The resume is erased at once.

## Photos and videos (admin)

Every photo and video on the public site can be changed in the admin under **Photos & videos**, without a developer. It opens in the **Visual editor**: the real website inside the dashboard. Point at any photo or video and a small toolbar appears with Replace, Hide, Describe and Original. Hidden items show faded there, so they can be brought back. Choose the page (home, careers, any service page) and switch between computer and phone view. The **List** tab shows every place as cards instead.

What you can do:
- **Replace** any photo or video with a new photo or video. Photos are resized and compressed in the browser; videos get a cover image made automatically.
- **Hide** an item, or go back to the **Original** at any time.
- **Edit the photo gallery:** add, remove, reorder and caption items, then press Save gallery.
- **Describe** each photo (alt text), for Google and screen readers.

This covers the hero heartbeat monitor photos, the header NABH and NNF badges, every section photo and video, the careers page and the 10 service pages. Doctor photos are changed under **Doctors**, and article images in the article editor.

How it works: the site build tags every photo and video with a slot key (`data-slot`) and writes the list to `public/site-media.json`. Changes are saved in the `site_media` table, and the page applies them when it loads. Changes show on the site within about a minute (the API is cached for 30 seconds).

Access: admins, plus anyone with the **Photos and videos** permission under Team.

Storage: photos upload through the API. Videos (up to 200 MB) upload from the browser straight to the Vercel Blob store, using a short-lived token from `/api/admin/site-media/blob-token`. This needs the public Blob store connected under Storage in Vercel, which the site already uses for article images. Keep videos short, 10 to 30 seconds, because they play muted and on loop.

## Google Business Profile and Meta

The site is set up so Google, Facebook, Instagram and WhatsApp read it correctly:
- **Structured data** (schema.org Hospital): name, address, phones, 24×7 hours, map link, specialities, services, all 8 doctors, NABH and NNF credentials, and social profiles. Keep the name, address and phone identical to the Google Business Profile, character for character.
- **Share previews**: Open Graph and Twitter tags with a new 1200×630 preview image (`og-florem.jpg`), plus business contact tags Meta reads.
- **Careers** carries JobPosting data; `/careers` is in `sitemap.xml`.
- **Tracking (optional)**: in `public/site-config.js`, add the Meta Pixel ID and/or Google tag ID. The site then records page views and these events: Lead (booking form), Contact (call or WhatsApp tap), SubmitApplication (job application), FindLocation (map tap). Leave them blank and nothing loads.
- **Domain verification**: paste Meta's code into the empty `facebook-domain-verification` tag in `design-source/index.tpl.html` (and `public/index.html`), or verify by DNS, which needs no code. Do the same for `google-site-verification`, or verify Search Console by DNS.

After launch: in the Google Business Profile, set the website to `https://www.floremhospital.com/`, add the appointment link `https://www.floremhospital.com/#/book`, and submit `https://www.floremhospital.com/sitemap.xml` in Search Console. Refresh the preview in Meta's Sharing Debugger.

Ready-to-upload media for the Google Business Profile and Meta are in the separate **Florem edited media** folder: 28 enhanced facility photos and the two certificates as JPG, a 720×720 logo, a 1080×608 cover and five edited vertical videos (11 to 23 seconds, no sound) that suit Reels, Stories and Google profile videos.

## Photos and videos on the site

The originals from Florem were colour-corrected (white balance, contrast, saturation, sharpening) and saved as WebP in `public/assets/media/img` (1600 px and 720 px). The 32 phone clips were trimmed to their steadiest moments, colour-graded, cropped to vertical and joined with cross-fades into five reels in `public/assets/media/vid`, each with a poster image:

| Reel | Where | Length |
|---|---|---|
| hero | Not on the site; for Google, Instagram and Facebook | 14 s |
| nicu | Newborn intensive care section | 18 s |
| critical | Intensive care section | 16 s |
| rooms | "Built for the hours that matter most" | 23 s |
| paediatric | Photo gallery | 12 s |

Videos are muted, loop, and only play while on screen.

**Hero.** "Every heartbeat. Watched. Every hour." A live bedside monitor traces the heartbeat of five people Florem cares for: a newborn in the NICU (142 bpm), a mother in labour (88), a child with a fever (112), an adult in the ICU (96) and a grandfather after surgery (68). Each shows the normal range in plain words, a real Florem photo and a link to that care. It changes every 6 seconds; tapping a person holds it there. The heart pulses with each beat and the colour of the page follows the person. The consultation photo of the doctor who has left has been removed from every place it appeared.

The build now reuses images already in `public/assets/img`, so `FLOREM_RAW` is only needed for images that are not there yet. New strings from this update are translated in `design-source/i18n/hi.json` and `pa.json`; have a native speaker check them.

## Before launch, Florem should confirm

- **Patient consent** for the people visible in the photos and videos, especially babies in the NICU and paediatric clips and patients in the ICU clip.
- **NABH wording.** The certificate is NABH accreditation for Small Health Care Organisations (SHCO), valid to 10 March 2028. The TPA list says "NABH accredited (Pre.)". The site says "NABH accredited"; confirm that is the wording Florem wants.
- **Doctor photos** for the six doctors who show initials, and Dr. Gurpreet's qualification line (the panel list says MBBS, MD, FCCS). On first start after this update, the Doctors list in the admin is updated once to the 8-doctor panel; edit it there afterwards.
- **The four starter roles** on the careers page are examples; HR should edit or close them before launch.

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
