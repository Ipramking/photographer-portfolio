/* Ada Morrow · darkroom portfolio — interactions */
(function () {
  'use strict';

  let S = window.SITE;
  const doc = document.documentElement;
  const $ = (s, r) => (r || document).querySelector(s);
  const $$ = (s, r) => Array.from((r || document).querySelectorAll(s));
  const gsap = window.gsap;
  const ST = window.ScrollTrigger;
  const reduced = matchMedia('(prefers-reduced-motion: reduce)').matches;
  const fine = matchMedia('(hover: hover) and (pointer: fine)').matches;
  const anim = !!(gsap && ST) && !reduced;
  const narrow = () => innerWidth <= 900;
  const pad = (n) => String(n).padStart(2, '0');
  const clamp = (v, a, b) => Math.min(b, Math.max(a, v));
  const wait = (ms) => new Promise((r) => setTimeout(r, ms));
  const esc = (s) => String(s == null ? '' : s).replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' })[c]);
  const ARROW = '<svg viewBox="0 0 24 24" width="16" height="16" aria-hidden="true"><path d="M5 12h13M13 6l6 6-6 6" fill="none" stroke="currentColor" stroke-width="1.6"/></svg>';

  if (gsap && ST) gsap.registerPlugin(ST);

  const rollIndex = (slug) => S.rolls.findIndex((r) => r.slug === slug);
  let totalFrames = 36;
  // Site settings from Darkroom → Settings (defaults mirror server/content.mjs).
  const DEFAULTS = { accent: '#E2341D', preloader: true, cursor: true, smoothScroll: true, heroAutoplay: true, heroHold: 6.5, showStudio: true, showBooking: true, briefEndpoint: '' };
  let cfg = DEFAULTS;
  // Grease-pencil marks: per-frame `mark` (admin) or roll.marks indices (hand-written content).
  const markOf = (roll, fi) => {
    const fr = roll.frames[fi];
    const m = roll.marks || {};
    if (fr && fr.mark) return fr.mark === 'select' ? 'circle' : fr.mark === 'cross' ? 'cross' : '';
    return m.select === fi ? 'circle' : m.cross === fi ? 'cross' : '';
  };
  const selectIndex = (roll) => {
    const i = roll.frames.findIndex((f) => f.mark === 'select');
    return i >= 0 ? i : roll.marks && roll.marks.select < roll.frames.length ? roll.marks.select : 0;
  };
  let lenis = null;

  /* ── 1. Content ─────────────────────────────────────────────────────── */
  function fillText() {
    const full = `${S.name.first} ${S.name.last}`;
    $$('.js-first').forEach((e) => (e.textContent = S.name.first));
    $$('.js-last').forEach((e) => (e.textContent = S.name.last));
    $$('.js-fullname').forEach((e) => (e.textContent = full));
    $('.hero__name').setAttribute('aria-label', full);
    $$('.js-role').forEach((e) => (e.textContent = S.role));
    $$('.js-city').forEach((e) => (e.textContent = S.city));
    $$('.js-coords').forEach((e) => (e.textContent = S.coords));
    $('.js-hero-line').textContent = S.heroLine;
    $$('.js-mail').forEach((a) => (a.href = `mailto:${S.email}`));
    $('.menu__foot .js-mail').textContent = S.email;
    $('.contact__mail').innerHTML = esc(S.email).replace('@', '@<wbr>');
    $$('.js-roll-count').forEach((e) => (e.textContent = S.rolls.length));
    const most = Math.max(...S.rolls.map((r) => r.frames.length));
    $('.js-roll-grid').textContent = `${S.rolls.length} × ${most}`;
    $('.js-year').textContent = new Date().getFullYear();
    $('.js-socials').innerHTML = S.socials
      .map((s) => `<li><a class="u-link" href="${esc(s.url)}" target="_blank" rel="noopener">${esc(s.label)}</a></li>`)
      .join('');
    if (S.demo) $('.js-demo-note').textContent = 'Demo · stand-in photographs by Unsplash contributors';
    $('.loader__of').innerHTML = `/${totalFrames}<br>exp.`;
  }

  /* ── 2. Contact sheet ───────────────────────────────────────────────── */
  const MARKS = {
    circle: 'M30 92C12 50 60 10 116 12C172 14 200 44 192 82C185 120 124 144 74 138C26 133 4 104 16 66C24 44 48 28 80 22',
    cross: 'M48 36C84 64 122 96 158 120M156 32C120 62 84 94 46 122',
  };

  function renderSheet() {
    let n = 0;
    $('.rolls').innerHTML = S.rolls
      .map((roll, ri) => {
        const frames = roll.frames
          .map((fr, fi) => {
            n += 1;
            const mark = markOf(roll, fi);
            return `<button class="frame" type="button" data-roll="${ri}" data-frame="${fi}" aria-label="Open ${esc(roll.title)}, frame ${fi + 1}: ${esc(fr.alt)}">
              <img src="${esc(fr.sm)}" alt="" loading="lazy" decoding="async" draggable="false" style="object-position:${esc(fr.pos || '50% 50%')}">
              <span class="frame__edge" aria-hidden="true">▸ ${n}</span><span class="frame__edge frame__edge--b" aria-hidden="true">${n}A</span>
              ${mark ? `<svg class="frame__mark frame__mark--${mark}" viewBox="0 0 200 149" aria-hidden="true"><path pathLength="1" d="${MARKS[mark]}"/></svg>` : ''}
            </button>`;
          })
          .join('');
        return `<article class="roll" role="listitem" data-roll="${ri}">
          <div class="roll__meta">
            <span class="roll__idx mono">Roll ${pad(ri + 1)}</span>
            <h3 class="roll__title">${esc(roll.title)}</h3>
            <span class="roll__kind mono">${esc(roll.kind)} · ${esc(roll.year)}</span>
            <a class="roll__open" href="#/roll/${esc(roll.slug)}" data-cursor="Open">Open roll ${ARROW}</a>
          </div>
          <div class="strip-wrap" data-lenis-prevent-touch><div class="strip">${frames}</div></div>
        </article>`;
      })
      .join('');
    $('.rolls').insertAdjacentHTML('afterend', '<p class="sheet__hint mono">Swipe the strips · tap a frame to open its roll</p>');
  }

  function coverBox(fw, fh, iw, ih, pos) {
    const s = Math.max(fw / iw, fh / ih);
    const rw = iw * s;
    const rh = ih * s;
    const [px, py] = String(pos || '50% 50%').split(/\s+/).map((v) => parseFloat(v) / 100);
    return { rw, rh, ox: (fw - rw) * (isNaN(px) ? 0.5 : px), oy: (fh - rh) * (isNaN(py) ? 0.5 : py) };
  }

  function setupSheet() {
    // Grease-pencil marks draw themselves when a roll comes into view.
    $$('.roll').forEach((row) => {
      const paths = $$('.frame__mark path', row);
      const strip = $('.strip', row);
      if (!anim) return;
      gsap.set(paths, { strokeDasharray: 1, strokeDashoffset: 1 });
      gsap.from(strip, { x: 140, opacity: 0, duration: 1.3, ease: 'expo.out', scrollTrigger: { trigger: row, start: 'top 88%', once: true } });
      gsap.from($$('.roll__meta > *', row), { y: 18, opacity: 0, duration: 0.9, ease: 'power3.out', stagger: 0.06, scrollTrigger: { trigger: row, start: 'top 88%', once: true } });
      gsap.to(paths, { strokeDashoffset: 0, duration: 0.95, ease: 'power2.inOut', stagger: 0.2, delay: 0.55, scrollTrigger: { trigger: row, start: 'top 72%', once: true } });
    });

    // Frame → open its roll (FLIP from the frame).
    $('.rolls').addEventListener('click', (e) => {
      const btn = e.target.closest('.frame');
      if (!btn) return;
      openFromUI(+btn.dataset.roll, btn, btn);
    });

    if (!fine) return;

    // Desktop: each strip scrubs sideways with the pointer.
    $$('.strip-wrap').forEach((wrap) => {
      const strip = $('.strip', wrap);
      let x = 0, tx = 0, raf = 0;
      const loop = () => {
        x += (tx - x) * 0.12;
        strip.style.transform = `translate3d(${x.toFixed(2)}px,0,0)`;
        raf = Math.abs(tx - x) > 0.3 ? requestAnimationFrame(loop) : 0;
      };
      wrap.addEventListener('pointermove', (e) => {
        if (narrow() || e.pointerType !== 'mouse') return;
        const r = wrap.getBoundingClientRect();
        const over = strip.scrollWidth - r.width;
        if (over <= 0) return;
        const ratio = clamp(((e.clientX - r.left) / r.width - 0.12) / 0.76, 0, 1);
        tx = -over * ratio;
        if (!raf) raf = requestAnimationFrame(loop);
      });
    });

    // The loupe: 2.4× over the frame under the pointer.
    const loupe = $('.loupe');
    const lensImg = $('.loupe__img');
    const Z = 2.4;
    const R = 115;
    const big = new Map();
    let on = false, lx = 0, ly = 0, mx = 0, my = 0, raf = 0;
    const want = (src) => {
      if (big.has(src)) return big.get(src);
      const img = new Image();
      img.src = src;
      big.set(src, img);
      return img;
    };
    $$('.roll').forEach((row) => row.addEventListener('pointerenter', () => S.rolls[+row.dataset.roll].frames.forEach((fr) => want(fr.src))));
    const follow = () => {
      lx += (mx - lx) * (reduced ? 1 : 0.24);
      ly += (my - ly) * (reduced ? 1 : 0.24);
      loupe.style.transform = `translate3d(${lx}px,${ly}px,0)`;
      raf = on || Math.hypot(mx - lx, my - ly) > 0.5 ? requestAnimationFrame(follow) : 0;
    };
    $('.rolls').addEventListener('pointermove', (e) => {
      if (e.pointerType !== 'mouse' || narrow()) return;
      const frame = e.target.closest('.frame');
      mx = e.clientX;
      my = e.clientY;
      if (!frame) {
        if (on) {
          on = false;
          loupe.classList.remove('is-on');
          cursorHidden(false);
        }
        return;
      }
      const fr = S.rolls[+frame.dataset.roll].frames[+frame.dataset.frame];
      const r = frame.getBoundingClientRect();
      const box = coverBox(r.width, r.height, fr.w, fr.h, fr.pos);
      const hi = want(fr.src);
      const src = hi.complete && hi.naturalWidth ? fr.src : fr.sm;
      lensImg.style.backgroundImage = `url("${src}")`;
      lensImg.style.backgroundSize = `${box.rw * Z}px ${box.rh * Z}px`;
      lensImg.style.backgroundPosition = `${R - (e.clientX - r.left - box.ox) * Z}px ${R - (e.clientY - r.top - box.oy) * Z}px`;
      if (!on) {
        on = true;
        if (!raf) {
          lx = mx;
          ly = my;
        }
        loupe.classList.add('is-on');
        cursorHidden(true);
      }
      if (!raf) raf = requestAnimationFrame(follow);
    });
    $('.rolls').addEventListener('pointerleave', () => {
      on = false;
      loupe.classList.remove('is-on');
      cursorHidden(false);
    });
  }

  /* ── 3. Roll viewer ─────────────────────────────────────────────────── */
  const viewer = $('.viewer');
  const scroller = $('.viewer__scroller');
  const track = $('.viewer__track');
  const V = { open: false, roll: -1, x: 0, tx: 0, max: 0, opener: null, centers: [], raf: 0, pushed: false, busy: false };
  let frameIO = null;

  function viewerHTML(ri) {
    const r = S.rolls[ri];
    const ni = (ri + 1) % S.rolls.length;
    const nr = S.rolls[ni];
    const cover = nr.frames[selectIndex(nr)] || nr.frames[0];
    const frames = r.frames
      .map(
        (fr, fi) => `<figure class="vframe" data-i="${fi}">
          <div class="vframe__img" style="aspect-ratio:${fr.w} / ${fr.h}"><img src="${esc(fr.src)}" alt="${esc(fr.alt)}" width="${fr.w}" height="${fr.h}" decoding="async"${fi > 1 ? ' loading="lazy"' : ''} draggable="false"></div>
          <figcaption class="mono"><b>Fr ${pad(fi + 1)}</b>${fr.exif ? `<span>${esc(fr.exif)}</span>` : ''}${fr.place ? `<span>${esc(fr.place)}</span>` : ''}</figcaption>
        </figure>`,
      )
      .join('');
    return `<div class="viewer__intro">
        <p class="eyebrow mono"><span>Roll ${pad(ri + 1)}</span> ${esc(r.kind)}</p>
        <h2 class="viewer__title" id="viewer-title">${esc(r.title)}</h2>
        <dl class="viewer__meta mono"><dt>Year</dt><dd>${esc(r.year)}</dd><dt>Type</dt><dd>${esc(r.kind)}</dd><dt>Place</dt><dd>${esc(r.place)}</dd><dt>Frames</dt><dd>${r.frames.length}</dd></dl>
        <p class="viewer__story">${esc(r.story)}</p>
        <p class="viewer__cue mono">${fine && !narrow() ? 'Scroll or drag' : 'Scroll'} ${ARROW}</p>
      </div>
      ${frames}
      <div class="viewer__next">
        <div class="viewer__next-text">
          <p class="eyebrow mono"><span>Next roll</span> ${pad(ni + 1)} / ${pad(S.rolls.length)}</p>
          <span class="viewer__next-title">${esc(nr.title)}</span>
          <button class="hold" type="button" data-next="${ni}" data-cursor="Hold">
            <span class="hold__ring"><svg viewBox="0 0 122 122" aria-hidden="true"><circle cx="61" cy="61" r="60" pathLength="100"/></svg><span class="mono">${fine ? 'Hold' : 'Tap'}</span></span>
            <span class="hold__label mono">${fine ? 'Hold to develop<br>the next roll' : 'Develop the<br>next roll'}</span>
          </button>
        </div>
        <div class="next-print" aria-hidden="true"><img src="${esc(cover.sm)}" alt="" loading="lazy" style="object-position:${esc(cover.pos || '50% 50%')}"></div>
      </div>`;
  }

  function measureViewer() {
    V.max = Math.max(0, track.scrollWidth - innerWidth);
    V.centers = $$('.vframe', track).map((f) => f.offsetLeft + f.offsetWidth / 2);
    V.tx = clamp(V.tx, 0, V.max);
  }

  function renderViewer(ri) {
    V.roll = ri;
    track.innerHTML = viewerHTML(ri);
    $('.js-v-index').textContent = `Roll ${pad(ri + 1)}`;
    $('.js-v-total').textContent = pad(S.rolls.length);
    $('.js-v-frames').textContent = pad(S.rolls[ri].frames.length);
    $('.js-v-frame').textContent = '01';
    V.x = V.tx = 0;
    track.style.transform = 'translate3d(0,0,0)';
    scroller.scrollTop = 0;
    if (frameIO) frameIO.disconnect();
    frameIO = new IntersectionObserver(
      (entries) => entries.forEach((en) => en.isIntersecting && en.target.classList.add('is-in')),
      { root: null, threshold: 0.3 },
    );
    $$('.vframe', track).forEach((f) => frameIO.observe(f));
    $$('.vframe img', track).forEach((img) => img.complete || img.addEventListener('load', measureViewer, { once: true }));
    setupHold();
    requestAnimationFrame(measureViewer);
  }

  function viewerLoop() {
    V.x += (V.tx - V.x) * (reduced ? 1 : 0.09);
    if (Math.abs(V.tx - V.x) < 0.05) V.x = V.tx;
    if (!narrow()) {
      track.style.transform = `translate3d(${(-V.x).toFixed(2)}px,0,0)`;
      $('.viewer__progress').style.setProperty('--p', V.max ? V.x / V.max : 0);
      const mid = V.x + innerWidth / 2;
      let best = 0;
      V.centers.forEach((c, i) => {
        if (Math.abs(c - mid) < Math.abs(V.centers[best] - mid)) best = i;
      });
      $('.js-v-frame').textContent = pad(best + 1);
    }
    V.raf = V.open ? requestAnimationFrame(viewerLoop) : 0;
  }

  function lockPage(lock) {
    doc.classList.toggle('is-locked', lock);
    if (lenis) lock ? lenis.stop() : lenis.start();
  }

  function flipFrom(el, ri) {
    const fr = S.rolls[ri].frames[+el.dataset.frame || 0];
    const from = el.getBoundingClientRect();
    const targetFig = $$('.vframe', track)[+el.dataset.frame || 0] || $('.vframe', track);
    const target = $('.vframe__img', targetFig);
    const ghost = document.createElement('div');
    ghost.className = 'flip';
    ghost.style.backgroundImage = `url("${fr.sm}")`;
    ghost.style.backgroundPosition = fr.pos || '50% 50%';
    Object.assign(ghost.style, { left: `${from.left}px`, top: `${from.top}px`, width: `${from.width}px`, height: `${from.height}px` });
    document.body.appendChild(ghost);
    // put the target frame in view first (desktop track / mobile scroller)
    if (narrow()) scroller.scrollTop = Math.max(0, targetFig.offsetTop - innerHeight * 0.18);
    else {
      // keep the title panel in view when the frame already fits; otherwise centre the frame
      const fits = targetFig.offsetLeft + targetFig.offsetWidth <= innerWidth - 40;
      V.tx = V.x = fits ? 0 : clamp(targetFig.offsetLeft - innerWidth * 0.5 + targetFig.offsetWidth / 2, 0, V.max);
      track.style.transform = `translate3d(${-V.x}px,0,0)`;
    }
    const to = target.getBoundingClientRect();
    target.style.visibility = 'hidden';
    const tl = gsap.timeline({
      onComplete: () => {
        target.style.visibility = '';
        targetFig.classList.add('is-in');
        gsap.to(ghost, { opacity: 0, duration: 0.35, onComplete: () => ghost.remove() });
      },
    });
    tl.fromTo(viewer, { opacity: 0 }, { opacity: 1, duration: 0.5, ease: 'power1.out' }, 0.15)
      .to(ghost, { left: to.left, top: to.top, width: to.width, height: to.height, duration: 1, ease: 'expo.inOut' }, 0)
      .from($$('.viewer__intro > *', track), { y: 30, opacity: 0, duration: 0.9, ease: 'power3.out', stagger: 0.07 }, 0.55);
  }

  function openRoll(ri, opts) {
    opts = opts || {};
    if (ri < 0 || ri >= S.rolls.length) return;
    if (V.open && V.roll === ri) return;
    const first = !V.open;
    if (opts.opener) V.opener = opts.opener;
    renderViewer(ri);
    viewer.hidden = false;
    V.open = true;
    lockPage(true);
    if (!V.raf) V.raf = requestAnimationFrame(viewerLoop);
    measureViewer();
    if (anim && first && opts.from) flipFrom(opts.from, ri);
    else if (anim && first) {
      gsap.fromTo(viewer, { clipPath: 'inset(100% 0% 0% 0%)' }, { clipPath: 'inset(0% 0% 0% 0%)', duration: 0.9, ease: 'expo.inOut', clearProps: 'clipPath' });
      gsap.from($$('.viewer__intro > *', track), { y: 30, opacity: 0, duration: 0.9, ease: 'power3.out', stagger: 0.07, delay: 0.45 });
    }
    $('.viewer__close').focus({ preventScroll: true });
    document.title = `${S.rolls[ri].title} — ${S.name.first} ${S.name.last}`;
  }

  function closeRoll() {
    if (!V.open) return;
    V.open = false;
    const done = () => {
      viewer.hidden = true;
      track.innerHTML = '';
      lockPage(false);
      document.title = baseTitle;
      if (V.opener && document.contains(V.opener)) V.opener.focus({ preventScroll: true });
      if (ST) ST.refresh();
    };
    if (anim) gsap.to(viewer, { clipPath: 'inset(0% 0% 100% 0%)', duration: 0.8, ease: 'expo.inOut', onComplete: () => { gsap.set(viewer, { clearProps: 'clipPath,opacity' }); done(); } });
    else done();
  }

  function goNext(ni) {
    if (V.busy) return;
    V.busy = true;
    history.replaceState({ roll: ni, pushed: V.pushed }, '', `#/roll/${S.rolls[ni].slug}`);
    const swap = () => {
      renderViewer(ni);
      document.title = `${S.rolls[ni].title} — ${S.name.first} ${S.name.last}`;
      V.busy = false;
    };
    if (!anim) return swap();
    gsap.to(track, {
      opacity: 0,
      x: -80,
      duration: 0.5,
      ease: 'power2.in',
      onComplete: () => {
        swap();
        gsap.set(track, { x: 0 });
        gsap.fromTo(track, { opacity: 0 }, { opacity: 1, duration: 0.6, ease: 'power2.out', clearProps: 'opacity' });
        gsap.from($$('.viewer__intro > *', track), { y: 30, opacity: 0, duration: 0.9, ease: 'power3.out', stagger: 0.07, delay: 0.1 });
      },
    });
  }

  function setupHold() {
    const btn = $('.hold', track);
    if (!btn) return;
    const ni = +btn.dataset.next;
    const scope = btn.closest('.viewer__next') || btn;
    let p = 0, raf = 0, holding = false, last = 0;
    const paint = () => scope.style.setProperty('--hold', p.toFixed(3));
    const tick = (now) => {
      const dt = Math.min(64, now - last);
      last = now;
      p = clamp(p + (holding ? dt / 1100 : -dt / 380), 0, 1);
      paint();
      if (p >= 1 && holding) {
        holding = false;
        goNext(ni);
        return;
      }
      raf = holding || p > 0 ? requestAnimationFrame(tick) : 0;
    };
    const start = (e) => {
      if (e.button > 0) return;
      holding = true;
      last = performance.now();
      if (!raf) raf = requestAnimationFrame(tick);
    };
    const end = () => {
      holding = false;
    };
    btn.addEventListener('pointerdown', start);
    ['pointerup', 'pointerleave', 'pointercancel'].forEach((t) => btn.addEventListener(t, end));
    btn.addEventListener('contextmenu', (e) => e.preventDefault());
    btn.addEventListener('click', (e) => {
      // Keyboard activation (detail 0) and touch taps go straight through; mouse users hold.
      if (e.detail === 0 || !fine) goNext(ni);
    });
  }

  function openFromUI(ri, opener, fromEl) {
    if (V.open) return;
    V.pushed = true;
    history.pushState({ roll: ri, pushed: true }, '', `#/roll/${S.rolls[ri].slug}`);
    openRoll(ri, { opener, from: fromEl });
  }

  function requestClose() {
    if (!V.open) return;
    if (history.state && history.state.pushed) history.back();
    else {
      history.replaceState(null, '', location.pathname + location.search);
      closeRoll();
    }
  }

  function routeFromHash() {
    const m = location.hash.match(/^#\/roll\/([\w-]+)/);
    if (m) {
      const ri = rollIndex(m[1]);
      if (ri >= 0) {
        if (V.open && V.roll !== ri) renderViewer(ri);
        else openRoll(ri);
        return;
      }
    }
    if (V.open) closeRoll();
  }

  function setupViewer() {
    $('.viewer__close').addEventListener('click', requestClose);
    window.addEventListener('popstate', routeFromHash);
    window.addEventListener('resize', () => V.open && measureViewer());

    scroller.addEventListener(
      'wheel',
      (e) => {
        if (narrow()) return;
        e.preventDefault();
        const d = Math.abs(e.deltaX) > Math.abs(e.deltaY) ? e.deltaX : e.deltaY;
        V.tx = clamp(V.tx + d * (e.deltaMode === 1 ? 36 : 1.1), 0, V.max);
      },
      { passive: false },
    );

    let drag = null;
    scroller.addEventListener('pointerdown', (e) => {
      if (narrow() || e.pointerType !== 'mouse' || e.button !== 0 || e.target.closest('button, a')) return;
      drag = { x: e.clientX, tx: V.tx, moved: 0 };
      scroller.classList.add('is-dragging');
    });
    window.addEventListener('pointermove', (e) => {
      if (!drag) return;
      const dx = e.clientX - drag.x;
      drag.moved = Math.max(drag.moved, Math.abs(dx));
      V.tx = clamp(drag.tx - dx * 1.5, 0, V.max);
    });
    window.addEventListener('pointerup', () => {
      drag = null;
      scroller.classList.remove('is-dragging');
    });

    document.addEventListener('keydown', (e) => {
      if (!V.open) return;
      if (e.key === 'Escape') return requestClose();
      if (narrow()) return;
      const step = innerWidth * 0.6;
      if (['ArrowRight', 'ArrowDown', 'PageDown'].includes(e.key)) V.tx = clamp(V.tx + step, 0, V.max);
      else if (['ArrowLeft', 'ArrowUp', 'PageUp'].includes(e.key)) V.tx = clamp(V.tx - step, 0, V.max);
      else if (e.key === 'Home') V.tx = 0;
      else if (e.key === 'End') V.tx = V.max;
      else return;
      e.preventDefault();
    });

    // Keep keyboard focus inside the dialog.
    viewer.addEventListener('keydown', (e) => {
      if (e.key !== 'Tab') return;
      const items = $$('button, a[href]', viewer).filter((el) => el.offsetParent !== null);
      if (!items.length) return;
      const first = items[0];
      const lastEl = items[items.length - 1];
      if (e.shiftKey && document.activeElement === first) {
        e.preventDefault();
        lastEl.focus();
      } else if (!e.shiftKey && document.activeElement === lastEl) {
        e.preventDefault();
        first.focus();
      }
    });
    viewer.addEventListener('focusin', (e) => {
      // bring focused frames into view on the horizontal track
      if (narrow()) return;
      const fig = e.target.closest('.vframe, .viewer__next');
      if (fig) V.tx = clamp(fig.offsetLeft - innerWidth * 0.2, 0, V.max);
    });
  }

  /* ── 4. Studio ─────────────────────────────────────────────────────── */
  function renderStudio() {
    const st = S.studio;
    const img = $('.js-portrait');
    if (!st.portrait || !st.portrait.src) {
      $('.studio__print').hidden = true;
      $('.studio__body').style.gridColumn = '1 / -1';
    } else {
    img.src = st.portrait.src;
    img.alt = st.portrait.alt;
    img.width = st.portrait.w;
    img.height = st.portrait.h;
    img.style.objectPosition = st.portrait.pos || '50% 30%';
    }
    $('.js-portrait-caption').textContent = st.portraitCaption || '';
    $('.js-manifesto').innerHTML = st.manifesto
      .split(/\s+/)
      .map((w) => `<span class="w">${esc(w)}</span>`)
      .join(' ');
    $('.js-facts').innerHTML = st.facts.map(([k, v]) => `<div><dt class="mono">${esc(k)}</dt><dd>${esc(v)}</dd></div>`).join('');
    $('.js-services').innerHTML = st.services
      .map(([name, detail], i) => `<li class="service"><span class="service__n mono">${pad(i + 1)}</span><span class="service__name">${esc(name)}</span><span class="service__detail">${esc(detail)}</span></li>`)
      .join('');
  }

  function setupStudio() {
    const words = $$('.manifesto .w');
    if (!anim) {
      words.forEach((w) => w.classList.add('is-lit'));
      return;
    }
    ST.create({
      trigger: '.manifesto',
      start: 'top 82%',
      end: 'bottom 42%',
      onUpdate: (self) => {
        const lit = Math.round(self.progress * words.length);
        words.forEach((w, i) => w.classList.toggle('is-lit', i < lit));
      },
    });
    gsap.from('.studio__paper', { rotate: -7, y: 90, opacity: 0, duration: 1.4, ease: 'expo.out', scrollTrigger: { trigger: '.studio', start: 'top 70%', once: true } });
    gsap.from('.service', { y: 24, opacity: 0, duration: 0.8, ease: 'power3.out', stagger: 0.07, scrollTrigger: { trigger: '.services', start: 'top 85%', once: true } });
    gsap.from('.facts > div', { y: 20, opacity: 0, duration: 0.8, ease: 'power3.out', stagger: 0.06, scrollTrigger: { trigger: '.facts', start: 'top 88%', once: true } });
  }

  /* ── 5. Commission brief ───────────────────────────────────────────── */
  const SLOTS = [
    ['kind', 'Type of shoot'],
    ['forWhom', 'Who it is for'],
    ['where', 'Where'],
    ['when', 'When'],
    ['length', 'How long'],
    ['use', 'What the pictures are for'],
  ];

  function renderBrief() {
    const DEFAULT_BRIEF = { kind: ['portrait', 'editorial', 'campaign', 'wedding'], forWhom: ['myself', 'a brand', 'a magazine'], where: [S.city || 'my city', 'somewhere new'], when: ['this month', 'next month', 'later this year'], length: ['a couple of hours', 'half a day', 'a full day'], use: ['personal use', 'print', 'a campaign'] };
    const B = Object.fromEntries(Object.keys(DEFAULT_BRIEF).map((k) => [k, S.brief && S.brief[k] && S.brief[k].length ? S.brief[k] : DEFAULT_BRIEF[k]]));
    const slot = (name, label) =>
      `<span class="slot-wrap"><select class="slot" name="${name}" aria-label="${esc(label)}">${B[name].map((o) => `<option>${esc(o)}</option>`).join('')}</select></span>`;
    const sel = Object.fromEntries(SLOTS.map(([n, l]) => [n, slot(n, l)]));
    $('.js-sentence').innerHTML = `Hi ${esc(S.name.first)}, I’m planning a ${sel.kind} shoot for ${sel.forWhom} in ${sel.where}, ${sel.when}. We’d need about ${sel.length}, and the pictures are for ${sel.use}.<span class="slot slot--ghost" aria-hidden="true"></span>`;
    $('.js-job').textContent = String(1000 + Math.floor(Math.random() * 8999));
  }

  function setupBrief() {
    const form = $('.brief');
    const ghost = $('.slot--ghost');
    const env = $('.js-envelope');
    const val = (n) => form.elements.namedItem(n).value.trim();
    const size = (s) => {
      ghost.textContent = s.value;
      s.style.width = `${Math.ceil(ghost.getBoundingClientRect().width) + 2}px`;
    };
    const rows = () => [
      ['Client', val('name') || '—'],
      ['Job', val('kind')],
      ['For', val('forWhom')],
      ['Where', val('where')],
      ['When', val('when')],
      ['Time', val('length')],
      ['Use', val('use')],
    ];
    let prev = [];
    const paint = () => {
      const r = rows();
      env.innerHTML = r.map(([k, v], i) => `<dt>${esc(k)}</dt><dd class="${prev[i] && prev[i] !== v ? 'is-fresh' : ''}">${esc(v)}</dd>`).join('');
      prev = r.map(([, v]) => v);
    };
    $$('.slot:not(.slot--ghost)', form).forEach((s) => {
      size(s);
      s.addEventListener('change', () => {
        size(s);
        paint();
      });
    });
    if (document.fonts) document.fonts.ready.then(() => $$('.slot:not(.slot--ghost)', form).forEach(size));
    window.addEventListener('resize', () => $$('.slot:not(.slot--ghost)', form).forEach(size));
    form.elements.namedItem('name').addEventListener('input', paint);
    paint();

    const msg = $('.js-form-msg');
    form.addEventListener('submit', (e) => {
      e.preventDefault();
      const name = val('name');
      const email = val('email');
      const okName = !!name;
      const okMail = /^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email);
      form.elements.namedItem('name').closest('.field').classList.toggle('is-invalid', !okName);
      form.elements.namedItem('email').closest('.field').classList.toggle('is-invalid', !okMail);
      if (!okName || !okMail) {
        msg.textContent = !okName ? 'Add your name so I know who’s writing.' : 'That email doesn’t look right yet.';
        (!okName ? form.elements.namedItem('name') : form.elements.namedItem('email')).focus();
        return;
      }
      const sentence = $('.js-sentence').cloneNode(true);
      $$('.slot-wrap', sentence).forEach((w, i) => (w.textContent = val(SLOTS[i][0])));
      $$('.slot--ghost', sentence).forEach((g) => g.remove());
      const note = val('note');
      const subject = `Shoot enquiry: ${val('kind')}, ${val('where')}, ${val('when')}`;
      const body = `${sentence.textContent.trim()}\n\n${note ? note + '\n\n' : ''}${name}\n${email}`;
      const viaEmail = () => {
        $('.envelope').classList.add('is-sent');
        msg.textContent = `Your email app should open now. If it doesn’t, write to ${S.email}.`;
        window.location.href = `mailto:${S.email}?subject=${encodeURIComponent(subject)}&body=${encodeURIComponent(body)}`;
      };
      if (!cfg.briefEndpoint) return viaEmail();
      const btn = form.querySelector('button[type="submit"]');
      btn.disabled = true;
      msg.textContent = 'Sending your brief…';
      const fields = { name, email, _replyto: email, _subject: subject, brief: sentence.textContent.trim(), note };
      SLOTS.forEach(([k]) => (fields[k] = val(k)));
      fetch(cfg.briefEndpoint, { method: 'POST', headers: { 'Content-Type': 'application/json', Accept: 'application/json' }, body: JSON.stringify(fields) })
        .then((r) => {
          if (!r.ok) throw new Error(String(r.status));
          $('.envelope').classList.add('is-sent');
          msg.textContent = 'Brief received. You’ll hear back soon.';
          form.reset();
        })
        .catch(() => viaEmail())
        .finally(() => (btn.disabled = false));
    });
  }

  /* ── 6. Navigation, menu, anchors ──────────────────────────────────── */
  const nav = $('.nav');
  const menu = $('#menu');
  const menuBtn = $('.nav__menu');
  let baseTitle = document.title;

  function setupNav() {
    const sections = $$('[data-nav]');
    let lastY = scrollY;
    let ticking = false;
    const update = () => {
      ticking = false;
      const y = scrollY;
      const probe = 34;
      const sec = sections.find((s) => {
        const r = s.getBoundingClientRect();
        return r.top <= probe && r.bottom > probe;
      });
      nav.dataset.theme = sec ? sec.dataset.nav : 'dark';
      const hide = y > innerHeight * 0.9 && y > lastY + 4 && !menuOpen;
      if (hide) nav.classList.add('is-hidden');
      else if (y < lastY - 4 || y < innerHeight * 0.9) nav.classList.remove('is-hidden');
      lastY = y;
    };
    const onScroll = () => {
      if (!ticking) {
        ticking = true;
        requestAnimationFrame(update);
      }
    };
    window.addEventListener('scroll', onScroll, { passive: true });
    update();
  }

  let menuOpen = false;
  function setMenu(open) {
    if (open === menuOpen) return;
    menuOpen = open;
    menuBtn.setAttribute('aria-expanded', String(open));
    if (open) {
      menu.hidden = false;
      nav.dataset.theme = 'dark';
      nav.classList.remove('is-hidden');
      lockPage(true);
      if (anim) {
        gsap.fromTo(menu, { clipPath: 'inset(0% 0% 100% 0%)' }, { clipPath: 'inset(0% 0% 0% 0%)', duration: 0.7, ease: 'expo.inOut' });
        gsap.from($$('.menu__links a', menu), { y: 50, opacity: 0, duration: 0.8, ease: 'expo.out', stagger: 0.06, delay: 0.3 });
      }
    } else {
      lockPage(false);
      const done = () => {
        menu.hidden = true;
        window.dispatchEvent(new Event('scroll'));
      };
      if (anim) gsap.to(menu, { clipPath: 'inset(0% 0% 100% 0%)', duration: 0.6, ease: 'expo.inOut', onComplete: done });
      else done();
    }
  }

  function setupMenu() {
    menuBtn.addEventListener('click', () => setMenu(!menuOpen));
    document.addEventListener('keydown', (e) => e.key === 'Escape' && menuOpen && setMenu(false));
    window.addEventListener('resize', () => !narrow() && menuOpen && setMenu(false));
  }

  function setupAnchors() {
    document.addEventListener('click', (e) => {
      const a = e.target.closest('a[href^="#"]');
      if (!a) return;
      const href = a.getAttribute('href');
      const roll = href.match(/^#\/roll\/([\w-]+)/);
      if (roll) {
        e.preventDefault();
        const ri = rollIndex(roll[1]);
        const row = $(`.roll[data-roll="${ri}"]`);
        const sel = selectIndex(S.rolls[ri]);
        const from = row ? $(`.frame[data-frame="${sel}"]`, row) : null;
        openFromUI(ri, a, from);
        return;
      }
      const target = href === '#top' ? document.body : $(href);
      if (!target) return;
      e.preventDefault();
      const go = () => {
        if (lenis) lenis.scrollTo(href === '#top' ? 0 : target, { duration: 1.6 });
        else if (href === '#top') window.scrollTo({ top: 0, behavior: reduced ? 'auto' : 'smooth' });
        else target.scrollIntoView({ behavior: reduced ? 'auto' : 'smooth' });
        if (a.classList.contains('skip')) {
          target.setAttribute('tabindex', '-1');
          target.focus({ preventScroll: true });
        }
      };
      if (menuOpen) {
        setMenu(false);
        setTimeout(go, anim ? 380 : 0);
      } else go();
    });
  }

  /* ── 7. Cursor ─────────────────────────────────────────────────────── */
  const cursor = $('.cursor');
  const cursorLabel = $('.cursor__label');
  let cursorHidden = () => {};

  function setupCursor() {
    if (!fine || !cfg.cursor) return;
    doc.classList.add('has-cursor');
    let x = -100, y = -100, cx = -100, cy = -100, raf = 0;
    const loop = () => {
      cx += (x - cx) * (reduced ? 1 : 0.22);
      cy += (y - cy) * (reduced ? 1 : 0.22);
      cursor.style.transform = `translate3d(${cx.toFixed(1)}px,${cy.toFixed(1)}px,0)`;
      raf = Math.hypot(x - cx, y - cy) > 0.2 ? requestAnimationFrame(loop) : 0;
    };
    window.addEventListener('pointermove', (e) => {
      if (e.pointerType !== 'mouse') return;
      x = e.clientX;
      y = e.clientY;
      if (!raf) raf = requestAnimationFrame(loop);
    });
    document.addEventListener('pointerover', (e) => {
      const t = e.target;
      const labelled = t.closest('[data-cursor]');
      const field = t.closest('input, textarea, select');
      const link = t.closest('a, button, label');
      cursor.classList.toggle('is-active', !!labelled);
      cursor.classList.toggle('is-link', !labelled && !!link);
      cursor.classList.toggle('is-field', !!field);
      cursorLabel.textContent = labelled ? labelled.dataset.cursor : '';
    });
    document.addEventListener('pointerleave', () => cursor.classList.add('is-hidden'));
    document.addEventListener('pointerenter', () => cursor.classList.remove('is-hidden'));
    cursorHidden = (h) => cursor.classList.toggle('is-hidden', h);
  }

  /* ── 8. Reveals ────────────────────────────────────────────────────── */
  function setupReveals() {
    $$('[data-lines]').forEach((el) => {
      el.innerHTML = el.innerHTML
        .split(/<br\s*\/?>/i)
        .map((h) => `<span class="line"><span>${h.trim()}</span></span>`)
        .join('');
    });
    if (!anim) return;
    $$('[data-lines]').forEach((el) => {
      gsap.from($$('.line > span', el), { yPercent: 108, duration: 1.15, ease: 'expo.out', stagger: 0.09, scrollTrigger: { trigger: el, start: 'top 88%', once: true } });
    });
    $$('[data-reveal]').forEach((el) => {
      gsap.from(el, { y: 26, opacity: 0, duration: 0.95, ease: 'power3.out', scrollTrigger: { trigger: el, start: 'top 90%', once: true } });
    });
    gsap.from('.contact__mail', { y: 60, opacity: 0, duration: 1.2, ease: 'expo.out', scrollTrigger: { trigger: '.contact', start: 'top 75%', once: true } });
    gsap.from('.contact__word', { yPercent: 40, duration: 1.6, ease: 'expo.out', scrollTrigger: { trigger: '.contact__word', start: 'top 98%', once: true } });
  }

  /* ── 9. Clock ──────────────────────────────────────────────────────── */
  function setupClock() {
    let fmt;
    try {
      fmt = new Intl.DateTimeFormat('en-GB', { hour: '2-digit', minute: '2-digit', hour12: false, timeZone: S.timezone });
    } catch (e) {
      fmt = new Intl.DateTimeFormat('en-GB', { hour: '2-digit', minute: '2-digit', hour12: false });
    }
    const tick = () => $$('.js-clock').forEach((el) => (el.textContent = `${S.city} ${fmt.format(new Date())} ${S.tzLabel}`));
    tick();
    setInterval(tick, 20000);
  }

  /* ── 10. Hero tray + HUD ───────────────────────────────────────────── */
  const hero = $('.hero');
  let tray = null;

  function heroPrints() {
    const find = (ref) => {
      if (typeof ref === 'string') {
        for (let ri = 0; ri < S.rolls.length; ri++) {
          const i = S.rolls[ri].frames.findIndex((f) => f.id === ref);
          if (i >= 0) return [ri, i];
        }
        return null;
      }
      const ri = Array.isArray(ref) ? rollIndex(ref[0]) : -1;
      return ri >= 0 && S.rolls[ri].frames[ref[1]] ? [ri, ref[1]] : null;
    };
    const list = (S.heroPrints || []).map(find).filter(Boolean);
    if (!list.length) S.rolls.slice(0, 4).forEach((r, ri) => r.frames.length && list.push([ri, selectIndex(r)]));
    return list.map(([ri, i]) => Object.assign({}, S.rolls[ri].frames[i], { label: `Roll ${pad(ri + 1)} · Fr ${pad(i + 1)}` }));
  }

  function setupHud(prints) {
    const steps = $$('.hud__steps li');
    const frameEl = $('.hud__frame');
    const exifEl = $('.hud__exif');
    const alt = $('#print-alt');
    const timer = $('.hud__timer');
    const showPrint = (i) => {
      const p = prints[i];
      frameEl.textContent = p.label;
      exifEl.textContent = p.exif || '';
      alt.textContent = `Print in the tray: ${p.alt}`;
    };
    const showStep = (s) => steps.forEach((li) => li.classList.toggle('is-on', li.dataset.step === s));
    showPrint(0);
    if (!tray) {
      showStep('wash');
      timer.textContent = '—';
      return;
    }
    tray.on('print', showPrint);
    tray.on('step', showStep);
    tray.on('lost', () => doc.classList.add('no-webgl'));
    let visible = true;
    const loop = () => {
      const s = Math.floor(tray.clock());
      timer.textContent = `${pad(Math.floor(s / 60))}:${pad(s % 60)}`;
      if (visible) requestAnimationFrame(loop);
    };
    new IntersectionObserver(([en]) => {
      const was = visible;
      visible = en.isIntersecting;
      tray.setPaused(!visible || document.hidden);
      if (visible && !was) requestAnimationFrame(loop);
    }).observe(hero);
    document.addEventListener('visibilitychange', () => tray.setPaused(document.hidden || !visible));
    requestAnimationFrame(loop);
  }

  function fallbackHero(prints) {
    doc.classList.add('no-webgl');
    const img = $('.print-fallback img');
    let i = 0;
    const set = () => {
      const p = prints[i];
      img.src = p.src;
      img.width = p.w;
      img.height = p.h;
      img.style.animation = 'none';
      void img.offsetWidth;
      img.style.animation = '';
      $('.hud__frame').textContent = p.label;
      $('.hud__exif').textContent = p.exif || '';
      $('#print-alt').textContent = `Print in the tray: ${p.alt}`;
    };
    set();
    hero.addEventListener('click', (e) => {
      if (e.target.closest('a, button')) return;
      i = (i + 1) % prints.length;
      set();
    });
  }

  /* ── 11. Preloader + intro ─────────────────────────────────────────── */
  function runLoader(ready) {
    const el = $('.loader');
    const num = $('.loader__num');
    const bar = $('.loader__bar');
    if (!el) return Promise.resolve();
    if (!cfg.preloader) {
      el.remove();
      return Promise.race([ready, wait(4000)]);
    }
    return new Promise((resolve) => {
      const t0 = performance.now();
      let done = false;
      let v = 0;
      Promise.race([ready, wait(6000)]).then(() => (done = true));
      const tick = (now) => {
        const t = now - t0;
        const target = done && t > 1100 ? totalFrames : Math.min(totalFrames * 0.8, totalFrames * 0.8 * (1 - Math.exp(-t / 850)));
        v += (target - v) * (done ? 0.2 : 0.09);
        if (done && t > 1100 && totalFrames - v < 0.6) v = totalFrames;
        num.textContent = pad(Math.floor(v));
        bar.style.setProperty('--p', (v / totalFrames).toFixed(3));
        if (v >= totalFrames) {
          if (anim) gsap.to(el, { clipPath: 'inset(0% 0% 100% 0%)', duration: 1.05, ease: 'expo.inOut', onComplete: () => el.remove() });
          else el.remove();
          resolve();
          return;
        }
        requestAnimationFrame(tick);
      };
      requestAnimationFrame(tick);
    });
  }

  function intro() {
    if (!anim) return;
    gsap.from('.hero__name .mask > *', { yPercent: 112, duration: 1.4, ease: 'expo.out', stagger: 0.14, delay: 0.35 });
    gsap.from(['.hero__line', '.hud', '.hero__coords'], { y: 18, opacity: 0, duration: 1, ease: 'power3.out', stagger: 0.08, delay: 0.75 });
    gsap.from('.nav', { y: -24, opacity: 0, duration: 1, ease: 'power3.out', delay: 0.55, clearProps: 'transform,opacity' });
  }

  /* ── 12. Smooth scroll ─────────────────────────────────────────────── */
  function setupLenis() {
    if (!window.Lenis || reduced || !fine || !cfg.smoothScroll) return;
    lenis = new window.Lenis({ duration: 1.15, easing: (t) => Math.min(1, 1.001 - Math.pow(2, -10 * t)), smoothWheel: true });
    window.__lenis = lenis;
    if (gsap && ST) {
      lenis.on('scroll', ST.update);
      gsap.ticker.add((t) => lenis.raf(t * 1000));
      gsap.ticker.lagSmoothing(0);
    } else {
      const raf = (t) => {
        lenis.raf(t);
        requestAnimationFrame(raf);
      };
      requestAnimationFrame(raf);
    }
  }

  /* ── Boot ──────────────────────────────────────────────────────────── */
  // Published content from the API; a draft preview from the admin; or the bundled js/content.js.
  async function loadContent() {
    const params = new URLSearchParams(location.search);
    if (params.has('preview')) {
      try {
        const draft = JSON.parse(localStorage.getItem('darkroom:preview') || 'null');
        if (draft && draft.rolls) return draft;
      } catch (e) {}
    }
    if (location.protocol !== 'file:') {
      try {
        const r = await fetch('/api/content', { headers: { accept: 'application/json' } });
        if (r.ok) {
          const data = await r.json();
          if (data && Array.isArray(data.rolls) && data.rolls.length) return data;
        }
      } catch (e) {}
    }
    return window.SITE;
  }

  function applySettings() {
    // accent colour: grease-pencil marks, live dot, hold ring, focus rings, underlines
    if (/^#[0-9a-f]{6}$/i.test(cfg.accent)) {
      doc.style.setProperty('--safe', cfg.accent);
      const pencil = `<svg xmlns='http://www.w3.org/2000/svg' viewBox='0 0 120 8' preserveAspectRatio='none'><path d='M1 5.2C18 3.4 31 6.4 48 4.6S82 2.8 99 4.4 112 5.6 119 3.6' fill='none' stroke='${cfg.accent}' stroke-width='2.4' stroke-linecap='round'/></svg>`;
      doc.style.setProperty('--pencil', `url("data:image/svg+xml,${encodeURIComponent(pencil)}")`);
    }
    // sections the photographer switched off
    if (!cfg.showStudio) {
      $('#studio').hidden = true;
      $$('a[href="#studio"]').forEach((a) => a.remove());
    }
    if (!cfg.showBooking) {
      $('#commission').hidden = true;
      $$('.menu a[href="#commission"]').forEach((a) => a.remove());
      $$('.nav a.pill[href="#commission"]').forEach((a) => {
        a.href = '#contact';
        a.textContent = 'Get in touch';
      });
    }
    // search & sharing
    const seo = S.seo || {};
    const meta = (sel, attr, value) => {
      const el = $(sel);
      if (el && value) el.setAttribute(attr, value);
    };
    const desc = seo.description || S.heroLine;
    meta('meta[name="description"]', 'content', desc);
    meta('meta[property="og:description"]', 'content', desc);
    meta('meta[property="og:title"]', 'content', seo.title || `${S.name.first} ${S.name.last} — ${S.role}`);
    if (seo.image) meta('meta[property="og:image"]', 'content', new URL(seo.image, location.href).href);
  }

  async function boot() {
    S = await loadContent();
    if (!S || !S.rolls) return;
    S.rolls = S.rolls.filter((r) => r.frames && r.frames.length);
    totalFrames = S.rolls.reduce((n, r) => n + r.frames.length, 0) || 36;
    cfg = Object.assign({}, DEFAULTS, S.settings || {});
    applySettings();
    baseTitle = document.title = (S.seo && S.seo.title) || `${S.name.first} ${S.name.last} — ${S.role}${S.city ? ', ' + S.city : ''}`;
    if (new URLSearchParams(location.search).has('preview')) document.title = 'Preview · ' + baseTitle;
    fillText();
    renderSheet();
    renderStudio();
    renderBrief();
    setupLenis();
    setupNav();
    setupMenu();
    setupAnchors();
    setupCursor();
    setupSheet();
    setupViewer();
    setupStudio();
    setupBrief();
    setupReveals();
    setupClock();
    $('.viewer').setAttribute('data-lenis-prevent', '');
    menu.setAttribute('data-lenis-prevent', '');
    hero.setAttribute('data-cursor', 'Next print');

    const prints = heroPrints();
    tray = window.createTray ? window.createTray($('.tray'), prints, { reducedMotion: reduced, target: hero, hold: cfg.heroHold, autoplay: cfg.heroAutoplay }) : null;
    let trayOk = !!tray;
    const trayReady = tray ? tray.ready.catch(() => (trayOk = false)) : Promise.resolve();
    const fonts = document.fonts ? document.fonts.ready : Promise.resolve();

    await runLoader(Promise.all([fonts, trayReady]));
    if (!trayOk) {
      tray = null;
      fallbackHero(prints);
    }
    setupHud(prints);
    intro();
    if (tray) tray.start();
    if (ST) ST.refresh();
    window.addEventListener('load', () => ST && ST.refresh());
    routeFromHash();
  }

  boot();
})();
