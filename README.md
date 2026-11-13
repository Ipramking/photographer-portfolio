# Darkroom portfolio

A photographer's portfolio built around the darkroom, plus **Darkroom**, a built-in admin where the photographer uploads photographs and writes their own copy.

- **The developing tray (hero).** A print develops live in WebGL, shadows first and highlights last, under red safelight. Then the light lifts. Moving the cursor or a finger agitates the developer and the ripples refract the print. A click starts the next print.
- **The contact sheet (work index).** Each project is a roll of 35mm film. Keepers are circled in red grease pencil, rejects are crossed out, and a 2.4× loupe follows the cursor.
- **The roll viewer.** A frame flies open into a horizontal gallery with captions. At the end you *hold to develop* the next roll.
- **Studio, Commission, Contact.** The manifesto lights up word by word as you scroll. The booking brief works like a mad-lib that fills a lab envelope as you go and sends it by email. The footer has a live local clock.

Research behind the design: Awwwards photography winners and honourable mentions, including Madeleine Dalla (Site of the Month), GETZ (Site of the Day and Mobile Excellence), Ethan W, Almira Kho, OBSESD and Avagyan. See `docs/SPEC.md`.

## Run it locally

```bash
cp .env.example .env        # then set ADMIN_PASSWORD in .env
node local-server.mjs             # http://localhost:5173  ·  admin at /admin
```

Requires Node 20 or newer, with no install step for local use. Content and uploads are saved to `./data`.
Opening `index.html` straight from disk also works: it shows the bundled content and a static hero print.

## Darkroom (the admin), at `/admin`

Sign in with `ADMIN_PASSWORD`. Then:

| Section | What the photographer can do |
|---|---|
| **Rolls** | Create, reorder (drag or arrows) and delete projects. Edit the title, type, year, place and story. Drop in photographs: they're resized in the browser and the camera settings (aperture, shutter, ISO) are read from the file. Also: write alt text, set the focal point with a click, mark keepers and rejects, reorder frames. |
| **Hero tray** | Pick and order the prints that develop on the homepage. |
| **Studio** | Portrait, manifesto, facts, "Hired for" services. |
| **Profile & contact** | Name, role, hero line, city, time zone (for the live clock), email, social links, the stand-in photo note. |
| **Booking form** | The options for each dropdown in the booking sentence. |
| **History** | The last 30 published versions; load one and republish to restore it. |
| **Settings** | Accent colour, loading screen, custom cursor, smooth scrolling, hero auto-advance and timing, show or hide Studio and the booking form, booking delivery (email app or a Formspree-style endpoint), browser title, description and share image, the stand-in note, **change password**, sign out other devices, download or load a backup. |

Changes stay a private draft until **Publish** (Ctrl/⌘+S). **Preview** opens the site with the draft, in your browser only. If the browser closes, the draft is kept.

### Passwords

`ADMIN_PASSWORD` is the first password. Once the photographer sets their own in **Settings**, only theirs works. It's stored as a scrypt hash, and changing it signs out every other device.
If they forget it, set `ADMIN_PASSWORD_RESET=true` on the server. `ADMIN_PASSWORD` then works again, and they can set a new one. Remove the variable afterwards.

## Deploy to Vercel

1. Push the folder to a Git repo and import it into Vercel. No build command is needed.
2. In the Vercel project, go to **Storage**, then add **Neon** (Postgres) and **Blob**. This sets `DATABASE_URL` and `BLOB_READ_WRITE_TOKEN`.
3. In **Settings → Environment Variables**, add `ADMIN_PASSWORD`. A long `SESSION_SECRET` is optional.
4. Redeploy, open `/admin`, sign in and publish once. The live site picks up changes within about 20 seconds (CDN cache).

Text is stored as versioned JSON rows in Neon (`portfolio_content`). Photographs go to Vercel Blob under `portfolio/`. Uploads that no kept version uses are cleaned up after a day.
To host anywhere else, run `node local-server.mjs` on a host with a persistent disk (set `DATA_DIR`).

## Before launch

- Replace every stand-in photograph (see `CREDITS.md`) and turn off the stand-in note.
- In `index.html`, update the `<title>`, the meta description and `og:image` for search engines and link previews. Everything else comes from Darkroom.
- The EXIF values in the starter content are illustrative. Real uploads read them from the files.

## Files

```
index.html, styles.css      the site
js/content.js               starter content (also the fallback when there is no API)
js/tray.js                  the WebGL developing tray
js/app.js                   everything else on the site
admin/                      Darkroom: index.html, admin.css, admin.js
server/                     API: content sanitiser, auth, local + cloud storage
local-server.mjs                local / self-hosted server
api/index.mjs, vercel.json  Vercel function + routing
tools/shoot.mjs             headless-Chrome screenshots + QA (dev only)
vendor/                     gsap 3.12.5, ScrollTrigger, lenis 1.1.20
```
