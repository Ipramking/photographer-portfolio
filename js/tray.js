/* The developing tray: a raw-WebGL darkroom for the hero.
   A print develops (shadows first, highlights last) under red safelight, the light lifts,
   and the pointer agitates the developer with refracting ripples. */
(function () {
  'use strict';

  const RIPPLES = 12;

  const VERT = 'attribute vec2 p;void main(){gl_Position=vec4(p,0.0,1.0);}';

  const FRAG = `
precision highp float;
uniform vec2 uRes;
uniform float uTime;
uniform sampler2D uTex;
uniform vec4 uPrint;
uniform float uAngle;
uniform float uBorder;
uniform float uDev;
uniform float uSafe;
uniform float uShow;
uniform float uDpr;
uniform vec4 uRip[${RIPPLES}];

float hash(vec2 p){ p = fract(p * vec2(123.34, 456.21)); p += dot(p, p + 45.32); return fract(p.x * p.y); }
float vnoise(vec2 p){
  vec2 i = floor(p); vec2 f = fract(p);
  float a = hash(i); float b = hash(i + vec2(1.0, 0.0));
  float c = hash(i + vec2(0.0, 1.0)); float d = hash(i + vec2(1.0, 1.0));
  vec2 u = f * f * (3.0 - 2.0 * f);
  return mix(mix(a, b, u.x), mix(c, d, u.x), u.y);
}
vec2 rot(vec2 v, float a){ float c = cos(a); float s = sin(a); return vec2(c * v.x - s * v.y, s * v.x + c * v.y); }
float sdBox(vec2 p, vec2 b){ vec2 d = abs(p) - b; return length(max(d, 0.0)) + min(max(d.x, d.y), 0.0); }

/* height + gradient of a sum of travelling, decaying ring waves */
vec3 ripples(vec2 p){
  vec3 acc = vec3(0.0);
  float speed = 420.0 * uDpr;
  float sig = 26.0 * uDpr;
  float k = 0.16 / uDpr;
  for (int i = 0; i < ${RIPPLES}; i++) {
    vec4 r = uRip[i];
    float age = uTime - r.z;
    if (r.w <= 0.0 || age < 0.0 || age > 3.6) continue;
    vec2 dv = p - r.xy;
    float d = length(dv) + 0.001;
    float x = d - age * speed;
    float env = exp(-(x * x) / (2.0 * sig * sig)) * exp(-age * 1.15) * r.w;
    float att = 1.0 / (1.0 + d * 0.0022 / uDpr);
    float s = sin(x * k);
    float c = cos(x * k);
    acc.x += s * env * att;
    acc.yz += (k * c - (x / (sig * sig)) * s) * env * att * dv / d;
  }
  return acc;
}

void main(){
  vec2 p = gl_FragCoord.xy;
  vec2 grad = ripples(p).yz;
  vec2 q = p - grad * 70.0 * uDpr;

  vec2 uv = p / uRes;
  vec2 cuv = (uv - vec2(0.5, 0.52)) * vec2(uRes.x / uRes.y, 1.0);
  float vign = smoothstep(1.2, 0.1, length(cuv));
  vec3 col = vec3(0.051, 0.047, 0.039) * (0.5 + 0.62 * vign);

  vec2 hs = uPrint.zw * 0.5;
  vec2 lp = rot(q - uPrint.xy, -uAngle);
  float sd = sdBox(lp, hs);

  vec2 sp = rot(p - uPrint.xy + vec2(0.0, 18.0 * uDpr), -uAngle);
  float sh = sdBox(sp, hs);
  col *= 1.0 - (1.0 - smoothstep(-24.0 * uDpr, 74.0 * uDpr, sh)) * 0.66 * uShow;

  vec2 puv = lp / uPrint.zw + 0.5;
  vec2 bf = vec2(uBorder) / uPrint.zw;
  vec2 iuv = clamp((puv - bf) / (1.0 - 2.0 * bf), 0.0, 1.0);
  vec2 inner = step(bf, puv) * step(puv, 1.0 - bf);
  float inImg = inner.x * inner.y;

  vec3 img = texture2D(uTex, iuv).rgb;
  vec3 paper = vec3(0.92, 0.9, 0.86) * (0.975 + 0.025 * vnoise(puv * 420.0));
  float luma = dot(img, vec3(0.299, 0.587, 0.114));
  float n = vnoise(iuv * 7.0 + 3.1);
  float T = 0.12 + 0.78 * luma + (n - 0.5) * 0.14;
  float a = smoothstep(T - 0.22, T + 0.04, uDev);
  vec3 developing = mix(vec3(luma) * vec3(1.03, 0.99, 0.93), img, smoothstep(0.45, 1.0, uDev));
  vec3 pc = mix(paper, developing, a * inImg);
  pc *= 1.0 - 0.05 * smoothstep(-8.0 * uDpr, 0.0, sd);

  float inside = (1.0 - smoothstep(-0.75, 0.75, sd)) * uShow;
  col = mix(col, pc, inside);

  vec3 nrm = normalize(vec3(-grad * 2.4, 1.0));
  vec3 L = normalize(vec3(-0.35, 0.55, 0.75));
  float spec = pow(max(dot(reflect(-L, nrm), vec3(0.0, 0.0, 1.0)), 0.0), 40.0);
  col += spec * clamp(length(grad) * 4.0, 0.0, 1.0) * 0.6;

  col = mix(col, col * vec3(0.98, 0.3, 0.18), uSafe * 0.86) * (1.0 - 0.2 * uSafe);
  col += (hash(p) - 0.5) * 0.03;
  gl_FragColor = vec4(col, 1.0);
}`;

  // Darkroom clock: each step maps real seconds onto "darkroom" seconds for the HUD timer.
  const STEPS = {
    dev: { real: 3.4, from: 0, span: 90 },
    stop: { real: 0.5, from: 90, span: 30 },
    fix: { real: 1.3, from: 120, span: 120 },
    wash: { real: 6.5, from: 240, span: 300 },
  };

  function pot(n, max) {
    let p = 256;
    while (p < n && p < max) p *= 2;
    return p;
  }

  function createTray(canvas, prints, opts) {
    opts = opts || {};
    const reduced = !!opts.reducedMotion;
    const hold = Number(opts.hold) > 0 ? Number(opts.hold) : STEPS.wash.real;
    const autoplay = opts.autoplay !== false;
    const gsap = window.gsap;
    let gl = null;
    try {
      gl = canvas.getContext('webgl', { antialias: false, alpha: false, depth: false, stencil: false, powerPreference: 'high-performance' });
    } catch (e) {
      gl = null;
    }
    if (!gl || !prints.length) return null;

    function shader(type, src) {
      const s = gl.createShader(type);
      gl.shaderSource(s, src);
      gl.compileShader(s);
      if (!gl.getShaderParameter(s, gl.COMPILE_STATUS)) {
        console.warn('tray shader:', gl.getShaderInfoLog(s));
        return null;
      }
      return s;
    }
    const vs = shader(gl.VERTEX_SHADER, VERT);
    const fs = shader(gl.FRAGMENT_SHADER, FRAG);
    if (!vs || !fs) return null;
    const prog = gl.createProgram();
    gl.attachShader(prog, vs);
    gl.attachShader(prog, fs);
    gl.linkProgram(prog);
    if (!gl.getProgramParameter(prog, gl.LINK_STATUS)) {
      console.warn('tray link:', gl.getProgramInfoLog(prog));
      return null;
    }
    gl.useProgram(prog);
    gl.bindBuffer(gl.ARRAY_BUFFER, gl.createBuffer());
    gl.bufferData(gl.ARRAY_BUFFER, new Float32Array([-1, -1, 3, -1, -1, 3]), gl.STATIC_DRAW);
    const aLoc = gl.getAttribLocation(prog, 'p');
    gl.enableVertexAttribArray(aLoc);
    gl.vertexAttribPointer(aLoc, 2, gl.FLOAT, false, 0, 0);
    const U = {};
    ['uRes', 'uTime', 'uTex', 'uPrint', 'uAngle', 'uBorder', 'uDev', 'uSafe', 'uShow', 'uDpr', 'uRip'].forEach((n) => {
      U[n] = gl.getUniformLocation(prog, n);
    });

    const state = { dev: reduced ? 1 : 0, safe: reduced ? 0 : 1, show: 1, lift: 0, index: 0 };
    const listeners = {};
    const emit = (evt, v) => (listeners[evt] || []).forEach((fn) => fn(v));
    const rips = new Float32Array(RIPPLES * 4);
    let ripIndex = 0;
    let cssW = 1, cssH = 1, dpr = 1;
    const rect = { cx: 0, cy: 0, w: 10, h: 10, border: 1, angle: 0 };
    let current = null;
    let raf = 0;
    let t0 = performance.now();
    let time = 0;
    let tl = null;
    let busy = false;
    let started = false;
    let step = reduced ? 'wash' : 'dev';
    let stepAt = performance.now();
    let paused = false;
    let pausedAt = 0;

    // ── textures ──────────────────────────────────────────────────────────
    const tex = [];
    function loadTexture(i) {
      if (tex[i]) return tex[i].ready;
      const entry = { tex: null, ready: null };
      tex[i] = entry;
      entry.ready = new Promise((resolve, reject) => {
        const img = new Image();
        img.decoding = 'async';
        // Remote photos (e.g. Vercel Blob) must be CORS-clean to become WebGL textures.
        if (/^https?:/i.test(prints[i].src) && new URL(prints[i].src).origin !== location.origin) img.crossOrigin = 'anonymous';
        img.onload = () => {
          try {
            const mobile = Math.min(innerWidth, innerHeight) < 700;
            const long = mobile ? 1024 : 2048;
            const landscape = img.naturalWidth >= img.naturalHeight;
            const tw = pot(img.naturalWidth, landscape ? long : 1024);
            const th = pot(img.naturalHeight, landscape ? 1024 : long);
            const c = document.createElement('canvas');
            c.width = tw;
            c.height = th;
            c.getContext('2d').drawImage(img, 0, 0, tw, th);
            const t = gl.createTexture();
            gl.bindTexture(gl.TEXTURE_2D, t);
            gl.pixelStorei(gl.UNPACK_FLIP_Y_WEBGL, true);
            gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGB, gl.RGB, gl.UNSIGNED_BYTE, c);
            gl.generateMipmap(gl.TEXTURE_2D);
            gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MIN_FILTER, gl.LINEAR_MIPMAP_LINEAR);
            gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MAG_FILTER, gl.LINEAR);
            gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_S, gl.CLAMP_TO_EDGE);
            gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_T, gl.CLAMP_TO_EDGE);
            entry.tex = t;
            resolve(entry);
          } catch (err) {
            reject(err); // e.g. SecurityError when opened from file://
          }
        };
        img.onerror = () => reject(new Error('print failed to load: ' + prints[i].src));
        img.src = prints[i].src;
      });
      return entry.ready;
    }

    // ── layout ────────────────────────────────────────────────────────────
    function layout() {
      const p = prints[state.index];
      const aspect = p.w / p.h;
      const mobile = cssW < 700;
      const maxH = cssH * (mobile ? 0.5 : 0.7);
      const maxW = cssW * (mobile ? 0.8 : 0.47);
      const b = Math.round(maxH * (mobile ? 0.05 : 0.045));
      let ih = maxH - 2 * b;
      let iw = ih * aspect;
      if (iw + 2 * b > maxW) {
        iw = maxW - 2 * b;
        ih = iw / aspect;
      }
      rect.w = iw + 2 * b;
      rect.h = ih + 2 * b;
      rect.border = b;
      rect.cx = cssW * 0.5;
      rect.cy = cssH * (mobile ? 0.47 : 0.5);
      rect.angle = ((state.index % 2 ? 1.1 : -1.4) * Math.PI) / 180;
    }

    function resize() {
      const r = canvas.getBoundingClientRect();
      cssW = Math.max(1, r.width);
      cssH = Math.max(1, r.height);
      dpr = Math.min(window.devicePixelRatio || 1, cssW < 700 ? 1.5 : 1.75);
      const W = Math.round(cssW * dpr);
      const H = Math.round(cssH * dpr);
      if (canvas.width !== W || canvas.height !== H) {
        canvas.width = W;
        canvas.height = H;
      }
      gl.viewport(0, 0, W, H);
      layout();
      if (!raf) draw();
    }

    // ── render ────────────────────────────────────────────────────────────
    function draw() {
      if (!current || !current.tex) return;
      const s = 1 + Math.abs(state.lift) * 0.035;
      const lift = state.lift * cssH * 0.06;
      gl.uniform2f(U.uRes, canvas.width, canvas.height);
      gl.uniform1f(U.uTime, time);
      gl.uniform4f(U.uPrint, rect.cx * dpr, (cssH - rect.cy + lift) * dpr, rect.w * s * dpr, rect.h * s * dpr);
      gl.uniform1f(U.uAngle, rect.angle + state.lift * 0.02);
      gl.uniform1f(U.uBorder, rect.border * s * dpr);
      gl.uniform1f(U.uDev, state.dev);
      gl.uniform1f(U.uSafe, state.safe);
      gl.uniform1f(U.uShow, state.show);
      gl.uniform1f(U.uDpr, dpr);
      gl.uniform4fv(U.uRip, rips);
      gl.activeTexture(gl.TEXTURE0);
      gl.bindTexture(gl.TEXTURE_2D, current.tex);
      gl.uniform1i(U.uTex, 0);
      gl.drawArrays(gl.TRIANGLES, 0, 3);
    }

    function frame(now) {
      raf = requestAnimationFrame(frame);
      time = (now - t0) / 1000;
      draw();
    }

    function ripple(x, y, amp) {
      if (reduced) return;
      const o = ripIndex * 4;
      rips[o] = x * dpr;
      rips[o + 1] = (cssH - y) * dpr;
      rips[o + 2] = time;
      rips[o + 3] = amp;
      ripIndex = (ripIndex + 1) % RIPPLES;
    }
    const drop = () => ripple(rect.cx, rect.cy, 2.2);

    // ── the darkroom cycle ────────────────────────────────────────────────
    function setStep(s) {
      step = s;
      stepAt = performance.now();
      emit('step', s);
    }

    function develop() {
      if (tl) tl.kill();
      if (reduced || !gsap) {
        // Reduced motion: show the finished print and never auto-advance.
        state.dev = 1;
        state.safe = 0;
        setStep('wash');
        tl = null;
        return;
      }
      tl = gsap.timeline();
      tl.call(() => setStep('dev'))
        .fromTo(state, { dev: 0 }, { dev: 1, duration: STEPS.dev.real, ease: 'power2.inOut' })
        .call(() => setStep('stop'))
        .to({}, { duration: STEPS.stop.real })
        .call(() => setStep('fix'))
        .to(state, { safe: 0, duration: STEPS.fix.real, ease: 'power2.inOut' })
        .call(() => setStep('wash'))
        .to({}, { duration: hold })
        .call(() => autoplay && next());
    }

    function next() {
      if (busy || !started) return;
      busy = true;
      const ni = (state.index + 1) % prints.length;
      loadTexture(ni)
        .then(() => {
          if (tl) tl.kill();
          const swap = () => {
            state.index = ni;
            current = tex[ni];
            layout();
            emit('print', ni);
            loadTexture((ni + 1) % prints.length).catch(() => {});
          };
          if (reduced || !gsap) {
            swap();
            busy = false;
            develop();
            if (!raf) draw();
            return;
          }
          tl = gsap.timeline({
            onComplete: () => {
              busy = false;
              drop();
              develop();
            },
          });
          tl.call(() => setStep('dev'))
            .to(state, { safe: 1, duration: 0.45, ease: 'power1.out' }, 0)
            .to(state, { lift: 1, show: 0, duration: 0.55, ease: 'power3.in' }, 0.1)
            .call(() => {
              swap();
              state.dev = 0;
              state.lift = -1;
            })
            .to(state, { lift: 0, show: 1, duration: 0.65, ease: 'power3.out' });
        })
        .catch(() => {
          busy = false;
        });
    }

    function clock() {
      const conf = step === 'wash' ? Object.assign({}, STEPS.wash, { real: hold }) : STEPS[step];
      const elapsed = Math.min(1, ((paused ? pausedAt : performance.now()) - stepAt) / 1000 / conf.real);
      return conf.from + (step === 'dev' && !reduced ? state.dev : elapsed) * conf.span;
    }

    // ── input ─────────────────────────────────────────────────────────────
    const target = opts.target || canvas;
    let last = { x: -999, y: -999, t: 0 };
    let downAt = null;
    function local(e) {
      const r = canvas.getBoundingClientRect();
      return { x: e.clientX - r.left, y: e.clientY - r.top };
    }
    target.addEventListener('pointermove', (e) => {
      if (!started) return;
      const { x, y } = local(e);
      const now = performance.now();
      const dist = Math.hypot(x - last.x, y - last.y);
      if (dist > 36 && now - last.t > 55) {
        const amp = Math.min(1.1, Math.max(0.35, dist / 90));
        ripple(x, y, amp);
        last = { x, y, t: now };
      }
    });
    target.addEventListener('pointerdown', (e) => {
      downAt = { ...local(e), t: performance.now() };
    });
    target.addEventListener('pointerup', (e) => {
      if (!downAt || !started) return;
      const { x, y } = local(e);
      const moved = Math.hypot(x - downAt.x, y - downAt.y);
      if (moved < 12 && performance.now() - downAt.t < 600 && !e.target.closest('a, button')) {
        ripple(x, y, 1.6);
        next();
      }
      downAt = null;
    });

    canvas.addEventListener('webglcontextlost', (e) => {
      e.preventDefault();
      stop();
      emit('lost');
    });

    function run() {
      if (!raf && !paused) raf = requestAnimationFrame(frame);
    }
    function stop() {
      if (raf) cancelAnimationFrame(raf);
      raf = 0;
    }
    function setPaused(p) {
      if (p === paused) return;
      paused = p;
      if (p) {
        pausedAt = performance.now();
        stop();
        if (tl) tl.pause();
      } else {
        stepAt += performance.now() - pausedAt;
        if (tl) tl.resume();
        run();
      }
    }

    const ro = new ResizeObserver(() => resize());
    ro.observe(canvas);

    const ready = loadTexture(0).then((entry) => {
      current = entry;
      resize();
      draw();
      return true;
    });

    return {
      ready,
      prints,
      get index() {
        return state.index;
      },
      on(evt, fn) {
        (listeners[evt] = listeners[evt] || []).push(fn);
      },
      start() {
        if (started) return;
        started = true;
        t0 = performance.now();
        time = 0;
        emit('print', 0);
        run();
        if (!reduced) drop();
        develop();
        prints.forEach((_, i) => i && loadTexture(i).catch(() => {}));
      },
      next,
      clock,
      setPaused,
      resize,
    };
  }

  window.createTray = createTray;
})();
