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

## Before launch: content to confirm with the client

- [ ] **Replace all photography** in `assets/img/` with Vice & Chisel's own project photos. The current images are licensed Unsplash stand-ins (`assets/img/CREDITS.md`). Keep the same file names, or update the `src` paths.
- [ ] **Phone number and email.** Search for `TODO(client)`.
- [ ] **About page:** founder name, year founded and a personal note.
- [ ] **Copy review.** Service descriptions, process and FAQ answers were written for launch and should be checked against how the business actually works.
- [ ] **Reviews and accreditations.** Add real ones only, if the client has them.
