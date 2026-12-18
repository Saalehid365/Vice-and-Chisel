# Vice & Chisel website

Static marketing site for Vice & Chisel: bespoke kitchens, bathrooms, renovations and redesigns, shop fit-outs and handmade furniture in Birmingham.

It has no framework and no dependencies, only HTML, CSS and JavaScript plus a small Node build script that adds the shared header and footer to every page.

## Pages

| URL | Source |
|---|---|
| `/` | `src/pages/index.html` |
| `/what-we-make/` | `src/pages/what-we-make/index.html` |
| `/what-we-make/kitchens/` | `src/pages/what-we-make/kitchens/index.html` |
| `/what-we-make/bathrooms/` | `src/pages/what-we-make/bathrooms/index.html` |
| `/what-we-make/renovations-redesigns/` | `src/pages/what-we-make/renovations-redesigns/index.html` |
| `/what-we-make/shop-fit-outs/` | `src/pages/what-we-make/shop-fit-outs/index.html` |
| `/what-we-make/bespoke-furniture/` | `src/pages/what-we-make/bespoke-furniture/index.html` |
| `/about/` | `src/pages/about/index.html` |
| `/work-with-us/` | `src/pages/work-with-us/index.html` (includes the enquiry form) |
| `/thank-you/` | shown after the form is sent |
| `404` | `src/pages/404.html` |

## Project layout

```
src/
  layout.html        page shell: <head>, scripts
  partials/          header (navbar + dropdown), footer, CTA band, shared sections
  pages/             one file per page; folders become clean URLs
assets/
  css/style.css      all styles
  js/main.js         navigation, form, animation (GSAP + Lenis from CDN)
  img/               photography (see img/CREDITS.md)
  brand/             logo files in slate and bone
build.mjs            builds src/ + assets/ into dist/
netlify.toml         Netlify build settings, headers, redirects
netlify/functions/   reviews.mjs: Google reviews API (server-side)
site.config.json     phone, socials, WhatsApp, booking link, reviews on/off
```

Each page starts with a meta line that sets its title and description:

```html
<!--meta {"title": "...", "description": "...", "image": "/assets/img/x.jpg"} -->
```

Shared pieces are pulled in with `<!--#include name -->`, which loads `src/partials/name.html`. Change the navbar once in `src/partials/header.html` and every page updates. The current page is highlighted in the navbar automatically.

## Run it locally

You need Node 20 or newer.

```bash
npm run dev      # builds and serves at http://localhost:8080, rebuilds on save
npm run build    # one-off build into dist/
```

The enquiry form only sends on Netlify. Locally it shows a preview message.

## Deploy: GitHub and Netlify

1. **Create a GitHub repository**, for example `vice-and-chisel`. Leave it empty, with no README.
2. **Push this folder:**
   ```bash
   git remote add origin https://github.com/<your-account>/vice-and-chisel.git
   git push -u origin main
   ```
3. **Connect Netlify:** go to app.netlify.com, choose Add new site, then Import an existing project, then GitHub, and pick the repository. Netlify reads `netlify.toml`, so the build command (`node build.mjs`) and publish directory (`dist`) are already set. Click Deploy.
4. **Enable form notifications:** in Netlify, open Site configuration, then Forms. The `enquiry` form appears after the first deploy. Under Form notifications, add an email notification to the client's inbox.
5. **Custom domain:** in Netlify, open Domain management, add the domain and follow the DNS steps. HTTPS is automatic.

From then on, every push to `main` redeploys automatically. Netlify also passes the live site address to the build, so canonical URLs and `sitemap.xml` are generated on deploy.

## Contact, WhatsApp, booking calendar and Google reviews

These are set in **`site.config.json`**. Edit it, push, and Netlify rebuilds. Anything left blank is hidden from the site, so nothing ever shows broken or empty.

| Setting | What it does |
|---|---|
| `contact.phone` | Tap-to-call number in the footer, mobile menu and Work with us page |
| `contact.email` | Email link (hidden while blank) |
| `social.instagram`, `social.facebook` | Social links |
| `whatsapp.number` | Floating WhatsApp button on desktop, a WhatsApp button in the mobile bar, and links in the CTA band, footer and contact details. `message` pre-fills the chat. |
| `booking.url` | Embeds a booking calendar on Work with us (`/work-with-us/#book`). Every "Book a consultation" button then goes there instead of the form. |
| `googleReviews.enabled` | Shows live Google reviews on Home, About and Work with us once the two Netlify variables below are set |

### Booking calendar

The site has its own booking-request calendar on Home and Work with us. Visitors pick an open day and a time slot, add their name and phone number, and send it. Each request arrives as a Netlify form submission called **booking**, with the slot written out in full (e.g. "Tuesday 29 December at 11am"), and the visitor sees a confirmation on the thank-you page. It is a request, not a confirmed booking: Sinan confirms by phone or WhatsApp.

Set the rules in `booking.requests` in `site.config.json`:

