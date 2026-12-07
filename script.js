/* thing */

'use strict';

const $ = (sel, root = document) => root.querySelector(sel);
const $$ = (sel, root = document) => [...root.querySelectorAll(sel)];

/* themes + user settings state, saved in localStorage like the tabs page */
const applyTheme = (theme) => {
  document.documentElement.setAttribute('data-theme', theme === 'dark' ? 'dark' : 'light');
};

const state = {
  theme: localStorage.getItem('oxy_theme') || 'light',
  bgBaseOpacity: parseFloat(localStorage.getItem('oxy_bg_base')) || 0.06,
  bgHoverOpacity: parseFloat(localStorage.getItem('oxy_bg_hover')) || 0.35,
  bgSpacing: parseInt(localStorage.getItem('oxy_bg_spacing'), 10) || 30
};

applyTheme(state.theme);

/* canvases cant read hex css vars, so the theme hands them an rgb() triple */
const canvasInk = () =>
  getComputedStyle(document.documentElement).getPropertyValue('--canvas-ink')
    .trim().replace(/['"]/g, '') || '34, 33, 29';

/* bridges: other sections replace these with real implementations */
let updateBgConfig = () => { };
let toggleSettings = () => { };

/* scroll to top when already home, otherwise the hash router handles it */
(function initBrandScroll() {
  const brand = $('#brand-link');
  if (!brand) return;
  brand.addEventListener('click', () => {
    if ((location.hash || '#about') === '#about') {
      window.scrollTo({ top: 0, behavior: 'smooth' });
    }
  });
})();

/* entrance diagonal loading screen (same as oxygenated cuz its way cleaner, wave only sweeps one way then fades) */
(function initLoader() {
  const overlay = $('#loader-overlay');
  const canvas = $('#loader-wave-canvas');
  if (!overlay || !canvas) return;

  const ctx = canvas.getContext('2d');
  const SPACING = 20;

  let width = 0, height = 0, cols = 0, rows = 0, maxDiag = 0;
  let waveFront = 0;
  let isLoaded = false;
  let fading = false;

  // measures on every window and resize so the grid always fills the screen
  function size() {
    width = canvas.width = window.innerWidth;
    height = canvas.height = window.innerHeight;
    cols = Math.ceil(width / SPACING) + 1;
    rows = Math.ceil(height / SPACING) + 1;
    maxDiag = cols + rows;
  }
  size();

  // page counts as loaded once assets are in (or shortly after)
  window.addEventListener('load', () => { isLoaded = true; });
  setTimeout(() => { isLoaded = true; }, 600);

  // canvas cant use css vars so it asks the html tag which theme is active each frame
  function render() {
    // stop drawing once the loader is fully hidden
    if (overlay.classList.contains('hidden')) return;

    ctx.clearRect(0, 0, width, height);

    // wave only moves one way, then fades grid + welcome dot together
    if (!fading) {
      waveFront += 1.6;
      if (waveFront >= maxDiag) {
        waveFront = maxDiag;
        if (isLoaded) {
          fading = true;
          overlay.classList.add('fading');
          setTimeout(() => {
            overlay.classList.add('hidden');
            document.body.classList.remove('loading'); // reveal the page
          }, 700); // matches the css fade duration
        }
      }
    }

    // trailing hairlines instead of dots, same diagonal sweep
    const rgb = canvasInk();
    ctx.lineWidth = 1;
    for (let r = 0; r < rows; r++) {
      for (let c = 0; c < cols; c++) {
        const distToFront = waveFront - (c + r);
        if (distToFront >= 0) {
          const len = Math.min(16, Math.max(2, distToFront * 2));
          const opacity = Math.min(0.8, Math.max(0.08, 1 - distToFront * 0.05));
          const x = c * SPACING;
          const y = r * SPACING;
          ctx.beginPath();
          ctx.moveTo(x - len / 2, y + len / 2);
          ctx.lineTo(x + len / 2, y - len / 2);
          ctx.strokeStyle = `rgba(${rgb}, ${opacity.toFixed(2)})`;
          ctx.stroke();
        }
      }
    }

    requestAnimationFrame(render);
  }

  window.addEventListener('resize', size);
  render();
})();

/* fullscreen dot matrix, reads settings for spacing + contrast and switches colors with the theme */
(function initDotMatrixBg() {
  const canvas = $('#dot-matrix-canvas');
  if (!canvas) return;
  const ctx = canvas.getContext('2d');

  const BASE_RADIUS = 1.0;
  const MAX_RADIUS = 2.6;
  const INFLUENCE_DIST = 140;

  let width = 0, height = 0, cols = 0, rows = 0;
  let dots = [];
  const mouse = { x: -1000, y: -1000 };

  // build the flat dot list once, redraw is what animates, each dot has a random phase so the pulse feels alive
  function resize() {
    width = canvas.width = window.innerWidth;
    height = canvas.height = window.innerHeight;
    cols = Math.ceil(width / state.bgSpacing) + 1;
    rows = Math.ceil(height / state.bgSpacing) + 1;
    dots = [];

    for (let r = 0; r < rows; r++) {
      for (let c = 0; c < cols; c++) {
        dots.push({
          x: c * state.bgSpacing,
          y: r * state.bgSpacing,
          radius: BASE_RADIUS,
          phase: Math.random() * Math.PI * 2
        });
      }
    }
  }

  window.addEventListener('mousemove', (e) => {
    mouse.x = e.clientX;
    mouse.y = e.clientY;
  });

  function render() {
    ctx.clearRect(0, 0, width, height);

    const rgb = canvasInk();

    for (let i = 0; i < dots.length; i++) {
      const dot = dots[i];
      const dx = mouse.x - dot.x;
      const dy = mouse.y - dot.y;
      const dist = Math.hypot(dx, dy);

      let targetR = BASE_RADIUS;
      let proximityFactor = 0;

      if (dist < INFLUENCE_DIST) {
        // proximityFactor goes 1 (on your cursor) down to 0 (at the edge), squaring it curves the falloff
        proximityFactor = 1 - dist / INFLUENCE_DIST;
        targetR = BASE_RADIUS + (MAX_RADIUS - BASE_RADIUS) * proximityFactor * proximityFactor;
      }
      dot.radius += (targetR - dot.radius) * 0.15;

      // opacity blends between the base setting and the hover setting
      const opacity = state.bgBaseOpacity + (state.bgHoverOpacity - state.bgBaseOpacity) * (proximityFactor * proximityFactor);

      ctx.beginPath();
      ctx.arc(dot.x, dot.y, Math.max(0.6, dot.radius), 0, Math.PI * 2);
      ctx.fillStyle = `rgba(${rgb}, ${opacity.toFixed(3)})`;
      ctx.fill();
    }

    requestAnimationFrame(render);
  }

  // gets called for contrast and spacing changes in the settings menu
  updateBgConfig = () => resize();

  window.addEventListener('resize', resize);
  resize();
  render();
})();

/* 3d draggable wireframes, heart / icosahedron / cube drawn as lines not dots */
(function init3DShapes() {
  const canvas = $('#cad-3d-canvas');
  const coordsEl = $('#cad-coords');
  const modeBtn = $('#cad-mode-btn');
  if (!canvas) return;
  const ctx = canvas.getContext('2d');
  const w = canvas.width;
  const h = canvas.height;

  const modes = ['heart', 'icosahedron', 'cube'];
  let modeIndex = 0;
  let paths = [];
  let pathWeight = 1;
  let rotationLimit = Infinity;
  let spinDir = 1;

  /* every mode returns polylines in 3d, the renderer projects and strokes them */
  function generateGeometry() {
    paths = [];
    pathWeight = 1;
    rotationLimit = Infinity;
    const mode = modes[modeIndex];

    if (mode === 'heart') {
      // one clean contour, the old dot version stacked rings and the lines made that look messy
      const line = [];
      for (let angle = 0; angle <= Math.PI * 2 + 0.001; angle += 0.04) {
        const x = 16 * Math.pow(Math.sin(angle), 3);
        const y = -(13 * Math.cos(angle) - 5 * Math.cos(2 * angle) - 2 * Math.cos(3 * angle) - Math.cos(4 * angle));
        line.push({ x: x * 5, y: y * 5, z: 0 });
      }
      paths.push(line);
      pathWeight = 1.35;
      // flat shape, so cap the turn or it goes edge-on and reads as a sliver
      rotationLimit = 0.75;
    } else if (mode === 'icosahedron') {
      const phi = (1 + Math.sqrt(5)) / 2;
      const raw = [
        [-1, phi, 0], [1, phi, 0], [-1, -phi, 0], [1, -phi, 0],
        [0, -1, phi], [0, 1, phi], [0, -1, -phi], [0, 1, -phi],
        [phi, 0, -1], [phi, 0, 1], [-phi, 0, -1], [-phi, 0, 1]
      ];
      // two corners share an edge when their 3d distance is small
      for (let i = 0; i < raw.length; i++) {
        for (let j = i + 1; j < raw.length; j++) {
          const dist = Math.hypot(raw[i][0] - raw[j][0], raw[i][1] - raw[j][1], raw[i][2] - raw[j][2]);
          if (dist < 2.3) {
            paths.push([
              { x: raw[i][0] * 32, y: raw[i][1] * 32, z: raw[i][2] * 32 },
              { x: raw[j][0] * 32, y: raw[j][1] * 32, z: raw[j][2] * 32 }
            ]);
          }
        }
      }
    } else { // cube, just the twelve edges
      const s = 44;
      const corners = [];
      for (const x of [-1, 1]) for (const y of [-1, 1]) for (const z of [-1, 1]) corners.push([x * s, y * s, z * s]);
      for (let i = 0; i < corners.length; i++) {
        for (let j = i + 1; j < corners.length; j++) {
          const a = corners[i], b = corners[j];
          const changed = (a[0] !== b[0]) + (a[1] !== b[1]) + (a[2] !== b[2]);
          if (changed === 1) {
            paths.push([{ x: a[0], y: a[1], z: a[2] }, { x: b[0], y: b[1], z: b[2] }]);
          }
        }
      }
    }
  }

  generateGeometry();

  let rotX = 0.2;
  let rotY = 0.4;
  let targetRotX = 0.2;
  let targetRotY = 0.4;

  let isDragging = false;
  let lastX = 0, lastY = 0;

  // flat shapes get a capped turn, 3d ones can spin all the way round
  const clampRot = (v) => Math.max(-rotationLimit, Math.min(rotationLimit, v));

  const viewport = canvas.parentElement;

  viewport.addEventListener('mousedown', (e) => {
    isDragging = true;
    lastX = e.clientX;
    lastY = e.clientY;
  });

  window.addEventListener('mousemove', (e) => {
    if (!isDragging) return;
    const dx = e.clientX - lastX;
    const dy = e.clientY - lastY;

    targetRotY = clampRot(targetRotY + dx * 0.01);
    targetRotX = clampRot(targetRotX + dy * 0.01);

    lastX = e.clientX;
    lastY = e.clientY;
  });

  window.addEventListener('mouseup', () => { isDragging = false; });

  // touch: horizontal drags rotate, vertical drags still scroll the page (viewport is touch-action: pan-y)
  viewport.addEventListener('touchstart', (e) => {
    if (e.touches.length !== 1) return;
    isDragging = true;
    lastX = e.touches[0].clientX;
    lastY = e.touches[0].clientY;
  }, { passive: true });

  viewport.addEventListener('touchmove', (e) => {
    if (!isDragging || e.touches.length !== 1) return;
    const dx = e.touches[0].clientX - lastX;
    const dy = e.touches[0].clientY - lastY;
    targetRotY = clampRot(targetRotY + dx * 0.01);
    targetRotX = clampRot(targetRotX + dy * 0.01);
    lastX = e.touches[0].clientX;
    lastY = e.touches[0].clientY;
  }, { passive: true });

  viewport.addEventListener('touchend', () => { isDragging = false; });

  // shape cycling: heart → icosahedron → cube → loop
  if (modeBtn) {
    modeBtn.addEventListener('click', () => {
      modeIndex = (modeIndex + 1) % modes.length;
      modeBtn.textContent = modes[modeIndex];
      generateGeometry();
      targetRotY = clampRot(targetRotY);
      targetRotX = clampRot(targetRotX);
    });
  }

  function render3D() {
    if (!isDragging) {
      targetRotY += 0.006 * spinDir;
      // the flat heart sways back and forth at its cap instead of turning edge-on
      if (Math.abs(targetRotY) > rotationLimit) {
        targetRotY = Math.sign(targetRotY) * rotationLimit;
        spinDir *= -1;
      }
    }

    rotX += (targetRotX - rotX) * 0.1;
    rotY += (targetRotY - rotY) * 0.1;

    if (coordsEl) {
      coordsEl.innerHTML = `<span class="red-indicator">●</span> x ${rotX.toFixed(2)} y ${rotY.toFixed(2)}`;
    }

    ctx.clearRect(0, 0, w, h);

    const cx = w / 2;
    const cy = h / 2 - 10;
    const fov = 260;

    const cosY = Math.cos(rotY), sinY = Math.sin(rotY);
    const cosX = Math.cos(rotX), sinX = Math.sin(rotX);
    const rgb = canvasInk();

    for (let i = 0; i < paths.length; i++) {
      const line = paths[i];
      let depth = 0;

      ctx.beginPath();
      for (let j = 0; j < line.length; j++) {
        const v = line[j];

        const x1 = v.x * cosY - v.z * sinY;
        const z1 = v.x * sinY + v.z * cosY;
        const y2 = v.y * cosX - z1 * sinX;
        const z2 = v.y * sinX + z1 * cosX;

        const scale = fov / (fov + z2 + 200);
        const px = cx + x1 * scale;
        const py = cy + y2 * scale;
        depth += scale;

        if (j === 0) ctx.moveTo(px, py);
        else ctx.lineTo(px, py);
      }

      // nearer outlines sit heavier, far ones fade back into the paper
      const alpha = Math.min(0.85, Math.max(0.2, (depth / line.length - 0.4) * 1.8 * pathWeight));
      ctx.strokeStyle = `rgba(${rgb}, ${alpha.toFixed(2)})`;
      ctx.lineWidth = pathWeight;
      ctx.stroke();
    }

    requestAnimationFrame(render3D);
  }

  render3D();
})();

/* settings drawer, slides in from the right, no clock stuff cuz there is no clock on this site */
(function initSettings() {
  const toggleBtn = $('#settings-toggle');
  const drawer = $('#settings-drawer');
  const bg = $('#drawer-bg');
  const closeBtn = $('#close-drawer');
  const contrastOpts = $$('#contrast-opts .opt');
  const spacingOpts = $$('#spacing-opts .opt');
  const themeOpts = $$('#theme-opts .opt');

  // reflect whatever was saved in localStorage so the picked buttons look chosen
  contrastOpts.forEach(o => {
    o.classList.toggle('active', parseFloat(o.dataset.base) === state.bgBaseOpacity);
  });
  spacingOpts.forEach(o => {
    o.classList.toggle('active', parseInt(o.dataset.spacing, 10) === state.bgSpacing);
  });
  themeOpts.forEach(o => {
    o.classList.toggle('active', o.dataset.themeOpt === state.theme);
  });

  // open / close
  toggleSettings = () => {
    if (!drawer) return;
    const open = drawer.classList.toggle('open');
    if (bg) bg.classList.toggle('open', open);
  };

  if (toggleBtn) toggleBtn.addEventListener('click', toggleSettings);
  if (closeBtn) closeBtn.addEventListener('click', toggleSettings);
  if (bg) {
    bg.addEventListener('click', () => {
      if (drawer && drawer.classList.contains('open')) toggleSettings();
    });
  }
  document.addEventListener('keydown', (e) => {
    if (e.key === 'Escape' && drawer && drawer.classList.contains('open')) toggleSettings();
    if (e.altKey && (e.key === 's' || e.key === 'S')) {
      e.preventDefault();
      toggleSettings();
    }
  });

  // dot contrast
  contrastOpts.forEach(btn => {
    btn.addEventListener('click', () => {
      state.bgBaseOpacity = parseFloat(btn.dataset.base);
      state.bgHoverOpacity = parseFloat(btn.dataset.hover);
      localStorage.setItem('oxy_bg_base', state.bgBaseOpacity);
      localStorage.setItem('oxy_bg_hover', state.bgHoverOpacity);
      contrastOpts.forEach(o => o.classList.toggle('active', o === btn));
      updateBgConfig();
    });
  });

  // dot spacing
  spacingOpts.forEach(btn => {
    btn.addEventListener('click', () => {
      state.bgSpacing = parseInt(btn.dataset.spacing, 10);
      localStorage.setItem('oxy_bg_spacing', state.bgSpacing);
      spacingOpts.forEach(o => o.classList.toggle('active', o === btn));
      updateBgConfig();
    });
  });

  // theme light / dark
  themeOpts.forEach(btn => {
    btn.addEventListener('click', () => {
      state.theme = btn.dataset.themeOpt;
      localStorage.setItem('oxy_theme', state.theme);
      applyTheme(state.theme);
      themeOpts.forEach(o => o.classList.toggle('active', o === btn));
      // canvas charts can't read css vars, let them know to repaint in the new colors
      document.dispatchEvent(new CustomEvent('themechange'));
    });
  });
})();

/* my pfp but BIGGER, click the lil photo and it becomes a big square with the full pic */
(function initPfpModal() {
  const pfpWrapper = $('.pfp-wrapper');
  const modal = $('#pfp-modal');
  const closeBtn = $('#close-pfp-modal');
  if (!pfpWrapper || !modal) return;

  const open = () => modal.classList.add('open');
  const close = () => modal.classList.remove('open');

  pfpWrapper.addEventListener('click', open);
  if (closeBtn) closeBtn.addEventListener('click', close);

  // clicking the dark background (not the card) closes it too
  modal.addEventListener('click', (e) => {
    if (e.target === modal) close();
  });
  document.addEventListener('keydown', (e) => {
    if (e.key === 'Escape' && modal.classList.contains('open')) close();
  });
})();

/* two-tier hash router: big tabs switch page (about = one long scrolling page,
   deltavr = separate panels). small tabs jump to sections / switch deltavr panels.
   fires panel:shown so lazy things (schematics, charts) boot when visible */
const BIG_TABS = {
  about: ['about', 'projects', 'hardware', 'contact'],
  deltavr: ['deltavr', 'schematic', 'gallery', 'stats']
};
const ALL_IDS = [...BIG_TABS.about, ...BIG_TABS.deltavr];
let firstRoute = true;
let spyPauseUntil = 0;

function route() {
  let id = (location.hash || '#about').slice(1);
  if (!ALL_IDS.includes(id)) id = 'about';
  const big = id === 'deltavr' || BIG_TABS.deltavr.includes(id) ? 'deltavr' : 'about';

  // home is one long page (panel-about); each deltavr sub-tab is its own panel
  const shownPanel = big === 'about' ? 'about' : id;
  $$('.panel').forEach(p => p.classList.toggle('active', p.id === 'panel-' + shownPanel));
  $$('[data-big]').forEach(t => t.classList.toggle('active', t.dataset.big === big));
  $$('.subtabs-group').forEach(g => g.classList.toggle('hidden', g.dataset.for !== big));
  $$('.sub-tab').forEach(t => t.classList.toggle('active', t.getAttribute('href') === '#' + id));

  const navH = $('.nav-header')?.offsetHeight || 58;

  if (big === 'deltavr') {
    window.scrollTo(0, 0);
    document.dispatchEvent(new CustomEvent('panel:shown', { detail: { id } }));
  } else if (id === 'about' && !firstRoute) {
    // plain #about click just goes to the top
    window.scrollTo({ top: 0, behavior: 'smooth' });
  }

  if (big === 'about') {
    spyPauseUntil = Date.now() + 900;
    if (id !== 'about') {
      const sec = document.getElementById('section-' + id);
      if (sec) {
        requestAnimationFrame(() => {
          const y = sec.getBoundingClientRect().top + window.scrollY - navH - 10;
          window.scrollTo({ top: Math.max(y, 0), behavior: firstRoute ? 'auto' : 'smooth' });
        });
      }
    }
  }

  firstRoute = false;
}

/* scrollspy: highlights the small tab of whichever home section you're reading */
(function initScrollSpy() {
  const secs = ['section-about', 'section-projects', 'section-hardware', 'section-contact']
    .map(s => document.getElementById(s)).filter(Boolean);
  if (!secs.length) return;

  const spy = new IntersectionObserver(entries => {
    if (Date.now() < spyPauseUntil) return;
    const visible = entries.filter(e => e.isIntersecting)
      .sort((a, b) => b.intersectionRatio - a.intersectionRatio)[0];
    if (!visible) return;
    const id = visible.target.id.replace(/^section-/, '') || 'about';
    $$('.subtabs-group[data-for="about"] .sub-tab').forEach(t =>
      t.classList.toggle('active', t.getAttribute('href') === '#' + id));
  }, { rootMargin: '-30% 0px -60% 0px', threshold: [0, 0.2, 0.5] });

  secs.forEach(s => spy.observe(s));
})();

window.addEventListener('hashchange', route);
route();

/* gallery: lapse videos + photos. pulls in the browser so new stuff shows up on its own */
(function initGallery() {
  const grid = $('#gallery-grid');
  if (!grid) return;

  const LAPSE_HANDLES = ['oxy', 'merekelene', 'monizjoao982'];
  const LAPSE_API = 'https://api.lapse.hackclub.com/api';
  const GH_TREE = 'https://api.github.com/repos/oxy-2/mysite/git/trees/main?recursive=1';

  // fallback if github api is rate limited
  const FALLBACK_PHOTOS = [
    'deltavr-assets/gallery/devlog/2026-08-22-1.png',
    'deltavr-assets/gallery/devlog/2026-08-22-2.png',
    'deltavr-assets/gallery/devlog/2026-08-22-3.png',
    'deltavr-assets/gallery/devlog/2026-08-20-1.png',
    'deltavr-assets/gallery/devlog/2026-08-20-2.png',
    'deltavr-assets/gallery/devlog/2026-08-20-3.png',
    'deltavr-assets/gallery/devlog/2026-08-18-1.png',
    'deltavr-assets/gallery/devlog/2026-08-18-2.png',
    'deltavr-assets/gallery/devlog/2026-08-18-3.png',
    'deltavr-assets/gallery/devlog/2026-08-18-4.png',
    'deltavr-assets/gallery/devlog/2026-08-15-1.png',
    'deltavr-assets/gallery/devlog/2026-08-15-2.png',
    'deltavr-assets/gallery/devlog/2026-08-15-3.png',
    'deltavr-assets/gallery/devlog/2026-08-10-1.png',
    'deltavr-assets/gallery/devlog/2026-08-10-2.jpg',
    'deltavr-assets/gallery/devlog/2026-07-29-1.png',
    'deltavr-assets/gallery/devlog/2026-07-29-2.png',
    'deltavr-assets/gallery/devlog/2026-07-25-1.png',
    'deltavr-assets/gallery/devlog/2026-07-25-2.png',
    'deltavr-assets/gallery/devlog/2026-07-25-3.png',
    'deltavr-assets/gallery/devlog/2026-07-25-4.png',
    'deltavr-assets/gallery/devlog/2026-07-23-1.png',
    'deltavr-assets/gallery/devlog/2026-07-20-1.png',
    'deltavr-assets/gallery/devlog/2026-07-20-2.png',
    'deltavr-assets/gallery/devlog/2026-07-11-1.png',
    'deltavr-assets/gallery/devlog/2026-07-11-2.png',
    'deltavr-assets/gallery/devlog/2026-07-11-3.png',
    'deltavr-assets/gallery/devlog/2026-07-11-4.png',
    'deltavr-assets/gallery/devlog/2026-07-09-1.png',
    'deltavr-assets/gallery/devlog/2026-07-03-1.png',
    'deltavr-assets/gallery/devlog/2026-07-02-1.png',
    'deltavr-assets/gallery/controller-pinouts.png',
    'deltavr-assets/gallery/nicenano.png',
    'deltavr-assets/gallery/thumbstick-assembled.jpg',
    'deltavr-assets/gallery/thumbstick-board.png',
    'deltavr-assets/gallery/thumbstick-schematic.png',
    'pfp.png'
  ];

  const IMG_EXT = /\.(png|jpe?g|webp|gif)$/i;

  function fmtDur(sec) {
    if (!sec || sec < 0) return '0:00';
    const h = Math.floor(sec / 3600);
    const m = Math.floor((sec % 3600) / 60);
    const s = Math.floor(sec % 60);
    const mm = String(m).padStart(2, '0');
    const ss = String(s).padStart(2, '0');
    return h > 0 ? `${h}:${mm}:${ss}` : `${m}:${ss}`;
  }

  function fmtDate(ms) {
    return new Date(ms).toLocaleDateString('en-GB', { day: '2-digit', month: 'short', year: 'numeric' });
  }

  function photoCaption(path) {
    const name = path.split('/').pop().replace(/\.[a-z0-9]+$/i, '');
    const date = name.match(/^(\d{4}-\d{2}-\d{2})/);
    const rest = name.replace(/^\d{4}-\d{2}-\d{2}-?/, '').replace(/[-_]+/g, ' ').trim();
    if (date) return `devlog ${date[1]}${rest ? ' · ' + rest : ''}`;
    return rest || name;
  }

  const modal = $('#img-modal');
  const modalImg = $('#img-modal-img');
  const modalCap = $('#img-modal-caption');

  function openLightbox(src, caption) {
    modalImg.src = src;
    modalCap.textContent = caption;
    modal.classList.add('open');
  }

  $('#close-img-modal')?.addEventListener('click', () => modal.classList.remove('open'));
  modal?.addEventListener('click', (e) => {
    if (e.target === modal) modal.classList.remove('open');
  });
  document.addEventListener('keydown', (e) => {
    if (e.key === 'Escape' && modal.classList.contains('open')) modal.classList.remove('open');
  });

  function addSection(label) {
    const wrap = document.createElement('div');
    wrap.className = 'gallery-section';
    wrap.innerHTML = `<div class="section-label" style="margin: 28px 0 14px"><span class="red-dot"></span><span>${label}</span></div>`;
    grid.parentElement.insertBefore(wrap, grid);
    const box = document.createElement('div');
    box.className = grid.className;
    wrap.appendChild(box);
    return box;
  }

  function addPhoto(box, src, caption) {
    const item = document.createElement('figure');
    item.className = 'gallery-item';
    const img = document.createElement('img');
    img.src = src;
    img.alt = caption;
    img.loading = 'lazy';
    const cap = document.createElement('figcaption');
    cap.className = 'gallery-caption';
    cap.textContent = caption;
    item.append(img, cap);
    box.appendChild(item);
    item.addEventListener('click', () => openLightbox(src, caption));
  }

  function addVideo(box, v) {
    const item = document.createElement('article');
    item.className = 'lapse-card';
    const playUrl = v.playbackUrl || '';
    const thumb = v.thumbnailUrl || '';
    const name = v.name || '(untitled)';
    const who = v.owner?.handle || '';
    const when = fmtDate(v.createdAt);
    const dur = fmtDur(v.duration);

    item.innerHTML = `
      <div class="lapse-thumb">
        ${playUrl
        ? `<video preload="none" playsinline controls poster="${thumb}" src="${playUrl}"></video>`
        : `<img src="${thumb}" alt="${name}" loading="lazy" />`}
        <span class="lapse-dur">${dur}</span>
      </div>
      <div class="lapse-meta">
        <h3 class="lapse-title"></h3>
        <div class="dim lapse-sub">@${who} · ${when}</div>
      </div>`;
    item.querySelector('.lapse-title').textContent = name;
    const desc = item.querySelector('.lapse-meta');
    if (v.description) {
      const p = document.createElement('p');
      p.className = 'lapse-desc';
      p.textContent = v.description;
      desc.insertBefore(p, desc.querySelector('.lapse-sub'));
    }
    box.appendChild(item);
  }

  async function loadLapse() {
    const box = addSection('time lapses');
    const note = document.createElement('p');
    note.className = 'dim';
    note.style.cssText = 'font-size:11px;margin:-6px 0 14px;max-width:640px';
    note.innerHTML = `time lapses from oxy(me), grand and joao`;
    box.parentElement.insertBefore(note, box);

    const videos = [];
    for (const handle of LAPSE_HANDLES) {
      try {
        const uRes = await fetch(`${LAPSE_API}/user/query?handle=${encodeURIComponent(handle)}`);
        const uJson = await uRes.json();
        const user = uJson?.data?.user;
        if (!user) continue;
        const tRes = await fetch(`${LAPSE_API}/timelapse/findByUser?user=${encodeURIComponent(user.id)}`);
        const tJson = await tRes.json();
        for (const t of tJson?.data?.timelapses ?? []) {
          if (t.playbackUrl || t.thumbnailUrl) videos.push(t);
        }
      } catch { /* one handle failing shouldnt kill the rest */ }
    }

    videos.sort((a, b) => (b.createdAt || 0) - (a.createdAt || 0));
    if (!videos.length) {
      box.innerHTML = '<div class="empty-note">no lapse videos rn. they show up automatically once posted.</div>';
      return;
    }
    for (const v of videos) addVideo(box, v);
  }

  async function loadPhotos() {
    const box = addSection('// photos · devlogs + hardware');
    let paths = [];

    try {
      const res = await fetch(GH_TREE);
      const j = await res.json();
      paths = (j.tree || [])
        .filter(t => t.type === 'blob' && IMG_EXT.test(t.path) && t.path.startsWith('deltavr-assets/gallery/'))
        .map(t => t.path);
      // also grab pfp if present at root
      if ((j.tree || []).some(t => t.path === 'pfp.png')) paths.push('pfp.png');
    } catch {
      paths = FALLBACK_PHOTOS.slice();
    }

    if (!paths.length) paths = FALLBACK_PHOTOS.slice();

    // newest dated first, hardware after
    paths.sort((a, b) => {
      const da = (a.match(/(\d{4}-\d{2}-\d{2})/) || [])[1] || '';
      const db = (b.match(/(\d{4}-\d{2}-\d{2})/) || [])[1] || '';
      if (da !== db) return db.localeCompare(da);
      return b.localeCompare(a);
    });

    if (!paths.length) {
      box.innerHTML = '<div class="empty-note">no photos yet.</div>';
      return;
    }
    for (const p of paths) addPhoto(box, p, photoCaption(p));
  }

  // hide the old empty grid host so sections own the layout
  grid.style.display = 'none';

  loadLapse();
  loadPhotos();
})();