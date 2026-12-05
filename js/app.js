/**
 * app.js
 * Main UI controller for Other Half (v4 — 15-Filter Photography Studio & Strict 3:4 Ratio).
 * Coordinates view routing, setup controls, live 3:4 split-frame webcam capture,
 * live & post-capture non-destructive filtering, intensity adjustment, compare/reset,
 * beat-synced countdowns, photo strip rendering, downloadable QR cards, and clean resets.
 */
(function (global) {
  'use strict';

  const State = global.OtherHalf.State;
  const Music = global.OtherHalf.Music;
  const PhotoGen = global.OtherHalf.PhotoGenerator;
  const FiltersConfig = global.OtherHalf.FiltersConfig;
  const FiltersEngine = global.OtherHalf.FiltersEngine;
  const FilterUI = global.OtherHalf.FilterUI;
  const QR = global.OtherHalf.QR;
  const Sharing = global.OtherHalf.Sharing;

  const dom = {};
  let currentView = 'landing';
  let mediaStream = null;
  let hwZoomCaps = null;
  let isShooting = false;
  let shootCancelled = false;
  let toastTimer = null;
  let latestStripOutput = { dataUrl: '', blob: null };
  let latestShareBundle = { url: '', portable: false, mode: 'invite', length: 0 };
  let latestQrCard = { dataUrl: '', blob: null, version: 0 };

  // Filter studio UI instances & non-destructive compare state
  let captureFilterRail = null;
  let resultFilterRail = null;
  let captureCompareOriginal = false;
  let resultCompareOriginal = false;
  let captureFilterDebounce = null;
  let resultFilterDebounce = null;
  let slotRenderToken = 0;
  let stripRenderToken = 0;

  function $(id) {
    return document.getElementById(id);
  }

  function cacheDom() {
    const ids = [
      'btn-brand-home',
      'btn-music-toggle',
      'music-toggle-label',
      'view-landing',
      'view-setup',
      'view-capture',
      'view-handoff',
      'view-result',
      'landing-description',
      'invite-banner',
      'invite-banner-title',
      'invite-banner-meta',
      'invite-preview-thumbs',
      'btn-landing-start',
      'btn-landing-customize',
      'label-scan-qr',
      'input-scan-qr-image',
      'btn-landing-resume',
      'btn-landing-start-own',
      'btn-setup-back',
      'song-list',
      'pose-count-badge',
      'pose-grid',
      'input-city-a',
      'input-city-b',
      'input-caption',
      'setup-theme-swatches',
      'btn-setup-continue',
      'btn-capture-back',
      'capture-counter',
      'capture-pose-name',
      'btn-toggle-guide',
      'split-frame',
      'half-left',
      'half-right',
      'label-left',
      'label-right',
      'camera-video-left',
      'camera-video-right',
      'live-overlay-left',
      'live-overlay-right',
      'captured-img-left',
      'captured-img-right',
      'compare-badge-left',
      'compare-badge-right',
      'placeholder-left',
      'placeholder-right',
      'guide-left',
      'guide-right',
      'countdown-overlay',
      'countdown-number',
      'shutter-flash',
      'beat-dots',
      'capture-lyric-line',
      'capture-pose-cue',
      'capture-filter-studio',
      'capture-filter-mode-badge',
      'capture-filter-active-name',
      'btn-capture-compare',
      'btn-capture-filter-reset',
      'btn-capture-save-single',
      'capture-filter-tabs',
      'btn-capture-rail-prev',
      'capture-filter-strip',
      'btn-capture-rail-next',
      'capture-intensity-row',
      'range-capture-intensity',
      'capture-intensity-val',
      'slot-selector',
      'btn-capture-auto',
      'btn-capture-single',
      'btn-fit-mode',
      'range-camera-zoom',
      'zoom-value-label',
      'btn-flip-mirror',
      'btn-switch-camera',
      'input-photo-upload',
      'btn-demo-shot',
      'camera-status-bar',
      'capture-finish-row',
      'btn-capture-done',
      'btn-capture-retake-all',
      'btn-handoff-tab-qr',
      'btn-handoff-tab-strip',
      'handoff-qr-preview',
      'handoff-strip-preview',
      'handoff-link-status',
      'btn-handoff-download-qr',
      'btn-handoff-send',
      'btn-handoff-try-again',
      'btn-handoff-simulate-friend',
      'btn-handoff-retake',
      'btn-handoff-start-own',
      'result-subtitle',
      'result-loading',
      'result-strip-preview',
      'result-compare-badge',
      'result-filter-active-name',
      'btn-result-compare',
      'btn-result-filter-reset',
      'result-filter-tabs',
      'btn-result-rail-prev',
      'result-filter-strip',
      'btn-result-rail-next',
      'range-result-intensity',
      'result-intensity-val',
      'result-theme-swatches',
      'btn-toggle-seam',
      'btn-open-save-modal',
      'btn-result-share',
      'btn-result-save',
      'btn-result-qr',
      'btn-result-retake',
      'btn-result-start-own',
      'footer-mode-note',
      'modal-save',
      'modal-save-img',
      'btn-modal-save-close',
      'btn-modal-save-close-bottom',
      'btn-modal-download',
      'modal-share',
      'modal-share-title',
      'modal-share-note',
      'modal-qr-img',
      'input-share-url',
      'btn-modal-download-qr',
      'btn-modal-share-qr',
      'btn-modal-copy-link',
      'btn-modal-share-close',
      'btn-modal-share-close-bottom',
      'toast',
      'strip-canvas',
    ];
    ids.forEach((id) => {
      dom[id] = $(id);
    });
  }

  function showToast(message) {
    if (!dom['toast']) return;
    dom['toast'].textContent = message;
    dom['toast'].classList.remove('hidden');
    if (toastTimer) global.clearTimeout(toastTimer);
    toastTimer = global.setTimeout(() => {
      dom['toast'].classList.add('hidden');
    }, 2800);
  }

  function switchView(viewName) {
    const viewMap = {
      landing: dom['view-landing'],
      setup: dom['view-setup'],
      capture: dom['view-capture'],
      handoff: dom['view-handoff'],
      result: dom['view-result'],
    };

    if (currentView === 'capture' && viewName !== 'capture') {
      cancelShootingSequence();
      stopCamera();
      captureCompareOriginal = false;
    }

    Object.keys(viewMap).forEach((key) => {
      const el = viewMap[key];
      if (!el) return;
      if (key === viewName) {
        el.hidden = false;
        el.classList.add('is-active');
      } else {
        el.hidden = true;
        el.classList.remove('is-active');
      }
    });

    currentView = viewName;
    global.scrollTo({ top: 0, behavior: 'smooth' });
  }

  /* ========================================================================
     MUSIC ENGINE UI SYNC
     ======================================================================== */

  function syncMusicButton(isPlaying, song) {
    const btn = dom['btn-music-toggle'];
    const label = dom['music-toggle-label'];
    if (!btn || !label) return;
    btn.setAttribute('aria-pressed', String(Boolean(isPlaying)));
    btn.classList.toggle('is-playing', Boolean(isPlaying));
    label.textContent = isPlaying
      ? (song ? song.title : 'playing')
      : 'play song';
  }

  function highlightBeatDot(beatInBar) {
    if (!dom['beat-dots']) return;
    const dots = dom['beat-dots'].querySelectorAll('.beat-dot');
    dots.forEach((dot, idx) => {
      dot.classList.toggle('is-lit', idx === beatInBar);
    });
  }

  function clearBeatDots() {
    if (!dom['beat-dots']) return;
    dom['beat-dots'].querySelectorAll('.beat-dot').forEach((dot) => {
      dot.classList.remove('is-lit');
    });
  }

  /* ========================================================================
     VIEW 1: LANDING & INVITE DETECTION
     ======================================================================== */

  function renderLandingView() {
    const st = State.state;
    const isInvite = st.fromSharedLink && st.role === 'second';

    if (isInvite) {
      dom['invite-banner'].classList.remove('hidden');
      const song = State.getSong();
      const fromCity = st.cityA ? ' from ' + st.cityA : '';
      dom['invite-banner-title'].textContent = 'your friend' + fromCity + ' left their half waiting';
      dom['invite-banner-meta'].textContent =
        '4 poses · ' + song.title + ' · finish the right half on the same beat';

      dom['invite-preview-thumbs'].textContent = '';
      st.leftPhotos.forEach((src, i) => {
        const img = document.createElement('img');
        img.className = 'invite-thumb';
        img.alt = 'Friend pose ' + (i + 1);
        if (src) img.src = src;
        dom['invite-preview-thumbs'].appendChild(img);
      });

      dom['btn-landing-start'].textContent = 'Finish your half';
      dom['btn-landing-customize'].classList.add('hidden');
      dom['label-scan-qr'].classList.add('hidden');
      dom['btn-landing-resume'].classList.add('hidden');
      dom['btn-landing-start-own'].classList.remove('hidden');
    } else {
      dom['invite-banner'].classList.add('hidden');
      dom['btn-landing-start'].textContent = 'Start';
      dom['btn-landing-customize'].classList.remove('hidden');
      dom['label-scan-qr'].classList.remove('hidden');
      dom['btn-landing-start-own'].classList.add('hidden');

      const saved = State.loadActiveSession();
      const hasProgress =
        saved &&
        ((saved.leftPhotos && saved.leftPhotos.some(Boolean)) ||
          (saved.rightPhotos && saved.rightPhotos.some(Boolean)));
      dom['btn-landing-resume'].classList.toggle('hidden', !hasProgress);
    }

    switchView('landing');
  }

  /* ========================================================================
     VIEW 2: SETUP (SONG, 4 POSES, CITIES, PAPER THEME)
     ======================================================================== */

  function renderSetupView() {
    const cfg = State.config;
    const st = State.state;

    dom['song-list'].textContent = '';
    cfg.songs.forEach((song) => {
      const isSelected = st.songId === song.id;
      const row = document.createElement('div');
      row.className = 'song-option' + (isSelected ? ' is-selected' : '');
      row.setAttribute('role', 'radio');
      row.setAttribute('aria-checked', String(isSelected));
      row.tabIndex = 0;

      const info = document.createElement('div');
      info.className = 'song-info';
      const titleEl = document.createElement('span');
      titleEl.className = 'song-title';
      titleEl.textContent = song.title;
      const subEl = document.createElement('span');
      subEl.className = 'song-sub';
      subEl.textContent = song.subtitle;
      info.appendChild(titleEl);
      info.appendChild(subEl);

      const previewBtn = document.createElement('button');
      previewBtn.type = 'button';
      previewBtn.className = 'song-preview-btn';
      const isThisPlaying = Music.isPlaying && Music.currentSong && Music.currentSong.id === song.id;
      previewBtn.textContent = isThisPlaying ? 'pause' : 'preview';
      previewBtn.addEventListener('click', (ev) => {
        ev.stopPropagation();
        selectSong(song.id, true);
      });

      row.addEventListener('click', () => selectSong(song.id, false));
      row.addEventListener('keydown', (ev) => {
        if (ev.key === 'Enter' || ev.key === ' ') {
          ev.preventDefault();
          selectSong(song.id, false);
        }
      });

      row.appendChild(info);
      row.appendChild(previewBtn);
      dom['song-list'].appendChild(row);
    });

    dom['pose-grid'].textContent = '';
    dom['pose-count-badge'].textContent = st.selectedPoseIds.length + '/4 selected';
    cfg.poses.forEach((pose) => {
      const orderIdx = st.selectedPoseIds.indexOf(pose.id);
      const isSelected = orderIdx !== -1;

      const card = document.createElement('button');
      card.type = 'button';
      card.className = 'pose-card' + (isSelected ? ' is-selected' : '');
      card.setAttribute('aria-pressed', String(isSelected));

      const head = document.createElement('div');
      head.className = 'pose-card-head';

      const thumb = document.createElement('img');
      thumb.className = 'pose-card-thumb';
      thumb.src = pose.guide;
      thumb.alt = '';
      thumb.setAttribute('aria-hidden', 'true');

      const badge = document.createElement('span');
      badge.className = 'pose-order-badge';
      badge.textContent = isSelected ? String(orderIdx + 1) : '+';

      head.appendChild(thumb);
      head.appendChild(badge);

      const titleEl = document.createElement('span');
      titleEl.className = 'pose-card-title';
      titleEl.textContent = pose.name;

      const cueEl = document.createElement('span');
      cueEl.className = 'pose-card-cue';
      cueEl.textContent = pose.cue;

      card.appendChild(head);
      card.appendChild(titleEl);
      card.appendChild(cueEl);

      card.addEventListener('click', () => togglePoseSelection(pose.id));
      dom['pose-grid'].appendChild(card);
    });

    dom['input-city-a'].value = st.cityA || '';
    dom['input-city-b'].value = st.cityB || '';
    dom['input-caption'].value = st.caption || State.getSong().defaultCaption;

    renderThemeSwatches(dom['setup-theme-swatches'], (themeId) => {
      State.state.themeId = themeId;
      State.saveActiveSession();
      renderSetupView();
    });

    dom['btn-setup-continue'].disabled = st.selectedPoseIds.length !== 4;
    switchView('setup');
  }

  function selectSong(songId, togglePlayback) {
    const prevSong = State.getSong();
    const nextSong = State.getSong(songId);
    State.state.songId = nextSong.id;

    if (!State.state.caption || State.state.caption === prevSong.defaultCaption) {
      State.state.caption = nextSong.defaultCaption;
    }

    Music.setSong(nextSong);
    if (togglePlayback) {
      if (Music.isPlaying && Music.currentSong && Music.currentSong.id === nextSong.id) {
        Music.pause();
      } else {
        Music.play(true);
      }
    }
    State.saveActiveSession();
    renderSetupView();
  }

  function togglePoseSelection(poseId) {
    const list = State.state.selectedPoseIds.slice();
    const idx = list.indexOf(poseId);
    if (idx !== -1) {
      list.splice(idx, 1);
    } else if (list.length < 4) {
      list.push(poseId);
    } else {
      list.shift();
      list.push(poseId);
    }
    State.state.selectedPoseIds = list;
    State.saveActiveSession();
    renderSetupView();
  }

  function renderThemeSwatches(container, onSelect) {
    if (!container) return;
    container.textContent = '';
    State.config.stripThemes.forEach((theme) => {
      const selected = State.state.themeId === theme.id;
      const btn = document.createElement('button');
      btn.type = 'button';
      btn.className = 'swatch-btn' + (selected ? ' is-selected' : '');
      btn.setAttribute('role', 'radio');
      btn.setAttribute('aria-checked', String(selected));

      const dot = document.createElement('span');
      dot.className = 'swatch-dot';
      dot.style.backgroundColor = theme.paper;

      const label = document.createElement('span');
      label.textContent = theme.label;

      btn.appendChild(dot);
      btn.appendChild(label);
      btn.addEventListener('click', () => onSelect(theme.id));
      container.appendChild(btn);
    });
  }

  /* ========================================================================
     FILTER STUDIOS (LIVE CAMERA & POST-CAPTURE NON-DESTRUCTIVE EDITING)
     ======================================================================== */

  function initFilterRails() {
    captureFilterRail = new FilterUI.FilterRailController({
      tabsEl: dom['capture-filter-tabs'],
      stripEl: dom['capture-filter-strip'],
      prevBtn: dom['btn-capture-rail-prev'],
      nextBtn: dom['btn-capture-rail-next'],
      onSelect: handleCaptureFilterSelected,
    });

    resultFilterRail = new FilterUI.FilterRailController({
      tabsEl: dom['result-filter-tabs'],
      stripEl: dom['result-filter-strip'],
      prevBtn: dom['btn-result-rail-prev'],
      nextBtn: dom['btn-result-rail-next'],
      onSelect: handleResultFilterSelected,
    });
  }

  function isCurrentSlotCaptured() {
    const originals = State.getActiveOriginalsArray();
    return Boolean(originals[State.state.currentSlot]);
  }

  function syncLiveCameraFilter() {
    const st = State.state;
    const isFirst = st.role === 'first';
    const activeVideo = isFirst ? dom['camera-video-left'] : dom['camera-video-right'];
    const activeOverlay = isFirst ? dom['live-overlay-left'] : dom['live-overlay-right'];
    const inactiveVideo = isFirst ? dom['camera-video-right'] : dom['camera-video-left'];
    const inactiveOverlay = isFirst ? dom['live-overlay-right'] : dom['live-overlay-left'];

    // Clear inactive side
    FiltersEngine.applyLivePreviewFilter(inactiveVideo, inactiveOverlay, 'natural', 0);

    // Only show live overlay while slot is showing live camera (not a captured still)
    if (!isCurrentSlotCaptured() && mediaStream) {
      FiltersEngine.applyLivePreviewFilter(
        activeVideo,
        activeOverlay,
        st.liveFilterId,
        st.liveFilterIntensity
      );
    } else {
      FiltersEngine.applyLivePreviewFilter(activeVideo, activeOverlay, 'natural', 0);
    }
  }

  function syncCaptureFilterStudioUI() {
    const st = State.state;
    const slot = st.currentSlot;
    const side = State.getActiveSide();
    const editingCaptured = isCurrentSlotCaptured();

    let activeFilterId = st.liveFilterId || 'natural';
    let activeIntensity =
      typeof st.liveFilterIntensity === 'number' ? st.liveFilterIntensity : 100;

    if (editingCaptured) {
      const sf = State.getSlotFilter(side, slot);
      activeFilterId = sf.id;
      activeIntensity = sf.intensity;
    }

    const fltObj = FiltersConfig.getFilterById(activeFilterId);

    dom['capture-filter-mode-badge'].textContent = editingCaptured
      ? 'edit ' + (slot + 1) + '/4'
      : 'live filter';
    dom['capture-filter-mode-badge'].classList.toggle('is-editing', editingCaptured);
    dom['capture-filter-active-name'].textContent = fltObj.name;

    dom['btn-capture-compare'].classList.toggle('hidden', !editingCaptured);
    dom['btn-capture-compare'].classList.toggle('is-active', captureCompareOriginal);
    dom['btn-capture-compare'].setAttribute('aria-pressed', String(captureCompareOriginal));
    dom['btn-capture-save-single'].classList.toggle('hidden', !editingCaptured);

    dom['range-capture-intensity'].value = String(activeIntensity);
    dom['capture-intensity-val'].textContent = Math.round(activeIntensity) + '%';

    if (captureFilterRail) {
      captureFilterRail.setSelected(activeFilterId, false);
      const previewSource = editingCaptured
        ? State.getActiveOriginalsArray()[slot]
        : null;
      captureFilterRail.setPreviewSource(previewSource);
    }

    // Compare badge overlay on captured image
    const showLeftCompare = editingCaptured && side === 'left' && captureCompareOriginal;
    const showRightCompare = editingCaptured && side === 'right' && captureCompareOriginal;
    dom['compare-badge-left'].classList.toggle('hidden', !showLeftCompare);
    dom['compare-badge-right'].classList.toggle('hidden', !showRightCompare);

    syncLiveCameraFilter();
  }

  async function applyPostCaptureFilterToSlot(side, slotIndex, filterId, intensity) {
    const originals = side === 'left' ? State.state.leftOriginals : State.state.rightOriginals;
    const photos = side === 'left' ? State.state.leftPhotos : State.state.rightPhotos;
    const origSrc = originals[slotIndex];
    if (!origSrc) return;

    const token = ++slotRenderToken;
    State.setSlotFilter(side, slotIndex, filterId, intensity);

    try {
      const rendered = await FiltersEngine.renderFilteredDataUrl(
        origSrc,
        filterId,
        intensity,
        PhotoGen.HALF_CAPTURE_W,
        PhotoGen.HALF_CAPTURE_H
      );
      if (token !== slotRenderToken) return;
      photos[slotIndex] = rendered;
      State.saveActiveSession();
      updateCaptureViewUI();
    } catch (err) {
      showToast('Could not apply filter.');
    }
  }

  function handleCaptureFilterSelected(filterId) {
    const resolved = FiltersConfig.resolveFilterId(filterId);
    captureCompareOriginal = false;

    if (isCurrentSlotCaptured()) {
      const side = State.getActiveSide();
      const slot = State.state.currentSlot;
      const prevSf = State.getSlotFilter(side, slot);
      const nextIntensity = prevSf.intensity === 0 ? 100 : prevSf.intensity;
      // Also keep liveFilterId synced for subsequent shots
      State.state.liveFilterId = resolved;
      State.state.liveFilterIntensity = nextIntensity;
      if (!State.state.stripFilterOverride) {
        State.state.filterId = resolved;
        State.state.filterIntensity = nextIntensity;
      }
      applyPostCaptureFilterToSlot(side, slot, resolved, nextIntensity);
    } else {
      State.state.liveFilterId = resolved;
      if (State.state.liveFilterIntensity === 0) {
        State.state.liveFilterIntensity = 100;
      }
      if (!State.state.stripFilterOverride) {
        State.state.filterId = resolved;
        State.state.filterIntensity = State.state.liveFilterIntensity;
      }
      State.saveActiveSession();
      syncCaptureFilterStudioUI();
    }
  }

  function handleCaptureIntensityInput(val) {
    const pct = Math.max(0, Math.min(100, parseInt(val, 10) || 0));
    captureCompareOriginal = false;
    dom['capture-intensity-val'].textContent = pct + '%';

    if (isCurrentSlotCaptured()) {
      const side = State.getActiveSide();
      const slot = State.state.currentSlot;
      const sf = State.getSlotFilter(side, slot);
      State.setSlotFilter(side, slot, sf.id, pct);
      if (captureFilterDebounce) global.clearTimeout(captureFilterDebounce);
      captureFilterDebounce = global.setTimeout(() => {
        applyPostCaptureFilterToSlot(side, slot, sf.id, pct);
      }, 45);
    } else {
      State.state.liveFilterIntensity = pct;
      syncLiveCameraFilter();
    }
  }

  function handleCaptureFilterReset() {
    captureCompareOriginal = false;
    if (isCurrentSlotCaptured()) {
      const side = State.getActiveSide();
      const slot = State.state.currentSlot;
      applyPostCaptureFilterToSlot(side, slot, 'natural', 100);
      showToast('Restored original 3:4 photo.');
    } else {
      State.state.liveFilterId = 'natural';
      State.state.liveFilterIntensity = 100;
      State.saveActiveSession();
      syncCaptureFilterStudioUI();
      showToast('Live filter reset to Natural.');
    }
  }

  async function handleSaveSingle34Photo() {
    if (!isCurrentSlotCaptured()) return;
    const side = State.getActiveSide();
    const slot = State.state.currentSlot;
    const orig = State.getActiveOriginalsArray()[slot];
    const sf = State.getSlotFilter(side, slot);
    try {
      const out = await PhotoGen.exportSingle34Photo(
        orig,
        captureCompareOriginal ? 'natural' : sf.id,
        captureCompareOriginal ? 0 : sf.intensity
      );
      Sharing.downloadBlob(
        out.blob,
        out.dataUrl,
        'other-half-pose-' + (slot + 1) + '-3x4.png'
      );
      showToast('Saved 3:4 photo (' + out.width + '×' + out.height + ')!');
    } catch (err) {
      showToast('Could not export 3:4 photo.');
    }
  }

  /* ========================================================================
     VIEW 3: SPLIT-FRAME 3:4 CAMERA & BEAT-SYNCED CAPTURE
     ======================================================================== */

  function getActiveVideoEl() {
    return State.state.role === 'first'
      ? dom['camera-video-left']
      : dom['camera-video-right'];
  }

  async function applyWidestHardwareZoom(stream) {
    hwZoomCaps = null;
    if (!stream) return;
    const track = stream.getVideoTracks()[0];
    if (!track || typeof track.getCapabilities !== 'function') return;
    try {
      const caps = track.getCapabilities();
      if (caps && caps.zoom && typeof caps.zoom.min === 'number') {
        hwZoomCaps = {
          min: caps.zoom.min,
          max: caps.zoom.max || caps.zoom.min,
          step: caps.zoom.step || 0.1,
        };
        await track.applyConstraints({ advanced: [{ zoom: hwZoomCaps.min }] }).catch(() => {});
      }
    } catch (err) {
      hwZoomCaps = null;
    }
  }

  function updateVideoFraming() {
    const st = State.state;
    const isMirrored = Boolean(st.mirrored);
    const isWide = (st.cameraFitMode || 'fill') === 'wide';
    const zoom = Math.max(0.75, Math.min(1.6, Number(st.cameraZoom) || 1.0));

    [dom['camera-video-left'], dom['camera-video-right']].forEach((videoEl) => {
      if (!videoEl) return;
      videoEl.classList.toggle('is-mirrored', isMirrored);
      videoEl.classList.toggle('is-wide-fit', isWide);
      videoEl.style.setProperty('--cam-zoom', String(zoom));
    });

    if (dom['btn-fit-mode']) {
      dom['btn-fit-mode'].textContent = isWide ? 'wide: on' : 'wide: off';
      dom['btn-fit-mode'].classList.toggle('is-active', isWide);
      dom['btn-fit-mode'].setAttribute('aria-pressed', String(isWide));
    }
    if (dom['range-camera-zoom']) {
      dom['range-camera-zoom'].value = zoom.toFixed(2);
    }
    if (dom['zoom-value-label']) {
      dom['zoom-value-label'].textContent = zoom.toFixed(1) + '×';
    }
  }

  async function startCamera() {
    stopCamera();
    const activeVideo = getActiveVideoEl();
    setCameraStatus('');

    if (!global.navigator || !global.navigator.mediaDevices || !global.navigator.mediaDevices.getUserMedia) {
      setCameraStatus('Camera not supported in this browser. Use "upload photo" or "demo shot" below.');
      return false;
    }

    const facing = State.state.facingMode || 'user';
    const isPortraitViewport = global.innerHeight >= global.innerWidth;

    // Request native 3:4 portrait sensor (or 4:3 on landscape desktop) at widest optical FOV
    const primaryConstraints = {
      video: {
        facingMode: { ideal: facing },
        aspectRatio: { ideal: isPortraitViewport ? 3 / 4 : 4 / 3 },
        width: { ideal: isPortraitViewport ? 720 : 960 },
        height: { ideal: isPortraitViewport ? 960 : 720 },
      },
      audio: false,
    };

    try {
      try {
        mediaStream = await global.navigator.mediaDevices.getUserMedia(primaryConstraints);
      } catch (constraintErr) {
        mediaStream = await global.navigator.mediaDevices.getUserMedia({
          video: { facingMode: { ideal: facing } },
          audio: false,
        });
      }

      await applyWidestHardwareZoom(mediaStream);

      if (activeVideo) {
        activeVideo.srcObject = mediaStream;
        activeVideo.onloadedmetadata = () => {
          updateVideoFraming();
          syncLiveCameraFilter();
        };
        await activeVideo.play().catch(() => {});
      }
      updateCaptureViewUI();
      return true;
    } catch (err) {
      setCameraStatus(
        'Camera permission unavailable — you can still upload 3:4 photos or tap "demo shot" to test every filter.'
      );
      updateCaptureViewUI();
      return false;
    }
  }

  function stopCamera() {
    hwZoomCaps = null;
    if (mediaStream) {
      mediaStream.getTracks().forEach((track) => {
        try {
          track.stop();
        } catch (err) {
          // Ignore
        }
      });
      mediaStream = null;
    }
    [dom['camera-video-left'], dom['camera-video-right']].forEach((vid) => {
      if (!vid) return;
      vid.onloadedmetadata = null;
      vid.srcObject = null;
      vid.style.filter = 'none';
    });
    FiltersEngine.applyLivePreviewFilter(null, dom['live-overlay-left'], 'natural', 0);
    FiltersEngine.applyLivePreviewFilter(null, dom['live-overlay-right'], 'natural', 0);
  }

  function setCameraStatus(msg) {
    if (!dom['camera-status-bar']) return;
    if (!msg) {
      dom['camera-status-bar'].classList.add('hidden');
      dom['camera-status-bar'].textContent = '';
    } else {
      dom['camera-status-bar'].textContent = msg;
      dom['camera-status-bar'].classList.remove('hidden');
    }
  }

  async function openCaptureView(slotIndex) {
    const st = State.state;
    captureCompareOriginal = false;
    if (typeof slotIndex === 'number') {
      st.currentSlot = Math.max(0, Math.min(3, slotIndex));
    } else {
      const activeArr = State.getActivePhotosArray();
      const firstEmpty = activeArr.findIndex((p) => !p);
      st.currentSlot = firstEmpty === -1 ? 0 : firstEmpty;
    }

    Music.setSong(State.getSong());
    switchView('capture');
    updateCaptureViewUI();
    await startCamera();
  }

  function updateCaptureViewUI() {
    const st = State.state;
    const slot = st.currentSlot;
    const isFirst = st.role === 'first';
    const poses = State.getSelectedPoses();
    const pose = poses[slot] || poses[0];
    const song = State.getSong();

    dom['capture-counter'].textContent = slot + 1 + '/4';
    dom['capture-pose-name'].textContent = pose.name;
    dom['capture-pose-cue'].textContent = pose.cue;
    dom['capture-lyric-line'].textContent =
      (song.beatLines && song.beatLines[slot]) || st.caption || song.defaultCaption;

    dom['label-left'].textContent = isFirst ? 'your half' : 'their half';
    dom['label-right'].textContent = isFirst ? 'their half' : 'your half';

    dom['split-frame'].setAttribute('data-active-side', isFirst ? 'left' : 'right');
    dom['half-left'].classList.toggle('is-inactive', !isFirst);
    dom['half-right'].classList.toggle('is-inactive', isFirst);

    dom['guide-left'].src = pose.guide;
    dom['guide-right'].src = pose.guide;
    dom['guide-left'].classList.toggle('is-hidden', !st.showGuide);
    dom['guide-right'].classList.toggle('is-hidden', !st.showGuide);
    dom['btn-toggle-guide'].classList.toggle('is-active', st.showGuide);
    dom['btn-toggle-guide'].setAttribute('aria-pressed', String(st.showGuide));

    const isMirrored = Boolean(st.mirrored);
    dom['btn-flip-mirror'].textContent = isMirrored ? 'mirror: on' : 'mirror: off';
    updateVideoFraming();

    // Left Half contents (respecting Compare Original when active)
    const leftDisplaySrc =
      isFirst && captureCompareOriginal && st.leftOriginals[slot]
        ? st.leftOriginals[slot]
        : st.leftPhotos[slot];

    if (isFirst) {
      dom['camera-video-left'].classList.toggle('hidden', !mediaStream || Boolean(leftDisplaySrc));
      if (leftDisplaySrc) {
        dom['captured-img-left'].src = leftDisplaySrc;
        dom['captured-img-left'].classList.remove('hidden');
        dom['placeholder-left'].classList.add('hidden');
        dom['guide-left'].classList.add('is-hidden');
      } else {
        dom['captured-img-left'].classList.add('hidden');
        dom['placeholder-left'].classList.toggle('hidden', Boolean(mediaStream));
      }
    } else {
      dom['camera-video-left'].classList.add('hidden');
      if (leftDisplaySrc) {
        dom['captured-img-left'].src = leftDisplaySrc;
        dom['captured-img-left'].classList.remove('hidden');
        dom['placeholder-left'].classList.add('hidden');
        dom['guide-left'].classList.add('is-hidden');
      } else {
        dom['captured-img-left'].classList.add('hidden');
        dom['placeholder-left'].classList.remove('hidden');
      }
    }

    // Right Half contents (respecting Compare Original when active)
    const rightDisplaySrc =
      !isFirst && captureCompareOriginal && st.rightOriginals[slot]
        ? st.rightOriginals[slot]
        : st.rightPhotos[slot];

    if (!isFirst) {
      dom['camera-video-right'].classList.toggle('hidden', !mediaStream || Boolean(rightDisplaySrc));
      if (rightDisplaySrc) {
        dom['captured-img-right'].src = rightDisplaySrc;
        dom['captured-img-right'].classList.remove('hidden');
        dom['placeholder-right'].classList.add('hidden');
        dom['guide-right'].classList.add('is-hidden');
      } else {
        dom['captured-img-right'].classList.add('hidden');
        dom['placeholder-right'].classList.toggle('hidden', Boolean(mediaStream));
      }
    } else {
      dom['camera-video-right'].classList.add('hidden');
      if (rightDisplaySrc) {
        dom['captured-img-right'].src = rightDisplaySrc;
        dom['captured-img-right'].classList.remove('hidden');
        dom['placeholder-right'].classList.add('hidden');
      } else {
        dom['captured-img-right'].classList.add('hidden');
        dom['placeholder-right'].classList.remove('hidden');
      }
    }

    const activeHasShot = Boolean(State.getActivePhotosArray()[slot]);
    dom['btn-capture-single'].textContent = activeHasShot
      ? 'Retake ' + (slot + 1) + '/4'
      : 'Snap ' + (slot + 1) + '/4';

    dom['btn-capture-auto'].textContent = isShooting
      ? 'Shooting...'
      : State.isActiveSideComplete()
        ? 'Reshoot all 4 on beat'
        : 'Shoot on the beat';

    dom['btn-capture-auto'].disabled = isShooting;
    dom['btn-capture-single'].disabled = isShooting;

    const allDone = State.isActiveSideComplete();
    dom['capture-finish-row'].classList.toggle('hidden', !allDone || isShooting);
    dom['btn-capture-done'].textContent = isFirst
      ? 'Generate QR & send →'
      : 'Develop ★ your strip →';

    syncCaptureFilterStudioUI();
    renderSlotSelector();
  }

  function renderSlotSelector() {
    const st = State.state;
    const isFirst = st.role === 'first';
    dom['slot-selector'].textContent = '';

    for (let i = 0; i < 4; i += 1) {
      const btn = document.createElement('button');
      btn.type = 'button';
      const activeDone = Boolean(isFirst ? st.leftPhotos[i] : st.rightPhotos[i]);
      btn.className =
        'slot-tile' +
        (st.currentSlot === i ? ' is-current' : '') +
        (activeDone ? ' is-done' : '');
      btn.setAttribute('role', 'tab');
      btn.setAttribute('aria-selected', String(st.currentSlot === i));

      const box = document.createElement('div');
      box.className = 'slot-thumb-box';

      if (st.leftPhotos[i]) {
        const lImg = document.createElement('img');
        lImg.className = 'slot-thumb-half';
        lImg.src = st.leftPhotos[i];
        lImg.alt = '';
        box.appendChild(lImg);
      } else {
        const lEmpty = document.createElement('div');
        lEmpty.className = 'slot-thumb-empty';
        box.appendChild(lEmpty);
      }

      if (st.rightPhotos[i]) {
        const rImg = document.createElement('img');
        rImg.className = 'slot-thumb-half';
        rImg.src = st.rightPhotos[i];
        rImg.alt = '';
        box.appendChild(rImg);
      } else {
        const rEmpty = document.createElement('div');
        rEmpty.className = 'slot-thumb-empty';
        box.appendChild(rEmpty);
      }

      const meta = document.createElement('span');
      meta.className = 'slot-meta';
      meta.textContent = (activeDone ? '★ ' : '') + (i + 1) + '/4';

      btn.appendChild(box);
      btn.appendChild(meta);
      btn.addEventListener('click', () => {
        if (isShooting) return;
        captureCompareOriginal = false;
        State.state.currentSlot = i;
        updateCaptureViewUI();
      });

      dom['slot-selector'].appendChild(btn);
    }
  }

  function sleep(ms) {
    return new Promise((resolve) => global.setTimeout(resolve, ms));
  }

  function triggerShutterFlash() {
    const el = dom['shutter-flash'];
    if (!el) return;
    el.classList.remove('is-flashing');
    void el.offsetWidth;
    el.classList.add('is-flashing');
  }

  /**
   * Commit a newly captured 3:4 untouched original into state and immediately
   * render its live-selected filter non-destructively.
   */
  async function commitOriginalCapture(slot, side, originalDataUrl) {
    const st = State.state;
    const filterId = st.liveFilterId || 'natural';
    const intensity =
      typeof st.liveFilterIntensity === 'number' ? st.liveFilterIntensity : 100;

    if (side === 'left') {
      st.leftOriginals[slot] = originalDataUrl;
    } else {
      st.rightOriginals[slot] = originalDataUrl;
    }
    State.setSlotFilter(side, slot, filterId, intensity);

    const filteredUrl = await FiltersEngine.renderFilteredDataUrl(
      originalDataUrl,
      filterId,
      intensity,
      PhotoGen.HALF_CAPTURE_W,
      PhotoGen.HALF_CAPTURE_H
    );

    if (side === 'left') {
      st.leftPhotos[slot] = filteredUrl;
    } else {
      st.rightPhotos[slot] = filteredUrl;
    }

    if (!st.stripFilterOverride) {
      st.filterId = filterId;
      st.filterIntensity = intensity;
    }
    State.saveActiveSession();
    updateCaptureViewUI();
  }

  async function captureActiveSlotNow(forceDemo) {
    const st = State.state;
    const slot = st.currentSlot;
    const side = State.getActiveSide();
    const videoEl = getActiveVideoEl();
    const pose = State.getSelectedPoses()[slot];

    let originalDataUrl = null;
    if (!forceDemo && mediaStream && videoEl && videoEl.videoWidth > 0) {
      originalDataUrl = PhotoGen.captureHalfFromVideo(videoEl, {
        mirrored: st.mirrored,
        fitMode: st.cameraFitMode || 'fill',
        zoom: st.cameraZoom || 1.0,
      });
    } else {
      originalDataUrl = PhotoGen.generateDemoHalf(slot, side, pose ? pose.name : '');
    }

    if (!originalDataUrl) {
      showToast('Could not capture frame — try upload or demo shot.');
      return false;
    }

    Music.playShutter();
    triggerShutterFlash();
    captureCompareOriginal = false;

    await commitOriginalCapture(slot, side, originalDataUrl);
    return true;
  }

  function cancelShootingSequence() {
    shootCancelled = true;
    isShooting = false;
    if (dom['countdown-overlay']) {
      dom['countdown-overlay'].classList.add('hidden');
    }
  }

  async function runCountdownAndCapture(slotIndex) {
    const st = State.state;
    st.currentSlot = slotIndex;
    captureCompareOriginal = false;
    if (st.role === 'first') {
      st.leftOriginals[slotIndex] = null;
      st.leftPhotos[slotIndex] = null;
    } else {
      st.rightOriginals[slotIndex] = null;
      st.rightPhotos[slotIndex] = null;
    }
    updateCaptureViewUI();

    const beatMs = Music.getBeatMs();
    const beats = State.config.app.countdownBeats || 3;

    dom['countdown-overlay'].classList.remove('hidden');

    for (let count = beats; count >= 1; count -= 1) {
      if (shootCancelled) {
        dom['countdown-overlay'].classList.add('hidden');
        return false;
      }
      dom['countdown-number'].textContent = String(count);
      dom['countdown-number'].style.animation = 'none';
      void dom['countdown-number'].offsetWidth;
      dom['countdown-number'].style.animation = '';
      Music.playCountdownTick(count === 1);
      await sleep(beatMs);
    }

    dom['countdown-overlay'].classList.add('hidden');
    if (shootCancelled) return false;

    await captureActiveSlotNow(false);
    return true;
  }

  async function handleAutoBeatShoot() {
    if (isShooting) return;
    isShooting = true;
    shootCancelled = false;

    await Music.play(true);

    const activeArr = State.getActivePhotosArray();
    const activeOrigs = State.getActiveOriginalsArray();
    const allAlreadyFilled = activeArr.every(Boolean);
    const startFrom = allAlreadyFilled ? 0 : activeArr.findIndex((p) => !p);

    if (allAlreadyFilled) {
      for (let i = 0; i < 4; i += 1) {
        activeArr[i] = null;
        activeOrigs[i] = null;
      }
    }

    updateCaptureViewUI();

    for (let i = Math.max(0, startFrom); i < 4; i += 1) {
      if (shootCancelled) break;
      if (!allAlreadyFilled && activeArr[i]) continue;
      const captured = await runCountdownAndCapture(i);
      if (!captured) break;
      if (i < 3) {
        await sleep(Math.max(450, Music.getBeatMs()));
      }
    }

    isShooting = false;
    updateCaptureViewUI();

    if (!shootCancelled && State.isActiveSideComplete()) {
      showToast('All 4 poses captured! Tap any slot to fine-tune filters or continue.');
    }
  }

  async function handleSingleSnap() {
    if (isShooting) return;
    isShooting = true;
    shootCancelled = false;

    if (!Music.isPlaying) {
      await Music.play(false);
    }

    await runCountdownAndCapture(State.state.currentSlot);
    isShooting = false;
    updateCaptureViewUI();
  }

  function proceedAfterCapture() {
    if (!State.isActiveSideComplete()) {
      showToast('Take all 4 poses before continuing.');
      return;
    }
    if (State.state.role === 'first') {
      renderHandoffView();
    } else {
      renderResultView();
    }
  }

  /* ========================================================================
     QR CARD BUILDER (INVITE & RESULT)
     ======================================================================== */

  async function syncFilteredPhotosForSharing() {
    const st = State.state;
    if (!st.stripFilterOverride) return;
    const fId = st.filterId || 'natural';
    const pct = typeof st.filterIntensity === 'number' ? st.filterIntensity : 100;

    for (let i = 0; i < 4; i += 1) {
      if (st.leftOriginals[i]) {
        st.leftPhotos[i] = await FiltersEngine.renderFilteredDataUrl(
          st.leftOriginals[i],
          fId,
          pct,
          PhotoGen.HALF_CAPTURE_W,
          PhotoGen.HALF_CAPTURE_H
        );
      }
      if (st.rightOriginals[i]) {
        st.rightPhotos[i] = await FiltersEngine.renderFilteredDataUrl(
          st.rightOriginals[i],
          fId,
          pct,
          PhotoGen.HALF_CAPTURE_W,
          PhotoGen.HALF_CAPTURE_H
        );
      }
    }
  }

  async function buildCurrentQrBundle(mode) {
    if (mode === 'result') {
      await syncFilteredPhotosForSharing();
    }
    const bundle = await Sharing.buildShareLink(State.state, mode);
    latestShareBundle = Object.assign({}, bundle, { mode });

    const song = State.getSong();
    const cities =
      State.state.cityA && State.state.cityB
        ? State.state.cityA + ' · ' + State.state.cityB
        : '4 poses · ' + song.title;

    latestQrCard = await QR.renderQrCard(bundle.url, {
      heading:
        mode === 'result'
          ? 'scan to view our strip'
          : 'scan to finish your half',
      subtitle: cities,
    });

    return { bundle: latestShareBundle, qrCard: latestQrCard };
  }

  function setHandoffTab(tab) {
    const showQr = tab === 'qr';
    dom['btn-handoff-tab-qr'].classList.toggle('is-active', showQr);
    dom['btn-handoff-tab-qr'].setAttribute('aria-selected', String(showQr));
    dom['btn-handoff-tab-strip'].classList.toggle('is-active', !showQr);
    dom['btn-handoff-tab-strip'].setAttribute('aria-selected', String(!showQr));
    dom['handoff-qr-preview'].classList.toggle('hidden', !showQr);
    dom['handoff-strip-preview'].classList.toggle('hidden', showQr);
  }

  /* ========================================================================
     VIEW 4: HANDOFF (PERSON 1 -> QR CODE CARD)
     ======================================================================== */

  async function renderHandoffView() {
    switchView('handoff');
    setHandoffTab('qr');
    dom['handoff-link-status'].textContent = 'building scannable QR card...';

    try {
      latestStripOutput = await PhotoGen.renderPhotoStrip(
        dom['strip-canvas'],
        State.state,
        State.config
      );
      dom['handoff-strip-preview'].src = latestStripOutput.dataUrl;
    } catch (err) {
      showToast('Could not render strip preview.');
    }

    try {
      const { bundle, qrCard } = await buildCurrentQrBundle('invite');
      dom['handoff-qr-preview'].src = qrCard.dataUrl;
      dom['modal-qr-img'].src = qrCard.dataUrl;
      dom['handoff-link-status'].textContent = bundle.portable
        ? 'QR v' + qrCard.version + ' ready (' + bundle.length + ' chars) · scans on any phone'
        : 'compact QR ready · full-res stored in this browser';
    } catch (err) {
      dom['handoff-link-status'].textContent = 'could not generate QR card';
      showToast('Could not build QR card.');
    }
  }

  function downloadCurrentQrCard() {
    if (!latestQrCard.dataUrl) {
      showToast('QR card is still generating — try again in a moment.');
      return;
    }
    const name =
      latestShareBundle.mode === 'result'
        ? 'other-half-strip-qr.png'
        : 'other-half-invite-qr.png';
    Sharing.downloadBlob(latestQrCard.blob, latestQrCard.dataUrl, name);
    showToast('QR card downloaded! Send it to your friend to scan.');
  }

  async function shareCurrentQrImage() {
    if (!latestQrCard.blob) {
      await buildCurrentQrBundle(latestShareBundle.mode || 'invite');
    }
    const isResult = latestShareBundle.mode === 'result';
    const res = await Sharing.nativeShareImage(
      latestQrCard.blob,
      isResult ? 'other-half-strip-qr.png' : 'other-half-invite-qr.png',
      isResult ? 'other half ★ scan our strip' : 'other half ★ scan to finish your half',
      isResult
        ? 'Scan this QR code to open our completed Other Half photo strip!'
        : 'Scan this QR code to finish your half of our 4-pose photo strip!',
      latestShareBundle.url
    );
    if (res.ok) {
      showToast('QR card shared!');
      return;
    }
    if (res.reason === 'cancelled') return;

    openQrShareModal(isResult ? 'result' : 'invite');
  }

  async function openQrShareModal(mode) {
    await buildCurrentQrBundle(mode);
    dom['modal-qr-img'].src = latestQrCard.dataUrl;
    const isResult = mode === 'result';
    openShareModal(
      isResult ? 'strip QR code' : 'send QR code',
      isResult
        ? 'Download or share this QR card. Anyone who scans it opens your completed strip.'
        : 'Download or share this QR card. Your friend scans it with their phone camera or Google Lens to finish their half.',
      latestShareBundle.url
    );
  }

  function simulateFriendSideNow() {
    State.state.role = 'second';
    State.state.currentSlot = 0;
    State.saveActiveSession();
    showToast('Now shooting their half (right side)!');
    openCaptureView(0);
  }

  /* ========================================================================
     VIEW 5: COMPLETED STRIP RESULT (★ your strip + 15-Filter Studio)
     ======================================================================== */

  async function renderResultView() {
    switchView('result');
    resultCompareOriginal = false;

    const st = State.state;
    const song = State.getSong();
    const cityStr =
      st.cityA && st.cityB
        ? st.cityA + ' · ' + st.cityB
        : '2 cities';
    dom['result-subtitle'].textContent = '4 poses · ' + song.title + ' · ' + cityStr;

    // Feed user's real 3:4 photo into result filter thumbnails
    const thumbSource =
      st.rightOriginals[0] ||
      st.leftOriginals[0] ||
      st.rightPhotos[0] ||
      st.leftPhotos[0] ||
      null;
    if (resultFilterRail) {
      resultFilterRail.setPreviewSource(thumbSource);
      resultFilterRail.setSelected(st.filterId || 'natural', false);
    }

    renderResultControls();
    await refreshResultStripCanvas();
  }

  function renderResultControls() {
    const st = State.state;
    const fltObj = FiltersConfig.getFilterById(st.filterId || 'natural');
    const pct = typeof st.filterIntensity === 'number' ? st.filterIntensity : 100;

    dom['result-filter-active-name'].textContent = fltObj.name;
    dom['range-result-intensity'].value = String(pct);
    dom['result-intensity-val'].textContent = Math.round(pct) + '%';

    dom['btn-result-compare'].classList.toggle('is-active', resultCompareOriginal);
    dom['btn-result-compare'].setAttribute('aria-pressed', String(resultCompareOriginal));
    dom['result-compare-badge'].classList.toggle('hidden', !resultCompareOriginal);

    if (resultFilterRail) {
      resultFilterRail.setSelected(fltObj.id, false);
    }

    const showSeam = Boolean(st.showSeam);
    dom['btn-toggle-seam'].textContent = showSeam ? 'split line' : 'seamless';
    dom['btn-toggle-seam'].classList.toggle('is-active', showSeam);
    dom['btn-toggle-seam'].setAttribute('aria-pressed', String(showSeam));

    renderThemeSwatches(dom['result-theme-swatches'], (themeId) => {
      State.state.themeId = themeId;
      State.saveActiveSession();
      renderResultControls();
      refreshResultStripCanvas();
    });
  }

  function handleResultFilterSelected(filterId) {
    const resolved = FiltersConfig.resolveFilterId(filterId);
    resultCompareOriginal = false;
    State.state.filterId = resolved;
    State.state.stripFilterOverride = true;
    if (State.state.filterIntensity === 0) {
      State.state.filterIntensity = 100;
    }
    State.saveActiveSession();
    renderResultControls();
    refreshResultStripCanvas();
  }

  function handleResultIntensityInput(val) {
    const pct = Math.max(0, Math.min(100, parseInt(val, 10) || 0));
    resultCompareOriginal = false;
    State.state.filterIntensity = pct;
    State.state.stripFilterOverride = true;
    dom['result-intensity-val'].textContent = pct + '%';
    dom['btn-result-compare'].classList.remove('is-active');
    dom['result-compare-badge'].classList.add('hidden');

    if (resultFilterDebounce) global.clearTimeout(resultFilterDebounce);
    resultFilterDebounce = global.setTimeout(() => {
      State.saveActiveSession();
      refreshResultStripCanvas();
    }, 65);
  }

  function handleResultFilterReset() {
    resultCompareOriginal = false;
    State.state.filterId = 'natural';
    State.state.filterIntensity = 100;
    State.state.stripFilterOverride = true;
    for (let i = 0; i < 4; i += 1) {
      State.setSlotFilter('left', i, 'natural', 100);
      State.setSlotFilter('right', i, 'natural', 100);
      if (State.state.leftOriginals[i]) State.state.leftPhotos[i] = State.state.leftOriginals[i];
      if (State.state.rightOriginals[i]) State.state.rightPhotos[i] = State.state.rightOriginals[i];
    }
    State.saveActiveSession();
    renderResultControls();
    refreshResultStripCanvas();
    showToast('Restored original unfiltered photos.');
  }

  async function refreshResultStripCanvas() {
    const token = ++stripRenderToken;
    dom['result-loading'].classList.remove('hidden');
    try {
      const output = await PhotoGen.renderPhotoStrip(
        dom['strip-canvas'],
        State.state,
        State.config,
        { compareOriginal: resultCompareOriginal }
      );
      if (token !== stripRenderToken) return;
      latestStripOutput = output;
      dom['result-strip-preview'].src = output.dataUrl;
      dom['modal-save-img'].src = output.dataUrl;
    } catch (err) {
      showToast('Failed to develop strip image.');
    } finally {
      if (token === stripRenderToken) {
        dom['result-loading'].classList.add('hidden');
      }
    }
  }

  function getDownloadFilename() {
    const d = new Date();
    const stamp =
      d.getFullYear() +
      String(d.getMonth() + 1).padStart(2, '0') +
      String(d.getDate()).padStart(2, '0');
    return 'other-half-strip-' + stamp + '.png';
  }

  async function handleSaveImage(openModalToo) {
    // Ensure downloaded strip reflects the actual filtered output (not Compare Original preview)
    if (resultCompareOriginal) {
      resultCompareOriginal = false;
      renderResultControls();
      await refreshResultStripCanvas();
    }
    if (!latestStripOutput.dataUrl) {
      showToast('Strip is still developing — try again in a second.');
      return;
    }
    const ok = Sharing.downloadBlob(
      latestStripOutput.blob,
      latestStripOutput.dataUrl,
      getDownloadFilename()
    );
    if (ok) {
      showToast('Saved high-res 3:4 PNG strip!');
    }
    if (openModalToo) {
      openSaveModal();
    }
  }

  async function handleShareResult() {
    if (resultCompareOriginal) {
      resultCompareOriginal = false;
      renderResultControls();
      await refreshResultStripCanvas();
    }
    await buildCurrentQrBundle('result');

    if (Sharing.canNativeShare()) {
      const res = await Sharing.nativeShareImage(
        latestStripOutput.blob,
        getDownloadFilename(),
        'other half ★ your strip',
        State.state.caption || 'our 4-pose other half strip',
        latestShareBundle.url
      );
      if (res.ok) {
        showToast('Shared your strip!');
        return;
      }
      if (res.reason === 'cancelled') return;
    }

    await openQrShareModal('result');
  }

  /* ========================================================================
     IN-APP QR IMAGE READER (OPEN SAVED QR FROM GALLERY)
     ======================================================================== */

  async function handleScanQrImageFile(file) {
    if (!file) return;
    if (!('BarcodeDetector' in global)) {
      showToast('Tip: open this QR image in Google Lens or iPhone Photos and tap the detected link.');
      return;
    }
    try {
      const detector = new global.BarcodeDetector({ formats: ['qr_code'] });
      const bitmap = await global.createImageBitmap(file);
      const codes = await detector.detect(bitmap);
      if (!codes.length || !codes[0].rawValue) {
        showToast('No QR code detected in that image. Try cropping closer to the QR.');
        return;
      }
      const incoming = await Sharing.parseIncomingLink(State, codes[0].rawValue);
      if (!incoming || incoming.expired) {
        showToast('Could not load a session from that QR code.');
        return;
      }
      State.reset(incoming.sessionData);
      Music.setSong(State.getSong());
      if (incoming.mode === 'result' && State.isStripComplete()) {
        await renderResultView();
      } else {
        renderLandingView();
      }
      showToast("QR scanned! Loaded your friend's half.");
    } catch (err) {
      showToast('Scan this QR with your phone camera or Google Lens to open.');
    }
  }

  /* ========================================================================
     MODALS
     ======================================================================== */

  function openSaveModal() {
    if (!latestStripOutput.dataUrl) return;
    dom['modal-save-img'].src = latestStripOutput.dataUrl;
    dom['modal-save'].classList.remove('hidden');
  }

  function closeSaveModal() {
    dom['modal-save'].classList.add('hidden');
  }

  function openShareModal(title, note, url) {
    dom['modal-share-title'].textContent = title || 'send QR code';
    dom['modal-share-note'].textContent = note || '';
    dom['input-share-url'].value = url || '';
    dom['modal-share'].classList.remove('hidden');
  }

  function closeShareModal() {
    dom['modal-share'].classList.add('hidden');
  }

  /* ========================================================================
     FULL CLEAN RESET ("Start your own")
     ======================================================================== */

  function startBrandNewSession() {
    cancelShootingSequence();
    stopCamera();
    Music.stop();
    clearBeatDots();
    closeSaveModal();
    closeShareModal();
    Sharing.clearUrlState();
    State.clearActiveSession();
    State.reset();
    FiltersEngine.clearImageCache();
    Music.setSong(State.getSong());
    captureCompareOriginal = false;
    resultCompareOriginal = false;
    latestStripOutput = { dataUrl: '', blob: null };
    latestShareBundle = { url: '', portable: false, mode: 'invite', length: 0 };
    latestQrCard = { dataUrl: '', blob: null, version: 0 };
    if (captureFilterRail) captureFilterRail.setPreviewSource(null);
    if (resultFilterRail) resultFilterRail.setPreviewSource(null);
    renderLandingView();
    showToast('Ready for a fresh 3:4 strip.');
  }

  /* ========================================================================
     EVENT BINDINGS
     ======================================================================== */

  function bindEvents() {
    Music.onStateChangeCallback = (playing, song) => {
      syncMusicButton(playing, song);
      if (!playing) clearBeatDots();
      if (currentView === 'setup') renderSetupView();
    };
    Music.onBeatCallback = (beatInBar) => {
      highlightBeatDot(beatInBar);
    };

    dom['btn-brand-home'].addEventListener('click', () => {
      if (currentView === 'landing') return;
      cancelShootingSequence();
      stopCamera();
      renderLandingView();
    });

    dom['btn-music-toggle'].addEventListener('click', () => {
      Music.setSong(State.getSong());
      Music.toggle();
    });

    // Landing
    dom['btn-landing-start'].addEventListener('click', () => openCaptureView(0));
    dom['btn-landing-customize'].addEventListener('click', () => renderSetupView());

    dom['label-scan-qr'].addEventListener('keydown', (ev) => {
      if (ev.key === 'Enter' || ev.key === ' ') {
        ev.preventDefault();
        dom['input-scan-qr-image'].click();
      }
    });
    dom['input-scan-qr-image'].addEventListener('change', async (ev) => {
      const file = ev.target.files && ev.target.files[0];
      ev.target.value = '';
      await handleScanQrImageFile(file);
    });

    dom['btn-landing-resume'].addEventListener('click', () => {
      const saved = State.loadActiveSession();
      if (!saved) {
        openCaptureView(0);
        return;
      }
      State.reset(saved);
      Music.setSong(State.getSong());
      if (State.isStripComplete()) {
        renderResultView();
      } else if (State.state.role === 'first' && State.state.leftPhotos.every(Boolean)) {
        renderHandoffView();
      } else {
        openCaptureView();
      }
    });

    dom['btn-landing-start-own'].addEventListener('click', startBrandNewSession);

    // Setup
    dom['btn-setup-back'].addEventListener('click', () => renderLandingView());
    dom['input-city-a'].addEventListener('input', (ev) => {
      State.state.cityA = State.sanitizeText(ev.target.value, 24);
      State.saveActiveSession();
    });
    dom['input-city-b'].addEventListener('input', (ev) => {
      State.state.cityB = State.sanitizeText(ev.target.value, 24);
      State.saveActiveSession();
    });
    dom['input-caption'].addEventListener('input', (ev) => {
      State.state.caption = State.sanitizeText(ev.target.value, 48);
      State.saveActiveSession();
    });
    dom['btn-setup-continue'].addEventListener('click', () => {
      if (State.state.selectedPoseIds.length !== 4) {
        showToast('Please select exactly 4 poses.');
        return;
      }
      openCaptureView(0);
    });

    // Capture & Inline Filter Studio
    dom['btn-capture-back'].addEventListener('click', () => {
      cancelShootingSequence();
      stopCamera();
      if (State.state.fromSharedLink) renderLandingView();
      else renderSetupView();
    });
    dom['btn-toggle-guide'].addEventListener('click', () => {
      State.state.showGuide = !State.state.showGuide;
      updateCaptureViewUI();
    });
    dom['range-capture-intensity'].addEventListener('input', (ev) => {
      handleCaptureIntensityInput(ev.target.value);
    });
    dom['btn-capture-compare'].addEventListener('click', () => {
      if (!isCurrentSlotCaptured()) return;
      captureCompareOriginal = !captureCompareOriginal;
      updateCaptureViewUI();
    });
    dom['btn-capture-filter-reset'].addEventListener('click', handleCaptureFilterReset);
    dom['btn-capture-save-single'].addEventListener('click', handleSaveSingle34Photo);

    dom['btn-capture-auto'].addEventListener('click', handleAutoBeatShoot);
    dom['btn-capture-single'].addEventListener('click', handleSingleSnap);

    dom['btn-fit-mode'].addEventListener('click', () => {
      State.state.cameraFitMode =
        (State.state.cameraFitMode || 'fill') === 'wide' ? 'fill' : 'wide';
      updateVideoFraming();
      showToast(
        State.state.cameraFitMode === 'wide'
          ? 'Wide uncropped view ON'
          : 'Clean 3:4 portrait fill ON'
      );
    });

    dom['range-camera-zoom'].addEventListener('input', (ev) => {
      const val = parseFloat(ev.target.value);
      if (!Number.isNaN(val)) {
        State.state.cameraZoom = Math.max(0.75, Math.min(1.6, val));
        updateVideoFraming();
      }
    });

    dom['btn-flip-mirror'].addEventListener('click', () => {
      State.state.mirrored = !State.state.mirrored;
      updateCaptureViewUI();
    });
    dom['btn-switch-camera'].addEventListener('click', async () => {
      State.state.facingMode = State.state.facingMode === 'user' ? 'environment' : 'user';
      State.state.mirrored = State.state.facingMode === 'user';
      await startCamera();
    });

    const uploadLabel = document.querySelector('label[for="input-photo-upload"]');
    if (uploadLabel) {
      uploadLabel.addEventListener('keydown', (ev) => {
        if (ev.key === 'Enter' || ev.key === ' ') {
          ev.preventDefault();
          dom['input-photo-upload'].click();
        }
      });
    }

    dom['input-photo-upload'].addEventListener('change', async (ev) => {
      const file = ev.target.files && ev.target.files[0];
      ev.target.value = '';
      if (!file) return;
      try {
        const origDataUrl = await PhotoGen.captureHalfFromFile(file);
        const side = State.getActiveSide();
        const slot = State.state.currentSlot;
        Music.playShutter();
        triggerShutterFlash();
        captureCompareOriginal = false;
        await commitOriginalCapture(slot, side, origDataUrl);
        showToast('3:4 photo added to slot ' + (slot + 1) + ' — adjust filters anytime.');
      } catch (err) {
        showToast(err.message || 'Could not load that image.');
      }
    });

    dom['btn-demo-shot'].addEventListener('click', async () => {
      if (isShooting) return;
      await captureActiveSlotNow(true);
    });

    dom['btn-capture-done'].addEventListener('click', proceedAfterCapture);
    dom['btn-capture-retake-all'].addEventListener('click', () => {
      const activeArr = State.getActivePhotosArray();
      const activeOrigs = State.getActiveOriginalsArray();
      const side = State.getActiveSide();
      for (let i = 0; i < 4; i += 1) {
        activeArr[i] = null;
        activeOrigs[i] = null;
        State.setSlotFilter(side, i, State.state.liveFilterId || 'natural', State.state.liveFilterIntensity || 100);
      }
      captureCompareOriginal = false;
      State.state.currentSlot = 0;
      State.saveActiveSession();
      updateCaptureViewUI();
      showToast('Cleared your 4 poses — ready to retake.');
    });

    // Handoff (QR-first)
    dom['btn-handoff-tab-qr'].addEventListener('click', () => setHandoffTab('qr'));
    dom['btn-handoff-tab-strip'].addEventListener('click', () => setHandoffTab('strip'));
    dom['btn-handoff-download-qr'].addEventListener('click', downloadCurrentQrCard);
    dom['btn-handoff-send'].addEventListener('click', shareCurrentQrImage);
    dom['btn-handoff-try-again'].addEventListener('click', () => openQrShareModal('invite'));
    dom['btn-handoff-simulate-friend'].addEventListener('click', simulateFriendSideNow);
    dom['btn-handoff-retake'].addEventListener('click', () => openCaptureView(0));
    dom['btn-handoff-start-own'].addEventListener('click', startBrandNewSession);

    // Result & Post-Capture Filter Studio
    dom['range-result-intensity'].addEventListener('input', (ev) => {
      handleResultIntensityInput(ev.target.value);
    });
    dom['btn-result-compare'].addEventListener('click', () => {
      resultCompareOriginal = !resultCompareOriginal;
      renderResultControls();
      refreshResultStripCanvas();
    });
    dom['btn-result-filter-reset'].addEventListener('click', handleResultFilterReset);

    dom['result-strip-preview'].addEventListener('click', openSaveModal);
    dom['btn-open-save-modal'].addEventListener('click', openSaveModal);
    dom['btn-toggle-seam'].addEventListener('click', () => {
      State.state.showSeam = !State.state.showSeam;
      State.saveActiveSession();
      renderResultControls();
      refreshResultStripCanvas();
    });
    dom['btn-result-share'].addEventListener('click', handleShareResult);
    dom['btn-result-save'].addEventListener('click', () => handleSaveImage(false));
    dom['btn-result-qr'].addEventListener('click', () => openQrShareModal('result'));
    dom['btn-result-retake'].addEventListener('click', () => {
      State.state.role = 'second';
      openCaptureView(0);
    });
    dom['btn-result-start-own'].addEventListener('click', startBrandNewSession);

    // Save Strip Modal
    dom['btn-modal-save-close'].addEventListener('click', closeSaveModal);
    dom['btn-modal-save-close-bottom'].addEventListener('click', closeSaveModal);
    dom['btn-modal-download'].addEventListener('click', () => handleSaveImage(false));
    dom['modal-save'].addEventListener('click', (ev) => {
      if (ev.target === dom['modal-save']) closeSaveModal();
    });

    // Share QR Modal
    dom['btn-modal-share-close'].addEventListener('click', closeShareModal);
    dom['btn-modal-share-close-bottom'].addEventListener('click', closeShareModal);
    dom['btn-modal-download-qr'].addEventListener('click', downloadCurrentQrCard);
    dom['btn-modal-share-qr'].addEventListener('click', shareCurrentQrImage);
    dom['btn-modal-copy-link'].addEventListener('click', async () => {
      const ok = await Sharing.copyText(dom['input-share-url'].value);
      showToast(ok ? 'Compact link copied!' : 'Could not copy automatically.');
    });
    dom['modal-share'].addEventListener('click', (ev) => {
      if (ev.target === dom['modal-share']) closeShareModal();
    });

    document.addEventListener('keydown', (ev) => {
      if (ev.key === 'Escape') {
        closeSaveModal();
        closeShareModal();
      }
    });

    global.addEventListener('pagehide', () => {
      stopCamera();
      Music.pause();
    });
  }

  /* ========================================================================
     BOOTSTRAP
     ======================================================================== */

  async function init() {
    cacheDom();
    await State.loadConfig();
    initFilterRails();
    bindEvents();

    const incoming = await Sharing.parseIncomingLink(State);
    if (incoming) {
      if (incoming.expired) {
        State.reset();
        Music.setSong(State.getSong());
        renderLandingView();
        showToast('That session link only exists in the original browser — start your own below.');
        return;
      }

      State.reset(incoming.sessionData);
      Music.setSong(State.getSong());

      if (incoming.mode === 'result' && State.isStripComplete()) {
        dom['footer-mode-note'].textContent = incoming.usedLocalHd
          ? 'loaded full-res 3:4 strip from this browser'
          : 'loaded shared 3:4 strip from QR / link';
        await renderResultView();
        return;
      }

      dom['footer-mode-note'].textContent = incoming.usedLocalHd
        ? 'full-res 3:4 session loaded from this browser'
        : 'QR invite loaded · ready for your 3:4 half';
      renderLandingView();
      return;
    }

    State.reset();
    Music.setSong(State.getSong());
    renderLandingView();
  }

  if (document.readyState === 'loading') {
    document.addEventListener('DOMContentLoaded', init);
  } else {
    init();
  }
})(window);