| Setting | What it does |
|---|---|
| `days` | Days that can be booked. Currently `["Mon","Tue","Wed","Thu","Sat"]`: no Fridays or Sundays |
| `times` | Time slots offered on each open day, 24-hour, e.g. `["09:00","11:00","13:00"]` |
| `minNoticeDays` | How many days ahead the first bookable day is (2 = no bookings for today or tomorrow) |
| `weeksAhead` | How far ahead people can book |
| `closedDates` | Days off, as `YYYY-MM-DD`. UK bank holidays to the end of 2027 are already listed; add holidays as needed |
| `enabled` | `false` hides the calendar and the "Book a consultation" buttons |

To get an email for each request: Netlify > Site configuration > Forms > Form notifications > Add notification > Email, and choose the **booking** form (add the **enquiry** form too).

**Using a booking service instead:** paste its public link into `booking.url` and it replaces the calendar on both pages.

- **Cal.com**: `https://cal.com/your-name/consultation`
- **Google Calendar appointment schedule**: `https://calendar.google.com/calendar/appointments/schedules/...`
- **Calendly**: `https://calendly.com/your-name/consultation`

All three are restyled to the site's colours where the provider allows it.

### WhatsApp alerts for new bookings and enquiries

`netlify/functions/submission-created.mjs` sends a WhatsApp message through [CallMeBot](https://www.callmebot.com/blog/free-api-whatsapp-messages/) for every real (non-spam) booking or enquiry. The message includes the slot, the customer's details, and a one-tap link that opens a WhatsApp chat with the customer, with a confirmation message ready to send.

1. On the phone that should get the alerts, save **+34 644 71 81 99** as a contact. Send it the WhatsApp message `I allow callmebot to send me messages` and it replies with an API key.
2. In Netlify, go to **Project configuration > Environment variables** and add `CALLMEBOT_PHONE` (e.g. `+447810726426`) and `CALLMEBOT_APIKEY` (the key).
3. Redeploy: **Deploys > Trigger deploy**.

For more than one recipient, list several numbers and keys, comma-separated and in the same order. CallMeBot is a free third-party service, so keep the Netlify email alerts switched on as the backup. If the alert fails, the visitor's submission is not affected; check **Logs > Functions > submission-created**.

### Google reviews

There are two ways to show reviews, set by `googleReviews.source`.

**`"manual"` (current): reviews typed into `site.config.json`.** This needs no Google account or API key. Copy each review from the Google Business Profile exactly as written:

```json
{ "author": "Philip Hunt", "rating": 5, "when": "2020", "text": "Sinan did a great piece of work on our kitchen..." }
```

- `rating` is the reviewer's stars (1 to 5). Use `null` to hide the stars.
- `when` is optional.
- Top-level `rating` and `count` set the overall score shown in the header, e.g. `4.9` and `12`. It stays hidden while `null`.
- `profileUrl` is the link to the business's Google reviews. `writeUrl` is Google's "write a review" link. Both stay hidden while blank.
- Only add genuine reviews, copied word for word.

**`"live"`: pulled automatically from Google** by the Netlify function described below. To switch over, set `"source": "live"`.

#### Live setup

Reviews come live from the Google Business Profile through a Netlify function (`netlify/functions/reviews.mjs`). It shows the rating, the review count and up to 5 recent reviews as Google returns them, with links to read all reviews and to leave one. The function's response is cached for 12 hours, so Google is called only a few times a day, well within Google's free monthly usage.

1. In Google Cloud Console, create a project, enable **Places API (New)**, and create an **API key**. Restrict it to Places API (New).
2. Find the business's **Place ID** with Google's Place ID Finder (search "Place ID Finder").
3. In Netlify, open **Site configuration → Environment variables** and add:
   - `GOOGLE_PLACES_API_KEY`: the key
   - `GOOGLE_PLACE_ID`: the Place ID
4. Redeploy. The reviews section appears automatically. Until then it stays hidden.

To test locally: `GOOGLE_PLACES_API_KEY=... GOOGLE_PLACE_ID=... npm run dev`.

### Home hero video

Save the clip as `assets/video/hero-kitchen.mp4` and rebuild. The hero then plays it muted and on a loop, using `hero-kitchen.jpg` as the poster. Without the file, the hero shows the photo with a slow walk-in, pushing forward and moving left to right.

- Best clip: a steady walk into the kitchen, panning left to right, 10–20 s, with no people.
- Export as H.264 MP4, 1920×1080, no audio, ideally under 8 MB, for example with `ffmpeg -i in.mov -an -vf scale=1920:-2 -c:v libx264 -crf 26 -preset slow -movflags +faststart hero-kitchen.mp4`.
- Visitors with reduced motion turned on see the poster frame only.

## Before launch: content to confirm with the client

- [x] **Own photography.** Every image in `assets/img/` is now Vice & Chisel's own work (`assets/img/CREDITS.md`).
- [ ] **Full-resolution photos.** The current set came through WhatsApp (1600px max). Swap in the originals under new file names, because images are cached for 30 days.
- [ ] **Email address.** Add it to `contact.email` in `site.config.json`.
- [ ] **Booking link and Google reviews keys.** See the section above.
- [ ] **About page:** founder name, year founded and a personal note.
- [ ] **Copy review.** Service descriptions, process and FAQ answers were written for launch and should be checked against how the business actually works.
- [ ] **Accreditations or trade memberships.** Add real ones only, if the client has them.
