/* Vice & Chisel: interactions and motion for every page.
   Stack: GSAP + ScrollTrigger, Lenis as the single smooth-scroll engine.
   Every module checks for its own elements, and the page stays complete
   without JS or under prefers-reduced-motion. */
(() => {
  const root = document.documentElement;
  const reduce = window.matchMedia('(prefers-reduced-motion: reduce)').matches;
  const hasGSAP = typeof window.gsap !== 'undefined' && typeof window.ScrollTrigger !== 'undefined';
  const motion = hasGSAP && !reduce;
  const finePointer = window.matchMedia('(hover: hover) and (pointer: fine)');

  window.__vcReady = true;
  if (!motion) root.classList.remove('js-motion');

  // Hero video: under reduced motion it stays on its poster frame.
  const heroVideo = document.querySelector('[data-hero-video]');
  if (heroVideo && reduce) { heroVideo.removeAttribute('autoplay'); heroVideo.pause(); }

  const $ = (s, c = document) => c.querySelector(s);
  const $$ = (s, c = document) => [...c.querySelectorAll(s)];

  // Split text into masked words, keeping inline <em>. The readable text stays
  // in an sr-only copy; the animated copy is aria-hidden.
  function splitWords(el, cls = 'w') {
    const label = el.textContent.replace(/\s+/g, ' ').trim();
    const out = document.createElement('span');
    out.setAttribute('aria-hidden', 'true');
    const walk = (node, target) => {
      node.childNodes.forEach((n) => {
        if (n.nodeType === 3) {
          n.textContent.split(/(\s+)/).forEach((part) => {
            if (!part) return;
            if (/^\s+$/.test(part)) { target.appendChild(document.createTextNode(' ')); return; }
            const w = document.createElement('span');
            w.className = cls;
            const inner = document.createElement('span');
            inner.textContent = part;
            w.appendChild(inner);
            target.appendChild(w);
          });
        } else if (n.nodeType === 1) {
          const clone = n.cloneNode(false);
          target.appendChild(clone);
          walk(n, clone);
        }
      });
    };
    walk(el, out);
    const sr = document.createElement('span');
    sr.className = 'sr-only';
    sr.textContent = label;
    el.replaceChildren(sr, out);
    return $$(`.${cls} > span`, out);
  }

  /* ---------- smooth scroll ---------- */
  let lenis = null;
  if (motion && typeof window.Lenis !== 'undefined') {
    lenis = new window.Lenis({ lerp: 0.1, wheelMultiplier: 0.9 });
    lenis.on('scroll', ScrollTrigger.update);
    gsap.ticker.add((t) => lenis.raf(t * 1000));
    gsap.ticker.lagSmoothing(0);
  }
  const scrollToTarget = (target) => {
    if (lenis) lenis.scrollTo(target, { offset: 0, duration: 1.4 });
    else target.scrollIntoView({ behavior: reduce ? 'auto' : 'smooth' });
  };
  // same-page anchors only
  $$('a[href*="#"]').forEach((a) => {
    a.addEventListener('click', (e) => {
      const url = new URL(a.href, location.href);
      if (url.pathname !== location.pathname || !url.hash) return;
      const target = $(url.hash);
      if (!target) return;
      e.preventDefault();
      closeMenu();
      scrollToTarget(target);
      history.replaceState(null, '', url.hash);
      target.setAttribute('tabindex', '-1');
      target.focus({ preventScroll: true });
    });
  });

  /* ---------- nav state ---------- */
  const nav = $('[data-nav]');
  const hero = $('[data-hero]');
  const dock = $('[data-dock]');
  const enquire = $('#enquire') || $('.cta');
  let lastY = window.scrollY;
  const onScroll = () => {
    const y = window.scrollY;
    const past = hero ? y > hero.offsetHeight - 90 : true;
    const dropOpen = !!$('.nav__item.is-open');
    nav.classList.toggle('is-solid', past);
    if (past && y > lastY + 4 && !document.body.classList.contains('menu-open') && !dropOpen) nav.classList.add('is-hidden');
    if (y < lastY - 4 || !past) nav.classList.remove('is-hidden');
    if (dock) {
      const nearEnd = enquire && enquire.getBoundingClientRect().top < window.innerHeight * 0.9;
      dock.classList.toggle('is-on', (hero ? y > hero.offsetHeight * 0.6 : y > 200) && !nearEnd);
    }
    lastY = y;
  };
  window.addEventListener('scroll', onScroll, { passive: true });
  onScroll();

  /* ---------- desktop dropdown ---------- */
  $$('[data-drop]').forEach((item) => {
    const btn = $('[data-drop-toggle]', item);
    const panel = $('.drop', item);
    const img = $('[data-drop-img]', item);
    const set = (open) => {
      item.classList.toggle('is-open', open);
      btn.setAttribute('aria-expanded', String(open));
    };
    btn.addEventListener('click', (e) => { e.stopPropagation(); set(!item.classList.contains('is-open')); });
    // keyboard: opening via focus keeps the panel open while focus is inside it
    item.addEventListener('focusout', (e) => { if (!item.contains(e.relatedTarget)) set(false); });
    item.addEventListener('keydown', (e) => {
      if (e.key === 'Escape' && item.classList.contains('is-open')) { set(false); btn.focus(); }
      if (e.key === 'ArrowDown' && document.activeElement === btn) { e.preventDefault(); set(true); $('.drop__list a', panel).focus(); }
    });
    // pointer leave closes a click-opened panel
    item.addEventListener('pointerleave', (e) => { if (e.pointerType === 'mouse') set(false); });
    document.addEventListener('click', (e) => { if (!item.contains(e.target)) set(false); });
    // hover preview image
    if (img) {
      $$('.drop__list a', panel).forEach((a) => {
        const swap = () => {
          if (!a.dataset.img || img.getAttribute('src') === a.dataset.img) return;
          const pre = new Image();
          pre.src = a.dataset.img;
          img.style.opacity = '0';
          const show = () => { img.src = a.dataset.img; img.style.opacity = '1'; };
          pre.decode ? pre.decode().then(show, show) : (pre.onload = show);
        };
        a.addEventListener('pointerenter', swap);
        a.addEventListener('focus', swap);
      });
    }
  });

  /* ---------- mobile menu ---------- */
  const menu = $('[data-menu]');
  const toggle = $('[data-menu-toggle]');
  function openMenu() {
    menu.hidden = false;
    toggle.setAttribute('aria-expanded', 'true');
    document.body.classList.add('menu-open');
    lenis && lenis.stop();
    document.body.style.overflow = 'hidden';
    if (motion) gsap.fromTo($$('.menu__nav > a, .menu__row', menu), { yPercent: 40, opacity: 0 }, { yPercent: 0, opacity: 1, stagger: 0.05, duration: 0.7, ease: 'expo.out' });
    $('a', menu).focus();
  }
  function closeMenu() {
    if (!menu || menu.hidden) return;
    menu.hidden = true;
    toggle.setAttribute('aria-expanded', 'false');
    document.body.classList.remove('menu-open');
    document.body.style.overflow = '';
    lenis && lenis.start();
  }
  if (menu && toggle) {
    toggle.addEventListener('click', () => (menu.hidden ? openMenu() : closeMenu()));
    document.addEventListener('keydown', (e) => {
      if (e.key === 'Escape' && !menu.hidden) { closeMenu(); toggle.focus(); }
    });
    window.matchMedia('(min-width: 961px)').addEventListener('change', (m) => m.matches && closeMenu());
    $$('[data-sub-toggle]', menu).forEach((b) => {
      const sub = document.getElementById(b.getAttribute('aria-controls'));
      // open the sub-list by default when we are on one of its pages
      if ($('[aria-current="page"]', sub)) { sub.hidden = false; b.setAttribute('aria-expanded', 'true'); }
      b.addEventListener('click', () => {
        const open = b.getAttribute('aria-expanded') !== 'true';
        b.setAttribute('aria-expanded', String(open));
        sub.hidden = !open;
        if (open && motion) gsap.from($$('li', sub), { x: -12, opacity: 0, stagger: 0.04, duration: 0.5, ease: 'power3.out' });
      });
    });
  }

  /* ---------- enquiry form (Netlify Forms) ---------- */
  const form = $('[data-form]');
  if (form) {
    const status = $('[data-form-status]', form);
    const btn = $('button[type="submit"]', form);
    // preselect project type from ?type=
    const pre = new URLSearchParams(location.search).get('type');
    if (pre) {
      const radio = $$('input[name="type"]', form).find((r) => r.value.toLowerCase() === pre.toLowerCase());
      if (radio) radio.checked = true;
    }
    const checks = [
      ['name', (v) => v.trim().length > 1, 'e-name'],
      ['email', (v) => /^[^\s@]+@[^\s@]+\.[^\s@]{2,}$/.test(v.trim()), 'e-email'],
      ['message', (v) => v.trim().length > 4, 'e-msg'],
    ];
    const validate = (only) => {
      let firstBad = null;
      checks.forEach(([name, ok, errId]) => {
        if (only && only !== name) return;
        const input = form.elements[name];
        const good = ok(input.value);
        input.closest('.field').classList.toggle('is-invalid', !good);
        input.setAttribute('aria-invalid', String(!good));
        if (!good) input.setAttribute('aria-describedby', errId); else input.removeAttribute('aria-describedby');
        if (!good && !firstBad) firstBad = input;
      });
      return firstBad;
    };
    checks.forEach(([name]) => {
      const input = form.elements[name];
      input.addEventListener('blur', () => input.value && validate(name));
      input.addEventListener('input', () => input.closest('.field').classList.contains('is-invalid') && validate(name));
    });
    form.addEventListener('submit', async (e) => {
      e.preventDefault();
      status.className = 'form__status';
      const bad = validate();
      if (bad) { bad.focus(); status.textContent = 'Please check the highlighted fields.'; return; }
      btn.disabled = true;
      $('.btn__label', btn).textContent = 'Sending…';
      try {
        const local = /^(localhost|127\.0\.0\.1|\[::1\])$/.test(location.hostname) || location.protocol === 'file:';
        if (local) {
          await new Promise((r) => setTimeout(r, 600));
          status.textContent = 'Preview only: the form sends once the site is live on Netlify.';
          status.classList.add('is-ok');
          return;
        }
        const res = await fetch('/', {
          method: 'POST',
          headers: { 'Content-Type': 'application/x-www-form-urlencoded' },
          body: new URLSearchParams(new FormData(form)).toString(),
        });
        if (!res.ok) throw new Error(String(res.status));
        location.assign('/thank-you/');
      } catch {
        status.textContent = 'Something went wrong sending that. Please try again, or message us on Facebook.';
      } finally {
        btn.disabled = false;
        $('.btn__label', btn).textContent = 'Send enquiry';
      }
    });
  }

  /* ---------- hairline tool icons draw themselves in when their grid scrolls into view ---------- */
  const drawables = $$('[data-draw]');
  if (drawables.length) {
    if (motion && 'IntersectionObserver' in window) {
      const io = new IntersectionObserver((entries) => entries.forEach((e) => {
        if (!e.isIntersecting) return;
        io.unobserve(e.target);
        e.target.classList.add('is-drawn');
        // Web Animations API: draws each stroke from 0 to full length, staggered per item.
        $$('.opt', e.target).forEach((opt, i) => {
          $$('.tool [pathLength]', opt).forEach((shape) => {
            const a = shape.animate(
              [{ strokeDashoffset: 1 }, { strokeDashoffset: 0 }],
              { duration: 1600, delay: 200 + i * 120, easing: 'cubic-bezier(.65, 0, .35, 1)', fill: 'forwards' }
            );
            a.onfinish = () => { shape.style.strokeDashoffset = '0'; a.cancel(); };
          });
        });
      }), { rootMargin: '0px 0px -15% 0px' });
      drawables.forEach((d) => io.observe(d));
    } else drawables.forEach((d) => { d.classList.add('is-drawn'); $$('.tool [pathLength]', d).forEach((x) => { x.style.strokeDashoffset = '0'; }); });
  }

  /* ---------- booking-request calendar (our own; sends through Netlify Forms) ----------
     Rules come from site.config.json (booking.requests) via data-config. The plain date and time
     fields stay in the form and carry the values, so the form still works without JS. */
  $$('[data-booker]').forEach((bf) => {
    let cfg;
    try { cfg = JSON.parse(bf.dataset.config || '{}'); } catch { return; }
    const cal = $('[data-cal]', bf), slotsEl = $('[data-slots]', bf), picked = $('[data-picked]', bf);
    const dateIn = bf.elements.date, timeIn = bf.elements.time;
    const whenErr = $('[data-when-err]', bf), status = $('[data-booker-status]', bf), btn = $('button[type="submit"]', bf);

    /* Photos of the room: up to 3, shrunk in the browser (Netlify caps a submission at 8 MB),
       shown as removable thumbnails, and sent as photo1..photo3 with the booking. */
    const MAX_PHOTOS = 3, MAX_TOTAL = 7.5 * 1024 * 1024;
    const photoBox = $('[data-photos]', bf);
    const photos = []; // { blob, name, url }
    const photoErr = photoBox && $('[data-photos-err]', photoBox);
    const shrink = async (file) => {
      try {
        const bmp = await createImageBitmap(file);
        const scale = Math.min(1, 2000 / Math.max(bmp.width, bmp.height));
        const c = document.createElement('canvas');
        c.width = Math.round(bmp.width * scale); c.height = Math.round(bmp.height * scale);
        c.getContext('2d').drawImage(bmp, 0, 0, c.width, c.height);
        bmp.close?.();
        const blob = await new Promise((r) => c.toBlob(r, 'image/jpeg', 0.82));
        return blob ? { blob, name: file.name.replace(/\.[^.]+$/, '') + '.jpg' } : null;
      } catch {
        // could not decode (e.g. HEIC outside Safari): send the original if it is small enough
        return file.size <= 4 * 1024 * 1024 ? { blob: file, name: file.name } : null;
      }
    };
    const renderPhotos = () => {
      const listEl = $('[data-photos-list]', photoBox);
      listEl.replaceChildren(...photos.map((ph, i) => {
        const li = document.createElement('li'); li.className = 'photos__item';
        const img = document.createElement('img'); img.src = ph.url; img.alt = `Photo ${i + 1}`;
        const rm = document.createElement('button'); rm.type = 'button'; rm.className = 'photos__rm';
        rm.setAttribute('aria-label', `Remove photo ${i + 1}`); rm.innerHTML = '<span aria-hidden="true">&times;</span>';
        rm.addEventListener('click', () => { URL.revokeObjectURL(ph.url); photos.splice(i, 1); renderPhotos(); $('[data-photos-pick]', photoBox).focus(); });
        li.append(img, rm); return li;
      }));
      $('[data-photos-add]', photoBox).hidden = photos.length >= MAX_PHOTOS;
    };
    if (photoBox && 'createImageBitmap' in window) {
      $('[data-photos-plain]', photoBox).hidden = true;
      $('[data-photos-ui]', photoBox).hidden = false;
      $('[data-photos-pick]', photoBox).addEventListener('change', async (e) => {
        const picked = [...e.target.files]; e.target.value = '';
        photoErr.textContent = ''; photoBox.classList.remove('is-invalid');
        const room = MAX_PHOTOS - photos.length;
        if (picked.length > room) photoErr.textContent = `Up to ${MAX_PHOTOS} photos, so we've kept the first ${room}.`;
        for (const f of picked.slice(0, room)) {
          if (!/^image\//.test(f.type) && !/\.(heic|heif)$/i.test(f.name)) { photoErr.textContent = `${f.name} isn't a photo.`; continue; }
          const out = await shrink(f);
          if (!out) { photoErr.textContent = `We couldn't read ${f.name}. Try a JPG or PNG.`; continue; }
          const total = photos.reduce((t, ph) => t + ph.blob.size, 0) + out.blob.size;
          if (total > MAX_TOTAL) { photoErr.textContent = 'Those photos are too large together. Try fewer.'; break; }
          photos.push({ ...out, url: URL.createObjectURL(out.blob) });
        }
        if (photoErr.textContent) photoBox.classList.add('is-invalid');
        renderPhotos();
      });
    }
    if (!cal || !dateIn || !timeIn) return;

    const iso = (d) => `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`;
    const addDays = (d, n) => new Date(d.getFullYear(), d.getMonth(), d.getDate() + n);
    const today = new Date(); today.setHours(0, 0, 0, 0);
    const first = addDays(today, cfg.minNoticeDays ?? 2);
    const last = addDays(today, (cfg.weeksAhead ?? 8) * 7);
    const days = new Set(cfg.days || [1, 2, 3, 4, 5, 6]);
    const closed = new Set(cfg.closed || []);
    const times = cfg.times || [];
    const open = (d) => d >= first && d <= last && days.has(d.getDay()) && !closed.has(iso(d));
    const fmtDay = new Intl.DateTimeFormat('en-GB', { weekday: 'long', day: 'numeric', month: 'long' });
    const fmtMonth = new Intl.DateTimeFormat('en-GB', { month: 'long', year: 'numeric' });
    const fmtTime = (t) => { const [h, m] = t.split(':').map(Number); return `${h % 12 || 12}${m ? ':' + String(m).padStart(2, '0') : ''}${h < 12 ? 'am' : 'pm'}`; };

    let firstOpen = first; while (!open(firstOpen) && firstOpen <= last) firstOpen = addDays(firstOpen, 1);
    if (firstOpen > last) return; // nothing bookable: leave the plain fields in place
    let view = new Date(firstOpen.getFullYear(), firstOpen.getMonth(), 1);
    let sel = null, selTime = '', focusDay = firstOpen;
    const minView = new Date(firstOpen.getFullYear(), firstOpen.getMonth(), 1);
    const maxView = new Date(last.getFullYear(), last.getMonth(), 1);

    // swap the plain fields for the calendar
    $$('[data-plain]', bf).forEach((el) => { el.hidden = true; });
    cal.hidden = false; slotsEl.hidden = false;
    dateIn.required = false; timeIn.required = false;
    dateIn.value = ''; timeIn.value = '';

    const summary = () => {
      picked.textContent = sel && selTime ? `${fmtDay.format(sel)} at ${fmtTime(selTime)}` : sel ? `${fmtDay.format(sel)}. Now choose a time.` : '';
      picked.classList.toggle('is-set', !!(sel && selTime));
      if (sel && selTime) bf.classList.remove('is-when-invalid');
      if (!status.classList.contains('is-ok')) status.textContent = '';
    };

    const renderSlots = () => {
      slotsEl.replaceChildren();
      if (!sel) { const h = document.createElement('p'); h.className = 'slots__hint'; h.textContent = 'Pick a day to see times.'; slotsEl.append(h); return; }
      times.forEach((t) => {
        const b = document.createElement('button');
        b.type = 'button'; b.className = 'slot'; b.textContent = fmtTime(t);
        b.setAttribute('aria-pressed', String(t === selTime));
        b.addEventListener('click', () => { selTime = t; timeIn.value = t; renderSlots(); summary(); $('.slot[aria-pressed="true"]', slotsEl)?.focus(); });
        slotsEl.append(b);
      });
    };

    const render = (focus) => {
      const y = view.getFullYear(), m = view.getMonth();
      const head = document.createElement('div'); head.className = 'cal__head';
      const prev = document.createElement('button'); prev.type = 'button'; prev.className = 'cal__nav'; prev.setAttribute('aria-label', 'Previous month'); prev.innerHTML = '<span aria-hidden="true">&larr;</span>';
      const next = document.createElement('button'); next.type = 'button'; next.className = 'cal__nav'; next.setAttribute('aria-label', 'Next month'); next.innerHTML = '<span aria-hidden="true">&rarr;</span>';
      prev.disabled = view <= minView; next.disabled = view >= maxView;
      prev.addEventListener('click', () => { view = new Date(y, m - 1, 1); render(); });
      next.addEventListener('click', () => { view = new Date(y, m + 1, 1); render(); });
      const title = document.createElement('p'); title.className = 'cal__month'; title.setAttribute('aria-live', 'polite'); title.textContent = fmtMonth.format(view);
      head.append(prev, title, next);

      const grid = document.createElement('div'); grid.className = 'cal__grid'; grid.setAttribute('role', 'group'); grid.setAttribute('aria-labelledby', 'b-day-label');
      ['Mo', 'Tu', 'We', 'Th', 'Fr', 'Sa', 'Su'].forEach((w) => { const c = document.createElement('span'); c.className = 'cal__wd'; c.setAttribute('aria-hidden', 'true'); c.textContent = w; grid.append(c); });
      const lead = (new Date(y, m, 1).getDay() + 6) % 7;
      for (let i = 0; i < lead; i++) grid.append(Object.assign(document.createElement('span'), { className: 'cal__pad' }));
      const inMonth = (d) => d.getMonth() === m && d.getFullYear() === y;
      if (!inMonth(focusDay) || !open(focusDay)) {
        focusDay = sel && inMonth(sel) ? sel : null;
        for (let d = new Date(y, m, 1); !focusDay && inMonth(d); d = addDays(d, 1)) if (open(d)) focusDay = d;
      }
      for (let d = new Date(y, m, 1); inMonth(d); d = addDays(d, 1)) {
        const day = new Date(d);
        const b = document.createElement('button');
        b.type = 'button'; b.className = 'cal__day'; b.textContent = String(day.getDate());
        b.dataset.iso = iso(day);
        b.setAttribute('aria-label', fmtDay.format(day) + (open(day) ? '' : ', unavailable'));
        if (iso(day) === iso(today)) b.classList.add('is-today');
        if (!open(day)) { b.disabled = true; } else {
          b.setAttribute('aria-pressed', String(!!sel && iso(sel) === iso(day)));
          b.tabIndex = focusDay && iso(focusDay) === iso(day) ? 0 : -1;
          b.addEventListener('click', () => {
            sel = day; focusDay = day; dateIn.value = iso(day);
            if (selTime && !times.includes(selTime)) { selTime = ''; timeIn.value = ''; }
            render(true); renderSlots(); summary();
          });
        }
        grid.append(b);
      }
      // arrow keys move between open days (crossing months where allowed)
      grid.addEventListener('keydown', (e) => {
        const step = { ArrowLeft: -1, ArrowRight: 1, ArrowUp: -7, ArrowDown: 7 }[e.key];
        if (!step || !focusDay) return;
        e.preventDefault();
        let d = addDays(focusDay, step);
        while (d >= first && d <= last && !open(d)) d = addDays(d, step > 0 ? 1 : -1);
        if (!open(d)) return;
        focusDay = d;
        if (!inMonth(d)) view = new Date(d.getFullYear(), d.getMonth(), 1);
        render(true);
      });
      cal.replaceChildren(head, grid);
      if (focus) $(`.cal__day[data-iso="${iso(focusDay)}"]`, cal)?.focus();
    };

    render(); renderSlots();

    // validation + send (same Netlify pattern as the enquiry form)
    const checks = [
      ['name', (v) => v.trim().length > 1, 'e-b-name'],
      ['phone', (v) => v.replace(/\D/g, '').length >= 10, 'e-b-phone'],
      ['email', (v) => !v.trim() || /^[^\s@]+@[^\s@]+\.[^\s@]{2,}$/.test(v.trim()), 'e-b-email'],
    ];
    const validate = () => {
      let bad = null;
      if (!dateIn.value || !timeIn.value) { bf.classList.add('is-when-invalid'); bad = cal; }
      checks.forEach(([n, ok, errId]) => {
        const input = bf.elements[n]; const good = ok(input.value);
        input.closest('.field').classList.toggle('is-invalid', !good);
        input.setAttribute('aria-invalid', String(!good));
        if (!good) input.setAttribute('aria-describedby', errId); else input.removeAttribute('aria-describedby');
        if (!good && !bad) bad = input;
      });
      return bad;
    };
    checks.forEach(([n]) => bf.elements[n].addEventListener('input', (e) => { if (e.target.closest('.field').classList.contains('is-invalid')) { validate(); if (!$('.is-invalid', bf) && !bf.classList.contains('is-when-invalid')) status.textContent = ''; } }));
    bf.addEventListener('submit', async (e) => {
      e.preventDefault();
      status.className = 'form__status'; status.textContent = '';
      const bad = validate();
      if (bad) {
        status.textContent = 'Please check the highlighted parts.';
        (bad === cal ? ($('.cal__day[tabindex="0"]', cal) || cal) : bad).focus();
        return;
      }
      btn.disabled = true; $('.btn__label', btn).textContent = 'Sending…';
      const when = `${fmtDay.format(sel)} at ${fmtTime(selTime)}`;
      try {
        if (/^(localhost|127\.0\.0\.1|\[::1\])$/.test(location.hostname) || location.protocol === 'file:') {
          await new Promise((r) => setTimeout(r, 600));
          status.textContent = `Preview only: on the live site this requests ${when}${photos.length ? ` with ${photos.length} photo${photos.length > 1 ? 's' : ''}` : ''}.`; status.classList.add('is-ok');
          return;
        }
        const data = new FormData(bf); data.set('when', when);
        // multipart, so photos travel with the booking (no Content-Type header: the browser sets the boundary)
        ['photo1', 'photo2', 'photo3'].forEach((n) => data.delete(n));
        photos.forEach((ph, i) => data.append(`photo${i + 1}`, ph.blob, ph.name));
        const res = await fetch('/', { method: 'POST', body: data });
        if (!res.ok) throw new Error(String(res.status));
        location.assign(`/thank-you/?booked=${encodeURIComponent(when)}`);
      } catch {
        status.textContent = 'Something went wrong sending that. Please try again, or call us.';
      } finally {
        btn.disabled = false; $('.btn__label', btn).textContent = 'Request this slot';
      }
    });
  });

  /* ---------- thank-you page: booking variant ---------- */
  const booked = new URLSearchParams(location.search).get('booked');
  const thanks = $('[data-thanks]');
  if (booked && thanks) {
    $('[data-thanks-eyebrow]', thanks).textContent = 'Request received';
    $('[data-thanks-title]', thanks).innerHTML = 'Thank you. <em>We&rsquo;ll confirm your slot.</em>';
    $('[data-thanks-body]', thanks).textContent = `You asked for ${booked.slice(0, 80)}. We'll call or WhatsApp you shortly to confirm it, or to suggest another time if that one has gone.`;
  }

  /* ---------- services list: bevel gauges swing open when the list scrolls into view ---------- */
  const svcGauges = $('.svc');
  if (svcGauges && $('.bevel', svcGauges)) {
    if (motion && 'IntersectionObserver' in window) {
      const gio = new IntersectionObserver((es) => { if (es.some((e) => e.isIntersecting)) { svcGauges.classList.add('is-set'); gio.disconnect(); } }, { rootMargin: '0px 0px -15% 0px' });
      gio.observe(svcGauges);
    } else svcGauges.classList.add('is-set');
  }

  /* ---------- measuring-tape section markers pay out when they scroll into view ---------- */
  const tapes = $$('.eyebrow__tape');
  if (tapes.length) {
    if (motion && 'IntersectionObserver' in window) {
      const tio = new IntersectionObserver((entries) => entries.forEach((e) => {
        if (e.isIntersecting) { e.target.classList.add('is-taped'); tio.unobserve(e.target); }
      }), { rootMargin: '0px 0px -10% 0px' });
      tapes.forEach((t) => tio.observe(t));
    } else tapes.forEach((t) => t.classList.add('is-taped'));
  }

  /* ---------- Google reviews ----------
     data-reviews="static": reviews were written into the page at build time (site.config.json).
     data-reviews="live":   fetched from /api/reviews (Netlify function + Places API). */
  const rvSection = $('[data-reviews]');
  if (rvSection) {
    const list = $('[data-rv-list]', rvSection);
    const setStars = (el, value) => {
      el.style.setProperty('--v', `${Math.max(0, Math.min(5, value)) * 20}%`);
      el.setAttribute('aria-label', `Rated ${value} out of 5`);
    };
    const readMore = (li) => {
      const q = $('.rv__text', li), more = $('.rv__more', li);
      more.addEventListener('click', () => {
        const open = li.classList.toggle('is-open');
        more.textContent = open ? 'Show less' : 'Read more';
        rvSection.dispatchEvent(new CustomEvent('rv:toggle'));
      });
      return () => { more.hidden = !(q.scrollHeight > q.clientHeight + 2) && !li.classList.contains('is-open'); };
    };

    /* Auto slideshow: a slow, endless drift to the left. Pauses on hover, keyboard focus,
       an open review, the pause button, while dragging, when off screen or the tab is hidden.
       Under reduced motion it stays a normal swipeable row with arrows. */
    const marquee = () => {
      const rail = $('.reviews__rail', rvSection);
      const nav = $('.reviews__nav', rvSection);
      const pauseBtn = $('[data-rv-pause]', rvSection);
      const originals = $$('.rv', list);
      if (originals.length < 2) return false;
      rail.classList.add('is-marquee');
      rail.after(nav); // keep the controls inside the page margins while the rail runs edge to edge
      // copies fill the loop; hidden from screen readers and the tab order
      const copyChecks = [];
      const setWidth = () => originals.at(-1).offsetLeft + originals.at(-1).offsetWidth - originals[0].offsetLeft + parseFloat(getComputedStyle(list).columnGap || 24);
      const fill = () => {
        let copies = $$('.rv[data-rv-copy]', list).length / originals.length;
        while ((copies + 1) * setWidth() < rail.offsetWidth + setWidth() || copies < 1) {
          originals.forEach((li) => {
            const c = li.cloneNode(true);
            c.dataset.rvCopy = '';
            c.setAttribute('aria-hidden', 'true');
            c.classList.remove('is-open');
            $$('a, button', c).forEach((el) => el.setAttribute('tabindex', '-1'));
            list.append(c);
            copyChecks.push(readMore(c));
          });
          copies += 1;
        }
      };
      fill();
      requestAnimationFrame(() => copyChecks.forEach((c) => c()));
      const speed = () => (innerWidth < 700 ? 26 : 34); // px per second
      let x = 0, nudge = 0, last = 0, raf = 0, visible = false;
      let hovered = false, focused = false, userPaused = false, dragging = false, holdUntil = 0;
      const anyOpen = () => !!$('.rv.is-open', list);
      const paused = () => hovered || focused || userPaused || dragging || anyOpen() || performance.now() < holdUntil;
      const wrapX = () => { const w = setWidth(); if (w > 0) { while (-x >= w) x += w; while (x > 0) x -= w; } };
      const frame = (t) => {
        const dt = Math.min(0.05, (t - (last || t)) / 1000); last = t;
        if (!paused()) x -= speed() * dt;
        if (Math.abs(nudge) > 0.5) { const step = nudge * Math.min(1, dt * 7); x += step; nudge -= step; } else nudge = 0;
        wrapX();
        list.style.transform = `translate3d(${x.toFixed(2)}px,0,0)`;
        raf = requestAnimationFrame(frame);
      };
      const run = () => { if (!raf && visible && !document.hidden) { last = 0; raf = requestAnimationFrame(frame); } };
      const stop = () => { cancelAnimationFrame(raf); raf = 0; };
      new IntersectionObserver((es) => { visible = es.some((e) => e.isIntersecting); visible ? run() : stop(); }).observe(rail);
      document.addEventListener('visibilitychange', () => (document.hidden ? stop() : run()));

      if (finePointer.matches) {
        rail.addEventListener('pointerenter', (e) => { if (e.pointerType === 'mouse') hovered = true; });
        rail.addEventListener('pointerleave', () => { hovered = false; });
      }
      rail.addEventListener('focusin', () => { focused = true; });
      rail.addEventListener('focusout', (e) => { if (!rail.contains(e.relatedTarget)) focused = false; });
      rvSection.addEventListener('rv:toggle', () => { holdUntil = performance.now() + 1200; });

      // drag / swipe sideways; vertical page scrolling still works (touch-action: pan-y)
      let startX = 0, startPos = 0, moved = false;
      rail.addEventListener('pointerdown', (e) => {
        if (e.button !== 0 || e.target.closest('button, a')) return;
        dragging = true; moved = false; startX = e.clientX; startPos = x; nudge = 0;
        rail.setPointerCapture(e.pointerId); rail.classList.add('is-dragging');
      });
      rail.addEventListener('pointermove', (e) => {
        if (!dragging) return;
        const dx = e.clientX - startX;
        if (Math.abs(dx) > 4) moved = true;
        x = startPos + dx;
      });
      const endDrag = () => { if (!dragging) return; dragging = false; rail.classList.remove('is-dragging'); holdUntil = performance.now() + 2500; };
      rail.addEventListener('pointerup', endDrag);
      rail.addEventListener('pointercancel', endDrag);
      rail.addEventListener('click', (e) => { if (moved) { e.preventDefault(); e.stopPropagation(); moved = false; } }, true);

      const step = () => (originals[0].offsetWidth || 320) + parseFloat(getComputedStyle(list).columnGap || 24);
      $('[data-rv-prev]', rvSection).addEventListener('click', () => { nudge += step(); holdUntil = performance.now() + 2500; });
      $('[data-rv-next]', rvSection).addEventListener('click', () => { nudge -= step(); holdUntil = performance.now() + 2500; });
      pauseBtn.hidden = false;
      pauseBtn.addEventListener('click', () => {
        userPaused = !userPaused;
        pauseBtn.setAttribute('aria-pressed', String(userPaused));
        pauseBtn.setAttribute('aria-label', userPaused ? 'Play the moving reviews' : 'Pause the moving reviews');
        pauseBtn.classList.toggle('is-paused', userPaused);
      });
      window.addEventListener('resize', () => { fill(); copyChecks.forEach((c) => c()); wrapX(); });
      return true;
    };

    const wire = () => {
      const checks = $$('.rv', list).map(readMore);
      const moving = !reduce && marquee();
      // "Read more" only where the text is clamped (measured after the layout settles)
      requestAnimationFrame(() => checks.forEach((c) => c()));
      if (!moving) {
        const step = () => ($('.rv', list)?.offsetWidth || 320) + 24;
        $('[data-rv-prev]', rvSection).addEventListener('click', () => list.scrollBy({ left: -step(), behavior: reduce ? 'auto' : 'smooth' }));
        $('[data-rv-next]', rvSection).addEventListener('click', () => list.scrollBy({ left: step(), behavior: reduce ? 'auto' : 'smooth' }));
      }
      if (motion) {
        gsap.from($$('.rv', list), { opacity: 0, y: 40, duration: 1, stagger: 0.06, ease: 'expo.out', scrollTrigger: { trigger: list, start: 'top 90%', once: true } });
        ScrollTrigger.refresh();
      }
    };

    if (rvSection.dataset.reviews === 'static') {
      wire();
    } else {
      const render = (data) => {
        if (!data || !data.reviews || !data.reviews.length) return;
        $('[data-rv-rating]', rvSection).textContent = Number(data.rating).toFixed(1);
        setStars($('[data-rv-stars]', rvSection), Number(data.rating));
        $('[data-rv-count]', rvSection).textContent = `${data.count} Google review${data.count === 1 ? '' : 's'}`;
        $('.reviews__score', rvSection).hidden = false;
        const all = $('[data-rv-all]', rvSection);
        if (data.url) { all.href = data.url; all.hidden = false; }
        const write = $('[data-rv-write]', rvSection);
        if (data.writeUrl) { write.href = data.writeUrl; write.hidden = false; }
        data.reviews.forEach((r) => {
          // built with textContent: review text is third-party content
          const li = document.createElement('li');
          li.className = 'rv';
          const stars = document.createElement('span');
          stars.className = 'stars';
          stars.setAttribute('role', 'img');
          stars.innerHTML = '<span class="stars__fill"></span>';
          setStars(stars, r.rating);
          const q = document.createElement('blockquote');
          q.className = 'rv__text';
          q.textContent = r.text;
          const more = document.createElement('button');
          more.type = 'button';
          more.className = 'rv__more';
          more.textContent = 'Read more';
          more.hidden = true;
          const by = document.createElement('footer');
          by.className = 'rv__by';
          if (r.photo) {
            const img = document.createElement('img');
            img.src = r.photo; img.alt = ''; img.width = 40; img.height = 40;
            img.loading = 'lazy'; img.referrerPolicy = 'no-referrer';
            img.addEventListener('error', () => img.remove());
            by.appendChild(img);
          }
          const who = document.createElement('span');
          const name = document.createElement(r.authorUrl ? 'a' : 'span');
          name.className = 'rv__name';
          name.textContent = r.author;
          if (r.authorUrl) { name.href = r.authorUrl; name.target = '_blank'; name.rel = 'noopener'; }
          const when = document.createElement('small');
          when.textContent = r.when;
          who.append(name, when);
          by.appendChild(who);
          li.append(stars, q, more, by);
          list.appendChild(li);
        });
        rvSection.hidden = false;
        wire();
      };
      const load = () => fetch('/api/reviews', { headers: { Accept: 'application/json' } })
        .then((r) => (r.ok ? r.json() : null)).then(render).catch(() => {});
      if ('IntersectionObserver' in window) {
        const anchor = rvSection.previousElementSibling || rvSection.parentElement;
        const io = new IntersectionObserver((entries) => {
          if (entries.some((e) => e.isIntersecting)) { io.disconnect(); load(); }
        }, { rootMargin: '800px 0px' });
        io.observe(anchor);
      } else load();
    }
  }

  if (!motion) return;

  /* ==================== MOTION ==================== */
  gsap.registerPlugin(ScrollTrigger);
  const mm = gsap.matchMedia();

  /* ---------- hero intro (home and inner pages) ---------- */
  const heroTitle = $('[data-hero-title]');
  if (hero && heroTitle) {
    const heroMedia = $('[data-hero-media]', hero);
    const heroImg = heroMedia && $('img, video', heroMedia);
    const words = splitWords(heroTitle);
    gsap.set(words, { yPercent: 110 });
    gsap.set($$('[data-hero-fade]', hero), { y: 14 });
    heroTitle.classList.add('is-split');
    const big = hero.classList.contains('hero');
    const tl = gsap.timeline({ defaults: { ease: 'expo.out' } });
    if (heroMedia) {
      tl.fromTo(heroMedia, { clipPath: big ? 'inset(12% 8% 12% 8%)' : 'inset(0% 0% 18% 0%)' }, { clipPath: 'inset(0% 0% 0% 0%)', duration: big ? 1.8 : 1.4, ease: 'expo.inOut' }, 0)
        .fromTo(heroImg, { scale: 1.25 }, { scale: 1.06, duration: 2.4 }, 0);
    }
    tl.to(words, { yPercent: 0, duration: 1.3, stagger: 0.06 }, big ? 0.7 : 0.45)
      .to($$('[data-blade]', hero), { scaleX: 1, duration: 1.4, ease: 'expo.inOut' }, big ? 0.9 : 0.6)
      .to($$('[data-hero-fade]', hero), { opacity: 1, y: 0, duration: 1, stagger: 0.08, ease: 'power2.out' }, big ? 1.25 : 0.8)
      // Navbar slides in as part of the intro. CSS keeps it hidden from the first paint
      // (.js-motion .nav:not(.is-in)), so it never flashes before the scripts arrive.
      .add(() => nav.classList.add('is-in'), big ? 1.1 : 0.5);

    // Walk-in: a slow push forward while the view travels left to right, like stepping into the kitchen.
    // Runs on the photo only; a real video already carries its own camera move.
    const walk = $('[data-hero-walk]', hero);
    if (walk && !$('video', walk)) {
      const stroll = gsap.timeline({ repeat: -1, yoyo: true, delay: 1.2 })
        .fromTo(walk, { xPercent: 5.5, scale: 1 }, { xPercent: -5.5, scale: 1.1, duration: 22, ease: 'sine.inOut' });
      ScrollTrigger.create({ trigger: hero, start: 'top top', end: 'bottom top', onLeave: () => stroll.pause(), onEnterBack: () => stroll.resume() });
    }
    if (heroVideo) {
      ScrollTrigger.create({ trigger: hero, start: 'top top', end: 'bottom top', onLeave: () => heroVideo.pause(), onEnterBack: () => heroVideo.play().catch(() => {}) });
    }

    if (heroImg) gsap.to(heroImg, { yPercent: 12, ease: 'none', scrollTrigger: { trigger: hero, start: 'top top', end: 'bottom top', scrub: true } });
    const inner = $('.hero__inner, .phero__inner', hero);
    if (inner) gsap.to(inner, { yPercent: -18, opacity: 0.2, ease: 'none', scrollTrigger: { trigger: hero, start: '30% top', end: 'bottom top', scrub: true } });

    if (heroMedia) {
      mm.add('(hover: hover) and (pointer: fine)', () => {
        const xTo = gsap.quickTo(heroMedia, 'x', { duration: 1.4, ease: 'power3.out' });
        const yTo = gsap.quickTo(heroMedia, 'y', { duration: 1.4, ease: 'power3.out' });
        const move = (e) => { xTo((e.clientX / innerWidth - 0.5) * -18); yTo((e.clientY / innerHeight - 0.5) * -12); };
        const reset = () => { xTo(0); yTo(0); };
        hero.addEventListener('pointermove', move);
        hero.addEventListener('pointerleave', reset);
        window.addEventListener('blur', reset);
        return () => { hero.removeEventListener('pointermove', move); hero.removeEventListener('pointerleave', reset); window.removeEventListener('blur', reset); };
      });
    }
  } else {
    // pages without a hero still reveal their fade-ins
    nav.classList.add('is-in');
    gsap.to('[data-hero-fade]', { opacity: 1, y: 0, duration: 0.8 });
    gsap.set('[data-blade]', { scaleX: 1 });
  }

  /* ---------- headings ---------- */
  $$('[data-split]').forEach((h) => {
    const words = splitWords(h);
    gsap.from(words, {
      yPercent: 110, duration: 1.2, stagger: 0.05, ease: 'expo.out',
      scrollTrigger: { trigger: h, start: 'top 88%', once: true },
    });
  });

  /* ---------- reveals ---------- */
  $$('[data-reveal]').forEach((el) => {
    gsap.fromTo(el, { opacity: 0, y: 28 }, {
      opacity: 1, y: 0, duration: 1.1, ease: 'power3.out',
      scrollTrigger: { trigger: el, start: 'top 90%', once: true },
    });
  });

  $$('[data-reveal-img]').forEach((fig) => {
    const img = $('img', fig);
    gsap.timeline({ scrollTrigger: { trigger: fig, start: 'top 85%', once: true } })
      .fromTo(fig, { clipPath: 'inset(100% 0 0 0)' }, { clipPath: 'inset(0% 0 0 0)', duration: 1.5, ease: 'expo.inOut' })
      .fromTo(img, { scale: 1.3 }, { scale: 1, duration: 2, ease: 'expo.out', clearProps: 'transform' }, 0.2);
  });

  $$('[data-parallax]').forEach((el) => {
    const amt = parseFloat(el.dataset.parallax) || 10;
    gsap.fromTo(el, { yPercent: -amt }, { yPercent: amt, ease: 'none', scrollTrigger: { trigger: el.parentElement, start: 'top bottom', end: 'bottom top', scrub: true } });
  });

  $$('[data-scrub-words]').forEach((p) => {
    const words = splitWords(p, 'sw');
    gsap.fromTo(words, { opacity: 0.16 }, {
      opacity: 1, stagger: 0.04, ease: 'none',
      scrollTrigger: { trigger: p, start: 'top 80%', end: 'bottom 50%', scrub: 0.6 },
    });
  });

  const stagger = (sel, trigger, vars = {}) => {
    if (!$(sel)) return;
    gsap.from(sel, { opacity: 0, y: 40, duration: 1.1, stagger: 0.08, ease: 'expo.out', scrollTrigger: { trigger, start: 'top 88%', once: true }, ...vars });
  };
  stagger('.svc__item', '[data-svc]');
  stagger('.mat', '.mats');
  stagger('.xsell__grid li:not(:has(> [aria-current]))', '.xsell__grid');
  stagger('.step__n', '.steps', { yPercent: 60, y: 0 });

  /* ---------- services: cursor-following preview ---------- */
  const svcList = $('[data-svc]');
  const float = $('[data-svc-float]');
  if (svcList && float) {
    mm.add('(hover: hover) and (pointer: fine) and (min-width: 861px)', () => {
      const fimg = $('img', float);
      // Each fade cancels the previous one (so a quick enter-then-leave while scrolling can't end visible),
      // but only these properties: the x/y cursor-follow tweens must keep running.
      const FADE = 'opacity,visibility,scale,rotate';
      const xTo = gsap.quickTo(float, 'x', { duration: 0.6, ease: 'power3.out' });
      const yTo = gsap.quickTo(float, 'y', { duration: 0.6, ease: 'power3.out' });
      gsap.set(float, { xPercent: -50, yPercent: -50, scale: 0.85 });
      const show = (src) => {
        if (fimg.getAttribute('src') !== src) {
          fimg.src = src;
          gsap.fromTo(fimg, { scale: 1.15 }, { scale: 1, duration: 0.8, ease: 'power3.out' });
        }
        gsap.killTweensOf(float, FADE);
        gsap.to(float, { autoAlpha: 1, scale: 1, rotate: -2, duration: 0.5, ease: 'power3.out' });
      };
      const hide = () => { gsap.killTweensOf(float, FADE); gsap.to(float, { autoAlpha: 0, scale: 0.85, rotate: 0, duration: 0.4, ease: 'power2.out' }); };
      let px = -1, py = -1, shown = false, ticking = false;
      const showFor = (li) => { shown = true; show(li.dataset.img); };
      const hideNow = () => { if (shown) { shown = false; hide(); } };
      const move = (e) => { px = e.clientX; py = e.clientY; xTo(px + 40); yTo(py); };
      const enters = $$('.svc__item', svcList).map((li) => { const fn = () => showFor(li); li.addEventListener('pointerenter', fn); return [li, fn]; });
      // Scrolling moves the page under a still cursor without any pointerleave, so re-check what is under it.
      const recheck = () => {
        ticking = false;
        if (!shown || px < 0) return;
        const under = document.elementFromPoint(px, py);
        const li = under && under.closest('.svc__item');
        if (li && svcList.contains(li)) show(li.dataset.img); else hideNow();
      };
      const onScroll = () => { if (shown && !ticking) { ticking = true; requestAnimationFrame(recheck); } };
      const io = new IntersectionObserver((es) => { if (!es[0].isIntersecting) hideNow(); });
      io.observe(svcList);
      svcList.addEventListener('pointermove', move);
      svcList.addEventListener('pointerleave', hideNow);
      window.addEventListener('scroll', onScroll, { passive: true });
      window.addEventListener('blur', hideNow);
      document.addEventListener('visibilitychange', hideNow);
      return () => {
        io.disconnect();
        window.removeEventListener('scroll', onScroll);
        enters.forEach(([li, fn]) => li.removeEventListener('pointerenter', fn));
        svcList.removeEventListener('pointermove', move);
        svcList.removeEventListener('pointerleave', hideNow);
        window.removeEventListener('blur', hideNow);
        document.removeEventListener('visibilitychange', hideNow);
        gsap.set(float, { autoAlpha: 0 });
      };
    });
  }

  /* ---------- selected work: pinned horizontal travel ---------- */
  const work = $('[data-work]');
  if (work) {
    mm.add('(min-width: 901px)', () => {
      const pin = $('[data-work-pin]', work);
      const track = $('[data-work-track]', work);
      work.classList.add('is-pinned');
      const dist = () => Math.max(0, track.scrollWidth - window.innerWidth);
      const tween = gsap.to(track, {
        x: () => -dist(), ease: 'none',
        scrollTrigger: { trigger: pin, start: 'top top', end: () => '+=' + dist(), pin: true, scrub: 0.8, invalidateOnRefresh: true, anticipatePin: 1 },
      });
      $$('.card__img img', track).forEach((img) => {
        gsap.fromTo(img, { xPercent: -6, scale: 1.12 }, {
          xPercent: 6, ease: 'none',
          scrollTrigger: { trigger: img.closest('.card'), containerAnimation: tween, start: 'left right', end: 'right left', scrub: true },
        });
      });
      return () => work.classList.remove('is-pinned');
    });
  }

  /* ---------- refresh after fonts and images ---------- */
  const refresh = () => ScrollTrigger.refresh();
  if (document.fonts && document.fonts.ready) document.fonts.ready.then(refresh);
  window.addEventListener('load', refresh);
  window.addEventListener('pagehide', (e) => { if (!e.persisted) { mm.revert(); lenis && lenis.destroy(); } });
})();
