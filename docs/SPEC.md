# Ada Morrow — "Darkroom" portfolio · build spec

## 0. Brief
A multi-section portfolio for **Ada Morrow** (placeholder name), a Lagos portrait & editorial photographer. Visitors: editors, brands, couples and artists deciding whether to commission her.
Mood: **nocturnal, tactile, editorial**.
Signature: **the developing tray**. The hero is a live darkroom: a print develops in real time (shadows arrive first, highlights last) under red safelight, then the light lifts to full colour. The visitor's cursor or finger agitates the developer, and ripples refract the print. Every other section borrows from the same process: a 36-exposure frame counter preloader, a contact sheet marked in red grease pencil with a loupe, rolls that "develop" in, and a lab-envelope booking form.

Research anchors (Awwwards): Ethan W Photography (HM 2026: film-inspired, thumbnails flip into a contact sheet, a quote that assembles live), Madeleine Dalla (Site of the Month 2020: serif + grotesk pairing, negative-inspired dark mode, delicate title motion), GETZ (Site of the Day + Mobile Excellence: click-and-hold to the next gallery, custom list → gallery transitions), Almira Kho / OBSESD / Avagyan (HM 2025–26: near-black + warm off-white, preloader, page transitions, scroll-driven project pages).

## 1. Stack
Static site with no build step: `index.html`, `styles.css`, ES modules in `js/` (content, tray, sheet, roll, brief, app). Vendored `gsap@3.12.5` + `ScrollTrigger`, `lenis@1.1.20`. Raw WebGL1 for the tray (no three.js). Hash routing `#/roll/<slug>`. Content lives in `js/content.js`.

## 2. Fonts
| Role | Family | Use |
|---|---|---|
| Display | Fraunces (opsz 9–144, wght 300–600, SOFT 0–100, ital) | Name, H2, roll titles, manifesto, email |
| UI/body | Geist 300–600 | nav, body, buttons, form |
| Labels | Geist Mono 400/500 | 10–12px caps, +0.14em, indices, EXIF, timer |
Display: weight 300, `font-variation-settings:"opsz" 144, "SOFT" 30`; italics for the accent words.

## 3. Tokens
```css
--ink:#0D0C0A; --ink-2:#161412; --ink-3:#22201C;
--paper:#EAE5DA; --paper-2:#DED7C8; --paper-3:#CFC6B4;
--safelight:#E2341D;  /* only: grease-pencil marks, live dot/active darkroom step, hold-ring progress */
--fg-80/60/40 = paper at .8/.6/.4 on ink; ink at .72/.5 on paper. Hairlines 14% fg.
```
Grain: SVG fractal noise, 0.08 opacity, `mix-blend-mode:overlay`, fixed, pointer-events none, z 90.

## 4. Sections
**Preloader** (ink, z 100). Centre: frame counter `00 → 36` in Fraunces 300 `clamp(96px,18vw,260px)`, tabular; `/36` mono 12px. Bottom: "Loading film" + a 1px progress line and a sprocket row drifting left (40px/s). Done when fonts + first two hero prints decode (min 1.1s, max 5s). Exit: `clip-path: inset(0 0 100% 0)`, 0.9s `expo.inOut`.

**Hero / tray** (100svh, ink). Full-bleed WebGL canvas.
- Print: paper border 5.5% of the short side, rotation alternates −1.4° / +1.1°; height 70vh (desktop) or 54svh (mobile); width ≤ 50vw desktop, ≤ 80vw mobile. Centre (50%, 52%). Soft contact shadow offset (0, 18px), 60px falloff, 0.55 alpha.
- Develop: per-pixel arrival `T = 0.12 + 0.78·luma + noise·0.06`; `a = smoothstep(T−0.22, T+0.04, dev)`; early frames desaturated and soft. `dev` 0→1 over 3.4s `power2.inOut`, then safelight 1→0 over 1.3s. Safelight tint `vec3(1,.26,.17)` at 0.86.
- Ripples: 12 slots `(x, y, t0, amp)`, spawned every ≥55ms and ≥36px of pointer travel; speed 420px/s, σ 26px, k 0.16, decay 1.15/s, refraction 14px. Specular from the height-field normal, light `(−.35,.55,.75)`. A sheet drop sends one big central ripple.
- Cycle: hold 6.5s, then bleach (dev → 0, 0.7s) under safelight, swap texture, drop ripple, develop again. Click or tap = next print. Pauses when off-screen or the tab is hidden.
- Type: "Ada" top-left and *"Morrow"* bottom-right, Fraunces 300 `clamp(88px,17vw,300px)`, line-height .8, tracking −.045em, `mix-blend-mode:difference`, paper. Sub (bottom-left, 15px Geist, 60%, 26ch): "Portraits that take their time to arrive. Lagos, and wherever the light is better."
- HUD (mono 11px, 55%): darkroom steps `DEV · STOP · FIX · WASH` (active step paper 100% with a red dot) + timer `01:12`; caption `ROLL 01 · FR 01 — f/2 · 1/125 · ISO 640`; vertical coordinates `6.45° N · 3.39° E` on the right edge; hint "Move to agitate · click for the next print".
- Fallback (no WebGL or reduced motion): a static print `<img>` with the same border and rotation; reduced motion shows it fully developed.

