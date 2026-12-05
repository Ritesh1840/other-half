/**
 * sharing.js
 * Compact strict-3:4 sprite-sheet URL encoding (QR-friendly <1.65 KB),
 * full-res localStorage upgrade, Web Share API, and clipboard fallback.
 */
(function (global) {
  'use strict';

  const HASH_PREFIX = '#oh=';
  const MAX_QR_URL_LENGTH = 1650;

  function toBase64Url(str) {
    const bytes = new TextEncoder().encode(str);
    let binary = '';
    for (let i = 0; i < bytes.length; i += 1) {
      binary += String.fromCharCode(bytes[i]);
    }
    return btoa(binary).replace(/\+/g, '-').split('/').join('_').replace(/=+$/, '');
  }

  function fromBase64Url(b64) {
    const padded =
      b64.replace(/-/g, '+').replace(/_/g, '/') + '==='.slice((b64.length + 3) % 4);
    const binary = atob(padded);
    const bytes = new Uint8Array(binary.length);
    for (let i = 0; i < binary.length; i += 1) {
      bytes[i] = binary.charCodeAt(i);
    }
    return new TextDecoder().decode(bytes);
  }

  function getBasePageUrl() {
    return global.location.href.split('#')[0].split('?')[0];
  }

  function loadImg(src) {
    return new Promise((resolve, reject) => {
      const img = new Image();
      img.onload = () => resolve(img);
      img.onerror = reject;
      img.src = src;
    });
  }

  /**
   * Pack an array of 4 (or 8) 3:4 data-URL photos into a single horizontal sprite sheet
   * with strict 3:4 tile dimensions so every unpacked frame keeps 3:4 geometry.
   */
  async function packSpriteSheet(photoUrls, fw, fh, quality) {
    const count = photoUrls.length;
    const canvas = document.createElement('canvas');
    canvas.width = fw * count;
    canvas.height = fh;
    const ctx = canvas.getContext('2d');
    ctx.fillStyle = '#EFE9DD';
    ctx.fillRect(0, 0, canvas.width, canvas.height);

    for (let i = 0; i < count; i += 1) {
      if (!photoUrls[i]) continue;
      try {
        const img = await loadImg(photoUrls[i]);
        const sw = img.naturalWidth;
        const sh = img.naturalHeight;
        const srcRatio = sw / sh;
        const dstRatio = fw / fh;
        let sx = 0;
        let sy = 0;
        let cw = sw;
        let ch = sh;
        if (srcRatio > dstRatio) {
          cw = sh * dstRatio;
          sx = (sw - cw) / 2;
        } else {
          ch = sw / dstRatio;
          sy = (sh - ch) / 2;
        }
        ctx.drawImage(img, sx, sy, cw, ch, i * fw, 0, fw, fh);
      } catch (err) {
        // Leave placeholder slot
      }
    }

    let dataUrl = canvas.toDataURL('image/webp', quality);
    let mime = 'w';
    if (!dataUrl.startsWith('data:image/webp')) {
      dataUrl = canvas.toDataURL('image/jpeg', quality);
      mime = 'j';
    }
    const rawB64 = dataUrl.split(',')[1] || '';
    return { mime, b64: rawB64, fw, fh };
  }

  /**
   * Slice a packed 3:4 sprite sheet back into individual 600x800 (strict 3:4) data URLs.
   */
  async function unpackSpriteSheet(mime, b64, count) {
    const prefix = mime === 'w' ? 'data:image/webp;base64,' : 'data:image/jpeg;base64,';
    const img = await loadImg(prefix + b64);
    const fw = img.naturalWidth / count;
    const fh = img.naturalHeight;
    const frames = [];
    for (let i = 0; i < count; i += 1) {
      const c = document.createElement('canvas');
      c.width = 600;
      c.height = 800; // Strict 3:4
      const ctx = c.getContext('2d');
      ctx.imageSmoothingEnabled = true;
      ctx.imageSmoothingQuality = 'high';
      ctx.drawImage(img, i * fw, 0, fw, fh, 0, 0, 600, 800);
      frames.push(c.toDataURL('image/jpeg', 0.88));
    }
    return frames;
  }

  /**
   * Build a QR-scannable share URL by adaptively compressing the 3:4 sprite sheet
   * until the total URL fits comfortably under MAX_QR_URL_LENGTH.
   */
  async function buildShareLink(state, mode) {
    const basePayload = {
      v: 3,
      m: mode === 'result' ? 'r' : 'i',
      id: state.sessionId,
      s: state.songId,
      p: state.selectedPoseIds,
      t: state.themeId,
      f: state.filterId || 'natural',
      fi: typeof state.filterIntensity === 'number' ? state.filterIntensity : 100,
      sm: state.showSeam ? 1 : 0,
      ca: state.cityA || '',
      cb: state.cityB || '',
      cp: state.caption || '',
    };

    const photosToPack =
      mode === 'result'
        ? state.leftPhotos.concat(state.rightPhotos)
        : state.leftPhotos.slice(0, 4);

    // Every preset is an exact 3:4 integer pair (width : height = 3 : 4)
    const presets =
      mode === 'result'
        ? [
            [42, 56, 0.36],
            [36, 48, 0.30],
            [30, 40, 0.25],
            [24, 32, 0.20],
          ]
        : [
            [60, 80, 0.42],
            [48, 64, 0.34],
            [42, 56, 0.28],
            [36, 48, 0.24],
            [30, 40, 0.20],
          ];

    let bestUrl = '';
    let portable = false;

    for (let i = 0; i < presets.length; i += 1) {
      const fw = presets[i][0];
      const fh = presets[i][1];
      const q = presets[i][2];
      try {
        const sprite = await packSpriteSheet(photosToPack, fw, fh, q);
        const candidate = Object.assign({}, basePayload, {
          sp: sprite.mime + ':' + sprite.b64,
        });
        const url = getBasePageUrl() + HASH_PREFIX + toBase64Url(JSON.stringify(candidate));
        if (url.length <= MAX_QR_URL_LENGTH) {
          bestUrl = url;
          portable = true;
          break;
        }
      } catch (err) {
        break;
      }
    }

    if (!bestUrl) {
      bestUrl = getBasePageUrl() + HASH_PREFIX + toBase64Url(JSON.stringify(basePayload));
      portable = false;
    }

    return {
      url: bestUrl,
      portable,
      length: bestUrl.length,
    };
  }

  /**
   * Parse an incoming invite/result URL (or decoded QR string).
   * Preserves non-destructive originals cleanly.
   */
  async function parseIncomingLink(StateManager, rawUrlOverride) {
    let hash = global.location.hash || '';
    let search = global.location.search || '';
    if (rawUrlOverride) {
      try {
        const parsedUrl = new URL(rawUrlOverride);
        hash = parsedUrl.hash || '';
        search = parsedUrl.search || '';
      } catch (err) {
        if (rawUrlOverride.indexOf(HASH_PREFIX) !== -1) {
          hash = rawUrlOverride.slice(rawUrlOverride.indexOf(HASH_PREFIX));
        }
      }
    }

    const params = new URLSearchParams(search);
    const querySessionId = params.get('session');

    let payload = null;
    if (hash.startsWith(HASH_PREFIX)) {
      try {
        payload = JSON.parse(fromBase64Url(hash.slice(HASH_PREFIX.length)));
      } catch (err) {
        payload = null;
      }
    }

    const sessionId = (payload && payload.id) || querySessionId;
    if (!sessionId && !payload) return null;

    const archived = sessionId ? StateManager.loadArchivedSession(sessionId) : null;
    const mode =
      payload && (payload.m === 'r' || payload.m === 'result')
        ? 'result'
        : archived && archived.rightPhotos && archived.rightPhotos.every(Boolean)
          ? 'result'
          : 'invite';

    let leftPhotos = [null, null, null, null];
    let rightPhotos = [null, null, null, null];
    let leftOriginals = [null, null, null, null];
    let rightOriginals = [null, null, null, null];
    let usedLocalHd = false;

    if (archived && archived.leftPhotos && archived.leftPhotos.some(Boolean)) {
      leftPhotos = archived.leftPhotos;
      rightPhotos = archived.rightPhotos || [null, null, null, null];
      leftOriginals = archived.leftOriginals || leftPhotos.slice();
      rightOriginals = archived.rightOriginals || rightPhotos.slice();
      usedLocalHd = true;
    } else if (payload && typeof payload.sp === 'string' && payload.sp.indexOf(':') !== -1) {
      const sep = payload.sp.indexOf(':');
      const mime = payload.sp.slice(0, sep);
      const b64 = payload.sp.slice(sep + 1);
      const count = mode === 'result' ? 8 : 4;
      try {
        const sliced = await unpackSpriteSheet(mime, b64, count);
        leftPhotos = sliced.slice(0, 4);
        leftOriginals = leftPhotos.slice();
        if (count === 8) {
          rightPhotos = sliced.slice(4, 8);
          rightOriginals = rightPhotos.slice();
        }
      } catch (err) {
        // Ignore corrupt sprite
      }
    } else if (payload && Array.isArray(payload.lp) && payload.lp.length === 4) {
      leftPhotos = payload.lp;
      leftOriginals = leftPhotos.slice();
      if (Array.isArray(payload.rp) && payload.rp.length === 4) {
        rightPhotos = payload.rp;
        rightOriginals = rightPhotos.slice();
      }
    }

    if (!leftPhotos.some(Boolean)) {
      return { expired: true, mode };
    }

    const filterId =
      (payload && payload.f) || (archived && archived.filterId) || 'natural';
    const filterIntensity =
      payload && typeof payload.fi === 'number'
        ? payload.fi
        : archived && typeof archived.filterIntensity === 'number'
          ? archived.filterIntensity
          : 100;

    return {
      expired: false,
      mode,
      usedLocalHd,
      sessionData: {
        sessionId: sessionId || (archived && archived.sessionId),
        role: 'second',
        songId: (payload && payload.s) || (archived && archived.songId) || StateManager.config.songs[0].id,
        selectedPoseIds:
          (payload && Array.isArray(payload.p) && payload.p.length === 4 && payload.p) ||
          (archived && archived.selectedPoseIds) ||
          StateManager.config.defaultPoseIds.slice(0, 4),
        themeId: (payload && payload.t) || (archived && archived.themeId) || StateManager.config.stripThemes[0].id,
        liveFilterId: filterId,
        liveFilterIntensity: filterIntensity,
        filterId,
        filterIntensity,
        showSeam: payload ? Boolean(payload.sm) : Boolean(archived && archived.showSeam),
        cityA: StateManager.sanitizeText((payload && payload.ca) || (archived && archived.cityA) || '', 24),
        cityB: StateManager.sanitizeText((payload && payload.cb) || (archived && archived.cityB) || '', 24),
        caption: StateManager.sanitizeText((payload && payload.cp) || (archived && archived.caption) || '', 48),
        leftOriginals,
        rightOriginals,
        leftPhotos,
        rightPhotos,
        currentSlot: 0,
        fromSharedLink: true,
      },
    };
  }

  function clearUrlState() {
    try {
      global.history.replaceState(null, '', getBasePageUrl());
    } catch (err) {
      // Ignore history errors on file://
    }
  }

  async function copyText(text) {
    if (global.navigator && global.navigator.clipboard && global.navigator.clipboard.writeText) {
      try {
        await global.navigator.clipboard.writeText(text);
        return true;
      } catch (err) {
        // Fall through
      }
    }
    try {
      const ta = document.createElement('textarea');
      ta.value = text;
      ta.setAttribute('readonly', '');
      ta.style.position = 'fixed';
      ta.style.opacity = '0';
      document.body.appendChild(ta);
      ta.select();
      const ok = document.execCommand('copy');
      document.body.removeChild(ta);
      return ok;
    } catch (err) {
      return false;
    }
  }

  function canNativeShare() {
    return Boolean(global.navigator && typeof global.navigator.share === 'function');
  }

  async function nativeShareLink(title, text, url) {
    if (!canNativeShare()) return { ok: false, reason: 'unsupported' };
    try {
      await global.navigator.share({ title, text, url });
      return { ok: true };
    } catch (err) {
      return { ok: false, reason: err && err.name === 'AbortError' ? 'cancelled' : 'failed' };
    }
  }

  async function nativeShareImage(blob, filename, title, text, fallbackUrl) {
    if (!canNativeShare()) return { ok: false, reason: 'unsupported' };
    try {
      if (blob && typeof File !== 'undefined') {
        const file = new File([blob], filename || 'other-half.png', { type: 'image/png' });
        if (global.navigator.canShare && global.navigator.canShare({ files: [file] })) {
          await global.navigator.share({ title, text, files: [file] });
          return { ok: true };
        }
      }
      if (fallbackUrl) {
        await global.navigator.share({ title, text, url: fallbackUrl });
        return { ok: true };
      }
      return { ok: false, reason: 'unsupported' };
    } catch (err) {
      return { ok: false, reason: err && err.name === 'AbortError' ? 'cancelled' : 'failed' };
    }
  }

  function downloadBlob(blob, dataUrl, filename) {
    const finalName = filename || 'other-half.png';
    try {
      if (blob && global.URL && typeof global.URL.createObjectURL === 'function') {
        const objUrl = global.URL.createObjectURL(blob);
        const a = document.createElement('a');
        a.href = objUrl;
        a.download = finalName;
        document.body.appendChild(a);
        a.click();
        document.body.removeChild(a);
        global.setTimeout(() => global.URL.revokeObjectURL(objUrl), 2500);
        return true;
      }
      if (dataUrl) {
        const a = document.createElement('a');
        a.href = dataUrl;
        a.download = finalName;
        document.body.appendChild(a);
        a.click();
        document.body.removeChild(a);
        return true;
      }
    } catch (err) {
      return false;
    }
    return false;
  }

  global.OtherHalf = global.OtherHalf || {};
  global.OtherHalf.Sharing = {
    buildShareLink,
    parseIncomingLink,
    clearUrlState,
    copyText,
    canNativeShare,
    nativeShareLink,
    nativeShareImage,
    downloadBlob,
  };
})(window);
