/* MARS Lab — page interactions: page-transition curtain, menu, header, scroll
   progress, reveals + split text, counters, 3D tilt, magnetic buttons, cursor,
   action-research cycle, project filters, team flip cards. No dependencies. */
(function () {
  'use strict';

  const root = document.documentElement;
  root.classList.remove('no-js');
  root.classList.add('js');

  const reduced = window.matchMedia('(prefers-reduced-motion: reduce)').matches;
  const finePointer = window.matchMedia('(pointer: fine)').matches;
  const LEAVE_MS = 650;
  const STUCK_MS = 2500;
  const HEADER_HIDE_AFTER = 140;
  const COUNT_MS = 1600;
  const CYCLE_MS = 2800;
  const TILT_X = 8;
  const TILT_Y = 10;
  const MAGNET_STRENGTH = 0.25;
  const MAGNET_MAX = 10;

  const $ = (sel, ctx) => (ctx || document).querySelector(sel);
  const $$ = (sel, ctx) => Array.from((ctx || document).querySelectorAll(sel));
  const clamp = (v, min, max) => Math.min(max, Math.max(min, v));

  /* ----- page transition: curtain slides in before leaving ----- */
  function initTransitions() {
    const curtain = $('.curtain');
    if (!curtain) return;
    document.addEventListener('click', (e) => {
      const link = e.target.closest('a[href]');
      if (!link || e.defaultPrevented || e.button !== 0 || e.metaKey || e.ctrlKey || e.shiftKey || e.altKey) return;
      if (link.target === '_blank' || link.hasAttribute('download')) return;
      const url = new URL(link.href, window.location.href);
      if (url.protocol !== window.location.protocol || url.host !== window.location.host) return;
      // same page + any fragment (including a bare "#") is in-page navigation: no reload, so no curtain
      const samePage = url.pathname === window.location.pathname && url.search === window.location.search;
      if (samePage && link.href.indexOf('#') !== -1) return;
      if (reduced) return;
      e.preventDefault();
      curtain.classList.add('is-leaving');
      window.setTimeout(() => { window.location.href = url.href; }, LEAVE_MS);
      // safety net: if the browser stays on this page, lift the curtain again
      window.setTimeout(() => curtain.classList.remove('is-leaving'), LEAVE_MS + STUCK_MS);
    });
    window.addEventListener('pageshow', (e) => {
      if (e.persisted) curtain.classList.remove('is-leaving');
    });
  }

  /* ----- mobile menu ----- */
  function initMenu() {
    const toggle = $('.menu-toggle');
    const links = $('.nav-links');
    if (!toggle || !links) return;
    const setOpen = (open) => {
      links.classList.toggle('is-open', open);
      toggle.setAttribute('aria-expanded', String(open));
      toggle.setAttribute('aria-label', open ? 'Close menu' : 'Open menu');
      root.classList.toggle('menu-open', open);
    };
    toggle.addEventListener('click', () => setOpen(!links.classList.contains('is-open')));
    links.addEventListener('click', (e) => { if (e.target.closest('a')) setOpen(false); });
    document.addEventListener('keydown', (e) => { if (e.key === 'Escape') setOpen(false); });
  }

  /* ----- header hide/show + scroll progress bar ----- */
  function initScroll() {
    const header = $('.site-header');
    const bar = $('.progress');
    let lastY = window.scrollY;
    let ticking = false;
    const update = () => {
      const y = window.scrollY;
      const max = Math.max(1, root.scrollHeight - window.innerHeight);
      if (bar) bar.style.setProperty('--progress', (y / max).toFixed(4));
      if (header) {
        header.classList.toggle('is-scrolled', y > 20);
        const goingDown = y > lastY && y > HEADER_HIDE_AFTER;
        header.classList.toggle('is-hidden', goingDown && !root.classList.contains('menu-open'));
      }
      lastY = y;
      ticking = false;
    };
    window.addEventListener('scroll', () => {
      if (ticking) return;
      ticking = true;
      window.requestAnimationFrame(update);
    }, { passive: true });
    update();
  }

  /* ----- split headings into words (built with DOM nodes, never innerHTML) ----- */
  function splitWords(el) {
    let index = 0;
    const walk = (node) => {
      Array.from(node.childNodes).forEach((child) => {
        if (child.nodeType === Node.ELEMENT_NODE) { walk(child); return; }
        if (child.nodeType !== Node.TEXT_NODE) return;
        const frag = document.createDocumentFragment();
        child.textContent.split(/(\s+)/).forEach((part) => {
          if (!part) return;
          if (/^\s+$/.test(part)) { frag.appendChild(document.createTextNode(part)); return; }
          const outer = document.createElement('span');
          const inner = document.createElement('span');
          outer.className = 'word';
          inner.className = 'word-inner';
          inner.style.setProperty('--i', String(index++));
          inner.textContent = part;
          outer.appendChild(inner);
          frag.appendChild(outer);
        });
        node.replaceChild(frag, child);
      });
    };
    walk(el);
  }

  function animateCount(el) {
    const target = Number(el.dataset.count) || 0;
    const suffix = el.dataset.suffix || '';
    if (reduced) { el.textContent = target + suffix; return; }
    const start = performance.now();
    const step = (now) => {
      const p = Math.min(1, (now - start) / COUNT_MS);
      el.textContent = Math.round(target * (1 - Math.pow(1 - p, 4))) + suffix;
      if (p < 1) window.requestAnimationFrame(step);
    };
    window.requestAnimationFrame(step);
  }

  /* ----- reveal on scroll, with automatic stagger between siblings ----- */
  function initReveal() {
    $$('[data-split]').forEach(splitWords);
    $$('.reveal').forEach((el) => {
      if (el.style.getPropertyValue('--d')) return;
      const siblings = Array.from(el.parentElement.children).filter((c) => c.classList.contains('reveal'));
      el.style.setProperty('--d', String(Math.min(siblings.indexOf(el), 6)));
    });
    const items = $$('.reveal, [data-split], [data-count]');
    const show = (el) => {
      el.classList.add('is-in');
      if (el.dataset.count) animateCount(el);
    };
    if (!('IntersectionObserver' in window)) { items.forEach(show); return; }
    const io = new IntersectionObserver((entries) => {
      entries.forEach((entry) => {
        if (!entry.isIntersecting) return;
        show(entry.target);
        io.unobserve(entry.target);
      });
    }, { threshold: 0.15, rootMargin: '0px 0px -5% 0px' });
    items.forEach((el) => io.observe(el));
  }

  /* ----- 3D tilt cards with moving glare ----- */
  function initTilt() {
    if (reduced || !finePointer) return;
    $$('.tilt').forEach((el) => {
      let rect = null;
      el.addEventListener('pointerenter', () => { rect = el.getBoundingClientRect(); });
      el.addEventListener('pointermove', (e) => {
        if (!rect) rect = el.getBoundingClientRect();
        const px = clamp((e.clientX - rect.left) / rect.width, 0, 1);
        const py = clamp((e.clientY - rect.top) / rect.height, 0, 1);
        el.classList.add('is-tilting');
        el.style.setProperty('--ry', ((px - 0.5) * TILT_Y * 2).toFixed(2) + 'deg');
        el.style.setProperty('--rx', ((0.5 - py) * TILT_X * 2).toFixed(2) + 'deg');
        el.style.setProperty('--gx', (px * 100).toFixed(1) + '%');
        el.style.setProperty('--gy', (py * 100).toFixed(1) + '%');
      });
      el.addEventListener('pointerleave', () => {
        rect = null;
        el.classList.remove('is-tilting');
        el.style.setProperty('--rx', '0deg');
        el.style.setProperty('--ry', '0deg');
      });
    });
  }

  /* ----- magnetic buttons ----- */
  function initMagnetic() {
    if (reduced || !finePointer) return;
    $$('.magnetic').forEach((el) => {
      el.addEventListener('pointermove', (e) => {
        const r = el.getBoundingClientRect();
        const dx = (e.clientX - (r.left + r.width / 2)) * MAGNET_STRENGTH;
        const dy = (e.clientY - (r.top + r.height / 2)) * MAGNET_STRENGTH;
        el.style.setProperty('--bx', clamp(dx, -MAGNET_MAX, MAGNET_MAX).toFixed(1) + 'px');
        el.style.setProperty('--by', clamp(dy, -MAGNET_MAX, MAGNET_MAX).toFixed(1) + 'px');
      });
      el.addEventListener('pointerleave', () => {
        el.style.setProperty('--bx', '0px');
        el.style.setProperty('--by', '0px');
      });
    });
  }

  /* ----- trailing cursor ring (labels GRAB/DRAG come from CSS) ----- */
  function initCursor() {
    if (reduced || !finePointer) return;
    const ring = document.createElement('div');
    ring.className = 'cursor';
    ring.setAttribute('aria-hidden', 'true');
    document.body.appendChild(ring);
    const pos = { x: 0, y: 0, cx: 0, cy: 0, seen: false };
    window.addEventListener('pointermove', (e) => {
      pos.x = e.clientX;
      pos.y = e.clientY;
      if (!pos.seen) {
        pos.seen = true;
        pos.cx = pos.x;
        pos.cy = pos.y;
        ring.classList.add('is-visible');
      }
      ring.classList.toggle('is-link', Boolean(e.target.closest && e.target.closest('a, button, .chip, .flip, .cycle-card')));
    }, { passive: true });
    document.addEventListener('mouseleave', () => ring.classList.remove('is-visible'));
    document.addEventListener('mouseenter', () => { if (pos.seen) ring.classList.add('is-visible'); });
    let last = performance.now();
    const loop = (now) => {
      const steps = Math.min((now - last) / (1000 / 60), 3); // elapsed time in 60 fps frames
      last = now;
      const follow = 1 - Math.pow(0.8, steps);
      pos.cx += (pos.x - pos.cx) * follow;
      pos.cy += (pos.y - pos.cy) * follow;
      ring.style.translate = pos.cx.toFixed(1) + 'px ' + pos.cy.toFixed(1) + 'px';
      window.requestAnimationFrame(loop);
    };
    window.requestAnimationFrame(loop);
  }

  /* ----- 3D action-research cycle: cards shuffle front to back ----- */
  function initCycle() {
    const cards = $$('.cycle-card');
    if (!cards.length) return;
    let active = 0;
    let timer = null;
    const apply = () => cards.forEach((card, i) => {
      const n = (i - active + cards.length) % cards.length;
      card.style.setProperty('--n', String(n));
      card.classList.toggle('is-front', n === 0);
    });
    const play = () => {
      if (reduced) return;
      window.clearInterval(timer);
      timer = window.setInterval(() => { active = (active + 1) % cards.length; apply(); }, CYCLE_MS);
    };
    cards.forEach((card, i) => card.addEventListener('click', () => { active = i; apply(); }));
    const host = cards[0].parentElement;
    host.addEventListener('pointerenter', () => window.clearInterval(timer));
    host.addEventListener('pointerleave', play);
    apply();
    play();
  }

  /* ----- research filters ----- */
  function initFilters() {
    const chips = $$('.chip[data-filter]');
    const items = $$('[data-cat]');
    if (!chips.length) return;
    chips.forEach((chip) => chip.addEventListener('click', () => {
      const filter = chip.dataset.filter;
      chips.forEach((c) => {
        c.classList.toggle('is-active', c === chip);
        c.setAttribute('aria-pressed', String(c === chip));
      });
      items.forEach((item) => {
        const visible = filter === 'all' || item.dataset.cat === filter;
        item.hidden = !visible;
        if (!visible || reduced) return;
        item.classList.remove('pop-in');
        void item.offsetWidth; // restart the animation
        item.classList.add('pop-in');
      });
    }));
  }

  /* ----- team flip cards: tap / Enter to flip ----- */
  function initFlip() {
    $$('.flip').forEach((card) => {
      const toggle = () => card.classList.toggle('is-flipped');
      card.addEventListener('click', (e) => { if (!e.target.closest('a')) toggle(); });
      card.addEventListener('keydown', (e) => {
        if (e.target !== card) return; // let Enter on links inside the card work normally
        if (e.key !== 'Enter' && e.key !== ' ') return;
        e.preventDefault();
        toggle();
      });
    });
  }

  function initYear() {
    $$('[data-year]').forEach((el) => { el.textContent = String(new Date().getFullYear()); });
  }

  [initTransitions, initMenu, initScroll, initReveal, initTilt, initMagnetic, initCursor, initCycle, initFilters, initFlip, initYear]
    .forEach((init) => {
      try {
        init();
      } catch (err) {
        console.warn('[MARS Lab] ' + init.name + ' failed:', err);
      }
    });
})();
