# Florem Hospital: search strategy (SEO, local and AI answers)

Updated December 2026.

## 1. The real problem

People in Amritsar search for a need, not a hospital name: "NICU in Amritsar", "maternity hospital Amritsar", "gynaecologist near me", "CGHS hospital Amritsar", "24 hour emergency Majitha Road". Three things decide who shows up:

1. **The Google map pack**, which runs on the Google Business Profile, reviews and the address being the same everywhere.
2. **Ordinary results**, which need one indexable page per need.
3. **AI answers** from Google AI Overviews, ChatGPT, Perplexity and Gemini. These quote short, factual, well-structured answers.

Until now the site was one page with `#/` links. Google treats that as a single page, so Florem could only rank for its own name. Every service, the doctors and the insurance list were invisible to search.

## 2. What was done

| Area | Change | Why it matters |
|---|---|---|
| Indexable pages | 15 new static pages: `/services/` plus 10 service pages, `/doctors/`, `/insurance/`, `/contact/`, `/faq/` | One page per search intent, each able to rank by itself |
| On-page | A title, description, canonical, single H1, breadcrumbs, Open Graph and one clear call to action on every page | Click-through and relevance |
| Structured data | Every page has schema.org data: MedicalWebPage, MedicalClinic, Physician, FAQPage, BreadcrumbList. The home page adds Hospital, a service catalogue and FAQPage; careers adds JobPosting | Rich results; Google and AI engines read the facts directly |
| AI answers (AEO) | Every service page has 2 to 4 questions whose first sentence is the answer. `/faq/` collects all of them. `/llms.txt` gives AI crawlers a plain summary of the hospital | AI answers quote short, direct, verifiable statements |
| Internal links | The home page footer now uses real links to every service page; each service page links to related care, the doctors and the hub | Crawl paths and shared ranking strength |
| Sitemap | `sitemap.xml` now includes the 15 new pages and `/careers` (32 addresses on a fresh install) | Faster discovery |
| Trust (E-E-A-T) | Named doctors with qualifications, NABH and NNF accreditation with certificates, address and phone on every page, "page updated" date, medical disclaimer | Health is a "your money or your life" topic, so Google weighs trust heavily |
| Speed | Mobile Lighthouse performance went from 39 to about 85 with compression on (Vercel compresses automatically); the new service pages score 100. Largest paint fell from 6.2 s to 2.3 s and blocking time from 1.7 s to about 0.5 s | Core Web Vitals are a ranking signal, and slow pages lose visitors on mobile data |

### Speed fixes in detail
- Removed the full-screen grain animation that repainted the whole screen continuously. It's now static, and hidden on phones.
- The 22 blurred background shapes now animate by moving and rotating, which the graphics chip handles, instead of changing shape, which repainted them every frame.
- The cursor and bedside-monitor animations only run while they are in use or on screen. The hero's background line draws at 30 frames a second and is skipped on phones.
- The hero text shows immediately instead of fading in after the loader, so the largest paint is no longer held back. The loader screen is gone.
- Google Fonts and the tracking script no longer block the first paint.
- The logo is now WebP at 15 KB (was a 72 KB PNG), and the NABH and NNF marks are 112 px versions.

## 3. What Florem must do (owner: Florem marketing or front office; can be delegated)

These matter more than any code change for local search.

1. **Google Business Profile.** Category: "Hospital", plus secondary categories "Maternity hospital", "Children's hospital" and "Emergency care service". Website: `https://www.floremhospital.com/`. Appointment link: `/#/book`. Add each service with a link to its `/services/...` page. Upload the photos and videos from the edited media pack. Hours: open 24 hours.
2. **Reviews.** Ask every discharged family for a Google review, using a QR code at billing and a WhatsApp message after discharge. Reply to every review within 48 hours. Target: 25 new reviews a month.
3. **Same name, address and phone everywhere.** Use exactly "Florem Hospital, Majitha Road, Bypass Chowk, Rishi Vihar, Amritsar, Punjab 143001, +91 77103 06161" on Google, Facebook, Instagram, Justdial, Practo, Lybrate, Sulekha and insurer and TPA hospital lists.
4. **Search Console.** Verify the domain, submit `sitemap.xml`, then check Pages and Performance every month.
5. **Health library.** Two articles a month, each answering one real question patients ask the desk, such as "Is painless delivery safe?", "When does a newborn need the NICU?" or "Kidney stone pain: when to go to emergency". Each article should link to the matching service page.
6. **Doctor photos and reviewer.** Add photos for the six doctors without one. Have a doctor review each service page and add "Medically reviewed by Dr. ___" for stronger trust signals.

## 4. Measuring it (KPIs)

| KPI | Where | 90-day target |
|---|---|---|
| Indexed pages | Search Console, Pages | All 15 new pages plus the articles indexed |
| Search clicks to `/services/*` | Search Console, Performance | 300 a month |
| Searches for services that aren't Florem's name | Search Console, Queries | 50% of search clicks |
| Calls and direction requests | Google Business Profile, Performance | Up 30% |
| Google reviews | Google Business Profile | 4.5★ or higher, with 75 or more new |
| Leads (Lead and Contact events) | Meta Pixel or GA4 via `site-config.js` | Tracked weekly |
| Core Web Vitals | Search Console, Core Web Vitals | All addresses rated "Good" |

## 5. Next steps (in order of impact)

1. Hindi and Punjabi versions of the top 4 service pages (NICU, maternity, emergency, insurance), since many local searches are in those languages.
2. A page per doctor (`/doctors/<name>/`) once photos and timings are confirmed.
3. Pages for the specialties that only have a mention today (neurology, gastroenterology, neurosurgery, burn unit) once Florem confirms the consultants.
4. Move the main page's inline script and styles into cached files, and split the blog and careers code so the home page loads less JavaScript.

## How to update the pages

All the content is in `design-source/build/seo_pages.py` (services, doctors, insurers, questions). Edit it, then run `python3 seo_pages.py` from that folder. It rewrites the pages, `llms.txt` and `seo-pages.json`, and the sitemap picks up the change on its own.
