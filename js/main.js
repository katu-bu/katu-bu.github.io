(function () {
  const site = window.EKATERINA_SITE || {};
  const config = site.config || {};
  const gallery = site.gallery || {};
  const translations = site.i18n || {};

  const assetPrefixMeta = document.querySelector('meta[name="asset-prefix"]');
  const assetPrefix = assetPrefixMeta ? assetPrefixMeta.getAttribute('content') || '' : '';

  const state = {
    lang: config.defaultLang || 'en',
    activeSeriesCategory: 'love-story',
    lastSeriesCols: 3,
    lightboxItems: [],
    lightboxIndex: 0,
    emailFeedbackTimer: null
  };

  function prefixPath(relPath) {
    if (!relPath) return '';
    if (/^(https?:|data:|\/)/i.test(relPath)) return relPath;
    return `${assetPrefix}${relPath}`;
  }

  function resolveKey(obj, path) {
    return path.split('.').reduce((acc, part) => (acc && acc[part] !== undefined ? acc[part] : undefined), obj);
  }

  function t(key) {
    const langDict = translations[state.lang] || translations.en || {};
    const fallbackDict = translations.en || {};
    const val = resolveKey(langDict, key);
    if (val !== undefined) return val;
    return resolveKey(fallbackDict, key) || '';
  }

  function syncBodyScrollLock() {
    const hasOpenOverlay = Boolean(
      document.querySelector('.mobile-drawer.is-open, .series-modal.is-open, .lightbox.is-open, .modal.is-open')
    );
    document.body.classList.toggle('is-modal-open', hasOpenOverlay);
  }

  function detectDeviceLang(supported) {
    const rawList = Array.isArray(navigator.languages) && navigator.languages.length
      ? navigator.languages
      : [navigator.language || navigator.userLanguage || ''];

    for (const raw of rawList) {
      if (!raw) continue;
      const code = String(raw).toLowerCase().split(/[-_]/)[0];
      if (supported.includes(code)) {
        return code;
      }
    }
    return config.defaultLang || 'en';
  }

  function getInitialLang() {
    const supported = config.supportedLangs || ['en', 'es', 'ca', 'fr', 'ru'];
    const pathMatch = window.location.pathname.match(/\/(es|ca|fr|ru)(\/|$)/i);
    if (pathMatch && supported.includes(pathMatch[1].toLowerCase())) {
      return pathMatch[1].toLowerCase();
    }

    const params = new URLSearchParams(window.location.search);
    const urlLang = params.get('lang');
    if (urlLang && supported.includes(urlLang)) {
      return urlLang;
    }

    const htmlLang = (document.documentElement.lang || '').toLowerCase();
    if (assetPrefix && supported.includes(htmlLang)) {
      return htmlLang;
    }

    try {
      const saved = window.localStorage.getItem('ekaterina_lang');
      if (saved && supported.includes(saved)) {
        return saved;
      }
    } catch {
      // Ignore storage access errors in restricted modes
    }
    return detectDeviceLang(supported);
  }

  function applyTranslations() {
    document.documentElement.lang = state.lang;
    document.title = t('meta.title');
    const metaDesc = document.querySelector('meta[name="description"]');
    if (metaDesc) {
      metaDesc.setAttribute('content', t('meta.description'));
    }

    document.querySelectorAll('[data-i18n]').forEach((el) => {
      const val = t(el.dataset.i18n);
      if (typeof val === 'string') {
        el.textContent = val;
      }
    });

    document.querySelectorAll('[data-i18n-placeholder]').forEach((el) => {
      const val = t(el.dataset.i18nPlaceholder);
      if (typeof val === 'string') {
        el.setAttribute('placeholder', val);
      }
    });

    document.querySelectorAll('[data-i18n-aria]').forEach((el) => {
      const val = t(el.dataset.i18nAria);
      if (typeof val === 'string') {
        el.setAttribute('aria-label', val);
      }
    });

    document.querySelectorAll('[data-i18n-alt]').forEach((el) => {
      const val = t(el.dataset.i18nAlt);
      if (typeof val === 'string') {
        el.setAttribute('alt', val);
      }
    });

    document.querySelectorAll('.lang-btn').forEach((btn) => {
      const isCurrent = btn.dataset.lang === state.lang;
      btn.classList.toggle('is-active', isCurrent);
      btn.setAttribute('aria-pressed', String(isCurrent));
    });
  }

  function setLanguage(lang) {
    if (!(config.supportedLangs || []).includes(lang)) return;
    let storageSaved = false;
    try {
      window.localStorage.setItem('ekaterina_lang', lang);
      storageSaved = true;
    } catch {
      // Ignore storage errors
    }

    if (window.location.protocol === 'http:' || window.location.protocol === 'https:') {
      const baseRoot = assetPrefix ? '../' : './';
      const targetUrl = lang === 'en' ? baseRoot : `${baseRoot}${lang}/`;
      const query = lang === 'en' && !storageSaved ? '?lang=en' : '';
      const hash = window.location.hash || '';
      window.location.href = `${targetUrl}${query}${hash}`;
      return;
    }

    state.lang = lang;
    applyTranslations();
    renderHighlights();
    renderOnRequest();

    const seriesModal = document.getElementById('series-modal');
    if (seriesModal && seriesModal.classList.contains('is-open')) {
      renderSeries(state.activeSeriesCategory);
    }
  }

  function bindAssets() {
    const heroImg = document.getElementById('hero-img');
    if (heroImg && gallery.hero && gallery.hero.desktop) {
      heroImg.src = prefixPath(gallery.hero.desktop);
      if (gallery.hero.w && gallery.hero.h) {
        heroImg.width = gallery.hero.w;
        heroImg.height = gallery.hero.h;
      }
    }

    const heroMobileSrc = document.getElementById('hero-mobile-src');
    if (heroMobileSrc) {
      if (gallery.hero && gallery.hero.mobile) {
        heroMobileSrc.setAttribute('srcset', prefixPath(gallery.hero.mobile));
      } else {
        heroMobileSrc.removeAttribute('srcset');
      }
    }

    const aboutImg = document.getElementById('about-img');
    if (aboutImg && gallery.about && gallery.about.image) {
      aboutImg.src = prefixPath(gallery.about.image);
      if (gallery.about.w && gallery.about.h) {
        aboutImg.width = gallery.about.w;
        aboutImg.height = gallery.about.h;
      }
    }

    const pkgMap = {
      'pkg-express-img': gallery.packages && gallery.packages.express,
      'pkg-standard-img': gallery.packages && gallery.packages.standard,
      'pkg-reportage-img': gallery.packages && gallery.packages.reportage
    };
    Object.entries(pkgMap).forEach(([id, src]) => {
      const el = document.getElementById(id);
      if (el && src) el.src = prefixPath(src);
    });

    const emailLink = document.getElementById('contact-email-link');
    if (emailLink && config.email) {
      emailLink.href = `mailto:${config.email}`;
    }

    const instaLink = document.getElementById('instagram-link');
    if (instaLink && config.instagramUrl) {
      instaLink.href = config.instagramUrl;
    }
  }

  function buildPhotoAlt(label) {
    const suffix = t('seo.altSuffix');
    return suffix ? `${label} - ${suffix}` : label;
  }

  /* ============================================================
     Portfolio: 4 Shoot Types -> Fullscreen Category Series Overlay
     ============================================================ */
  function renderHighlights() {
    const container = document.getElementById('highlights-grid');
    if (!container || !Array.isArray(gallery.categories)) return;

    const hintText = `${t('portfolio.viewSeries')} →`;
    container.innerHTML = '';

    gallery.categories.forEach((cat) => {
      const label = t(`categories.${cat.id}`);
      const btn = document.createElement('button');
      btn.type = 'button';
      btn.className = 'highlight-card';
      btn.dataset.category = cat.id;

      const thumb = document.createElement('div');
      thumb.className = 'highlight-thumb';

      const img = document.createElement('img');
      img.src = prefixPath(cat.cover);
      img.alt = buildPhotoAlt(label);
      img.loading = 'lazy';
      img.decoding = 'async';
      if (cat.coverW && cat.coverH) {
        img.width = cat.coverW;
        img.height = cat.coverH;
      }
      thumb.appendChild(img);

      const caption = document.createElement('span');
      caption.className = 'highlight-label';
      caption.textContent = label;

      const hint = document.createElement('span');
      hint.className = 'highlight-hint';
      hint.textContent = hintText;

      btn.appendChild(thumb);
      btn.appendChild(caption);
      btn.appendChild(hint);
      btn.addEventListener('click', () => openSeries(cat.id));

      container.appendChild(btn);
    });
  }

  function getSeriesColumnCount() {
    if (window.innerWidth <= 520) return 1;
    if (window.innerWidth <= 900) return 2;
    return 3;
  }

  function renderSeries(categoryId) {
    const grid = document.getElementById('series-grid');
    const titleEl = document.getElementById('series-title');
    if (!grid || !Array.isArray(gallery.categories)) return;

    const category = gallery.categories.find((c) => c.id === categoryId) || gallery.categories[0];
    if (!category) return;

    state.activeSeriesCategory = category.id;
    const label = t(`categories.${category.id}`);
    if (titleEl) {
      titleEl.textContent = label;
    }

    document.querySelectorAll('#series-tabs .series-tab-btn').forEach((btn) => {
      const active = btn.dataset.seriesCategory === category.id;
      btn.classList.toggle('is-active', active);
      btn.setAttribute('aria-selected', String(active));
    });

    const items = (category.photos || []).map((photo) => {
      const rawSrc = typeof photo === 'string' ? photo : photo.src;
      const rawThumb = typeof photo === 'string' ? photo : (photo.thumb || photo.src);
      return {
        src: prefixPath(rawSrc),
        thumb: prefixPath(rawThumb),
        w: typeof photo === 'object' ? photo.w : undefined,
        h: typeof photo === 'object' ? photo.h : undefined,
        title: label
      };
    });

    const coverSrc = prefixPath(category.cover);
    const coverIndex = items.findIndex((item) => {
      if (coverSrc && (item.thumb === coverSrc || item.src === coverSrc)) return true;
      const file = item.src.split('/').pop() || '';
      return /^cover/i.test(file);
    });
    if (coverIndex > 0) {
      const [coverItem] = items.splice(coverIndex, 1);
      items.unshift(coverItem);
    } else if (coverIndex === -1 && coverSrc) {
      items.unshift({ src: coverSrc, thumb: coverSrc, w: category.coverW, h: category.coverH, title: label });
    }

    const colCount = getSeriesColumnCount();
    state.lastSeriesCols = colCount;

    grid.innerHTML = '';
    const cols = [];
    for (let c = 0; c < colCount; c += 1) {
      const col = document.createElement('div');
      col.className = 'series-col';
      grid.appendChild(col);
      cols.push(col);
    }

    items.forEach((item, index) => {
      const btn = document.createElement('button');
      btn.type = 'button';
      btn.className = 'series-item';
      btn.setAttribute('aria-label', `${item.title} - ${index + 1}`);

      const img = document.createElement('img');
      img.src = item.thumb || item.src;
      img.alt = `${buildPhotoAlt(item.title)} (${index + 1})`;
      img.loading = index < 6 ? 'eager' : 'lazy';
      img.decoding = 'async';
      if (item.w && item.h) {
        img.width = item.w;
        img.height = item.h;
      }

      btn.appendChild(img);
      btn.addEventListener('click', () => openLightbox(items, index));
      cols[index % colCount].appendChild(btn);
    });
  }

  function parseSeriesHash() {
    const match = window.location.hash.match(/^#series\/(love-story|maternity|family|portrait)$/);
    return match ? match[1] : null;
  }

  function openSeriesVisual(categoryId) {
    const seriesModal = document.getElementById('series-modal');
    if (!seriesModal) return;
    renderSeries(categoryId);
    seriesModal.scrollTop = 0;
    seriesModal.classList.add('is-open');
    seriesModal.setAttribute('aria-hidden', 'false');
    syncBodyScrollLock();
  }

  function closeSeriesVisual() {
    const seriesModal = document.getElementById('series-modal');
    if (!seriesModal) return;
    seriesModal.classList.remove('is-open');
    seriesModal.setAttribute('aria-hidden', 'true');
    syncBodyScrollLock();
  }

  function openSeries(categoryId) {
    const seriesModal = document.getElementById('series-modal');
    const wasOpen = seriesModal && seriesModal.classList.contains('is-open');
    openSeriesVisual(categoryId);

    const targetHash = `#series/${state.activeSeriesCategory}`;
    const nextState = { modal: 'series', category: state.activeSeriesCategory };
    if (wasOpen || (window.history.state && window.history.state.modal === 'series')) {
      window.history.replaceState(nextState, '', targetHash);
    } else {
      window.history.pushState(nextState, '', targetHash);
    }
  }

  function closeSeries() {
    if (window.history.state && window.history.state.modal === 'series') {
      window.history.back();
      return;
    }
    closeSeriesVisual();
    if (parseSeriesHash()) {
      window.history.replaceState(null, '', window.location.pathname + window.location.search);
    }
  }

  function setupSeriesModal() {
    const seriesModal = document.getElementById('series-modal');
    const closeBtn = document.getElementById('series-close');
    const bookBtn = document.getElementById('series-book-btn');
    if (!seriesModal) return;

    if (closeBtn) {
      closeBtn.addEventListener('click', closeSeries);
    }

    seriesModal.addEventListener('click', (e) => {
      if (e.target === seriesModal) closeSeries();
    });

    document.querySelectorAll('#series-tabs .series-tab-btn').forEach((btn) => {
      btn.addEventListener('click', () => renderSeries(btn.dataset.seriesCategory));
    });

    window.addEventListener('resize', () => {
      if (seriesModal.classList.contains('is-open') && getSeriesColumnCount() !== state.lastSeriesCols) {
        renderSeries(state.activeSeriesCategory);
      }
    });

    if (bookBtn) {
      bookBtn.addEventListener('click', () => {
        closeSeriesVisual();
        if (parseSeriesHash()) {
          window.history.replaceState(null, '', '#contact');
        }
        const contactSection = document.getElementById('contact');
        const nameInput = document.getElementById('contact-name');
        if (contactSection) {
          contactSection.scrollIntoView({ behavior: 'smooth' });
        }
        if (nameInput && !nameInput.closest('[hidden]')) {
          setTimeout(() => nameInput.focus({ preventScroll: true }), 400);
        }
      });
    }
  }

  /* ============================================================
     On Request (Secondary Section Below Packages)
     ============================================================ */
  function renderOnRequest() {
    const container = document.getElementById('on-request-grid');
    const photos = gallery.onRequest && gallery.onRequest.photos;
    if (!container || !Array.isArray(photos)) return;

    const title = t('portfolio.onRequestHeading');
    const items = photos.map((photo) => {
      const rawSrc = typeof photo === 'string' ? photo : photo.src;
      const rawThumb = typeof photo === 'string' ? photo : (photo.thumb || photo.src);
      return {
        src: prefixPath(rawSrc),
        thumb: prefixPath(rawThumb),
        w: typeof photo === 'object' ? photo.w : undefined,
        h: typeof photo === 'object' ? photo.h : undefined,
        title
      };
    });
    container.innerHTML = '';

    items.forEach((item, index) => {
      const btn = document.createElement('button');
      btn.type = 'button';
      btn.className = 'on-request-item';
      btn.setAttribute('aria-label', `${title} - ${index + 1}`);

      const img = document.createElement('img');
      img.src = item.thumb || item.src;
      img.alt = `${buildPhotoAlt(title)} (${index + 1})`;
      img.loading = 'lazy';
      img.decoding = 'async';
      if (item.w && item.h) {
        img.width = item.w;
        img.height = item.h;
      }

      btn.appendChild(img);
      btn.addEventListener('click', () => openLightbox(items, index));
      container.appendChild(btn);
    });
  }

  /* ============================================================
     Sticky Translucent Header & Mobile Drawer
     ============================================================ */
  function setupHeader() {
    const header = document.getElementById('site-header');
    if (!header) return;

    const updateHeader = () => {
      header.classList.toggle('is-scrolled', window.scrollY > 40);
    };

    updateHeader();
    window.addEventListener('scroll', updateHeader, { passive: true });
  }

  function closeMobileDrawer() {
    const toggle = document.getElementById('menu-toggle');
    const drawer = document.getElementById('mobile-drawer');
    if (!drawer) return;
    drawer.classList.remove('is-open');
    drawer.setAttribute('aria-hidden', 'true');
    if (toggle) toggle.setAttribute('aria-expanded', 'false');
    syncBodyScrollLock();
  }

  function setupMobileDrawer() {
    const toggle = document.getElementById('menu-toggle');
    const drawer = document.getElementById('mobile-drawer');
    const closeBtn = document.getElementById('mobile-close');
    if (!toggle || !drawer) return;

    toggle.addEventListener('click', () => {
      drawer.classList.add('is-open');
      drawer.setAttribute('aria-hidden', 'false');
      toggle.setAttribute('aria-expanded', 'true');
      syncBodyScrollLock();
    });

    if (closeBtn) closeBtn.addEventListener('click', closeMobileDrawer);

    drawer.querySelectorAll('.mobile-nav-link').forEach((link) => {
      link.addEventListener('click', closeMobileDrawer);
    });
  }

  /* ============================================================
     Fullscreen Lightbox
     ============================================================ */
  function updateLightboxFrame() {
    const img = document.getElementById('lightbox-img');
    const titleEl = document.getElementById('lightbox-title');
    const counterEl = document.getElementById('lightbox-counter');
    const current = state.lightboxItems[state.lightboxIndex];
    if (!current || !img) return;

    img.src = current.src;
    img.alt = buildPhotoAlt(current.title);
    if (titleEl) titleEl.textContent = current.title;
    if (counterEl) {
      counterEl.textContent = `${state.lightboxIndex + 1} / ${state.lightboxItems.length}`;
    }
  }

  function openLightboxVisual(items, index) {
    const lightbox = document.getElementById('lightbox');
    if (!lightbox || !items.length) return;
    state.lightboxItems = items;
    state.lightboxIndex = index;
    updateLightboxFrame();
    lightbox.classList.add('is-open');
    lightbox.setAttribute('aria-hidden', 'false');
    syncBodyScrollLock();
  }

  function closeLightboxVisual() {
    const lightbox = document.getElementById('lightbox');
    if (!lightbox) return;
    lightbox.classList.remove('is-open');
    lightbox.setAttribute('aria-hidden', 'true');
    syncBodyScrollLock();
  }

  function openLightbox(items, index) {
    openLightboxVisual(items, index);
    window.history.pushState({ modal: 'lightbox', category: state.activeSeriesCategory }, '', window.location.href);
  }

  function closeLightbox() {
    if (window.history.state && window.history.state.modal === 'lightbox') {
      window.history.back();
      return;
    }
    closeLightboxVisual();
  }

  function stepLightbox(delta) {
    const total = state.lightboxItems.length;
    if (!total) return;
    state.lightboxIndex = (state.lightboxIndex + delta + total) % total;
    updateLightboxFrame();
  }

  function setupLightbox() {
    const lightbox = document.getElementById('lightbox');
    const closeBtn = document.getElementById('lightbox-close');
    const prevBtn = document.getElementById('lightbox-prev');
    const nextBtn = document.getElementById('lightbox-next');
    if (!lightbox) return;

    if (closeBtn) closeBtn.addEventListener('click', closeLightbox);
    if (prevBtn) prevBtn.addEventListener('click', () => stepLightbox(-1));
    if (nextBtn) nextBtn.addEventListener('click', () => stepLightbox(1));

    lightbox.addEventListener('click', (e) => {
      if (e.target === lightbox) closeLightbox();
    });

    let touchStartX = 0;
    let touchStartY = 0;
    lightbox.addEventListener('touchstart', (e) => {
      touchStartX = e.changedTouches[0].clientX;
      touchStartY = e.changedTouches[0].clientY;
    }, { passive: true });
    lightbox.addEventListener('touchend', (e) => {
      const diffX = e.changedTouches[0].clientX - touchStartX;
      const diffY = e.changedTouches[0].clientY - touchStartY;
      if (Math.abs(diffY) > 70 && Math.abs(diffY) > Math.abs(diffX) * 1.4 && diffY > 0) {
        closeLightbox();
        return;
      }
      if (Math.abs(diffX) > 45 && Math.abs(diffX) > Math.abs(diffY)) {
        stepLightbox(diffX < 0 ? 1 : -1);
      }
    }, { passive: true });
  }

  /* ============================================================
     Packages & Contact Form
     ============================================================ */
  function copyTextToClipboard(text) {
    if (navigator.clipboard && window.isSecureContext) {
      return navigator.clipboard.writeText(text);
    }
    return new Promise((resolve, reject) => {
      const ta = document.createElement('textarea');
      ta.value = text;
      ta.setAttribute('readonly', '');
      ta.style.position = 'fixed';
      ta.style.opacity = '0';
      document.body.appendChild(ta);
      ta.select();
      try {
        const ok = document.execCommand('copy');
        document.body.removeChild(ta);
        if (ok) resolve();
        else reject(new Error('Copy command failed'));
      } catch (err) {
        document.body.removeChild(ta);
        reject(err);
      }
    });
  }

  function setupEmailLink() {
    const emailLink = document.getElementById('contact-email-link');
    const feedbackEl = document.getElementById('contact-email-feedback');
    if (!emailLink || !feedbackEl || !config.email) return;

    emailLink.addEventListener('click', async () => {
      let copied = false;
      try {
        await copyTextToClipboard(config.email);
        copied = true;
      } catch {
        copied = false;
      }

      if (state.emailFeedbackTimer) {
        clearTimeout(state.emailFeedbackTimer);
      }

      feedbackEl.textContent = copied
        ? `${config.email} · ${t('contact.emailCopied')}`
        : config.email;
      feedbackEl.classList.add('is-visible');

      state.emailFeedbackTimer = window.setTimeout(() => {
        feedbackEl.classList.remove('is-visible');
        state.emailFeedbackTimer = null;
      }, 5000);
    });
  }

  function setupPackages() {
    document.querySelectorAll('[data-book-package]').forEach((btn) => {
      btn.addEventListener('click', () => {
        const contactSection = document.getElementById('contact');
        const nameInput = document.getElementById('contact-name');
        if (contactSection) {
          contactSection.scrollIntoView({ behavior: 'smooth' });
        }
        if (nameInput && !nameInput.closest('[hidden]')) {
          setTimeout(() => nameInput.focus({ preventScroll: true }), 400);
        }
      });
    });
  }

  function setupContactForm() {
    const form = document.getElementById('contact-form');
    const statusEl = document.getElementById('contact-status');
    const submitBtn = document.getElementById('contact-submit');
    if (!form || !statusEl || !submitBtn) return;

    form.addEventListener('submit', async (e) => {
      e.preventDefault();
      statusEl.className = 'form-status';
      statusEl.textContent = '';

      if (form._gotcha && form._gotcha.value.trim()) {
        statusEl.classList.add('is-success');
        statusEl.textContent = t('contact.form.successSent');
        form.reset();
        return;
      }

      const name = form.name.value.trim();
      const email = form.email.value.trim();
      const message = form.message.value.trim();

      if (!name || !email || !message) {
        statusEl.classList.add('is-error');
        statusEl.textContent = t('contact.form.errorMissing');
        return;
      }

      if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email)) {
        statusEl.classList.add('is-error');
        statusEl.textContent = t('contact.form.errorEmail');
        return;
      }

      if (config.formEndpoint) {
        submitBtn.disabled = true;
        const originalLabel = submitBtn.textContent;
        submitBtn.textContent = t('contact.form.sending');

        try {
          const res = await fetch(config.formEndpoint, {
            method: 'POST',
            headers: {
              'Content-Type': 'application/json',
              Accept: 'application/json'
            },
            body: JSON.stringify({
              name,
              email,
              message,
              language: state.lang
            })
          });

          if (!res.ok) throw new Error('Request failed');
          statusEl.classList.add('is-success');
          statusEl.textContent = t('contact.form.successSent');
          form.reset();
        } catch {
          statusEl.classList.add('is-error');
          statusEl.textContent = t('contact.form.errorSend');
        } finally {
          submitBtn.disabled = false;
          submitBtn.textContent = originalLabel;
        }
        return;
      }

      const subject = encodeURIComponent(`${t('contact.form.mailSubjectPrefix')} - ${name}`);
      const body = encodeURIComponent(
        `${t('contact.form.nameLabel')}: ${name}\n` +
        `${t('contact.form.emailLabel')}: ${email}\n\n` +
        `${message}`
      );
      window.location.href = `mailto:${config.email}?subject=${subject}&body=${body}`;
      statusEl.classList.add('is-success');
      statusEl.textContent = t('contact.form.successDraft');
    });
  }

  /* ============================================================
     Legal Notice & Privacy Policy Modal
     ============================================================ */
  function closeLegalModal() {
    const modal = document.getElementById('legal-modal');
    if (!modal) return;
    modal.classList.remove('is-open');
    modal.setAttribute('aria-hidden', 'true');
    syncBodyScrollLock();
  }

  function setupLegalModal() {
    const modal = document.getElementById('legal-modal');
    const backdrop = document.getElementById('legal-backdrop');
    const closeBtn = document.getElementById('legal-close');
    const titleEl = document.getElementById('legal-modal-title');
    const bodyEl = document.getElementById('legal-modal-body');
    if (!modal || !titleEl || !bodyEl) return;

    const openModal = (type) => {
      const titleKey = type === 'privacy' ? 'legal.privacyTitle' : 'legal.noticeTitle';
      const bodyKey = type === 'privacy' ? 'legal.privacyBody' : 'legal.noticeBody';
      const paragraphs = t(bodyKey);

      titleEl.textContent = t(titleKey);
      bodyEl.innerHTML = '';
      if (Array.isArray(paragraphs)) {
        paragraphs.forEach((text) => {
          const p = document.createElement('p');
          p.textContent = text;
          bodyEl.appendChild(p);
        });
      }

      modal.classList.add('is-open');
      modal.setAttribute('aria-hidden', 'false');
      syncBodyScrollLock();
    };

    document.querySelectorAll('[data-legal]').forEach((btn) => {
      btn.addEventListener('click', () => openModal(btn.dataset.legal));
    });

    if (backdrop) backdrop.addEventListener('click', closeLegalModal);
    if (closeBtn) closeBtn.addEventListener('click', closeLegalModal);
  }

  function setupKeyboardNavigation() {
    document.addEventListener('keydown', (e) => {
      const lightbox = document.getElementById('lightbox');
      const legalModal = document.getElementById('legal-modal');
      const seriesModal = document.getElementById('series-modal');
      const mobileDrawer = document.getElementById('mobile-drawer');

      if (lightbox && lightbox.classList.contains('is-open')) {
        if (e.key === 'Escape') closeLightbox();
        if (e.key === 'ArrowLeft') stepLightbox(-1);
        if (e.key === 'ArrowRight') stepLightbox(1);
        return;
      }

      if (e.key !== 'Escape') return;

      if (legalModal && legalModal.classList.contains('is-open')) {
        closeLegalModal();
      } else if (seriesModal && seriesModal.classList.contains('is-open')) {
        closeSeries();
      } else if (mobileDrawer && mobileDrawer.classList.contains('is-open')) {
        closeMobileDrawer();
      }
    });
  }

  function setupHistoryNavigation() {
    window.addEventListener('popstate', () => {
      const lightbox = document.getElementById('lightbox');
      if (lightbox && lightbox.classList.contains('is-open')) {
        closeLightboxVisual();
        return;
      }

      const seriesCat = parseSeriesHash();
      const seriesModal = document.getElementById('series-modal');
      if (seriesCat) {
        openSeriesVisual(seriesCat);
      } else if (seriesModal && seriesModal.classList.contains('is-open')) {
        closeSeriesVisual();
      }
    });
  }

  function init() {
    state.lang = getInitialLang();
    bindAssets();
    applyTranslations();
    renderHighlights();
    renderOnRequest();
    setupHeader();
    setupMobileDrawer();
    setupSeriesModal();
    setupLightbox();
    setupPackages();
    setupEmailLink();
    setupContactForm();
    setupLegalModal();
    setupHistoryNavigation();
    setupKeyboardNavigation();

    const initialSeries = parseSeriesHash();
    if (initialSeries) {
      openSeriesVisual(initialSeries);
    }

    document.querySelectorAll('.lang-btn').forEach((btn) => {
      btn.addEventListener('click', () => setLanguage(btn.dataset.lang));
    });
  }

  document.addEventListener('DOMContentLoaded', init);
})();
