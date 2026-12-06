// Reveal on scroll, and the back-to-top button with a scroll-progress ring. Content is visible without JS.
(() => {
  document.documentElement.classList.add('js');
  const reduce = matchMedia('(prefers-reduced-motion: reduce)').matches;

  const items = [...document.querySelectorAll('.reveal')];
  if (reduce || !('IntersectionObserver' in window)) {
    items.forEach((el) => el.classList.add('in'));
  } else {
    const io = new IntersectionObserver((entries) => {
      for (const e of entries) {
        if (!e.isIntersecting) continue;
        e.target.classList.add('in');
        io.unobserve(e.target);
      }
    }, { rootMargin: '0px 0px -8% 0px', threshold: 0.08 });
    items.forEach((el) => io.observe(el));
  }

  document.querySelectorAll('.copy').forEach((b) => b.addEventListener('click', async () => {
    try { await navigator.clipboard.writeText(b.dataset.copy); b.textContent = 'Copied'; b.dataset.done = '1'; }
    catch (_) { b.textContent = 'Select the text'; }
    setTimeout(() => { b.textContent = 'Copy'; delete b.dataset.done; }, 1800);
  }));


  // Dynamic touches. All skipped under reduced motion; the page reads the same without them.
  if (!reduce) {
    // Stats count up the first time they are seen.
    document.querySelectorAll('dt[data-to]').forEach((el) => {
      const to = Number(el.dataset.to), suffix = el.dataset.suffix || '';
      const seen = new IntersectionObserver((es) => {
        if (!es[0].isIntersecting) return;
        seen.disconnect();
        const t0 = performance.now();
        const tick = (t) => {
          const k = Math.min(1, (t - t0) / 1100);
          el.textContent = Math.round(to * (1 - Math.pow(1 - k, 3))) + (k === 1 ? suffix : '');
          if (k < 1) requestAnimationFrame(tick);
        };
        el.textContent = '0';
        requestAnimationFrame(tick);
      }, { threshold: 0.6 });
      seen.observe(el);
    });

    // Cards and screenshots lean toward the cursor.
    document.querySelectorAll('.fail, .play, .mock, .step, .note').forEach((el) => {
      el.addEventListener('pointermove', (e) => {
        const r = el.getBoundingClientRect();
        el.style.setProperty('--dx', String(((e.clientX - r.left) / r.width - 0.5).toFixed(3)));
        el.style.setProperty('--dy', String(((e.clientY - r.top) / r.height - 0.5).toFixed(3)));
        el.classList.add('lean');
      });
      el.addEventListener('pointerleave', () => el.classList.remove('lean'));
    });

    // The thylacine runs along each stripe divider as it crosses the screen.
    const runs = [...document.querySelectorAll('.stripes')];
    let qd = false;
    const run = () => {
      qd = false;
      for (const s of runs) {
        const r = s.getBoundingClientRect();
        const p = Math.min(1, Math.max(0, 1 - (r.top + r.height) / (innerHeight + r.height)));
        s.style.setProperty('--p', p.toFixed(3));
      }
    };
    addEventListener('scroll', () => { if (!qd) { qd = true; requestAnimationFrame(run); } }, { passive: true });
    run();
  }

  // Falling pills: real rigid-body physics (Matter.js, bundled). They drop in when the section is seen, pile up, and get shoved by the cursor.
  const cloud = document.querySelector('.cloud');
  if (cloud && !reduce) {
    const start = () => {
      const M = window.Matter;
      if (!M) return;
      const { Engine, Bodies, Body, Composite } = M;
      const pills = [...cloud.children];
      cloud.classList.add('phys');
      const W = () => cloud.clientWidth, H = () => cloud.clientHeight;
      const engine = Engine.create({ enableSleeping: true });
      engine.gravity.y = 1.1;
      const thick = 80;
      const floor = Bodies.rectangle(W() / 2, H() + thick / 2, W() * 3, thick, { isStatic: true, friction: 0.8 });
      const wallL = Bodies.rectangle(-thick / 2 + 6, H() / 2, thick, H() * 6, { isStatic: true });
      const wallR = Bodies.rectangle(W() + thick / 2 - 10, H() / 2, thick, H() * 6, { isStatic: true });
      Composite.add(engine.world, [floor, wallL, wallR]);
      const items = pills.map((el) => {
        const w = el.offsetWidth, h = el.offsetHeight;
        const body = Bodies.rectangle(w / 2 + Math.random() * Math.max(1, W() - w), -h - Math.random() * 60, w, h, {
          chamfer: { radius: h / 2 }, restitution: 0.35, friction: 0.5, frictionAir: 0.012, angle: (Math.random() - 0.5) * 0.9,
        });
        return { el, body, w, h, added: false };
      });
      items.forEach((it, i) => setTimeout(() => { Composite.add(engine.world, it.body); it.added = true; running || loop(); }, 250 + i * 260));
      let running = false, last = 0, visible = true;
      const draw = () => items.forEach((it) => {
        const { x, y } = it.body.position;
        it.el.style.transform = 'translate(' + (x - it.w / 2).toFixed(1) + 'px,' + (y - it.h / 2).toFixed(1) + 'px) rotate(' + it.body.angle.toFixed(3) + 'rad)';
      });
      const loop = (t) => {
        running = true;
        const dt = Math.min(32, last ? t - last : 16); last = t || 0;
        Engine.update(engine, dt);
        draw();
        const awake = items.some((it) => !it.added || !it.body.isSleeping);
        if (awake && visible) requestAnimationFrame(loop); else { running = false; last = 0; }
      };
      draw();
      requestAnimationFrame(loop);
      new IntersectionObserver((es) => { visible = es[0].isIntersecting; if (visible && !running) requestAnimationFrame(loop); }).observe(cloud);
      cloud.addEventListener('pointermove', (e) => {
        const r = cloud.getBoundingClientRect(), mx = e.clientX - r.left, my = e.clientY - r.top;
        for (const it of items) {
          if (!it.added) continue;
          const dx = it.body.position.x - mx, dy = it.body.position.y - my, d = Math.hypot(dx, dy);
          if (d < 140 && d > 1) { Body.applyForce(it.body, it.body.position, { x: (dx / d) * 0.012 * it.body.mass, y: (dy / d) * 0.008 * it.body.mass - 0.004 * it.body.mass }); M.Sleeping.set(it.body, false); }
        }
        if (!running) requestAnimationFrame(loop);
      });
      addEventListener('resize', () => {
        Body.setPosition(floor, { x: W() / 2, y: H() + thick / 2 });
        Body.setPosition(wallR, { x: W() + thick / 2 - 10, y: H() / 2 });
        for (const it of items) { if (it.body.position.x > W()) Body.setPosition(it.body, { x: W() - it.w / 2, y: it.body.position.y }); M.Sleeping.set(it.body, false); }
        if (!running) requestAnimationFrame(loop);
      });
    };
    if ('IntersectionObserver' in window) {
      const once = new IntersectionObserver((es) => { if (es[0].isIntersecting) { once.disconnect(); start(); } }, { threshold: 0.35 });
      once.observe(cloud);
    }
  }

  // Hide the centre and menu pills when scrolling down; bring them back on any scroll up.
  let lastY = scrollY, navQ = false;
  const nav = () => {
    navQ = false;
    const y = scrollY, d = y - lastY;
    if (y < 80 || d < -6) document.documentElement.classList.remove('nav-away');
    else if (d > 6) document.documentElement.classList.add('nav-away');
    if (Math.abs(d) > 6 || y < 80) lastY = y;
  };
  addEventListener('scroll', () => { if (!navQ) { navQ = true; requestAnimationFrame(nav); } }, { passive: true });

  // Nav pills invert against whatever band is under them: light pills on dark, dark pills on light.
  const bands = [...document.querySelectorAll('.hero, main > section, .foot')];
  let tq = false;
  const tone = () => {
    tq = false;
    const root = document.documentElement;
    for (const s of bands) {
      const r = s.getBoundingClientRect();
      if (r.top <= 44 && r.bottom > 44) {
        if (s.classList.contains('cream') || s.classList.contains('amber')) root.classList.add('nav-light');
        else root.classList.remove('nav-light');
        break;
      }
    }
  };
  let toneT = 0;
  addEventListener('scroll', () => { if (!tq) { tq = true; requestAnimationFrame(tone); } clearTimeout(toneT); toneT = setTimeout(tone, 120); }, { passive: true });
  addEventListener('resize', tone);
  tone();

  // Mark the page as scrolling, so the runner's legs only move while you scroll.
  let scrollT = 0;
  addEventListener('scroll', () => {
    document.documentElement.classList.add('is-scrolling');
    clearTimeout(scrollT);
    scrollT = setTimeout(() => document.documentElement.classList.remove('is-scrolling'), 140);
  }, { passive: true });

  // Screen snapping on large desktops: after you stop scrolling, finish the move to the next screen only if you got 75% of the way there. It never pulls you back.
  // Screens taller than the window, phones and tablets scroll freely.
  const big = matchMedia('(min-width: 80rem) and (min-height: 38rem)');
  if (!reduce) {
    const SEL = '.hero, main > section:not(.fails-sec):not(.ways), .fails-sec > .wrap, .ways-intro, .ways .product, .hack, .foot';
    const RATIO = 0.75;
    let idle = 0, lastY = scrollY, dir = 0, busy = false;
    const points = () => {
      const tops = [...document.querySelectorAll(SEL)].map((e) => Math.round(e.getBoundingClientRect().top + scrollY)).sort((a, b) => a - b);
      return tops.filter((t, i) => i === 0 || t - tops[i - 1] > 4);
    };
    const settle = () => {
      if (!big.matches || busy) return;
      const y = scrollY, pts = points();
      let i = -1;
      for (let k = 0; k < pts.length; k++) if (pts[k] <= y + 2) i = k;
      if (i < 0 || i >= pts.length - 1) return;
      const lo = pts[i], hi = pts[i + 1], gap = hi - lo;
      if (gap > innerHeight * 1.15 || y - lo < 3) return;
      const f = (y - lo) / gap;
      // Only complete a move you clearly made. Never pull the page back to where you were.
      const to = dir > 0 && f >= RATIO ? hi : dir < 0 && f <= 1 - RATIO ? lo : null;
      if (to === null || Math.abs(to - y) < 3) return;
      busy = true;
      scrollTo({ top: to, behavior: 'smooth' });
      setTimeout(() => { busy = false; lastY = scrollY; }, 700);
    };
    addEventListener('scroll', () => {
      if (busy) return;
      const d = scrollY - lastY;
      if (Math.abs(d) > 1) dir = d > 0 ? 1 : -1;
      lastY = scrollY;
      clearTimeout(idle);
      idle = setTimeout(settle, 170);
    }, { passive: true });
  }


  const btn = document.querySelector('.to-top');
  if (!btn) return;
  const bar = btn.querySelector('.bar');
  const LEN = 119.4;
  let queued = false;
  const paint = () => {
    queued = false;
    const max = document.documentElement.scrollHeight - innerHeight;
    const p = max > 0 ? Math.min(1, Math.max(0, scrollY / max)) : 0;
    bar.style.strokeDashoffset = String(LEN * (1 - p));
    btn.classList.toggle('on', scrollY > innerHeight * 0.6);
  };
  addEventListener('scroll', () => { if (!queued) { queued = true; requestAnimationFrame(paint); } }, { passive: true });
  // Click opens a "jump to" sheet of the page's topics; picking one scrolls there and closes it.
  const sheet = document.getElementById('topics');
  const setOpen = (open) => {
    if (!sheet) return;
    sheet.hidden = !open;
    btn.setAttribute('aria-expanded', open ? 'true' : 'false');
    if (open) (sheet.querySelector('a') || sheet).focus();
  };
  btn.addEventListener('click', () => setOpen(sheet ? sheet.hidden : false));
  if (sheet) {
    sheet.addEventListener('click', (e) => { if (e.target.closest('a')) setOpen(false); });
    addEventListener('keydown', (e) => { if (e.key === 'Escape' && !sheet.hidden) { setOpen(false); btn.focus(); } });
    addEventListener('pointerdown', (e) => { if (!sheet.hidden && !sheet.contains(e.target) && !btn.contains(e.target)) setOpen(false); });
  }
  paint();
})();
