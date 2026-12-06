(() => {
  const reduce = matchMedia('(prefers-reduced-motion: reduce)');
  const stage = document.querySelector('.stage');
  const main = document.querySelector('main');
  if (!stage || !main || reduce.matches) return;

  /* ---------- Frames: one screen per idea ----------
     The stage behind them is the ASCII scene (ascii/thylacines.js). It runs on its own clock; scroll only moves
     the type and the rail. */

  const intro = stage.querySelector('.copy');
  const build = main.querySelector('#scene-build');
  const [rowOwn, rowMore, rowClient, rowSteps, rowBrief] = build.querySelectorAll('.row');
  const projects = main.querySelector('#scene-projects');
  const contact = main.querySelector('#scene-contact');

  // Each frame: the scene that owns it, the parts that move, and its rail label.
  const frames = [
    { scene: intro, parts: [intro], label: 'Thylacine' },
    { scene: projects, parts: [projects.querySelector('.body')], label: 'Work' },
    { scene: build, parts: [rowOwn], label: 'Proof' },
    { scene: build, parts: [rowMore], label: 'Next' },
    { scene: build, parts: [rowClient], label: 'Clients' },
    { scene: build, parts: [rowSteps], label: 'Process' },
    { scene: build, parts: [rowBrief], label: 'Brief' },
    { scene: contact, parts: [contact.querySelector('.body')], label: 'Contact' },
  ];
  const last = frames.length - 1;
  const shots = [...projects.querySelectorAll('.shot')];
  const grid = projects.querySelector('.work-grid');
  const picks = [...projects.querySelectorAll('.pick')];
  let picked = false;
  const setActive = (id) => {
    if (grid.dataset.active === id) return;
    grid.dataset.active = id;
    projects.querySelectorAll('.work li').forEach((li) => li.classList.toggle('on', li.dataset.project === id));
    picks.forEach((b) => b.setAttribute('aria-pressed', String(b.closest('li').dataset.project === id)));
  };
  picks.forEach((btn) => btn.addEventListener('click', () => {
    picked = true;
    setActive(btn.closest('li').dataset.project);
  }));
  const workAt = frames.findIndex((f) => f.scene === projects);
  const heads = new Map([[build, build.querySelector('h2')], [projects, projects.querySelector('h2')], [contact, contact.querySelector('h2')]]);

  // Split headings into words so the type can move as a crowd, not a slab.
  const split = (el) => {
    const words = el.textContent.trim().split(/\s+/);
    el.setAttribute('aria-label', el.textContent.trim());
    el.textContent = '';
    words.forEach((w, i) => {
      const s = document.createElement('span');
      s.className = 'w';
      s.setAttribute('aria-hidden', 'true');
      s.textContent = w;
      el.append(s);
      if (i < words.length - 1) el.append(' ');
    });
  };
  [intro.querySelector('h1'), rowOwn.querySelector('h3'), rowMore.querySelector('h3'), rowClient.querySelector('h3'), rowSteps.querySelector('h3'), rowBrief.querySelector('h3')].forEach(split);
  // One word gets the highlighter: the last word of the headline.
  const hlWord = intro.querySelector('h1 .w:last-of-type');
  if (hlWord) hlWord.classList.add('hl');

  // Movers inside each frame, in reading order. Each gets its own lag.
  frames.forEach((f) => {
    f.movers = [];
    f.parts.forEach((p) => p.querySelectorAll('.eyebrow, .w, li').forEach((m) => f.movers.push(m)));
  });

  /* ---------- Build the film ---------- */

  const film = document.createElement('div');
  film.className = 'film';
  film.style.setProperty('--n', frames.length);
  stage.before(film);
  film.append(stage);
  stage.append(main);
  document.documentElement.classList.add('film-on');

  const rail = document.createElement('div');
  rail.className = 'rail';
  rail.setAttribute('role', 'group');
  rail.setAttribute('aria-label', 'Scenes');
  const fills = frames.map((f, i) => {
    const b = document.createElement('button');
    b.type = 'button';
    b.innerHTML = `<span class="lab" aria-hidden="true">${String(i + 1).padStart(2, '0')}</span><span class="bar"><span class="fill"></span></span>`;
    b.setAttribute('aria-label', f.label);
    b.addEventListener('click', () => go(i));
    rail.append(b);
    return b;
  });
  stage.append(rail);

  const clamp = (v, a, b) => Math.min(b, Math.max(a, v));

  /* ---------- Type choreography ---------- */

  const paintType = (p, rise) => {
    const seen = new Map();
    frames.forEach((f, i) => {
      const d = p - i; // < 0 arriving, > 0 leaving
      // Solid while it is the frame on screen, then a quick swap at the half-way point: one block fades out, the next fades in, never an empty screen.
      const o = clamp(1 - (Math.abs(d) - 0.42) * 12.5, 0, 1) * (i === 0 ? rise : 1);
      seen.set(f.scene, Math.max(seen.get(f.scene) || 0, o));
      f.parts.forEach((part) => {
        part.style.opacity = o.toFixed(3);
        part.style.visibility = o > 0.01 ? 'visible' : 'hidden';
        part.inert = o < 0.5;
        // Leaving: the block drifts up and toward the lens.
        const lift = d > 0 ? d : 0;
        part.style.transform = `translate3d(0, ${(-lift * 4).toFixed(2)}rem, 0) scale(${(1 + lift * 0.12).toFixed(4)})`;
        part.style.filter = 'none';
      });
      // Words arrive from below on a stagger, so a heading assembles as you scroll.
      const intro0 = i === 0 ? 1 - rise : 0;
      f.movers.forEach((m, n) => {
        const lag = 1 + n * 0.22;
        const y = d < 0 ? -d * 5 * lag : 0;
        const yy = y + intro0 * (3 + n * 0.6);
        m.style.transform = yy > 0.01 ? `translate3d(0, ${yy.toFixed(2)}rem, 0)` : '';
      });
    });
    for (const [scene, o] of seen) {
      scene.style.visibility = o > 0.01 ? 'visible' : 'hidden';
      const h = heads.get(scene);
      if (h) {
        h.style.opacity = o.toFixed(3);
        h.inert = o < 0.5;
      }
    }
    // Parallax: the screenshot, the phone and the seal ride the Work frame at different speeds (CSS reads --d).
    shots.forEach((sh) => sh.style.setProperty('--d', clamp(p - workAt, -1, 1).toFixed(3)));
    // Scrolling through Work moves the preview from the first project to the second, until the visitor picks one.
    if (!picked) setActive(p - workAt > 0.1 ? 'regulait' : 'targetx');
    // The GitHub box would crowd the hero's own action and the contact form, so it shows only between them.
    document.documentElement.classList.toggle('cta-hide', Math.round(p) === 0 || Math.round(p) === last);
    fills.forEach((b, i) => {
      b.querySelector('.fill').style.transform = `scaleX(${clamp(p - i + 1, 0, 1).toFixed(3)})`;
      b.toggleAttribute('aria-current', Math.round(p) === i);
    });
  };

  /* ---------- Scroll to timeline ---------- */

  const span = () => film.offsetHeight - innerHeight;
  const go = (i, smoothly = true) => {
    scrollTo({ top: film.offsetTop + (i / last) * span(), behavior: smoothly ? 'smooth' : 'auto' });
  };
  // Each frame holds for the last 30% of its stretch of scroll, so a scene lands and stays.
  const held = (x) => {
    const i = Math.min(Math.floor(x), last);
    return i + clamp((x - i - 0.15) / 0.7, 0, 1);
  };

  let spanPx = 1, pxTarget = 0, pxShown = 0, shown = 0, running = false, rise = 0;
  const t0 = performance.now();
  const RISE_MS = 1600;
  const size = () => { spanPx = Math.max(1, span()); };

  const tick = (now) => {
    // Ease the scroll position, then derive everything from it, so a flick never jumps a frame.
    pxShown += (pxTarget - pxShown) * 0.09;
    if (Math.abs(pxTarget - pxShown) < 0.3) pxShown = pxTarget;
    const r = clamp((now - t0) / RISE_MS, 0, 1);
    rise = 1 - Math.pow(1 - r, 3);
    shown = held((pxShown / spanPx) * last);
    paintType(shown, rise);
    if (pxShown !== pxTarget || r < 1) requestAnimationFrame(tick);
    else running = false;
  };
  const kick = () => {
    if (!running) { running = true; requestAnimationFrame(tick); }
  };
  const read = () => {
    pxTarget = clamp(scrollY - film.offsetTop, 0, spanPx);
    kick();
  };

  addEventListener('scroll', read, { passive: true });
  addEventListener('resize', () => { size(); read(); paintType(shown, rise); });

  document.querySelectorAll('a[href^="#"]').forEach((a) => {
    a.addEventListener('click', (e) => {
      const id = a.getAttribute('href').slice(1);
      const i = id === 'top' ? 0 : frames.findIndex((f) => f.scene.id === id);
      if (i < 0) return;
      e.preventDefault();
      go(i);
    });
  });

  reduce.addEventListener('change', () => location.reload());

  size();
  const start = frames.findIndex((f) => f.scene.id && f.scene.id === location.hash.slice(1));
  if (start > 0) go(start, false);
  read();
  pxShown = pxTarget;
  kick();
})();
