/**
 * filter-ui.js
 * Reusable horizontal scrollable 3:4 filter thumbnail rail & collection tabs
 * supporting both touch momentum scrolling (mobile) and mouse arrows/drag (desktop).
 */
(function (global) {
  'use strict';

  const Config = global.OtherHalf.FiltersConfig;
  const Engine = global.OtherHalf.FiltersEngine;

  class FilterRailController {
    constructor(options) {
      this.tabsEl = options.tabsEl;
      this.stripEl = options.stripEl;
      this.prevBtn = options.prevBtn || null;
      this.nextBtn = options.nextBtn || null;
      this.onSelect = options.onSelect;
      this.activeCollection = 'all';
      this.selectedFilterId = 'natural';
      this.sourceKey = '__sample__';
      this.thumbCache = new Map();
      this.renderToken = 0;

      this.initScrollHelpers();
      this.renderTabs();
      this.renderCards();
    }

    initScrollHelpers() {
      if (!this.stripEl) return;

      if (this.prevBtn) {
        this.prevBtn.addEventListener('click', () => {
          this.stripEl.scrollBy({ left: -210, behavior: 'smooth' });
        });
      }
      if (this.nextBtn) {
        this.nextBtn.addEventListener('click', () => {
          this.stripEl.scrollBy({ left: 210, behavior: 'smooth' });
        });
      }

      // Desktop mouse wheel horizontal scrolling convenience
      this.stripEl.addEventListener(
        'wheel',
        (ev) => {
          if (Math.abs(ev.deltaY) > Math.abs(ev.deltaX)) {
            this.stripEl.scrollLeft += ev.deltaY;
            ev.preventDefault();
          }
        },
        { passive: false }
      );
    }

    renderTabs() {
      if (!this.tabsEl) return;
      this.tabsEl.textContent = '';
      Config.COLLECTIONS.forEach((col) => {
        const btn = document.createElement('button');
        btn.type = 'button';
        const isActive = this.activeCollection === col.id;
        btn.className = 'filter-tab' + (isActive ? ' is-active' : '');
        btn.setAttribute('role', 'tab');
        btn.setAttribute('aria-selected', String(isActive));
        btn.textContent = col.label;
        btn.addEventListener('click', () => {
          if (this.activeCollection === col.id) return;
          this.activeCollection = col.id;
          this.renderTabs();
          this.renderCards();
          if (this.stripEl) this.stripEl.scrollTo({ left: 0, behavior: 'smooth' });
        });
        this.tabsEl.appendChild(btn);
      });
    }

    renderCards() {
      if (!this.stripEl) return;
      const list = Config.getFiltersByCollection(this.activeCollection);
      this.stripEl.textContent = '';

      list.forEach((flt) => {
        const isSelected = flt.id === this.selectedFilterId;
        const card = document.createElement('button');
        card.type = 'button';
        card.className = 'filter-thumb-card' + (isSelected ? ' is-selected' : '');
        card.dataset.filterId = flt.id;
        card.setAttribute('role', 'radio');
        card.setAttribute('aria-checked', String(isSelected));
        card.title = flt.name + ' — ' + flt.description;

        const imgWrap = document.createElement('div');
        imgWrap.className = 'filter-thumb-frame';

        const img = document.createElement('img');
        img.className = 'filter-thumb-img';
        img.alt = flt.name;
        img.loading = 'lazy';
        img.decoding = 'async';

        const cacheKey = this.sourceKey + '::' + flt.id;
        if (this.thumbCache.has(cacheKey)) {
          img.src = this.thumbCache.get(cacheKey);
        } else {
          img.src = Engine.getSamplePortraitDataUrl();
          img.style.filter = flt.cssFilter || 'none';
        }

        imgWrap.appendChild(img);

        const nameEl = document.createElement('span');
        nameEl.className = 'filter-thumb-name';
        nameEl.textContent = flt.shortName;

        card.appendChild(imgWrap);
        card.appendChild(nameEl);

        card.addEventListener('click', () => {
          this.setSelected(flt.id, false);
          if (typeof this.onSelect === 'function') {
            this.onSelect(flt.id);
          }
        });

        this.stripEl.appendChild(card);
      });

      this.populateCanvasThumbs(this.currentSourceUrl || null);
    }

    setSelected(filterId, scrollIntoView) {
      const resolved = Config.resolveFilterId(filterId);
      this.selectedFilterId = resolved;
      if (!this.stripEl) return;

      const cards = this.stripEl.querySelectorAll('.filter-thumb-card');
      cards.forEach((card) => {
        const match = card.dataset.filterId === resolved;
        card.classList.toggle('is-selected', match);
        card.setAttribute('aria-checked', String(match));
        if (match && scrollIntoView && typeof card.scrollIntoView === 'function') {
          card.scrollIntoView({ behavior: 'smooth', inline: 'center', block: 'nearest' });
        }
      });
    }

    /**
     * Update thumbnail preview source (e.g., user's actual captured 3:4 photo or sample portrait).
     * Generates crisp Canvas-graded thumbnails asynchronously without blocking UI.
     */
    setPreviewSource(sourceDataUrl) {
      const nextKey = sourceDataUrl ? 'img_' + sourceDataUrl.length + '_' + sourceDataUrl.slice(-24) : '__sample__';
      if (nextKey === this.sourceKey && this.thumbCache.size > 0) {
        return;
      }
      this.sourceKey = nextKey;
      this.currentSourceUrl = sourceDataUrl || null;
      // Clear previous photo thumbnails to keep memory footprint tiny on Android
      this.thumbCache.clear();
      this.populateCanvasThumbs(this.currentSourceUrl);
    }

    async populateCanvasThumbs(sourceDataUrl) {
      if (!this.stripEl) return;
      const token = ++this.renderToken;
      const cards = Array.from(this.stripEl.querySelectorAll('.filter-thumb-card'));

      for (let i = 0; i < cards.length; i += 1) {
        if (token !== this.renderToken) return;
        const card = cards[i];
        const fltId = card.dataset.filterId;
        const cacheKey = this.sourceKey + '::' + fltId;
        const img = card.querySelector('.filter-thumb-img');
        if (!img) continue;

        if (this.thumbCache.has(cacheKey)) {
          img.style.filter = 'none';
          img.src = this.thumbCache.get(cacheKey);
          continue;
        }

        try {
          const thumbUrl = await Engine.generateFilterThumbnail(sourceDataUrl, fltId);
          if (token !== this.renderToken) return;
          this.thumbCache.set(cacheKey, thumbUrl);
          img.style.filter = 'none';
          img.src = thumbUrl;
        } catch (err) {
          // Keep CSS fallback gracefully
        }

        // Yield briefly every 3 thumbnails so scrolling & camera stay silky smooth
        if (i % 3 === 2) {
          await new Promise((r) => global.setTimeout(r, 0));
        }
      }
    }

    destroy() {
      this.renderToken += 1;
      this.thumbCache.clear();
    }
  }

  global.OtherHalf = global.OtherHalf || {};
  global.OtherHalf.FilterUI = { FilterRailController };
})(window);
