/* Darkroom · admin editor for the portfolio (no build step, no dependencies). */
(function () {
  'use strict';

  const $ = (s, r) => (r || document).querySelector(s);
  const $$ = (s, r) => Array.from((r || document).querySelectorAll(s));
  const esc = (s) => String(s == null ? '' : s).replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' })[c]);
  const pad = (n) => String(n).padStart(2, '0');
  const clone = (o) => JSON.parse(JSON.stringify(o));
  const rid = () => Math.random().toString(36).slice(2, 10) + Date.now().toString(36).slice(-4);
  const slugify = (s) =>
    String(s || '')
      .toLowerCase()
      .normalize('NFKD')
      .replace(/[̀-ͯ]/g, '')
      .replace(/[^a-z0-9]+/g, '-')
      .replace(/^-+|-+$/g, '') || 'roll';
  const src = (u) => (/^(https?:|\/)/.test(u || '') ? u : '/' + (u || ''));

  const VIEWS = {
    rolls: ['01', 'Rolls'],
    hero: ['02', 'Hero tray'],
    studio: ['03', 'Studio'],
    profile: ['04', 'Profile & contact'],
    brief: ['05', 'Booking form'],
    history: ['06', 'History'],
    settings: ['07', 'Settings'],
  };
  const DEFAULTS = { accent: '#E2341D', preloader: true, cursor: true, smoothScroll: true, heroAutoplay: true, heroHold: 6.5, showStudio: true, showBooking: true, briefEndpoint: '' };
  const ACCENTS = [['#E2341D', 'Safelight red'], ['#D98A1F', 'Amber'], ['#C2185B', 'Magenta'], ['#2F6FED', 'Cyanotype blue'], ['#2E8B57', 'Darkroom green'], ['#EAE5DA', 'Paper']];
  const BRIEF = [
    ['kind', 'Type of shoot', 'portrait, editorial, wedding…'],
    ['forWhom', 'Who it’s for', 'myself, a brand, a magazine…'],
    ['where', 'Where', 'Lagos, Abuja, somewhere new…'],
    ['when', 'When', 'this month, next month…'],
    ['length', 'How long', 'half a day, a full day…'],
    ['use', 'What the pictures are for', 'personal use, print, a campaign…'],
  ];

  const S = {
    data: null,
    version: 0,
    published: '',
    view: 'rolls',
    roll: null, // index of the roll being edited
    uploads: [], // { key, roll, name, p, preview }
    autoSlug: new WeakSet(),
    session: {},
  };

  /* ── api ───────────────────────────────────────────────────────────── */
  async function api(path, opts = {}) {
    const res = await fetch(path, {
      method: opts.method || 'GET',
      credentials: 'same-origin',
      headers: Object.assign({ 'X-Darkroom': '1' }, opts.body && !(opts.body instanceof Blob) ? { 'Content-Type': 'application/json' } : {}, opts.headers || {}),
      body: opts.body instanceof Blob ? opts.body : opts.body ? JSON.stringify(opts.body) : undefined,
    });
    let json = null;
    try {
      json = await res.json();
    } catch (e) {}
    if (!res.ok) {
      const err = new Error((json && json.error) || `Request failed (${res.status})`);
      err.status = res.status;
      throw err;
    }
    return json;
  }

  function uploadBlob(blob, onProgress) {
    return new Promise((resolve, reject) => {
      const xhr = new XMLHttpRequest();
      xhr.open('POST', '/api/admin/upload');
      xhr.setRequestHeader('X-Darkroom', '1');
      xhr.setRequestHeader('Content-Type', blob.type || 'application/octet-stream');
      xhr.upload.onprogress = (e) => e.lengthComputable && onProgress && onProgress(e.loaded / e.total);
      xhr.onload = () => {
        let json = {};
        try {
          json = JSON.parse(xhr.responseText);
        } catch (e) {}
        xhr.status < 300 ? resolve(json.url) : reject(new Error(json.error || `Upload failed (${xhr.status})`));
      };
      xhr.onerror = () => reject(new Error('Network error while uploading'));
      xhr.send(blob);
    });
  }

  /* ── state helpers ─────────────────────────────────────────────────── */
  function normalize(d) {
    d = clone(d);
    d.rolls = d.rolls || [];
    d.rolls.forEach((r) => {
      r.frames = r.frames || [];
      r.frames.forEach((f, i) => {
        f.id = f.id || `${slugify(r.slug || r.title)}-${pad(i + 1)}`;
        if (!f.mark && r.marks) f.mark = r.marks.select === i ? 'select' : r.marks.cross === i ? 'cross' : undefined;
        if (!f.mark) delete f.mark;
      });
      delete r.marks;
    });
    d.heroPrints = (d.heroPrints || [])
      .map((h) => {
        if (typeof h === 'string') return h;
        const r = d.rolls.find((x) => x.slug === h[0]);
        return r && r.frames[h[1]] ? r.frames[h[1]].id : null;
      })
      .filter(Boolean);
    d.socials = d.socials || [];
    d.name = d.name || { first: '', last: '' };
    d.studio = d.studio || {};
    d.studio.facts = d.studio.facts || [];
    d.studio.services = d.studio.services || [];
    d.brief = d.brief || {};
    BRIEF.forEach(([k]) => (d.brief[k] = d.brief[k] || []));
    d.settings = Object.assign({}, DEFAULTS, d.settings || {});
    d.seo = Object.assign({ title: '', description: '', image: '' }, d.seo || {});
    return d;
  }
  const snapshot = () => JSON.stringify(S.data);
  const dirty = () => S.data && snapshot() !== S.published;

  function getPath(path) {
    return path.split('.').reduce((o, k) => (o == null ? o : o[k]), S.data);
  }
  function setPath(path, value) {
    const keys = path.split('.');
    const last = keys.pop();
    const obj = keys.reduce((o, k) => (o[k] == null ? (o[k] = {}) : o[k]), S.data);
    obj[last] = value;
  }

  let draftTimer;
  function changed(rerender) {
    updateStatus();
    clearTimeout(draftTimer);
    draftTimer = setTimeout(() => {
      try {
        localStorage.setItem('darkroom:draft', JSON.stringify({ version: S.version, data: S.data }));
      } catch (e) {}
    }, 400);
    if (rerender) render();
  }

  function updateStatus() {
    const d = dirty();
    const st = $('.js-status');
    st.textContent = d ? 'Unpublished changes' : `Published · v${S.version}`;
    st.classList.toggle('is-dirty', d);
    $('.js-discard').hidden = !d;
    $('.js-publish').disabled = !d;
  }

  function toast(msg, error) {
    const t = $('.js-toast');
    t.textContent = msg;
    t.classList.toggle('is-error', !!error);
    t.classList.add('is-on');
    clearTimeout(toast.timer);
    toast.timer = setTimeout(() => t.classList.remove('is-on'), error ? 6000 : 3500);
  }

  const allFrames = () => {
    const out = [];
    S.data.rolls.forEach((r, ri) => r.frames.forEach((f, fi) => out.push({ f, r, ri, fi })));
    return out;
  };
  const findFrame = (id) => allFrames().find((x) => x.f.id === id);
  const move = (list, from, to) => {
    if (to < 0 || to >= list.length || from === to) return;
    const [item] = list.splice(from, 1);
    list.splice(to, 0, item);
  };

  /* ── images: decode, resize, EXIF ──────────────────────────────────── */
  async function decode(file) {
    try {
      return await createImageBitmap(file, { imageOrientation: 'from-image' });
    } catch (e) {
      const url = URL.createObjectURL(file);
      const img = new Image();
      img.src = url;
      await img.decode();
      return img;
    }
  }
  function draw(source, max) {
    const w0 = source.width || source.naturalWidth;
    const h0 = source.height || source.naturalHeight;
    const s = Math.min(1, max / Math.max(w0, h0));
    const w = Math.round(w0 * s);
    const h = Math.round(h0 * s);
    const c = document.createElement('canvas');
    c.width = w;
    c.height = h;
    const ctx = c.getContext('2d');
    ctx.imageSmoothingQuality = 'high';
    ctx.drawImage(source, 0, 0, w, h);
    return { c, w, h };
  }
  const toBlob = (c, type, q) => new Promise((r) => c.toBlob(r, type, q));
  async function encode(c, q) {
    let b = await toBlob(c, 'image/webp', q);
    if (!b || b.type !== 'image/webp') b = await toBlob(c, 'image/jpeg', q + 0.04);
    return b;
  }

  // Reads aperture, shutter and ISO from a JPEG's EXIF block → "f/2.8 · 1/250 · ISO 400".
  async function readExif(file) {
    try {
      const v = new DataView(await file.slice(0, 256 * 1024).arrayBuffer());
      if (v.getUint16(0) !== 0xffd8) return '';
      let off = 2;
      while (off + 10 < v.byteLength) {
        const marker = v.getUint16(off);
        const len = v.getUint16(off + 2);
        if (marker === 0xffe1 && v.getUint32(off + 4) === 0x45786966) return parseTiff(v, off + 10);
        if ((marker & 0xff00) !== 0xff00) break;
        off += 2 + len;
      }
    } catch (e) {}
    return '';
  }
  function parseTiff(v, t) {
    const le = v.getUint16(t) === 0x4949;
    const u16 = (o) => v.getUint16(t + o, le);
    const u32 = (o) => v.getUint32(t + o, le);
    const ifd = (o) => {
      const tags = {};
      const n = u16(o);
      for (let i = 0; i < n; i++) {
        const e = o + 2 + i * 12;
        tags[u16(e)] = { type: u16(e + 2), at: e + 8 };
      }
      return tags;
    };
    const val = (tag) => {
      if (!tag) return null;
      if (tag.type === 3) return u16(tag.at);
      if (tag.type === 4) return u32(tag.at);
      if (tag.type === 5) {
        const p = u32(tag.at);
        const d = u32(p + 4);
        return d ? u32(p) / d : null;
      }
      return null;
    };
    const ifd0 = ifd(u32(4));
    if (!ifd0[0x8769]) return '';
    const ex = ifd(u32(ifd0[0x8769].at));
    const f = val(ex[0x829d]);
    const t1 = val(ex[0x829a]);
    const iso = val(ex[0x8827]);
    const parts = [];
    if (f) parts.push(`f/${+f.toFixed(1)}`);
    if (t1) parts.push(t1 >= 1 ? `${+t1.toFixed(1)}s` : `1/${Math.round(1 / t1)}`);
    if (iso) parts.push(`ISO ${iso}`);
    return parts.join(' · ');
  }

  async function addPhotos(files, target) {
    files = Array.from(files).filter((f) => /^image\//.test(f.type) || /\.(jpe?g|png|webp|heic|heif)$/i.test(f.name));
    if (!files.length) return toast('Choose JPEG, PNG or WebP photos.', true);
    for (const file of files) {
      const key = rid();
      const job = { key, target, name: file.name, p: 0, preview: URL.createObjectURL(file) };
      S.uploads.push(job);
      render();
      try {
        const [exif, bmp] = await Promise.all([readExif(file), decode(file)]);
        const lg = draw(bmp, 1800);
        const sm = draw(bmp, 760);
        const [lgBlob, smBlob] = await Promise.all([encode(lg.c, 0.82), encode(sm.c, 0.76)]);
        const total = lgBlob.size + smBlob.size;
        const lgUrl = await uploadBlob(lgBlob, (p) => progress(job, (p * lgBlob.size) / total));
        const smUrl = await uploadBlob(smBlob, (p) => progress(job, (lgBlob.size + p * smBlob.size) / total));
        const image = { id: rid(), src: lgUrl, sm: smUrl, w: lg.w, h: lg.h, alt: '', pos: '50% 50%' };
        if (target.type === 'portrait') {
          S.data.studio.portrait = { src: lgUrl, sm: smUrl, w: lg.w, h: lg.h, alt: (S.data.studio.portrait && S.data.studio.portrait.alt) || '', pos: '50% 30%' };
        } else {
          const roll = S.data.rolls[target.roll];
          if (roll) roll.frames.push(Object.assign(image, { exif, place: roll.place || '' }));
        }
      } catch (err) {
        toast(`${file.name}: ${err.message}`, true);
      } finally {
        S.uploads = S.uploads.filter((u) => u.key !== key);
        URL.revokeObjectURL(job.preview);
        changed(true);
      }
    }
  }
  function progress(job, p) {
    job.p = p;
    const el = $(`[data-upload="${job.key}"]`);
    if (el) el.style.setProperty('--p', p.toFixed(3));
  }

  /* ── rendering ─────────────────────────────────────────────────────── */
  const field = (label, path, opts = {}) => {
    const v = getPath(path);
    const attrs = `data-bind="${esc(path)}"${opts.placeholder ? ` placeholder="${esc(opts.placeholder)}"` : ''}${opts.type ? ` type="${opts.type}"` : ''}${opts.autoslug ? ' data-autoslug' : ''}`;
    const input = opts.area ? `<textarea ${attrs} rows="${opts.rows || 4}">${esc(v)}</textarea>` : `<input ${attrs} value="${esc(v)}">`;
    return `<label class="field ${opts.cls || ''}"><span class="mono">${esc(label)}</span>${input}${opts.hint ? `<small>${esc(opts.hint)}</small>` : ''}</label>`;
  };

  function render() {
    if (!S.data) return;
    $$('.side__nav button').forEach((b) => b.setAttribute('aria-current', b.dataset.view === S.view ? 'page' : 'false'));
    const [n, label] = VIEWS[S.view];
    const editing = S.view === 'rolls' && S.roll != null && S.data.rolls[S.roll];
    $('.js-crumb').textContent = editing ? `Rolls / ${pad(S.roll + 1)}` : `${n} / ${pad(Object.keys(VIEWS).length)}`;
    $('.js-title').textContent = editing ? S.data.rolls[S.roll].title || 'Untitled roll' : label;
    $('.js-site-name').textContent = `${S.data.name.first} ${S.data.name.last}`;
    const view = $('.js-view');
    const scroll = window.scrollY;
    view.innerHTML = editing ? rollEditor(S.roll) : { rolls: rollsView, hero: heroView, studio: studioView, profile: profileView, brief: briefView, history: historyView, settings: settingsView }[S.view]();
    window.scrollTo(0, scroll);
    if (S.view === 'history') loadHistory();
    updateStatus();
  }

  function rollsView() {
    const rows = S.data.rolls
      .map((r, i) => {
        const cover = r.frames.find((f) => f.mark === 'select') || r.frames[0];
        return `<li class="roll-row" draggable="true" data-drag="rolls" data-i="${i}">
          <span class="handle" aria-hidden="true" title="Drag to reorder">⋮⋮</span>
          ${cover ? `<img class="roll-row__cover" src="${esc(src(cover.sm))}" alt="">` : '<span class="roll-row__cover"></span>'}
          <div><p class="roll-row__title">${esc(r.title || 'Untitled roll')}</p>
            <p class="roll-row__meta mono">${esc([r.kind, r.year].filter(Boolean).join(' · ') || 'No details yet')} · ${r.frames.length} frame${r.frames.length === 1 ? '' : 's'}${r.frames.length ? '' : ' · hidden until it has photos'}</p></div>
          <div class="roll-row__actions">
            <button class="icon-btn" data-act="roll-up" data-i="${i}" aria-label="Move up" ${i ? '' : 'disabled'}>↑</button>
            <button class="icon-btn" data-act="roll-down" data-i="${i}" aria-label="Move down" ${i < S.data.rolls.length - 1 ? '' : 'disabled'}>↓</button>
            <button class="btn btn--ghost btn--sm" data-act="roll-edit" data-i="${i}">Edit</button>
            <button class="icon-btn icon-btn--danger" data-act="roll-delete" data-i="${i}" aria-label="Delete ${esc(r.title)}">✕</button>
          </div>
        </li>`;
      })
      .join('');
    return `<p class="lede">Each roll is a project: one film strip on the contact sheet, and its own full-screen gallery. Drag to reorder (or use the arrows), then publish.</p>
      <div class="section">
        <div class="section__head"><div><h3>Rolls on the contact sheet</h3><p>${S.data.rolls.length} roll${S.data.rolls.length === 1 ? '' : 's'} · ${allFrames().length} frames</p></div>
          <button class="btn btn--ink" data-act="roll-new">New roll</button></div>
        ${S.data.rolls.length ? `<ol class="rolls">${rows}</ol>` : '<p class="empty">No rolls yet. Start one to upload photographs.</p>'}
      </div>`;
  }

  function rollEditor(ri) {
    const r = S.data.rolls[ri];
    const base = `rolls.${ri}`;
    const frames = r.frames
      .map((f, fi) => {
        const p = (f.pos || '50% 50%').split(' ');
        const inHero = S.data.heroPrints.includes(f.id);
        return `<article class="frame-card" data-drag="frames" data-i="${fi}">
          <div class="frame-card__img" draggable="true" data-act="focal" data-i="${fi}" style="aspect-ratio:${f.w} / ${f.h}" title="Click to set the focal point · drag to reorder">
            <img src="${esc(src(f.sm))}" alt="" loading="lazy">
            <span class="focal" style="left:${esc(p[0])};top:${esc(p[1])}"></span>
            <span class="frame-card__badge"><span class="chip">Fr ${pad(fi + 1)}</span>${f.mark === 'select' ? '<span class="chip chip--safe">Keeper</span>' : ''}${f.alt ? '' : '<span class="chip chip--warn">Needs alt text</span>'}</span>
            <span class="frame-card__drag" aria-hidden="true" title="Drag to reorder">⋮⋮</span>
          </div>
          <div class="frame-card__body">
            ${field('Describe the photo (alt text)', `${base}.frames.${fi}.alt`, { area: true, rows: 2, placeholder: 'A woman in a red hood against a red wall' })}
            <div class="grid grid--2">
              ${field('Camera settings', `${base}.frames.${fi}.exif`, { placeholder: 'f/2 · 1/125 · ISO 400' })}
              ${field('Place', `${base}.frames.${fi}.place`, { placeholder: 'Yaba, Lagos' })}
            </div>
            <div class="frame-card__row">
              <div class="seg" role="radiogroup" aria-label="Grease-pencil mark">
                <label><input type="radio" name="mark-${f.id}" value="" data-act="mark" data-i="${fi}" ${f.mark ? '' : 'checked'}><span>None</span></label>
                <label><input type="radio" name="mark-${f.id}" value="select" data-act="mark" data-i="${fi}" ${f.mark === 'select' ? 'checked' : ''}><span><i class="ring"></i>Keeper</span></label>
                <label><input type="radio" name="mark-${f.id}" value="cross" data-act="mark" data-i="${fi}" ${f.mark === 'cross' ? 'checked' : ''}><span><i class="x">✕</i>Reject</span></label>
              </div>
              <div class="frame-card__tools">
                <button class="icon-btn ${inHero ? 'is-on' : ''}" data-act="hero-toggle" data-id="${esc(f.id)}" aria-pressed="${inHero}" title="${inHero ? 'In the hero tray' : 'Add to the hero tray'}" aria-label="Hero tray">☆</button>
                <button class="icon-btn" data-act="frame-left" data-i="${fi}" aria-label="Move earlier" ${fi ? '' : 'disabled'}>←</button>
                <button class="icon-btn" data-act="frame-right" data-i="${fi}" aria-label="Move later" ${fi < r.frames.length - 1 ? '' : 'disabled'}>→</button>
                <button class="icon-btn icon-btn--danger" data-act="frame-delete" data-i="${fi}" aria-label="Remove frame">✕</button>
              </div>
            </div>
          </div>
        </article>`;
      })
      .join('');
    const uploading = S.uploads
      .filter((u) => u.target.roll === ri)
      .map(
        (u) => `<article class="frame-card is-uploading"><div class="frame-card__img"><img src="${esc(u.preview)}" alt=""><div class="progress" data-upload="${u.key}" style="--p:${u.p}"><span class="mono">Developing ${esc(u.name)}</span><i></i></div></div></article>`,
      )
      .join('');
    return `<button class="back" data-act="roll-back">← All rolls</button>
      <div class="section">
        <div class="section__head"><div><h3>Roll details</h3><p>Shown on the contact sheet and at the top of the roll’s gallery.</p></div></div>
        <div class="grid grid--4">
          ${field('Title', `${base}.title`, { cls: 'span-2', autoslug: S.autoSlug.has(r) })}
          ${field('Type', `${base}.kind`, { placeholder: 'Portrait' })}
          ${field('Year', `${base}.year`, { placeholder: String(new Date().getFullYear()) })}
          ${field('Place', `${base}.place`, { cls: 'span-2', placeholder: 'Yaba studio, Lagos' })}
          ${field('Link name', `${base}.slug`, { cls: 'span-2', hint: `yoursite.com/#/roll/${r.slug || '…'}` })}
          ${field('The story', `${base}.story`, { area: true, rows: 4, cls: 'span-all', placeholder: 'Two or three sentences about the series.' })}
        </div>
      </div>
      <div class="section">
        <div class="section__head"><div><h3>Frames (${r.frames.length})</h3><p>Drag or use the arrows to reorder. Click a photo to set its focal point. Circle one keeper: it gets the red grease-pencil ring on the contact sheet.</p></div></div>
        <label class="dropzone" data-drop="roll" data-i="${ri}">
          <strong>Drop photographs here</strong>
          <span>or tap to browse · JPEG, PNG or WebP · resized in your browser · camera settings fill in automatically</span>
          <input type="file" accept="image/*" multiple hidden data-act="pick" data-i="${ri}">
        </label>
        ${frames || uploading ? `<div class="frames">${frames}${uploading}</div>` : ''}
      </div>`;
  }

  function heroView() {
    const tray = S.data.heroPrints
      .map((id, i) => {
        const x = findFrame(id);
        if (!x) return '';
        return `<li class="tray-row" draggable="true" data-drag="hero" data-i="${i}">
          <span class="handle" aria-hidden="true">⋮⋮</span>
          <img src="${esc(src(x.f.sm))}" alt="">
          <div><p class="roll-row__title" style="font-size:18px">${esc(x.r.title)}</p><p class="mono roll-row__meta">Frame ${pad(x.fi + 1)}${x.f.exif ? ' · ' + esc(x.f.exif) : ''}</p></div>
          <div class="roll-row__actions">
            <button class="icon-btn" data-act="hero-up" data-i="${i}" aria-label="Earlier" ${i ? '' : 'disabled'}>↑</button>
            <button class="icon-btn" data-act="hero-down" data-i="${i}" aria-label="Later" ${i < S.data.heroPrints.length - 1 ? '' : 'disabled'}>↓</button>
            <button class="icon-btn icon-btn--danger" data-act="hero-toggle" data-id="${esc(id)}" aria-label="Remove from tray">✕</button>
          </div>
        </li>`;
      })
      .join('');
    const groups = S.data.rolls
      .filter((r) => r.frames.length)
      .map(
        (r) => `<div class="picker-group"><span class="mono">${esc(r.title)}</span><div class="picker">${r.frames
          .map((f) => `<button type="button" class="${S.data.heroPrints.includes(f.id) ? 'is-on' : ''}" data-act="hero-toggle" data-id="${esc(f.id)}" aria-pressed="${S.data.heroPrints.includes(f.id)}" aria-label="${esc(f.alt || 'Frame')}"><img src="${esc(src(f.sm))}" alt="" loading="lazy"></button>`)
          .join('')}</div></div>`,
      )
      .join('');
    return `<p class="lede">These prints develop one after another in the homepage tray, under red safelight. Three to five strong, high-contrast pictures work best: deep shadows make the most dramatic development.</p>
      <div class="section"><div class="section__head"><div><h3>In the tray (${S.data.heroPrints.length})</h3><p>Order = the order they develop.</p></div></div>
        ${tray ? `<ol class="tray-list">${tray}</ol>` : '<p class="empty">Nothing in the tray yet. Pick frames below. Until then, the first frame of each roll is used.</p>'}</div>
      <div class="section"><div class="section__head"><div><h3>Add from your rolls</h3><p>Tap a frame to add it or take it out.</p></div></div>${groups || '<p class="empty">Upload photographs to a roll first.</p>'}</div>`;
  }

  function listEditor(path, a, b, labels) {
    const list = getPath(path) || [];
    return `<div class="rows">${list
      .map(
        (pair, i) => `<div class="row">
          ${field(labels[0], `${path}.${i}.0`, { placeholder: labels[2] || '' })}
          ${field(labels[1], `${path}.${i}.1`, { placeholder: labels[3] || '' })}
          <div class="row__tools">
            <button class="icon-btn" data-act="list-up" data-path="${path}" data-i="${i}" aria-label="Move up" ${i ? '' : 'disabled'}>↑</button>
            <button class="icon-btn icon-btn--danger" data-act="list-delete" data-path="${path}" data-i="${i}" aria-label="Remove">✕</button>
          </div></div>`,
      )
      .join('')}</div><button class="btn btn--ghost btn--sm add" data-act="list-add" data-path="${path}">+ Add ${esc(a)}</button>`;
  }

  function studioView() {
    const st = S.data.studio;
    const p = st.portrait;
    const pos = ((p && p.pos) || '50% 30%').split(' ');
    const up = S.uploads.find((u) => u.target.type === 'portrait');
    return `<p class="lede">The about section: a portrait print, a short manifesto that lights up word by word as people scroll, a few facts and what you’re hired for.</p>
      <div class="section"><div class="section__head"><div><h3>Portrait</h3><p>Click the photo to set its focal point.</p></div></div>
        <div class="portrait">
          <div class="portrait__img" data-act="portrait-focal">${up ? `<img src="${esc(up.preview)}" alt=""><div class="progress" data-upload="${up.key}" style="--p:${up.p}"><span class="mono">Developing</span><i></i></div>` : p ? `<img src="${esc(src(p.sm))}" alt=""><span class="focal" style="left:${esc(pos[0])};top:${esc(pos[1])}"></span>` : ''}</div>
          <div class="grid">
            <label class="dropzone" data-drop="portrait" style="min-height:110px"><strong>${p ? 'Replace portrait' : 'Upload a portrait'}</strong><span>Drop a photo or tap to browse</span><input type="file" accept="image/*" hidden data-act="pick-portrait"></label>
            ${p ? field('Describe the portrait (alt text)', 'studio.portrait.alt', { placeholder: 'Ada raising her camera in the studio' }) : ''}
            ${field('Caption', 'studio.portraitCaption', { placeholder: 'In the studio, Yaba' })}
            ${p ? '<button class="btn btn--danger btn--sm" data-act="portrait-remove" style="justify-self:start">Remove portrait</button>' : ''}
          </div>
        </div></div>
      <div class="section"><div class="section__head"><div><h3>Manifesto</h3><p>Two or three sentences in your own voice.</p></div></div>
        ${field('Manifesto', 'studio.manifesto', { area: true, rows: 4 })}</div>
      <div class="section"><div class="section__head"><div><h3>Facts</h3><p>Short label and answer pairs.</p></div></div>
        ${listEditor('studio.facts', 'fact', '', ['Label', 'Answer', 'Based in', 'Lagos, Nigeria'])}</div>
      <div class="section"><div class="section__head"><div><h3>Hired for</h3><p>Services, in order.</p></div></div>
        ${listEditor('studio.services', 'service', '', ['Service', 'Detail', 'Portraits', 'Personal, founder & artist portraits'])}</div>`;
  }

  function profileView() {
    let zones = [];
    try {
      zones = Intl.supportedValuesOf('timeZone');
    } catch (e) {}
    const tz = S.data.timezone || 'UTC';
    const tzField = zones.length
      ? `<label class="field"><span class="mono">Time zone (for the live clock)</span><select data-bind="timezone">${zones.map((z) => `<option ${z === tz ? 'selected' : ''}>${esc(z)}</option>`).join('')}</select></label>`
      : field('Time zone (for the live clock)', 'timezone', { placeholder: 'Africa/Lagos' });
    const socials = (S.data.socials || [])
      .map(
        (s, i) => `<div class="row">${field('Label', `socials.${i}.label`, { placeholder: 'Instagram' })}${field('Link', `socials.${i}.url`, { placeholder: 'https://instagram.com/yourname', type: 'url' })}
          <div class="row__tools"><button class="icon-btn" data-act="list-up" data-path="socials" data-i="${i}" aria-label="Move up" ${i ? '' : 'disabled'}>↑</button><button class="icon-btn icon-btn--danger" data-act="list-delete" data-path="socials" data-i="${i}" aria-label="Remove">✕</button></div></div>`,
      )
      .join('');
    return `<div class="section"><div class="section__head"><div><h3>Name &amp; role</h3><p>The giant name in the hero and the footer.</p></div></div>
        <div class="grid grid--2">
          ${field('First name', 'name.first')}${field('Last name (set in italic)', 'name.last')}
          ${field('Role', 'role', { cls: 'span-2', placeholder: 'Portrait & editorial photographer' })}
          ${field('Hero line', 'heroLine', { area: true, rows: 2, cls: 'span-2', hint: 'One or two sentences under the name.' })}
        </div></div>
      <div class="section"><div class="section__head"><div><h3>Location</h3></div></div>
        <div class="grid grid--2">
          ${field('City', 'city', { placeholder: 'Lagos' })}${field('Country', 'country', { placeholder: 'Nigeria' })}
          ${tzField}${field('Time zone label', 'tzLabel', { placeholder: 'WAT' })}
          ${field('Coordinates (decorative)', 'coords', { cls: 'span-2', placeholder: '6.45° N · 3.39° E' })}
        </div></div>
      <div class="section"><div class="section__head"><div><h3>Contact</h3><p>Booking briefs are sent to this address.</p></div></div>
        <div class="grid">${field('Email', 'email', { type: 'email', placeholder: 'hello@yourname.com' })}</div>
        <div class="rows" style="margin-top:18px">${socials}</div>
        <button class="btn btn--ghost btn--sm add" data-act="social-add">+ Add a link</button></div>`;
  }

  function briefView() {
    const B = S.data.brief;
    return `<p class="lede">Visitors book by finishing a sentence: “Hi ${esc(S.data.name.first)}, I’m planning a <b>portrait</b> shoot for <b>myself</b> in <b>Lagos</b>, <b>next month</b>…”. Each bold word is a dropdown, and these are its options. Put one option per line, in the order you want them.</p>
      <div class="section"><div class="grid grid--3">${BRIEF.map(
        ([k, label, ph]) => `<label class="field"><span class="mono">${esc(label)}</span><textarea data-bind-lines="brief.${k}" rows="6" placeholder="${esc(ph)}">${esc((B[k] || []).join('\n'))}</textarea></label>`,
      ).join('')}</div></div>`;
  }

  const toggle = (path, label, hint) =>
    `<label class="toggle"><input type="checkbox" data-bind-bool="${path}" ${getPath(path) ? 'checked' : ''}><span>${esc(label)}${hint ? `<small>${esc(hint)}</small>` : ''}</span></label>`;

  function settingsView() {
    const st = S.data.settings;
    const seo = S.data.seo;
    const accent = String(st.accent || DEFAULTS.accent).toUpperCase();
    const swatches = ACCENTS.map(
      ([hex, name]) => `<button type="button" class="swatch ${accent === hex ? 'is-on' : ''}" data-act="accent" data-v="${hex}" style="--c:${hex}" aria-pressed="${accent === hex}"><span></span>${esc(name)}</button>`,
    ).join('');
    const custom = !ACCENTS.some(([hex]) => hex === accent);
    const picker = allFrames()
      .map((x) => `<button type="button" class="${seo.image === x.f.src ? 'is-on is-picked' : ''}" data-act="seo-image" data-src="${esc(x.f.src)}" aria-pressed="${seo.image === x.f.src}" aria-label="${esc(x.f.alt || 'Frame')}"><img src="${esc(src(x.f.sm))}" alt="" loading="lazy"></button>`)
      .join('');
    return `<p class="lede">How the site looks and behaves. These go live when you press Publish, except your password, which changes straight away.</p>
      <div class="section"><div class="section__head"><div><h3>Look &amp; feel</h3><p>The accent colours the grease-pencil marks, the live darkroom dot, the hold ring and the booking-form underlines.</p></div></div>
        <div class="swatches">${swatches}<label class="swatch swatch--custom ${custom ? 'is-on' : ''}"><input type="color" data-bind="settings.accent" value="${esc(accent.toLowerCase())}" aria-label="Custom accent colour"><span style="--c:${esc(accent)}"></span>Custom</label></div>
        <div class="toggles">
          ${toggle('settings.preloader', 'Loading screen', 'The film counter (00 → 36) while the first print loads.')}
          ${toggle('settings.cursor', 'Custom cursor & labels', 'Desktop only. Turn off to use the normal mouse pointer.')}
          ${toggle('settings.smoothScroll', 'Smooth scrolling', 'Desktop only. The gliding scroll feel.')}
        </div></div>
      <div class="section"><div class="section__head"><div><h3>Hero tray</h3><p>Choose the prints themselves in Hero tray.</p></div></div>
        <div class="toggles">${toggle('settings.heroAutoplay', 'Develop the next print automatically', 'Turn off to keep one print in the tray until a visitor clicks.')}</div>
        <label class="field" style="margin-top:18px;max-width:440px"><span class="mono">Seconds each finished print stays</span>
          <span class="range"><input type="range" min="3" max="20" step="0.5" value="${Number(st.heroHold) || 6.5}" data-bind-num="settings.heroHold"><output>${Number(st.heroHold) || 6.5}s</output></span></label></div>
      <div class="section"><div class="section__head"><div><h3>Sections</h3><p>Hide a section without losing what’s in it.</p></div></div>
        <div class="toggles">
          ${toggle('settings.showStudio', 'Show the Studio section', 'Portrait, manifesto, facts and services.')}
          ${toggle('settings.showBooking', 'Show the booking form', 'When hidden, “Book a shoot” becomes “Get in touch”.')}
        </div></div>
      <div class="section"><div class="section__head"><div><h3>Booking delivery</h3><p>Where finished briefs go.</p></div></div>
        ${field('Form service endpoint (optional)', 'settings.briefEndpoint', { type: 'url', placeholder: 'https://formspree.io/f/abcdwxyz', hint: 'Leave empty and the brief opens in the visitor’s own email app, addressed to ' + (S.data.email || 'your email') + '. Paste a Formspree (or similar) endpoint to receive briefs directly.' })}</div>
      <div class="section"><div class="section__head"><div><h3>Search &amp; sharing</h3><p>How the site appears in Google results and browser tabs.</p></div></div>
        <div class="grid">
          ${field('Browser title', 'seo.title', { placeholder: `${S.data.name.first} ${S.data.name.last} — ${S.data.role}`, hint: 'Leave empty to use your name and role.' })}
          ${field('Description', 'seo.description', { area: true, rows: 2, placeholder: S.data.heroLine, hint: 'About 150 characters. Leave empty to use the hero line.' })}
        </div>
        <p class="mono" style="margin:22px 0 10px;color:rgba(13,12,10,.55)">Share image${seo.image ? '' : ' · none chosen'}</p>
        <div class="picker">${picker}</div></div>
      <div class="section"><div class="section__head"><div><h3>Footer</h3></div></div>
        <div class="toggles">${toggle('demo', 'Show the “stand-in photographs” note', 'Turn this off once all the photographs on the site are yours.')}</div></div>
      <div class="section"><div class="section__head"><div><h3>Password &amp; security</h3><p>${S.session.custom ? 'You’re using your own password.' : 'You’re still using the password your developer set up. Choose your own.'} This changes immediately and signs out other devices.</p></div></div>
        <form class="grid grid--3 js-password" autocomplete="on">
          <input type="text" name="username" value="darkroom" autocomplete="username" hidden>
          <label class="field"><span class="mono">Current password</span><input type="password" name="current" autocomplete="current-password" required></label>
          <label class="field"><span class="mono">New password</span><input type="password" name="next" autocomplete="new-password" minlength="10" required></label>
          <label class="field"><span class="mono">Repeat new password</span><input type="password" name="confirm" autocomplete="new-password" minlength="10" required></label>
          <div class="span-all" style="display:flex;flex-wrap:wrap;gap:10px"><button class="btn btn--ink" type="submit">Change password</button><button class="btn btn--ghost" type="button" data-act="signout-all">Sign out on all other devices</button></div>
        </form></div>
      <div class="section"><div class="section__head"><div><h3>Backup</h3><p>Download everything you’ve written, plus every photo link, as one file. Or load a backup into the editor, then publish it.</p></div></div>
        <div style="display:flex;flex-wrap:wrap;gap:10px"><button class="btn btn--ghost" data-act="export">Download backup</button>
          <label class="btn btn--ghost" style="cursor:pointer">Load a backup<input type="file" accept="application/json,.json" hidden data-act="import"></label></div></div>`;
  }

  function historyView() {
    return `<p class="lede">Every publish is kept (the last 30). Load an older version into the editor, check it, then publish to restore it.</p>
      <div class="section"><ul class="history js-history"><li>Loading…</li></ul></div>`;
  }
  async function loadHistory() {
    try {
      const list = await api('/api/admin/history');
      const el = $('.js-history');
      if (!el) return;
      el.innerHTML = list.length
        ? list
            .map(
              (h) => `<li><div><b>Version ${h.version}</b>${h.version === S.version ? ' · <span class="mono">live</span>' : ''}<br><span class="mono">${esc(new Date(h.savedAt).toLocaleString())}</span></div>
            ${h.version === S.version ? '' : `<button class="btn btn--ghost btn--sm" data-act="history-load" data-v="${h.version}">Load into editor</button>`}</li>`,
            )
            .join('')
        : '<li>Nothing published yet. The site is showing the starter content.</li>';
    } catch (e) {
      toast(e.message, true);
    }
  }

  /* ── events ────────────────────────────────────────────────────────── */
  function onInput(e) {
    const t = e.target;
    if (t.dataset.bind) {
      setPath(t.dataset.bind, t.value);
      if (t.hasAttribute('data-autoslug')) {
        const r = S.data.rolls[S.roll];
        r.slug = slugify(t.value);
        const slugInput = $(`[data-bind="rolls.${S.roll}.slug"]`);
        if (slugInput) slugInput.value = r.slug;
      }
      if (/^rolls\.\d+\.slug$/.test(t.dataset.bind)) {
        const hint = t.closest('.field').querySelector('small');
        if (hint) hint.textContent = `yoursite.com/#/roll/${slugify(t.value)}`;
      }
      if (/^rolls\.\d+\.title$/.test(t.dataset.bind)) $('.js-title').textContent = t.value || 'Untitled roll';
      if (/^rolls\.\d+\.frames\.\d+\.alt$/.test(t.dataset.bind)) {
        const warn = t.closest('.frame-card').querySelector('.chip--warn');
        if (warn && t.value.trim()) warn.remove();
      }
      changed();
    } else if (t.dataset.bindLines) {
      setPath(t.dataset.bindLines, t.value.split('\n').map((s) => s.trim()).filter(Boolean));
      changed();
    } else if (t.dataset.bindNum) {
      setPath(t.dataset.bindNum, Number(t.value));
      const out = t.closest('.field').querySelector('output');
      if (out) out.textContent = t.value + 's';
      changed();
    } else if (t.dataset.bindBool) {
      setPath(t.dataset.bindBool, t.checked);
      changed();
    }
  }

  function onClick(e) {
    const el = e.target.closest('[data-act], [data-view]');
    if (!el) return;
    if (el.dataset.view) {
      S.view = el.dataset.view;
      S.roll = null;
      render();
      window.scrollTo(0, 0);
      return;
    }
    const act = el.dataset.act;
    const i = Number(el.dataset.i);
    const rolls = S.data.rolls;
    const roll = S.roll != null ? rolls[S.roll] : null;

    switch (act) {
      case 'roll-new': {
        const r = { slug: '', title: 'New roll', kind: '', year: String(new Date().getFullYear()), place: '', story: '', frames: [] };
        r.slug = uniqueSlug('new-roll');
        S.autoSlug.add(r);
        rolls.push(r);
        S.roll = rolls.length - 1;
        changed(true);
        window.scrollTo(0, 0);
        setTimeout(() => {
          const t = $(`[data-bind="rolls.${S.roll}.title"]`);
          if (t) t.select();
        }, 50);
        break;
      }
      case 'roll-edit':
        S.roll = i;
        render();
        window.scrollTo(0, 0);
        break;
      case 'roll-back':
        S.roll = null;
        render();
        break;
      case 'roll-up':
        move(rolls, i, i - 1);
        changed(true);
        break;
      case 'roll-down':
        move(rolls, i, i + 1);
        changed(true);
        break;
      case 'roll-delete':
        if (confirm(`Delete “${rolls[i].title}” and its ${rolls[i].frames.length} frames from the site? (You can still restore it from History after publishing.)`)) {
          const ids = new Set(rolls[i].frames.map((f) => f.id));
          S.data.heroPrints = S.data.heroPrints.filter((id) => !ids.has(id));
          rolls.splice(i, 1);
          changed(true);
        }
        break;
      case 'frame-left':
        move(roll.frames, i, i - 1);
        changed(true);
        break;
      case 'frame-right':
        move(roll.frames, i, i + 1);
        changed(true);
        break;
      case 'frame-delete':
        if (confirm('Remove this frame from the roll?')) {
          const [f] = roll.frames.splice(i, 1);
          S.data.heroPrints = S.data.heroPrints.filter((id) => id !== f.id);
          changed(true);
        }
        break;
      case 'focal': {
        // the thumbnail keeps the photo's own aspect ratio, so the click maps 1:1 onto the photo
        const box = el.getBoundingClientRect();
        const x = Math.round(Math.min(100, Math.max(0, ((e.clientX - box.left) / box.width) * 100)));
        const y = Math.round(Math.min(100, Math.max(0, ((e.clientY - box.top) / box.height) * 100)));
        roll.frames[i].pos = `${x}% ${y}%`;
        Object.assign(el.querySelector('.focal').style, { left: `${x}%`, top: `${y}%` });
        changed();
        break;
      }
      case 'portrait-focal': {
        const p = S.data.studio.portrait;
        if (!p) break;
        const box = el.getBoundingClientRect();
        const x = Math.round(((e.clientX - box.left) / box.width) * 100);
        const y = Math.round(((e.clientY - box.top) / box.height) * 100);
        p.pos = `${x}% ${y}%`;
        const dot = el.querySelector('.focal');
        if (dot) Object.assign(dot.style, { left: `${x}%`, top: `${y}%` });
        changed();
        break;
      }
      case 'portrait-remove':
        S.data.studio.portrait = null;
        changed(true);
        break;
      case 'hero-toggle': {
        const id = el.dataset.id;
        const list = S.data.heroPrints;
        const at = list.indexOf(id);
        at >= 0 ? list.splice(at, 1) : list.push(id);
        changed(true);
        break;
      }
      case 'hero-up':
        move(S.data.heroPrints, i, i - 1);
        changed(true);
        break;
      case 'hero-down':
        move(S.data.heroPrints, i, i + 1);
        changed(true);
        break;
      case 'list-add': {
        const list = getPath(el.dataset.path);
        list.push(['', '']);
        changed(true);
        break;
      }
      case 'list-up':
        move(getPath(el.dataset.path), i, i - 1);
        changed(true);
        break;
      case 'list-delete':
        getPath(el.dataset.path).splice(i, 1);
        changed(true);
        break;
      case 'social-add':
        S.data.socials.push({ label: '', url: '' });
        changed(true);
        break;
      case 'accent':
        S.data.settings.accent = el.dataset.v;
        changed(true);
        break;
      case 'seo-image':
        S.data.seo.image = S.data.seo.image === el.dataset.src ? '' : el.dataset.src;
        changed(true);
        break;
      case 'signout-all':
        if (confirm('Sign out every other browser and phone that is signed in to Darkroom?'))
          api('/api/admin/signout-all', { method: 'POST' })
            .then(() => toast('Done. Only this browser is still signed in.'))
            .catch((err) => toast(err.message, true));
        break;
      case 'export': {
        const blob = new Blob([JSON.stringify(S.data, null, 2)], { type: 'application/json' });
        const a = document.createElement('a');
        a.href = URL.createObjectURL(blob);
        a.download = 'darkroom-backup-' + new Date().toISOString().slice(0, 10) + '.json';
        document.body.appendChild(a);
        a.click();
        a.remove();
        setTimeout(() => URL.revokeObjectURL(a.href), 2000);
        break;
      }
      case 'history-load':
        api(`/api/admin/history/${el.dataset.v}`)
          .then(({ data }) => {
            S.data = normalize(data);
            S.view = 'rolls';
            S.roll = null;
            changed(true);
            toast(`Version ${el.dataset.v} loaded. Publish to make it live again.`);
          })
          .catch((err) => toast(err.message, true));
        break;
      default:
        break;
    }
  }

  function onChange(e) {
    const t = e.target;
    if (t.dataset.act === 'mark') {
      const roll = S.data.rolls[S.roll];
      const fi = Number(t.dataset.i);
      if (t.value === 'select') roll.frames.forEach((f) => f.mark === 'select' && delete f.mark);
      if (t.value) roll.frames[fi].mark = t.value;
      else delete roll.frames[fi].mark;
      changed(true);
    } else if (t.dataset.act === 'pick') {
      addPhotos(t.files, { roll: Number(t.dataset.i) });
      t.value = '';
    } else if (t.dataset.act === 'pick-portrait') {
      if (t.files[0]) addPhotos([t.files[0]], { type: 'portrait' });
      t.value = '';
    } else if (t.dataset.act === 'import' && t.files[0]) {
      t.files[0]
        .text()
        .then((txt) => {
          const json = JSON.parse(txt);
          if (!json || !Array.isArray(json.rolls)) throw new Error('bad');
          S.data = normalize(json);
          changed(true);
          toast('Backup loaded into the editor. Check it, then publish.');
        })
        .catch(() => toast('That file isn’t a Darkroom backup.', true));
      t.value = '';
    } else if (t.tagName === 'SELECT' && t.dataset.bind) {
      onInput(e);
    }
  }

  function uniqueSlug(base) {
    let s = slugify(base);
    const taken = new Set(S.data.rolls.map((r) => r.slug));
    let n = 2;
    while (taken.has(s)) s = `${slugify(base)}-${n++}`;
    return s;
  }

  /* drag & drop: reorder lists, and drop files onto dropzones */
  let drag = null;
  function onDragStart(e) {
    const item = e.target.closest('[data-drag]');
    if (!item || !e.target.closest('[draggable="true"]') || e.target.closest('input, textarea, select')) return;
    drag = { list: item.dataset.drag, i: Number(item.dataset.i), el: item };
    item.classList.add('is-dragging');
    e.dataTransfer.effectAllowed = 'move';
    e.dataTransfer.setData('text/plain', item.dataset.i);
  }
  function clearMarks() {
    $$('.drop-before, .drop-after').forEach((n) => n.classList.remove('drop-before', 'drop-after'));
  }
  function onDragOver(e) {
    const zone = e.target.closest('[data-drop]');
    if (zone && e.dataTransfer.types.includes('Files')) {
      e.preventDefault();
      zone.classList.add('is-over');
      return;
    }
    if (!drag) return;
    const over = e.target.closest(`[data-drag="${drag.list}"]`);
    if (!over || over === drag.el) return;
    e.preventDefault();
    clearMarks();
    const r = over.getBoundingClientRect();
    const horizontal = drag.list === 'frames' && getComputedStyle(over.parentElement).gridTemplateColumns.split(' ').length > 1;
    const after = horizontal ? e.clientX > r.left + r.width / 2 : e.clientY > r.top + r.height / 2;
    over.classList.add(after ? 'drop-after' : 'drop-before');
  }
  function onDragLeave(e) {
    const zone = e.target.closest('[data-drop]');
    if (zone && !zone.contains(e.relatedTarget)) zone.classList.remove('is-over');
  }
  function onDrop(e) {
    const zone = e.target.closest('[data-drop]');
    if (zone && e.dataTransfer.files.length) {
      e.preventDefault();
      zone.classList.remove('is-over');
      if (zone.dataset.drop === 'portrait') addPhotos([e.dataTransfer.files[0]], { type: 'portrait' });
      else addPhotos(e.dataTransfer.files, { roll: Number(zone.dataset.i) });
      return;
    }
    if (!drag) return;
    const over = e.target.closest(`[data-drag="${drag.list}"]`);
    if (!over) return;
    e.preventDefault();
    let to = Number(over.dataset.i);
    const after = over.classList.contains('drop-after');
    const list = drag.list === 'rolls' ? S.data.rolls : drag.list === 'hero' ? S.data.heroPrints : S.data.rolls[S.roll].frames;
    if (after) to += 1;
    if (to > drag.i) to -= 1;
    move(list, drag.i, to);
    drag = null;
    clearMarks();
    changed(true);
  }
  function onDragEnd() {
    if (drag && drag.el) drag.el.classList.remove('is-dragging');
    drag = null;
    clearMarks();
  }

  /* ── publish / preview / discard ───────────────────────────────────── */
  async function publish() {
    if (!dirty()) return;
    if (S.uploads.length) return toast('Wait for the uploads to finish developing.', true);
    const btn = $('.js-publish');
    btn.disabled = true;
    btn.textContent = 'Publishing…';
    try {
      const res = await api('/api/admin/content', { method: 'PUT', body: { data: S.data, baseVersion: S.version } });
      S.version = res.version;
      S.data = normalize(res.data);
      S.published = snapshot();
      localStorage.removeItem('darkroom:draft');
      render();
      toast('Published. The live site updates within a minute.');
    } catch (err) {
      toast(err.message, true);
    } finally {
      btn.textContent = 'Publish';
      updateStatus();
    }
  }
  function preview() {
    try {
      localStorage.setItem('darkroom:preview', JSON.stringify(S.data));
      window.open('/?preview=1', '_blank', 'noopener');
    } catch (e) {
      toast('Preview needs browser storage; publish instead.', true);
    }
  }
  function discard() {
    if (!confirm('Throw away all unpublished changes?')) return;
    S.data = JSON.parse(S.published);
    localStorage.removeItem('darkroom:draft');
    S.roll = null;
    render();
    toast('Back to the published version.');
  }

  /* ── boot ──────────────────────────────────────────────────────────── */
  async function loadEditor() {
    const res = await api('/api/admin/content');
    S.data = normalize(res.data);
    S.version = res.version;
    S.published = snapshot();
    $('#login').hidden = true;
    $('#app').hidden = false;
    // Offer back any unpublished draft from a previous visit.
    try {
      const draft = JSON.parse(localStorage.getItem('darkroom:draft') || 'null');
      if (draft && draft.version === S.version && JSON.stringify(normalize(draft.data)) !== S.published) {
        const b = $('.js-banner');
        b.hidden = false;
        b.innerHTML = '<p>You have unpublished changes from your last visit.</p><button class="btn btn--paper btn--sm" data-banner="keep">Keep editing them</button><button class="btn btn--ghost btn--sm" data-banner="drop">Discard</button>';
        b.onclick = (e) => {
          const c = e.target.dataset.banner;
          if (!c) return;
          if (c === 'keep') {
            S.data = normalize(draft.data);
            render();
          } else localStorage.removeItem('darkroom:draft');
          b.hidden = true;
        };
      }
    } catch (e) {}
    if (res.seeded) toast('Showing the starter content. Publish once to make it yours.');
    render();
  }

  async function init() {
    const view = $('.js-view');
    document.addEventListener('input', onInput);
    document.addEventListener('change', onChange);
    document.addEventListener('click', onClick);
    document.addEventListener('submit', async (e) => {
      const f = e.target.closest('.js-password');
      if (!f) return;
      e.preventDefault();
      const current = f.elements.namedItem('current').value;
      const next = f.elements.namedItem('next').value;
      const again = f.elements.namedItem('confirm').value;
      if (next !== again) return toast('The new passwords don’t match.', true);
      if (next.length < 10) return toast('Use at least 10 characters.', true);
      try {
        await api('/api/admin/password', { method: 'POST', body: { current, next } });
        S.session.custom = true;
        render();
        toast('Password changed. Other devices have been signed out.');
      } catch (err) {
        toast(err.message, true);
      }
    });
    view.addEventListener('dragstart', onDragStart);
    view.addEventListener('dragover', onDragOver);
    view.addEventListener('dragleave', onDragLeave);
    view.addEventListener('drop', onDrop);
    view.addEventListener('dragend', onDragEnd);
    $('.js-publish').addEventListener('click', publish);
    $('.js-preview').addEventListener('click', preview);
    $('.js-discard').addEventListener('click', discard);
    $('.js-logout').addEventListener('click', async () => {
      await api('/api/logout', { method: 'POST' }).catch(() => {});
      location.reload();
    });
    window.addEventListener('beforeunload', (e) => {
      if (dirty() || S.uploads.length) {
        e.preventDefault();
        e.returnValue = '';
      }
    });
    document.addEventListener('keydown', (e) => {
      if ((e.metaKey || e.ctrlKey) && e.key.toLowerCase() === 's') {
        e.preventDefault();
        publish();
      }
    });

    const form = $('.login__card');
    const msg = $('.login__msg');
    form.addEventListener('submit', async (e) => {
      e.preventDefault();
      msg.textContent = '';
      try {
        await api('/api/login', { method: 'POST', body: { password: form.password.value } });
        form.password.value = '';
        await loadEditor();
      } catch (err) {
        msg.textContent = err.message;
      }
    });

    let session;
    try {
      session = await api('/api/session');
    } catch (e) {
      $('#login').hidden = false;
      msg.textContent = 'The admin needs the site’s server: run “node local-server.mjs” locally, or deploy to Vercel.';
      form.querySelector('button').disabled = true;
      return;
    }
    if (!session.configured) {
      $('#login').hidden = false;
      msg.textContent = 'Set ADMIN_PASSWORD on the server (in .env locally, or in Vercel’s environment variables) to enable sign-in.';
      return;
    }
    S.session = session;
    if (session.authed) {
      try {
        await loadEditor();
        return;
      } catch (e) {
        toast(e.message, true);
      }
    }
    $('#login').hidden = false;
  }

  init();
})();
