/**
 * filters-engine.js
 * High-performance, non-destructive Canvas API colour-grading engine
 * and 60fps GPU live camera preview renderer for Other Half.
 */
(function (global) {
  'use strict';

  const Config = global.OtherHalf.FiltersConfig;

  // Bounded LRU cache for decoded images & filter thumbnails (prevents memory leaks)
  const MAX_IMG_CACHE = 16;
  const imageCache = new Map();
  let samplePortraitDataUrl = null;

  function clamp255(v) {
    return v < 0 ? 0 : v > 255 ? 255 : v;
  }

  function loadImageCached(src) {
    if (!src) return Promise.reject(new Error('Empty image source'));
    if (imageCache.has(src)) {
      const existing = imageCache.get(src);
      imageCache.delete(src);
      imageCache.set(src, existing);
      return Promise.resolve(existing);
    }
    return new Promise((resolve, reject) => {
      const img = new Image();
      img.crossOrigin = 'anonymous';
      img.onload = () => {
        imageCache.set(src, img);
        if (imageCache.size > MAX_IMG_CACHE) {
          const oldestKey = imageCache.keys().next().value;
          imageCache.delete(oldestKey);
        }
        resolve(img);
      };
      img.onerror = () => reject(new Error('Failed to load image for filtering'));
      img.src = src;
    });
  }

  function clearImageCache() {
    imageCache.clear();
  }

  /**
   * Estimate how likely a pixel belongs to human skin tones (0..1)
   * so filters preserve natural, flattering skin hues without orange/green clipping.
   */
  function skinToneMask(r, g, b) {
    if (r < 65 || g < 40 || b < 25) return 0;
    if (r <= g || g <= b) return 0;
    const rg = r - g;
    const rb = r - b;
    if (rg < 8 || rg > 110 || rb < 16) return 0;
    const lum = (r + g + b) / 765;
    if (lum < 0.16 || lum > 0.92) return 0;
    return Math.min(1, (rg / 42) * (1 - Math.abs(lum - 0.56) * 1.1));
  }

  /**
   * Smooth S-curve contrast around midpoint 0.5
   */
  function applySCurve(u, amount) {
    if (amount === 0) return u;
    // Cubic S-curve blend
    const s = u * u * (3 - 2 * u);
    const out = u + (s - u) * amount * 1.45;
    return out < 0 ? 0 : out > 1 ? 1 : out;
  }

  /**
   * Deterministic lightweight PRNG hash for subtle organic film grain
   */
  function fastGrainHash(x, y) {
    let n = (x * 374761393 + y * 668265263) ^ 0x5bf03635;
    n = (n ^ (n >>> 13)) * 1274126177;
    return ((n ^ (n >>> 16)) & 255) / 127.5 - 1.0; // -1..1
  }

  /**
   * Apply optical highlight bloom / halation onto a canvas region
   */
  function applyHighlightBloom(ctx, x, y, w, h, bloom, alphaScale) {
    if (!bloom || !bloom.strength || alphaScale <= 0.01) return;
    const strength = bloom.strength * alphaScale;
    if (strength <= 0.01) return;

    const downW = Math.max(24, Math.round(w * 0.25));
    const downH = Math.max(32, Math.round(h * 0.25));
    const tmp = document.createElement('canvas');
    tmp.width = downW;
    tmp.height = downH;
    const tctx = tmp.getContext('2d');

    // Extract bright regions downsampled for fast, velvety glow on mobile
    tctx.drawImage(ctx.canvas, x, y, w, h, 0, 0, downW, downH);
    const imgData = tctx.getImageData(0, 0, downW, downH);
    const d = imgData.data;
    const tint = bloom.tint || [255, 245, 232];
    const tr = tint[0] / 255;
    const tg = tint[1] / 255;
    const tb = tint[2] / 255;

    for (let i = 0; i < d.length; i += 4) {
      const lum = (0.299 * d[i] + 0.587 * d[i + 1] + 0.114 * d[i + 2]) / 255;
      const mask = lum > 0.56 ? (lum - 0.56) / 0.44 : 0;
      const m2 = mask * mask;
      d[i] = clamp255(d[i] * tr * m2);
      d[i + 1] = clamp255(d[i + 1] * tg * m2);
      d[i + 2] = clamp255(d[i + 2] * tb * m2);
    }
    tctx.putImageData(imgData, 0, 0);

    ctx.save();
    ctx.beginPath();
    ctx.rect(x, y, w, h);
    ctx.clip();
    ctx.globalCompositeOperation = 'screen';
    ctx.globalAlpha = Math.min(0.65, strength);
    try {
      ctx.filter = 'blur(' + Math.max(4, Math.round((bloom.radius || 10) * (w / 480))) + 'px)';
    } catch (e) {
      // Fallback: downscaled bilinear upscale still creates soft bloom
    }
    ctx.drawImage(tmp, 0, 0, downW, downH, x, y, w, h);
    ctx.restore();
  }

  /**
   * Apply radial optical vignette softly around corners
   */
  function applyVignette(ctx, x, y, w, h, vignetteStrength, alphaScale) {
    const amount = (vignetteStrength || 0) * alphaScale;
    if (amount <= 0.01) return;
    const cx = x + w / 2;
    const cy = y + h * 0.46;
    const rInner = Math.min(w, h) * 0.36;
    const rOuter = Math.hypot(w, h) * 0.62;

    ctx.save();
    ctx.beginPath();
    ctx.rect(x, y, w, h);
    ctx.clip();
    const grad = ctx.createRadialGradient(cx, cy, rInner, cx, cy, rOuter);
    grad.addColorStop(0, 'rgba(18, 15, 13, 0)');
    grad.addColorStop(1, 'rgba(18, 15, 13, ' + Math.min(0.58, amount).toFixed(3) + ')');
    ctx.fillStyle = grad;
    ctx.fillRect(x, y, w, h);
    ctx.restore();
  }

  /**
   * Core pixel-level colour-grading pass on a canvas region (x, y, w, h).
   * Non-destructively blends graded pixels with source pixels according to intensity (0..100).
   */
  function applyFilterToRegion(ctx, x, y, w, h, filterId, intensity) {
    const filter = Config.getFilterById(filterId);
    const pct =
      typeof intensity === 'number' && !Number.isNaN(intensity)
        ? Math.max(0, Math.min(100, intensity))
        : 100;
    const alpha = pct / 100;

    if (!filter || !filter.grade || alpha <= 0.005) {
      return;
    }

    const g = filter.grade;
    const ix = Math.round(x);
    const iy = Math.round(y);
    const iw = Math.round(w);
    const ih = Math.round(h);
    if (iw <= 0 || ih <= 0) return;

    const imgData = ctx.getImageData(ix, iy, iw, ih);
    const d = imgData.data;

    const liftR = g.lift[0];
    const liftG = g.lift[1];
    const liftB = g.lift[2];
    const invGammaR = 1 / g.gamma[0];
    const invGammaG = 1 / g.gamma[1];
    const invGammaB = 1 / g.gamma[2];
    const gainR = g.gain[0];
    const gainG = g.gain[1];
    const gainB = g.gain[2];

    const shR = g.shadowTint[0];
    const shG = g.shadowTint[1];
    const shB = g.shadowTint[2];
    const mdR = g.midTint[0];
    const mdG = g.midTint[1];
    const mdB = g.midTint[2];
    const hiR = g.highTint[0];
    const hiG = g.highTint[1];
    const hiB = g.highTint[2];

    const contrast = g.contrast || 0;
    const brightness = g.brightness || 0;
    const sat = typeof g.saturation === 'number' ? g.saturation : 1.0;
    const skinGuard = g.skinGuard || 0;
    const matteLift = g.matteLift || 0;
    const hiCompress = g.highlightCompress || 0;
    const mono = g.mono;
    const grainAmt = (g.grain || 0) * alpha;

    // Precompute 256-entry per-channel LUT for lift/gamma/gain/brightness/contrast/matte
    // This makes 600x800 processing ~6x faster on mid-range Android devices!
    const lutR = new Float32Array(256);
    const lutG = new Float32Array(256);
    const lutB = new Float32Array(256);

    function buildChannelLut(lut, lift, invGam, gain) {
      const rangeTop = 255 - hiCompress;
      const rangeSpan = rangeTop - matteLift;
      for (let v = 0; v < 256; v += 1) {
        let u = v / 255 + brightness + lift * (1 - v / 255);
        if (u < 0) u = 0;
        else if (u > 1) u = 1;
        u = Math.pow(u, invGam) * gain;
        if (u < 0) u = 0;
        else if (u > 1) u = 1;
        u = applySCurve(u, contrast);
        lut[v] = matteLift + u * rangeSpan;
      }
    }

    buildChannelLut(lutR, liftR, invGammaR, gainR);
    buildChannelLut(lutG, liftG, invGammaG, gainG);
    buildChannelLut(lutB, liftB, invGammaB, gainB);

    const invAlpha = 1 - alpha;

    for (let py = 0; py < ih; py += 1) {
      const rowOffset = py * iw * 4;
      for (let px = 0; px < iw; px += 1) {
        const i = rowOffset + px * 4;
        const origR = d[i];
        const origG = d[i + 1];
        const origB = d[i + 2];

        let r = lutR[origR];
        let gCh = lutG[origG];
        let b = lutB[origB];

        if (mono) {
          const lum = r * mono[0] + gCh * mono[1] + b * mono[2];
          r = lum;
          gCh = lum;
          b = lum;
        } else {
          // Luminance weights for smooth 3-way split-toning
          const lumNorm = (0.299 * r + 0.587 * gCh + 0.114 * b) / 255;
          const shW = Math.max(0, 1 - lumNorm * 2.1);
          const hiW = Math.max(0, (lumNorm - 0.45) * 1.85);
          const mdW = Math.max(0, 1 - Math.abs(lumNorm - 0.5) * 2.2);

          // Protect natural human skin tones from harsh colour shifts
          const skinW = skinGuard > 0 ? skinToneMask(origR, origG, origB) * skinGuard : 0;
          const tintAtten = 1 - skinW * 0.42;

          r += (shR * shW + mdR * mdW + hiR * hiW) * tintAtten;
          gCh += (shG * shW + mdG * mdW + hiG * hiW) * tintAtten;
          b += (shB * shW + mdB * mdW + hiB * hiW) * tintAtten;

          // Saturation with skin-tone protection
          if (sat !== 1.0) {
            const effSat = sat + (1 - sat) * skinW * 0.35;
            const gray = 0.299 * r + 0.587 * gCh + 0.114 * b;
            r = gray + (r - gray) * effSat;
            gCh = gray + (gCh - gray) * effSat;
            b = gray + (b - gray) * effSat;
          }
        }

        // Blend graded result with untouched original by intensity (0..100%)
        let outR = origR * invAlpha + r * alpha;
        let outG = origG * invAlpha + gCh * alpha;
        let outB = origB * invAlpha + b * alpha;

        // Subtle organic midtone-weighted film grain
        if (grainAmt > 0.4) {
          const gn = fastGrainHash(px, py) * grainAmt;
          outR += gn;
          outG += gn;
          outB += gn;
        }

        d[i] = clamp255(outR);
        d[i + 1] = clamp255(outG);
        d[i + 2] = clamp255(outB);
      }
    }

    ctx.putImageData(imgData, ix, iy);

    // Optional optical halation/bloom & radial vignette
    if (g.bloom) {
      applyHighlightBloom(ctx, ix, iy, iw, ih, g.bloom, alpha);
    }
    if (g.vignette) {
      applyVignette(ctx, ix, iy, iw, ih, g.vignette, alpha);
    }
  }

  function applyFilterToCanvas(ctx, width, height, filterId, intensity) {
    applyFilterToRegion(ctx, 0, 0, width, height, filterId, intensity);
  }

  /**
   * Non-destructively render a filtered 3:4 data URL from an immutable original image.
   */
  async function renderFilteredDataUrl(originalDataUrl, filterId, intensity, width, height) {
    if (!originalDataUrl) return null;
    const resolved = Config.resolveFilterId(filterId);
    const pct =
      typeof intensity === 'number' && !Number.isNaN(intensity)
        ? Math.max(0, Math.min(100, intensity))
        : 100;

    if (resolved === 'natural' || pct <= 0) {
      return originalDataUrl;
    }

    const img = await loadImageCached(originalDataUrl);
    const w = width || img.naturalWidth || 600;
    const h = height || img.naturalHeight || 800;

    const canvas = document.createElement('canvas');
    canvas.width = w;
    canvas.height = h;
    const ctx = canvas.getContext('2d');
    ctx.drawImage(img, 0, 0, w, h);
    applyFilterToRegion(ctx, 0, 0, w, h, resolved, pct);
    return canvas.toDataURL('image/jpeg', 0.90);
  }

  /**
   * Interpolate CSS filter values smoothly by intensity (0..100%) for 60fps live preview.
   */
  function scaleCssFilter(cssFilterStr, intensityPct) {
    const t = Math.max(0, Math.min(100, intensityPct)) / 100;
    if (!cssFilterStr || cssFilterStr === 'none' || t <= 0.01) {
      return 'none';
    }
    if (t >= 0.99) return cssFilterStr;

    return cssFilterStr.replace(/([a-z-]+)\(([-0-9.]+)(deg|px|%)?\)/gi, (_, fn, numStr, unit) => {
      const val = parseFloat(numStr);
      const u = unit || '';
      const neutral =
        fn === 'contrast' || fn === 'brightness' || fn === 'saturate' ? 1 : 0;
      const scaled = neutral + (val - neutral) * t;
      return fn + '(' + scaled.toFixed(3) + u + ')';
    });
  }

  /**
   * Apply live GPU preview filter + colour overlay onto active camera video element.
   */
  function applyLivePreviewFilter(videoEl, overlayEl, filterId, intensity) {
    const filter = Config.getFilterById(filterId);
    const pct =
      typeof intensity === 'number' && !Number.isNaN(intensity)
        ? Math.max(0, Math.min(100, intensity))
        : 100;

    if (videoEl) {
      videoEl.style.filter = scaleCssFilter(filter.cssFilter, pct);
    }

    if (overlayEl) {
      if (filter.liveOverlay && pct > 0) {
        overlayEl.style.background = filter.liveOverlay.background;
        overlayEl.style.mixBlendMode = filter.liveOverlay.mixBlendMode || 'normal';
        overlayEl.style.opacity = String(((filter.liveOverlay.opacity || 0.7) * pct) / 100);
        overlayEl.classList.remove('hidden');
      } else {
        overlayEl.style.background = 'none';
        overlayEl.style.opacity = '0';
        overlayEl.classList.add('hidden');
      }
    }
  }

  /**
   * Generate a representative 3:4 editorial studio portrait swatch (with skin tones,
   * warm sunlit backdrop, foliage greens, and highlights) so filter thumbnails clearly
   * communicate every colour-grading recipe even before the first photo is taken.
   */
  function getSamplePortraitDataUrl() {
    if (samplePortraitDataUrl) return samplePortraitDataUrl;

    const w = 96;
    const h = 128; // Strict 3:4
    const canvas = document.createElement('canvas');
    canvas.width = w;
    canvas.height = h;
    const ctx = canvas.getContext('2d');

    // Soft sky + sunlit editorial wall backdrop
    const sky = ctx.createLinearGradient(0, 0, 0, h);
    sky.addColorStop(0, '#9EBAD4');
    sky.addColorStop(0.45, '#E9D6BE');
    sky.addColorStop(1, '#B89B7C');
    ctx.fillStyle = sky;
    ctx.fillRect(0, 0, w, h);

    // Subtle sunlit window glow
    const sun = ctx.createRadialGradient(w * 0.78, h * 0.2, 4, w * 0.78, h * 0.2, 54);
    sun.addColorStop(0, 'rgba(255, 250, 236, 0.85)');
    sun.addColorStop(1, 'rgba(255, 250, 236, 0)');
    ctx.fillStyle = sun;
    ctx.fillRect(0, 0, w, h);

    // Soft botanical green foliage accent on left edge (shows film green shifts!)
    ctx.fillStyle = '#4B6F52';
    ctx.beginPath();
    ctx.ellipse(12, 86, 22, 34, -0.35, 0, Math.PI * 2);
    ctx.fill();
    ctx.fillStyle = '#6A8E62';
    ctx.beginPath();
    ctx.ellipse(22, 102, 16, 22, -0.2, 0, Math.PI * 2);
    ctx.fill();

    // Terracotta / denim clothing shoulders (shows warm + cool tone shifts)
    ctx.fillStyle = '#2F4660';
    ctx.beginPath();
    ctx.ellipse(w * 0.52, h * 0.96, 36, 36, 0, Math.PI, Math.PI * 2);
    ctx.fill();

    ctx.fillStyle = '#C96A54';
    ctx.beginPath();
    ctx.ellipse(w * 0.52, h * 0.98, 22, 24, 0, Math.PI, Math.PI * 2);
    ctx.fill();

    // Warm realistic portrait head & neck (shows skin-tone protection!)
    ctx.fillStyle = '#D9A582';
    ctx.fillRect(w * 0.44, h * 0.54, 15, 22);
    const faceGrad = ctx.createRadialGradient(w * 0.56, h * 0.42, 3, w * 0.52, h * 0.46, 22);
    faceGrad.addColorStop(0, '#F0C7A8');
    faceGrad.addColorStop(0.7, '#D89E79');
    faceGrad.addColorStop(1, '#AE7656');
    ctx.fillStyle = faceGrad;
    ctx.beginPath();
    ctx.ellipse(w * 0.52, h * 0.45, 17, 21, 0, 0, Math.PI * 2);
    ctx.fill();

    // Dark wavy hair crown (shows shadow black point & matte lift!)
    ctx.fillStyle = '#241D1A';
    ctx.beginPath();
    ctx.ellipse(w * 0.52, h * 0.34, 20, 14, 0, Math.PI, Math.PI * 2);
    ctx.fill();
    ctx.beginPath();
    ctx.arc(w * 0.37, h * 0.40, 8, 0, Math.PI * 2);
    ctx.arc(w * 0.67, h * 0.40, 8, 0, Math.PI * 2);
    ctx.fill();

    samplePortraitDataUrl = canvas.toDataURL('image/jpeg', 0.92);
    return samplePortraitDataUrl;
  }

  /**
   * Generate a crisp 3:4 (72x96) thumbnail preview for a given filter using
   * either the user's actual photo or the representative portrait swatch.
   */
  async function generateFilterThumbnail(sourceDataUrl, filterId) {
    const src = sourceDataUrl || getSamplePortraitDataUrl();
    const img = await loadImageCached(src);
    const tw = 72;
    const th = 96; // Exact 3:4
    const canvas = document.createElement('canvas');
    canvas.width = tw;
    canvas.height = th;
    const ctx = canvas.getContext('2d');

    // Centre-crop source cleanly to 3:4
    const sw = img.naturalWidth || tw;
    const sh = img.naturalHeight || th;
    const srcRatio = sw / sh;
    const dstRatio = tw / th;
    let sx = 0;
    let sy = 0;
    let cw = sw;
    let ch = sh;
    if (srcRatio > dstRatio) {
      cw = sh * dstRatio;
      sx = (sw - cw) / 2;
    } else {
      ch = sw / dstRatio;
      sy = (sh - ch) * 0.42;
    }
    ctx.drawImage(img, sx, sy, cw, ch, 0, 0, tw, th);
    applyFilterToRegion(ctx, 0, 0, tw, th, filterId, 100);
    return canvas.toDataURL('image/jpeg', 0.80);
  }

  global.OtherHalf = global.OtherHalf || {};
  global.OtherHalf.FiltersEngine = {
    applyFilterToCanvas,
    applyFilterToRegion,
    renderFilteredDataUrl,
    applyLivePreviewFilter,
    getSamplePortraitDataUrl,
    generateFilterThumbnail,
    clearImageCache,
  };
})(window);