**Contact sheet** (paper). Eyebrow `[01] Selected work`; H2 "The *contact* sheet" `clamp(56px,9vw,150px)`; lede 17px, max 34ch; mono meta right "SHEET No. 01 — 6 × 6 — 2023–26".
Rows: grid `minmax(220px,300px) 1fr`, gap 40px, a hairline between rows, 44px vertical padding. Meta: index mono, title Fraunces 44px, kind · year mono, "Open roll →".
Strip: `#141210`, 18px sprocket bands (holes 10×7px, radius 2px, every 24px, paper 85%), edge print mono 9px paper 55% (`▸ 7  7A`); frames 3:2, height `clamp(120px,13vw,190px)`, 6px gaps; the strip bleeds off the right edge. Desktop hover: the strip scrubs horizontally with the pointer (lerp .12). Grease pencil (safelight, 3px, round caps): a loose circle on each roll's select, an X on a reject, drawn with `stroke-dashoffset` when 30% in view (0.9s, 0.15s stagger).
Loupe (fine pointer only): 230px circle, 2.4× zoom of the frame under the cursor, lerp .2, a paper ring 1px plus a 10px dark ring, `2.4×` mono label. Mobile: strips scroll sideways with scroll-snap; tapping a frame opens the roll.

**Roll viewer** (fixed dialog, ink, z 60). The clicked frame flies (FLIP, 0.95s `expo.inOut`, a background-size: cover box) to the first image slot. Desktop: a horizontal track; wheel/drag/arrows drive x (lerp .09). Title panel 38vw: index, title `clamp(64px,8vw,150px)`, meta `dl` (Year, Type, Place, Frames), story 17px max 36ch. Images 74vh tall, natural aspect, gap 5vw, mono captions. Images develop in (CSS filter `grayscale(1) sepia(.35) brightness(1.75) contrast(.4)` → none, 1.4s). End panel: next roll title plus a **hold-to-develop** button (1.1s hold fills a red ring; Enter or click also works). Progress line bottom plus `FR 03 / 06`. Mobile: vertical stack. Esc, the back button and ✕ close it; focus returns to the opener.

**Studio** (ink). 12-col grid: portrait print (cols 1–5, paper border, rotated 1.2°) | eyebrow `[02] Studio`, manifesto Fraunces 300 `clamp(28px,3.4vw,50px)`/1.12 with a scroll-linked word reveal (.14 → 1); facts `dl` 4-up; "Hired for" list of 5 rows (Fraunces 34px + mono detail, hairlines).

**Commission** (paper). Eyebrow `[03] Commission`; H2 "Book a *shoot*". Mad-lib sentence, Fraunces 300 `clamp(26px,3vw,44px)`/1.4, with inline `<select>`s (safelight text, 2px dashed underline, auto-width). Fields: name, email, note (underline inputs). Primary pill "Send the brief" → `mailto:` with the brief filled in. Right: a lab-envelope card (paper-2, mono, job no., ticked boxes) that updates live. Note: "Opens your email app with everything filled in."

**Contact / footer** (ink). Eyebrow `[04] Contact`; email as display `clamp(34px,6.4vw,110px)` with a safelight underline wipe on hover; socials; live clock `LAGOS 14:22 WAT`; back to top. Giant wordmark *Ada Morrow* 21vw, cropped by the bottom edge.

## 5. Global motion
Easing: `cubic-bezier(.22,1,.36,1)` for entrances, `expo.inOut` for page moves. Headline lines rise from 105% in a mask (0.9s, 0.08s stagger). Body fades up 24px (0.8s). Hovers 200–300ms. Not animated: the grain, backgrounds, body copy after reveal. Custom cursor (fine pointer): 8px dot → 84px disc with a label (View / Next print / Hold / Drag), `mix-blend-mode:difference`. Lenis smoothing 1.1 (desktop only). Reduced motion: no smoothing, no ripples, prints shown developed, reveals off.

## 6. Responsive
≤ 900px: menu button opens a full-screen menu (links Fraunces 14vw, 60ms stagger), strips scroll, viewer goes vertical, envelope drops below the form. ≤ 560px: the hero name is 25vw, the HUD is two lines, and buttons are full width. Tap targets are at least 44px, and there's no horizontal scroll at 360px.

## 7. Acceptance (first viewport, 1440×900)
A near-black tray; a cream-bordered print slightly rotated in the centre, mid-development under red safelight; giant "Ada" upper-left and italic "Morrow" lower-right inverting over the print; a nav pill at top right; the darkroom HUD along the bottom.
