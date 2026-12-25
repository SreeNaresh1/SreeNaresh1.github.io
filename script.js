(() => {
  const prefersReduced = window.matchMedia('(prefers-reduced-motion: reduce)').matches;

  // 1. Scroll progress bar, sticky header & timeline spine draw (works both directions)
  const scrollProgress = document.getElementById('scrollProgress');
  const siteHeader = document.getElementById('siteHeader');
  const timeline = document.getElementById('timeline');
  const timelineFill = document.getElementById('timelineFill');

  const updateScrollUI = () => {
    const doc = document.documentElement;
    const maxScroll = Math.max(doc.scrollHeight - window.innerHeight, 1);
    const ratio = Math.min(Math.max(window.scrollY / maxScroll, 0), 1);
    if (scrollProgress) scrollProgress.style.transform = `scaleX(${ratio})`;
    if (siteHeader) siteHeader.classList.toggle('scrolled', window.scrollY > 12);

    if (timeline && timelineFill) {
      const rect = timeline.getBoundingClientRect();
      const triggerStart = window.innerHeight * 0.78;
      const progress = Math.min(Math.max((triggerStart - rect.top) / Math.max(rect.height, 1), 0), 1);
      timelineFill.style.transform = `scaleY(${progress})`;
    }
  };

  // 2. Bidirectional clip-path reveal (reveals scrolling down, rewinds scrolling back up)
  const revealEls = Array.from(document.querySelectorAll('[data-reveal]'));
  const syncReveals = () => {
    if (prefersReduced) {
      revealEls.forEach((el) => el.classList.add('in-view'));
      return;
    }
    const vh = window.innerHeight;
    const enterBottom = vh * 0.96;
    const exitTop = -40;
    revealEls.forEach((el) => {
      if (el.classList.contains('hidden-card')) return;
      const rect = el.getBoundingClientRect();
      const visible = rect.top <= enterBottom && rect.bottom >= exitTop;
      el.classList.toggle('in-view', visible);
    });
  };

  // 3. Bidirectional counter animation on stats
  const statNums = Array.from(document.querySelectorAll('.stat-num[data-count]'));
  const activeTimers = new WeakMap();

  const animateCount = (el) => {
    const target = Number(el.dataset.count);
    const suffix = el.dataset.suffix || '';
    if (!Number.isFinite(target) || prefersReduced) {
      el.textContent = `${target}${suffix}`;
      return;
    }
    if (activeTimers.has(el)) cancelAnimationFrame(activeTimers.get(el));
    const startVal = target > 100 ? target - 28 : 0;
    const duration = 850;
    const start = performance.now();
    const tick = (now) => {
      const t = Math.min((now - start) / duration, 1);
      const eased = 1 - Math.pow(1 - t, 3);
      el.textContent = `${Math.round(startVal + (target - startVal) * eased)}${suffix}`;
      if (t < 1) {
        activeTimers.set(el, requestAnimationFrame(tick));
      } else {
        activeTimers.delete(el);
      }
    };
    activeTimers.set(el, requestAnimationFrame(tick));
  };

  const statState = new WeakMap();
  const syncStats = () => {
    if (prefersReduced) return;
    const vh = window.innerHeight;
    statNums.forEach((el) => {
      const rect = el.getBoundingClientRect();
      const visible = rect.top <= vh * 0.95 && rect.bottom >= 0;
      const prev = statState.get(el) || false;
      if (visible && !prev) {
        animateCount(el);
      } else if (!visible && prev) {
        const target = Number(el.dataset.count);
        const startVal = target > 100 ? target - 28 : 0;
        if (activeTimers.has(el)) cancelAnimationFrame(activeTimers.get(el));
        el.textContent = `${startVal}${el.dataset.suffix || ''}`;
      }
      statState.set(el, visible);
    });
  };

  let ticking = false;
  const onScroll = () => {
    if (ticking) return;
    ticking = true;
    requestAnimationFrame(() => {
      updateScrollUI();
      syncReveals();
      syncStats();
      ticking = false;
    });
  };

  window.addEventListener('scroll', onScroll, { passive: true });
  window.addEventListener('resize', onScroll, { passive: true });
  updateScrollUI();
  syncReveals();
  syncStats();

  // 4. Active nav section highlight
  const sections = document.querySelectorAll('main section[id]');
  const navLinks = document.querySelectorAll('.nav-links a');
  if ('IntersectionObserver' in window) {
    const navObs = new IntersectionObserver(
      (entries) => {
        entries.forEach((entry) => {
          if (entry.isIntersecting) {
            const id = entry.target.getAttribute('id');
            navLinks.forEach((link) => {
              link.classList.toggle('active', link.getAttribute('href') === `#${id}`);
            });
          }
        });
      },
      { rootMargin: '-35% 0px -55% 0px' }
    );
    sections.forEach((sec) => navObs.observe(sec));
  }

  // 5. Ambient cursor spotlight + per-card glow tracking
  const cursorGlow = document.getElementById('cursorGlow');
  if (!prefersReduced && window.matchMedia('(pointer: fine)').matches) {
    window.addEventListener(
      'pointermove',
      (e) => {
        if (cursorGlow) {
          cursorGlow.style.opacity = '1';
          cursorGlow.style.setProperty('--cx', `${e.clientX}px`);
          cursorGlow.style.setProperty('--cy', `${e.clientY}px`);
        }
      },
      { passive: true }
    );

    document.querySelectorAll('.spotlight').forEach((card) => {
      card.addEventListener('pointermove', (e) => {
        const rect = card.getBoundingClientRect();
        card.style.setProperty('--mx', `${e.clientX - rect.left}px`);
        card.style.setProperty('--my', `${e.clientY - rect.top}px`);
      });
    });
  }

  // 6. Hero terminal line reveal & replay
  const terminalLines = document.querySelectorAll('#heroTerminal .term-line');
  let termTimers = [];
  const playTerminal = () => {
    termTimers.forEach((id) => clearTimeout(id));
    termTimers = [];
    terminalLines.forEach((line) => line.classList.remove('shown'));
    terminalLines.forEach((line, idx) => {
      const delay = prefersReduced ? 0 : 420 + idx * 360;
      termTimers.push(setTimeout(() => line.classList.add('shown'), delay));
    });
  };
  playTerminal();

  const replayBtn = document.getElementById('replayTerminal');
  if (replayBtn) replayBtn.addEventListener('click', playTerminal);

  // Copy CLI command button
  const copyBtn = document.getElementById('copyCmd');
  if (copyBtn) {
    copyBtn.addEventListener('click', async () => {
      const cmd = copyBtn.dataset.cmd || '';
      try {
        await navigator.clipboard.writeText(cmd);
        copyBtn.textContent = 'Copied!';
        setTimeout(() => { copyBtn.textContent = 'Copy'; }, 1600);
      } catch {
        copyBtn.textContent = 'Select text';
        setTimeout(() => { copyBtn.textContent = 'Copy'; }, 1600);
      }
    });
  }

  // 7. Project category filter tabs
  const filterBtns = document.querySelectorAll('.filter-btn');
  const cards = document.querySelectorAll('#projectGrid .card');
  filterBtns.forEach((btn) => {
    btn.addEventListener('click', () => {
      const filter = btn.dataset.filter;
      filterBtns.forEach((b) => {
        const active = b === btn;
        b.classList.toggle('active', active);
        b.setAttribute('aria-selected', String(active));
      });
      cards.forEach((card) => {
        const cats = (card.dataset.category || '').trim().split(/\s+/);
        const match = filter === 'all' || cats.includes(filter);
        card.classList.toggle('hidden-card', !match);
        if (match) {
          card.classList.remove('in-view');
          void card.offsetWidth;
          card.classList.add('in-view');
        }
      });
      updateScrollUI();
    });
  });
})();
