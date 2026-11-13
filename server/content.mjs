// Content schema: the seed (js/content.js) and a strict sanitiser for anything the admin saves.
import { readFileSync } from 'node:fs';
import vm from 'node:vm';

const SEED_FILE = new URL('../js/content.js', import.meta.url);

export function loadSeed() {
  const sandbox = { window: {} };
  vm.runInNewContext(readFileSync(SEED_FILE, 'utf8'), sandbox, { timeout: 1000 });
  return sanitize(sandbox.window.SITE);
}

const str = (v, max = 400) => (typeof v === 'string' ? v.trim().slice(0, max) : typeof v === 'number' ? String(v) : '');
const num = (v, min, max) => {
  const n = Math.round(Number(v));
  return Number.isFinite(n) ? Math.min(max, Math.max(min, n)) : min;
};
const arr = (v, max) => (Array.isArray(v) ? v.slice(0, max) : []);

// Image URLs: bundled files, local uploads, or https (e.g. Vercel Blob). Nothing that can break out of CSS/HTML.
const IMG_RE = /^(https:\/\/[^\s"'()<>\\]+|\/?(images|uploads)\/[\w.\-/]+)$/;
const imgUrl = (v) => {
  const s = str(v, 600);
  return IMG_RE.test(s) && !s.includes('..') ? s : '';
};
const linkUrl = (v) => {
  const s = str(v, 400);
  return /^(https?:\/\/|mailto:|tel:)[^\s"'<>]*$/i.test(s) ? s : '';
};
const pos = (v) => {
  const s = str(v, 20);
  return /^\d{1,3}(\.\d+)?% \d{1,3}(\.\d+)?%$/.test(s) ? s : '50% 50%';
};
const slugify = (s) =>
  str(s, 80)
    .toLowerCase()
    .normalize('NFKD')
    .replace(/[̀-ͯ]/g, '')
    .replace(/[^a-z0-9]+/g, '-')
    .replace(/^-+|-+$/g, '') || 'roll';
const id = (v) => (/^[\w-]{1,40}$/.test(String(v || '')) ? String(v) : '');
const MARKS = ['select', 'cross'];

function image(f, withMeta = true) {
  if (!f || typeof f !== 'object') return null;
  const src = imgUrl(f.src);
  if (!src) return null;
  const out = {
    src,
    sm: imgUrl(f.sm) || src,
    w: num(f.w, 1, 20000),
    h: num(f.h, 1, 20000),
    alt: str(f.alt, 300),
    pos: pos(f.pos),
  };
  if (withMeta) {
    const fid = id(f.id);
    if (fid) out.id = fid;
    out.exif = str(f.exif, 80);
    out.place = str(f.place, 80);
    if (MARKS.includes(f.mark)) out.mark = f.mark;
  }
  return out;
}

export function sanitize(input) {
  const d = input && typeof input === 'object' ? input : {};
  const seen = new Set();
  const rolls = arr(d.rolls, 60).map((r) => {
    let slug = slugify(r.slug || r.title);
    while (seen.has(slug)) slug += '-2';
    seen.add(slug);
    const frames = arr(r.frames, 80).map((f) => image(f)).filter(Boolean);
    const roll = {
      slug,
      title: str(r.title, 80) || 'Untitled roll',
      kind: str(r.kind, 40),
      year: str(r.year, 20),
      place: str(r.place, 80),
      story: str(r.story, 1500),
      frames,
    };
    if (r.marks && typeof r.marks === 'object') {
      roll.marks = {};
      if (Number.isInteger(r.marks.select)) roll.marks.select = num(r.marks.select, 0, 79);
      if (Number.isInteger(r.marks.cross)) roll.marks.cross = num(r.marks.cross, 0, 79);
    }
    return roll;
  });
  const st = d.studio && typeof d.studio === 'object' ? d.studio : {};
  const pairs = (v, a, b) =>
    arr(v, 20)
      .map((p) => (Array.isArray(p) ? [str(p[0], a), str(p[1], b)] : null))
      .filter((p) => p && (p[0] || p[1]));
  const list = (v) => arr(v, 12).map((s) => str(s, 40)).filter(Boolean);
  const b = d.brief && typeof d.brief === 'object' ? d.brief : {};
  const email = str(d.email, 120);
  return {
    demo: !!d.demo,
    name: { first: str(d.name && d.name.first, 40) || 'Your', last: str(d.name && d.name.last, 40) || 'Name' },
    role: str(d.role, 80),
    city: str(d.city, 60),
    country: str(d.country, 60),
    timezone: /^[A-Za-z_]+(\/[A-Za-z_+\-0-9]+)*$/.test(str(d.timezone, 60)) ? str(d.timezone, 60) : 'UTC',
    tzLabel: str(d.tzLabel, 12),
    coords: str(d.coords, 40),
    email: /^[^\s@<>"]+@[^\s@<>"]+\.[^\s@<>"]+$/.test(email) ? email : '',
    heroLine: str(d.heroLine, 200),
    socials: arr(d.socials, 8)
      .map((s) => ({ label: str(s && s.label, 30), url: linkUrl(s && s.url) }))
      .filter((s) => s.label && s.url),
    heroPrints: arr(d.heroPrints, 12)
      .map((h) => (typeof h === 'string' ? id(h) : Array.isArray(h) ? [slugify(h[0]), num(h[1], 0, 79)] : null))
      .filter(Boolean),
    rolls,
    studio: {
      portrait: image(st.portrait, false),
      portraitCaption: str(st.portraitCaption, 80),
      manifesto: str(st.manifesto, 800),
      facts: pairs(st.facts, 30, 60),
      services: pairs(st.services, 40, 90),
    },
    brief: {
      kind: list(b.kind),
      forWhom: list(b.forWhom),
      where: list(b.where),
      when: list(b.when),
      length: list(b.length),
      use: list(b.use),
    },
    settings: settings(d.settings),
    seo: {
      title: str(d.seo && d.seo.title, 90),
      description: str(d.seo && d.seo.description, 200),
      image: imgUrl(d.seo && d.seo.image),
    },
  };
}

// Site behaviour the photographer controls from Darkroom → Settings. Missing keys fall back to these defaults.
export const DEFAULT_SETTINGS = {
  accent: '#E2341D',
  preloader: true,
  cursor: true,
  smoothScroll: true,
  heroAutoplay: true,
  heroHold: 6.5,
  showStudio: true,
  showBooking: true,
  briefEndpoint: '',
};

function settings(input) {
  const s = input && typeof input === 'object' ? input : {};
  const bool = (k) => (typeof s[k] === 'boolean' ? s[k] : DEFAULT_SETTINGS[k]);
  const hold = Number(s.heroHold);
  const endpoint = str(s.briefEndpoint, 300);
  return {
    accent: /^#[0-9a-f]{6}$/i.test(s.accent || '') ? s.accent.toUpperCase() : DEFAULT_SETTINGS.accent,
    preloader: bool('preloader'),
    cursor: bool('cursor'),
    smoothScroll: bool('smoothScroll'),
    heroAutoplay: bool('heroAutoplay'),
    heroHold: Number.isFinite(hold) ? Math.min(20, Math.max(3, Math.round(hold * 2) / 2)) : DEFAULT_SETTINGS.heroHold,
    showStudio: bool('showStudio'),
    showBooking: bool('showBooking'),
    briefEndpoint: /^https:\/\/[^\s"'<>]+$/.test(endpoint) ? endpoint : '',
  };
}

// Every uploaded file URL referenced by a content object (used to clean up orphans).
export function referencedFiles(d) {
  const out = new Set();
  const add = (f) => f && [f.src, f.sm].forEach((u) => u && out.add(u));
  (d.rolls || []).forEach((r) => (r.frames || []).forEach(add));
  if (d.studio) add(d.studio.portrait);
  if (d.seo && d.seo.image) out.add(d.seo.image);
  return out;
}
