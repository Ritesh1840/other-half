/**
 * photo-generator.js
 * Strict 3:4 Canvas API engine for split-half webcam capture, image upload cropping,
 * artistic demo portrait generation, single 3:4 photo export, and high-res strip rendering.
 */
(function (global) {
  'use strict';

  // Strict 3:4 portrait aspect ratio (600 / 800 = 0.7500)
  const HALF_CAPTURE_W = 600;
  const HALF_CAPTURE_H = 800;

  function loadImage(src) {
    return new Promise((resolve, reject) => {
      if (!src) {
        reject(new Error('Empty image source'));
        return;
      }
      const img = new Image();
      img.crossOrigin = 'anonymous';
      img.onload = () => resolve(img);
      img.onerror = () => reject(new Error('Failed to load image'));
      img.src = src;
    });
  }

  /**
   * Draw an image or video onto a destination rect using exact object-fit: cover math.
   * anchorY (0..1) defaults to 0.42 for natural portrait headroom.
   */
  function drawImageCover(ctx, source, dx, dy, dw, dh, mirrorX, anchorY) {
    const sw = source.videoWidth || source.naturalWidth || source.width;
    const sh = source.videoHeight || source.naturalHeight || source.height;
    if (!sw || !sh) return;

    const srcRatio = sw / sh;
    const dstRatio = dw / dh;
    const posY = typeof anchorY === 'number' ? anchorY : 0.42;

    let sx = 0;
    let sy = 0;
    let cropW = sw;
    let cropH = sh;

    if (srcRatio > dstRatio) {
      cropW = sh * dstRatio;
      sx = (sw - cropW) / 2;
    } else {
      cropH = sw / dstRatio;
      sy = (sh - cropH) * posY;
    }

    ctx.save();
    if (mirrorX) {
      ctx.translate(dx + dw, dy);
      ctx.scale(-1, 1);
      ctx.drawImage(source, sx, sy, cropW, cropH, 0, 0, dw, dh);
    } else {
      ctx.drawImage(source, sx, sy, cropW, cropH, dx, dy, dw, dh);
    }
    ctx.restore();
  }

  /**
   * Capture a strict 3:4 (600x800) untouched original photograph from the live camera
   * matching the live preview's exact framing (cover/wide, zoom, mirror, headroom).
   */
  function captureHalfFromVideo(videoEl, options) {
    if (!videoEl || !videoEl.videoWidth || !videoEl.videoHeight) {
      return null;
    }
    const opts =
      typeof options === 'boolean'
        ? { mirrored: options, fitMode: 'fill', zoom: 1.0 }
        : Object.assign({ mirrored: true, fitMode: 'fill', zoom: 1.0 }, options || {});

    const W = HALF_CAPTURE_W;
    const H = HALF_CAPTURE_H;
    const sw = videoEl.videoWidth;
    const sh = videoEl.videoHeight;

    const canvas = document.createElement('canvas');
    canvas.width = W;
    canvas.height = H;
    const ctx = canvas.getContext('2d');

    const baseScale =
      opts.fitMode === 'wide'
        ? Math.min(W / sw, H / sh)
        : Math.max(W / sw, H / sh);
    const zoom = Math.max(0.75, Math.min(1.6, Number(opts.zoom) || 1.0));
    const finalScale = baseScale * zoom;
    const drawW = sw * finalScale;
    const drawH = sh * finalScale;

    // Subtle vertical headroom shift when source is taller than 3:4
    const extraH = Math.max(0, drawH - H);
    const offsetY = extraH * 0.08;

    // Ambient soft edge fill if wide-fit or zoomed-out framing exposes margins (never black bars)
    if (drawW < W - 1 || drawH < H - 1) {
      ctx.fillStyle = '#231F1D';
      ctx.fillRect(0, 0, W, H);
      ctx.save();
      try {
        ctx.filter = 'blur(24px) brightness(0.76) saturate(0.92)';
      } catch (e) {
        // Ignore on unsupported browsers
      }
      drawImageCover(ctx, videoEl, -28, -28, W + 56, H + 56, Boolean(opts.mirrored), 0.42);
      ctx.restore();
    }

    ctx.save();
    ctx.translate(W / 2, H / 2 + offsetY);
    if (opts.mirrored) {
      ctx.scale(-1, 1);
    }
    ctx.drawImage(videoEl, -drawW / 2, -drawH / 2, drawW, drawH);
    ctx.restore();

    return canvas.toDataURL('image/jpeg', 0.92);
  }

  /**
   * Crop any uploaded user photo cleanly to strict 3:4 (600x800) without distortion.
   */
  function captureHalfFromFile(file) {
    return new Promise((resolve, reject) => {
      if (!file || !file.type || !file.type.startsWith('image/')) {
        reject(new Error('Please choose a valid image file.'));
        return;
      }
      const reader = new FileReader();
      reader.onload = async () => {
        try {
          const img = await loadImage(reader.result);
          const canvas = document.createElement('canvas');
          canvas.width = HALF_CAPTURE_W;
          canvas.height = HALF_CAPTURE_H;
          const ctx = canvas.getContext('2d');
          drawImageCover(ctx, img, 0, 0, canvas.width, canvas.height, false, 0.42);
          resolve(canvas.toDataURL('image/jpeg', 0.92));
        } catch (err) {
          reject(err);
        }
      };
      reader.onerror = () => reject(new Error('Could not read the selected file.'));
      reader.readAsDataURL(file);
    });
  }

  /**
   * Compress a captured half photo into a compact 3:4 thumbnail.
   */
  async function createCompactThumbnail(dataUrl, width, height, quality) {
    const img = await loadImage(dataUrl);
    const canvas = document.createElement('canvas');
    canvas.width = width || 96;
    canvas.height = height || 128; // Strict 3:4
    const ctx = canvas.getContext('2d');
    drawImageCover(ctx, img, 0, 0, canvas.width, canvas.height, false, 0.5);
    return canvas.toDataURL('image/jpeg', quality || 0.48);
  }

  /**
   * Generate a tasteful warm studio 3:4 (600x800) demo portrait half when no camera is available.
   */
  function generateDemoHalf(slotIndex, side, poseName) {
    const canvas = document.createElement('canvas');
    canvas.width = HALF_CAPTURE_W;
    canvas.height = HALF_CAPTURE_H;
    const ctx = canvas.getContext('2d');

    const palettes = [
      { left: ['#DFCFC0', '#BFA895', '#3B302A', '#D6A07E'], right: ['#D6D9CE', '#AEB6A4', '#2F3630', '#CFA082'] },
      { left: ['#E3D4C8', '#C7B0A1', '#3E2D28', '#DCAA88'], right: ['#CFD8DF', '#A8B7C4', '#27323C', '#C9987A'] },
      { left: ['#DDD4C4', '#BEB19B', '#363129', '#D29C78'], right: ['#E2CFCB', '#C6ACA6', '#3D2B2A', '#D8A786'] },
      { left: ['#D5CFC8', '#B4ABA1', '#2E2B29', '#D19F7E'], right: ['#DFD8C6', '#BFB49B', '#353024', '#CFA080'] },
    ];
    const pal = palettes[slotIndex % palettes.length][side === 'right' ? 'right' : 'left'];

    const bg = ctx.createLinearGradient(0, 0, 0, canvas.height);
    bg.addColorStop(0, pal[0]);
    bg.addColorStop(1, pal[1]);
    ctx.fillStyle = bg;
    ctx.fillRect(0, 0, canvas.width, canvas.height);

    // Warm window light spill
    const glowX = side === 'right' ? canvas.width * 0.2 : canvas.width * 0.8;
    const glow = ctx.createRadialGradient(glowX, 200, 24, glowX, 200, 360);
    glow.addColorStop(0, 'rgba(255, 249, 236, 0.44)');
    glow.addColorStop(1, 'rgba(255, 249, 236, 0)');
    ctx.fillStyle = glow;
    ctx.fillRect(0, 0, canvas.width, canvas.height);

    // Subtle botanical leaf tone in corner (helps preview film greens)
    ctx.fillStyle = 'rgba(72, 108, 82, 0.42)';
    const leafX = side === 'right' ? canvas.width - 55 : 55;
    ctx.beginPath();
    ctx.ellipse(leafX, 640, 88, 145, side === 'right' ? 0.3 : -0.3, 0, Math.PI * 2);
    ctx.fill();

    const towardSeam = side === 'right' ? -1 : 1;
    const cx = canvas.width * 0.5 + towardSeam * (slotIndex === 1 ? 46 : 16);
    const headY = 305 + (slotIndex % 2) * 14;

    // Shoulders
    ctx.fillStyle = pal[2];
    ctx.beginPath();
    ctx.ellipse(cx, 725, 225, 230, 0, Math.PI, Math.PI * 2);
    ctx.lineTo(cx + 225, 820);
    ctx.lineTo(cx - 225, 820);
    ctx.closePath();
    ctx.fill();

    // Warm realistic skin-toned portrait silhouette for natural filter evaluation
    ctx.fillStyle = pal[3];
    ctx.fillRect(cx - 34, headY + 72, 68, 86);
    const skinGrad = ctx.createRadialGradient(cx + towardSeam * 18, headY - 18, 12, cx, headY, 96);
    skinGrad.addColorStop(0, '#F0C8A8');
    skinGrad.addColorStop(0.68, pal[3]);
    skinGrad.addColorStop(1, '#A47154');
    ctx.fillStyle = skinGrad;
    ctx.beginPath();
    ctx.ellipse(cx, headY, 82, 98, 0, 0, Math.PI * 2);
    ctx.fill();

    // Hair crown
    ctx.fillStyle = pal[2];
    ctx.beginPath();
    ctx.ellipse(cx, headY - 46, 92, 62, 0, Math.PI, Math.PI * 2);
    ctx.fill();

    // Red pose gesture meeting the center seam
    if (slotIndex === 0 || slotIndex === 3) {
      ctx.strokeStyle = '#C83E37';
      ctx.lineWidth = 12;
      ctx.lineCap = 'round';
      ctx.beginPath();
      const seamX = side === 'right' ? 10 : canvas.width - 10;
      if (slotIndex === 0) {
        ctx.moveTo(seamX, 360);
        ctx.bezierCurveTo(
          seamX - towardSeam * 84,
          282,
          seamX - towardSeam * 124,
          380,
          seamX,
          462
        );
      } else {
        ctx.moveTo(cx + towardSeam * 102, 305);
        ctx.lineTo(seamX - towardSeam * 18, 305);
      }
      ctx.stroke();
    }

    ctx.fillStyle = 'rgba(253, 251, 247, 0.86)';
    ctx.font = '500 22px "JetBrains Mono", monospace';
    ctx.textAlign = side === 'right' ? 'right' : 'left';
    const padX = side === 'right' ? canvas.width - 28 : 28;
    ctx.fillText('DEMO · ' + (poseName || 'POSE ' + (slotIndex + 1)).toUpperCase(), padX, canvas.height - 30);

    return canvas.toDataURL('image/jpeg', 0.90);
  }

  /**
   * Export a single high-resolution 3:4 (600x800) PNG photograph non-destructively
   * from its untouched original + chosen filter & intensity.
   */
  async function exportSingle34Photo(originalDataUrl, filterId, intensity) {
    const img = await loadImage(originalDataUrl);
    const canvas = document.createElement('canvas');
    canvas.width = HALF_CAPTURE_W;
    canvas.height = HALF_CAPTURE_H;
    const ctx = canvas.getContext('2d');
    drawImageCover(ctx, img, 0, 0, HALF_CAPTURE_W, HALF_CAPTURE_H, false, 0.5);

    if (global.OtherHalf && global.OtherHalf.FiltersEngine) {
      global.OtherHalf.FiltersEngine.applyFilterToRegion(
        ctx,
        0,
        0,
        HALF_CAPTURE_W,
        HALF_CAPTURE_H,
        filterId,
        intensity
      );
    }

    const dataUrl = canvas.toDataURL('image/png');
    const blob = await new Promise((resolve) => canvas.toBlob(resolve, 'image/png'));
    return { dataUrl, blob, width: HALF_CAPTURE_W, height: HALF_CAPTURE_H };
  }

  function drawWaitingHalf(ctx, x, y, w, h, theme, poseLabel) {
    ctx.save();
    ctx.fillStyle = theme.id === 'noir' ? '#252220' : '#EFE9DD';
    ctx.fillRect(x, y, w, h);

    ctx.strokeStyle = theme.border;
    ctx.lineWidth = 2;
    ctx.setLineDash([8, 8]);
    ctx.strokeRect(x + 14, y + 14, w - 28, h - 28);
    ctx.setLineDash([]);

    ctx.fillStyle = theme.muted;
    ctx.font = '500 22px "JetBrains Mono", monospace';
    ctx.textAlign = 'center';
    ctx.fillText('their half', x + w / 2, y + h / 2 - 8);

    ctx.font = '400 18px "DM Sans", sans-serif';
    ctx.fillText(poseLabel || 'waiting for QR', x + w / 2, y + h / 2 + 24);
    ctx.restore();
  }

  /**
   * Render the full high-resolution 4-pose photo strip onto a Canvas element.
   * Every individual half-photo frame is an EXACT 3:4 portrait (396 x 528 px).
   * Supports non-destructive filter rendering & compareOriginal preview mode.
   */
  async function renderPhotoStrip(canvas, state, config, renderOptions) {
    const opts = Object.assign({ compareOriginal: false }, renderOptions || {});
    const Engine = global.OtherHalf && global.OtherHalf.FiltersEngine;
    const FilterCfg = global.OtherHalf && global.OtherHalf.FiltersConfig;

    const theme =
      config.stripThemes.find((t) => t.id === state.themeId) ||
      config.stripThemes[0];
    const song =
      config.songs.find((s) => s.id === state.songId) || config.songs[0];
    const poses = state.selectedPoseIds.map(
      (id) => config.poses.find((p) => p.id === id) || config.poses[0]
    );

    // Exact 3:4 geometry: each half = 396 x 528 px (396 / 528 = 0.7500)
    const W = 900;
    const PAD_X = 54;
    const HEADER_H = 132;
    const FRAME_W = W - PAD_X * 2; // 792
    const HALF_W = FRAME_W / 2; // 396
    const FRAME_H = 528; // Strict 3:4 per half!
    const FRAME_GAP = 26;
    const FOOTER_H = 198;
    const H = HEADER_H + 4 * FRAME_H + 3 * FRAME_GAP + FOOTER_H; // 2520

    canvas.width = W;
    canvas.height = H;
    const ctx = canvas.getContext('2d');

    // 1. Paper background
    ctx.fillStyle = theme.paper;
    ctx.fillRect(0, 0, W, H);

    ctx.strokeStyle = theme.border;
    ctx.lineWidth = 2;
    ctx.strokeRect(18, 18, W - 36, H - 36);

    // 2. Top Header Stamp
    ctx.fillStyle = theme.accent;
    ctx.font = '500 24px "JetBrains Mono", monospace';
    ctx.textAlign = 'left';
    ctx.fillText('★', PAD_X, 76);

    ctx.fillStyle = theme.ink;
    ctx.font = '400 44px "Instrument Serif", Georgia, serif';
    ctx.fillText('other half', PAD_X + 30, 80);

    const citiesText =
      state.cityA && state.cityB
        ? state.cityA + ' · ' + state.cityB
        : state.cityA || state.cityB || '2 cities · 1 song';
    ctx.fillStyle = theme.muted;
    ctx.font = '400 20px "JetBrains Mono", monospace';
    ctx.textAlign = 'right';
    ctx.fillText(citiesText.toLowerCase(), W - PAD_X, 76);

    ctx.strokeStyle = theme.border;
    ctx.lineWidth = 1.5;
    ctx.beginPath();
    ctx.moveTo(PAD_X, 104);
    ctx.lineTo(W - PAD_X, 104);
    ctx.stroke();

    const useGlobalStripFilter = Boolean(state.stripFilterOverride);
    const globalFilterId = state.filterId || 'natural';
    const globalIntensity =
      typeof state.filterIntensity === 'number' ? state.filterIntensity : 100;

    // 3. Draw 4 Split 3:4 + 3:4 Photo Frames
    for (let i = 0; i < 4; i += 1) {
      const fy = HEADER_H + i * (FRAME_H + FRAME_GAP);
      const leftOrig = (state.leftOriginals && state.leftOriginals[i]) || state.leftPhotos[i];
      const rightOrig = (state.rightOriginals && state.rightOriginals[i]) || state.rightPhotos[i];
      const poseObj = poses[i];

      ctx.fillStyle = theme.id === 'noir' ? '#24211E' : '#E7E0D4';
      ctx.fillRect(PAD_X, fy, FRAME_W, FRAME_H);

      // Left Half (396x528 = exact 3:4)
      if (leftOrig) {
        try {
          const leftImg = await loadImage(leftOrig);
          ctx.save();
          ctx.beginPath();
          ctx.rect(PAD_X, fy, HALF_W, FRAME_H);
          ctx.clip();
          drawImageCover(ctx, leftImg, PAD_X, fy, HALF_W, FRAME_H, false, 0.5);
          ctx.restore();

          if (!opts.compareOriginal && Engine) {
            const sfL =
              !useGlobalStripFilter && state.slotFilters && state.slotFilters.left && state.slotFilters.left[i]
                ? state.slotFilters.left[i]
                : { id: globalFilterId, intensity: globalIntensity };
            Engine.applyFilterToRegion(ctx, PAD_X, fy, HALF_W, FRAME_H, sfL.id, sfL.intensity);
          }
        } catch (err) {
          drawWaitingHalf(ctx, PAD_X, fy, HALF_W, FRAME_H, theme, 'image error');
        }
      } else {
        drawWaitingHalf(ctx, PAD_X, fy, HALF_W, FRAME_H, theme, 'your half');
      }

      // Right Half (396x528 = exact 3:4)
      if (rightOrig) {
        try {
          const rightImg = await loadImage(rightOrig);
          ctx.save();
          ctx.beginPath();
          ctx.rect(PAD_X + HALF_W, fy, HALF_W, FRAME_H);
          ctx.clip();
          drawImageCover(ctx, rightImg, PAD_X + HALF_W, fy, HALF_W, FRAME_H, false, 0.5);
          ctx.restore();

          if (!opts.compareOriginal && Engine) {
            const sfR =
              !useGlobalStripFilter && state.slotFilters && state.slotFilters.right && state.slotFilters.right[i]
                ? state.slotFilters.right[i]
                : { id: globalFilterId, intensity: globalIntensity };
            Engine.applyFilterToRegion(ctx, PAD_X + HALF_W, fy, HALF_W, FRAME_H, sfR.id, sfR.intensity);
          }
        } catch (err) {
          drawWaitingHalf(ctx, PAD_X + HALF_W, fy, HALF_W, FRAME_H, theme, 'image error');
        }
      } else {
        drawWaitingHalf(ctx, PAD_X + HALF_W, fy, HALF_W, FRAME_H, theme, poseObj ? poseObj.name : '');
      }

      // Optional split seam line
      if (state.showSeam || !rightOrig || !leftOrig) {
        ctx.save();
        ctx.strokeStyle = theme.paper;
        ctx.lineWidth = state.showSeam ? 4 : 2;
        if (!state.showSeam) ctx.setLineDash([8, 6]);
        ctx.beginPath();
        ctx.moveTo(PAD_X + HALF_W, fy);
        ctx.lineTo(PAD_X + HALF_W, fy + FRAME_H);
        ctx.stroke();
        ctx.restore();
      }

      ctx.strokeStyle = theme.border;
      ctx.lineWidth = 2;
      ctx.strokeRect(PAD_X, fy, FRAME_W, FRAME_H);

      // Subtle frame counter stamp
      ctx.fillStyle = 'rgba(28, 25, 23, 0.52)';
      ctx.fillRect(PAD_X + 12, fy + 12, 54, 28);
      ctx.fillStyle = '#FDFBF7';
      ctx.font = '500 17px "JetBrains Mono", monospace';
      ctx.textAlign = 'center';
      ctx.fillText(i + 1 + '/4', PAD_X + 39, fy + 31);
    }

    // 4. Editorial Strip Footer
    const footTop = HEADER_H + 4 * FRAME_H + 3 * FRAME_GAP + 36;
    const captionLine = (state.caption || song.defaultCaption || 'other half').trim();

    ctx.fillStyle = theme.ink;
    ctx.font = 'italic 400 36px "Instrument Serif", Georgia, serif';
    ctx.textAlign = 'center';
    ctx.fillText(captionLine, W / 2, footTop + 26);

    const dateObj = new Date(state.createdAt || Date.now());
    const dateStamp = dateObj.toLocaleDateString('en-GB', {
      day: '2-digit',
      month: 'short',
      year: 'numeric',
    });

    const activeFilterObj = FilterCfg ? FilterCfg.getFilterById(globalFilterId) : null;
    const filmTag =
      !opts.compareOriginal && activeFilterObj && activeFilterObj.id !== 'natural'
        ? '  ·  ' + activeFilterObj.shortName.toLowerCase()
        : '';

    ctx.fillStyle = theme.muted;
    ctx.font = '400 19px "JetBrains Mono", monospace';
    ctx.fillText(
      '♪ ' + song.title + '  ·  ' + dateStamp.toLowerCase() + filmTag,
      W / 2,
      footTop + 74
    );

    ctx.fillStyle = theme.accent;
    ctx.font = '500 20px "JetBrains Mono", monospace';
    ctx.fillText(opts.compareOriginal ? 'ORIGINAL PREVIEW' : '★ your strip', W / 2, footTop + 120);

    const dataUrl = canvas.toDataURL('image/png');
    const blob = await new Promise((resolve) => canvas.toBlob(resolve, 'image/png'));
    return { dataUrl, blob, width: W, height: H };
  }

  global.OtherHalf = global.OtherHalf || {};
  global.OtherHalf.PhotoGenerator = {
    HALF_CAPTURE_W,
    HALF_CAPTURE_H,
    captureHalfFromVideo,
    captureHalfFromFile,
    createCompactThumbnail,
    generateDemoHalf,
    exportSingle34Photo,
    renderPhotoStrip,
  };
})(window);
