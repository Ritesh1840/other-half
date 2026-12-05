/**
 * state.js
 * Central application state, configuration loader, input validation,
 * non-destructive original photo storage, and safe localStorage persistence.
 */
(function (global) {
  'use strict';

  const STORAGE_ACTIVE_KEY = 'otherHalf_activeSession_v2';
  const STORAGE_ARCHIVE_PREFIX = 'otherHalf_session_';
  const MAX_ARCHIVED_SESSIONS = 3;

  const FALLBACK_CONFIG = {
    app: {
      title: 'other half',
      tagline: ['4 poses', '1 song', '2 cities'],
      description:
        'Take your half of every photo to the song, then send the QR code. Your friend scans it and finishes each pose on the same beat, from wherever they are.',
      poseCount: 4,
      countdownBeats: 3,
      photoAspectRatio: '3:4',
      captureWidth: 600,
      captureHeight: 800,
    },
    songs: [
      {
        id: 'winter-heart',
        title: 'winter heart',
        subtitle: 'warm holiday synth · 108 bpm',
        bpm: 108,
        audioSrc: 'assets/audio/winter-heart.wav',
        defaultCaption: 'last winter i gave u my heart',
        beatLines: [
          'last winter i gave u my heart',
          'same beat from two cities away',
          'meet me right across the seam',
          'hold this frame until next year',
        ],
      },
      {
        id: 'midnight-train',
        title: 'midnight train',
        subtitle: 'dreamy lo-fi keys · 96 bpm',
        bpm: 96,
        audioSrc: 'assets/audio/midnight-train.wav',
        defaultCaption: 'two time zones, one quiet song',
        beatLines: [
          'two time zones, one quiet song',
          'windows lit past midnight',
          'lean in on the fourth count',
          'wish you were on this side',
        ],
      },
      {
        id: 'golden-hour',
        title: 'golden hour',
        subtitle: 'indie pop clap · 116 bpm',
        bpm: 116,
        audioSrc: 'assets/audio/golden-hour.wav',
        defaultCaption: 'saved you the other half',
        beatLines: [
          'saved you the other half',
          'catch the light on three',
          'same laugh through the lens',
          'keep this strip in your pocket',
        ],
      },
    ],
    poses: [
      {
        id: 'half-heart',
        name: 'half heart',
        cue: 'raise your inside hand to meet theirs at the seam',
        guide: 'assets/images/pose-guides/pose-1.svg',
      },
      {
        id: 'shoulder-lean',
        name: 'shoulder lean',
        cue: 'lean softly toward the center line',
        guide: 'assets/images/pose-guides/pose-2.svg',
      },
      {
        id: 'peace-smile',
        name: 'peace & smile',
        cue: 'flash a peace sign and look right at the lens',
        guide: 'assets/images/pose-guides/pose-3.svg',
      },
      {
        id: 'look-over',
        name: 'look over',
        cue: 'glance sideways toward their half of the photo',
        guide: 'assets/images/pose-guides/pose-4.svg',
      },
      {
        id: 'high-five',
        name: 'across the seam',
        cue: 'reach your palm up to meet theirs in the middle',
        guide: 'assets/images/pose-guides/pose-5.svg',
      },
      {
        id: 'chin-rest',
        name: 'chin rest',
        cue: 'rest your chin on your hands and smile warm',
        guide: 'assets/images/pose-guides/pose-6.svg',
      },
    ],
    defaultPoseIds: ['half-heart', 'shoulder-lean', 'peace-smile', 'look-over'],
    stripThemes: [
      {
        id: 'cream',
        label: 'classic cream',
        paper: '#FDFBF7',
        ink: '#1C1917',
        muted: '#726A61',
        accent: '#C83E37',
        border: '#E3DCD0',
      },
      {
        id: 'noir',
        label: 'ink noir',
        paper: '#181615',
        ink: '#F6F2EA',
        muted: '#A39B90',
        accent: '#E05A50',
        border: '#302C29',
      },
      {
        id: 'cherry',
        label: 'cherry press',
        paper: '#7C2020',
        ink: '#FDF8F3',
        muted: '#E9C5C2',
        accent: '#FFD8A8',
        border: '#9A3434',
      },
      {
        id: 'film',
        label: 'warm film',
        paper: '#EFE6D5',
        ink: '#29221C',
        muted: '#7A6B5D',
        accent: '#B54135',
        border: '#D5C6AE',
      },
    ],
    filters: [
      { id: 'kodak-portra-400', label: 'Kodak Portra 400', collection: 'film' },
      { id: 'kodak-gold-200', label: 'Kodak Gold 200', collection: 'film' },
      { id: 'fuji-classic-chrome', label: 'Fuji Classic Chrome', collection: 'film' },
      { id: 'vintage-90s', label: 'Vintage 90s', collection: 'film' },
      { id: 'cinemood', label: 'CineMood', collection: 'cinematic' },
      { id: 'midnight-blue', label: 'Midnight Blue', collection: 'cinematic' },
      { id: 'noir', label: 'Noir', collection: 'cinematic' },
      { id: 'dream-glow', label: 'Dream Glow', collection: 'soft' },
      { id: 'creamy-pastel', label: 'Creamy Pastel', collection: 'soft' },
      { id: 'soft-matte', label: 'Soft Matte', collection: 'soft' },
      { id: 'golden-hour', label: 'Golden Hour', collection: 'soft' },
      { id: 'natural', label: 'Natural', collection: 'classic' },
      { id: 'black-and-white', label: 'Black & White', collection: 'classic' },
      { id: 'polaroid', label: 'Polaroid', collection: 'classic' },
      { id: 'winter-haze', label: 'Winter Haze', collection: 'classic' },
    ],
  };

  function generateSessionId() {
    const chars = 'abcdefghjkmnpqrstuvwxyz23456789';
    let id = '';
    for (let i = 0; i < 8; i += 1) {
      id += chars.charAt(Math.floor(Math.random() * chars.length));
    }
    return id;
  }

  function sanitizeText(value, maxLen) {
    if (typeof value !== 'string') return '';
    return value
      .replace(/[<>]/g, '')
      .replace(/\s+/g, ' ')
      .trim()
      .slice(0, maxLen || 48);
  }

  function defaultSlotFilters() {
    return [
      { id: 'natural', intensity: 100 },
      { id: 'natural', intensity: 100 },
      { id: 'natural', intensity: 100 },
      { id: 'natural', intensity: 100 },
    ];
  }

  function resolveFilter(id) {
    if (global.OtherHalf && global.OtherHalf.FiltersConfig) {
      return global.OtherHalf.FiltersConfig.resolveFilterId(id);
    }
    return id || 'natural';
  }

  function createEmptySession(config) {
    const cfg = config || FALLBACK_CONFIG;
    const defaultSong = cfg.songs[0];
    return {
      sessionId: generateSessionId(),
      role: 'first', // 'first' (left half) | 'second' (right half)
      songId: defaultSong.id,
      selectedPoseIds: cfg.defaultPoseIds.slice(0, 4),
      themeId: cfg.stripThemes[0].id,
      // Live camera filter before capture
      liveFilterId: 'natural',
      liveFilterIntensity: 100,
      // Strip-level / post-capture global filter
      filterId: 'natural',
      filterIntensity: 100,
      stripFilterOverride: false,
      // Per-slot non-destructive filter settings
      slotFilters: {
        left: defaultSlotFilters(),
        right: defaultSlotFilters(),
      },
      showSeam: false,
      cityA: '',
      cityB: '',
      caption: defaultSong.defaultCaption,
      // Untouched 3:4 original images (never permanently overwritten by filters)
      leftOriginals: [null, null, null, null],
      rightOriginals: [null, null, null, null],
      // Filtered 3:4 rendered images
      leftPhotos: [null, null, null, null],
      rightPhotos: [null, null, null, null],
      currentSlot: 0,
      mirrored: true,
      facingMode: 'user',
      showGuide: true,
      // Strict 3:4 portrait cover crop by default, plus optional wide-fit & zoom
      cameraFitMode: 'fill',
      cameraZoom: 1.0,
      createdAt: new Date().toISOString(),
      fromSharedLink: false,
      linkMode: 'portable',
    };
  }

  function hydrateSession(raw, config) {
    const base = createEmptySession(config);
    const merged = Object.assign(base, raw || {});

    merged.liveFilterId = resolveFilter(merged.liveFilterId);
    merged.filterId = resolveFilter(merged.filterId);
    merged.liveFilterIntensity =
      typeof merged.liveFilterIntensity === 'number'
        ? Math.max(0, Math.min(100, merged.liveFilterIntensity))
        : 100;
    merged.filterIntensity =
      typeof merged.filterIntensity === 'number'
        ? Math.max(0, Math.min(100, merged.filterIntensity))
        : 100;

    if (!Array.isArray(merged.leftPhotos) || merged.leftPhotos.length !== 4) {
      merged.leftPhotos = [null, null, null, null];
    }
    if (!Array.isArray(merged.rightPhotos) || merged.rightPhotos.length !== 4) {
      merged.rightPhotos = [null, null, null, null];
    }
    if (!Array.isArray(merged.leftOriginals) || merged.leftOriginals.length !== 4) {
      merged.leftOriginals = merged.leftPhotos.slice();
    } else {
      for (let i = 0; i < 4; i += 1) {
        if (!merged.leftOriginals[i] && merged.leftPhotos[i]) {
          merged.leftOriginals[i] = merged.leftPhotos[i];
        }
      }
    }
    if (!Array.isArray(merged.rightOriginals) || merged.rightOriginals.length !== 4) {
      merged.rightOriginals = merged.rightPhotos.slice();
    } else {
      for (let i = 0; i < 4; i += 1) {
        if (!merged.rightOriginals[i] && merged.rightPhotos[i]) {
          merged.rightOriginals[i] = merged.rightPhotos[i];
        }
      }
    }

    if (!merged.slotFilters || !Array.isArray(merged.slotFilters.left) || !Array.isArray(merged.slotFilters.right)) {
      merged.slotFilters = {
        left: defaultSlotFilters(),
        right: defaultSlotFilters(),
      };
    } else {
      ['left', 'right'].forEach((side) => {
        for (let i = 0; i < 4; i += 1) {
          const sf = merged.slotFilters[side][i];
          merged.slotFilters[side][i] = {
            id: resolveFilter(sf && sf.id),
            intensity:
              sf && typeof sf.intensity === 'number'
                ? Math.max(0, Math.min(100, sf.intensity))
                : 100,
          };
        }
      });
    }

    return merged;
  }

  function safeSetStorage(key, valueStr) {
    try {
      global.localStorage.setItem(key, valueStr);
      return true;
    } catch (err) {
      try {
        const archiveKeys = [];
        for (let i = 0; i < global.localStorage.length; i += 1) {
          const k = global.localStorage.key(i);
          if (k && k.startsWith(STORAGE_ARCHIVE_PREFIX)) {
            archiveKeys.push(k);
          }
        }
        archiveKeys.forEach((k) => global.localStorage.removeItem(k));
        global.localStorage.setItem(key, valueStr);
        return true;
      } catch (retryErr) {
        return false;
      }
    }
  }

  function pruneOldArchives() {
    try {
      const entries = [];
      for (let i = 0; i < global.localStorage.length; i += 1) {
        const k = global.localStorage.key(i);
        if (k && k.startsWith(STORAGE_ARCHIVE_PREFIX)) {
          try {
            const parsed = JSON.parse(global.localStorage.getItem(k));
            entries.push({ key: k, ts: parsed && parsed.createdAt ? parsed.createdAt : '' });
          } catch (e) {
            entries.push({ key: k, ts: '' });
          }
        }
      }
      if (entries.length > MAX_ARCHIVED_SESSIONS) {
        entries.sort((a, b) => (a.ts < b.ts ? -1 : 1));
        entries.slice(0, entries.length - MAX_ARCHIVED_SESSIONS).forEach((item) => {
          global.localStorage.removeItem(item.key);
        });
      }
    } catch (err) {
      // Ignore storage read issues in private browsing
    }
  }

  /**
   * Build a storage-friendly snapshot (avoids duplicating identical original & filtered base64 strings).
   */
  function buildCompactStorageCopy(st) {
    const copy = Object.assign({}, st, {
      leftPhotos: st.leftPhotos.slice(),
      rightPhotos: st.rightPhotos.slice(),
      leftOriginals: st.leftOriginals.slice(),
      rightOriginals: st.rightOriginals.slice(),
    });
    for (let i = 0; i < 4; i += 1) {
      if (copy.leftOriginals[i] && copy.leftOriginals[i] === copy.leftPhotos[i]) {
        copy.leftPhotos[i] = '__SAME__';
      }
      if (copy.rightOriginals[i] && copy.rightOriginals[i] === copy.rightPhotos[i]) {
        copy.rightPhotos[i] = '__SAME__';
      }
    }
    return copy;
  }

  function restoreCompactStorageCopy(parsed, config) {
    if (!parsed) return null;
    const clone = Object.assign({}, parsed);
    if (Array.isArray(clone.leftPhotos) && Array.isArray(clone.leftOriginals)) {
      clone.leftPhotos = clone.leftPhotos.map((v, i) =>
        v === '__SAME__' ? clone.leftOriginals[i] : v
      );
    }
    if (Array.isArray(clone.rightPhotos) && Array.isArray(clone.rightOriginals)) {
      clone.rightPhotos = clone.rightPhotos.map((v, i) =>
        v === '__SAME__' ? clone.rightOriginals[i] : v
      );
    }
    return hydrateSession(clone, config);
  }

  const StateManager = {
    config: FALLBACK_CONFIG,
    state: createEmptySession(FALLBACK_CONFIG),

    async loadConfig() {
      try {
        const response = await fetch('data/config.json', { cache: 'no-cache' });
        if (!response.ok) throw new Error('Config HTTP ' + response.status);
        const parsed = await response.json();
        if (parsed && Array.isArray(parsed.songs) && Array.isArray(parsed.poses)) {
          this.config = parsed;
        }
      } catch (err) {
        this.config = FALLBACK_CONFIG;
      }
      return this.config;
    },

    reset(overrides) {
      this.state = hydrateSession(overrides || {}, this.config);
      return this.state;
    },

    getSong(songId) {
      const id = songId || this.state.songId;
      return this.config.songs.find((s) => s.id === id) || this.config.songs[0];
    },

    getPose(poseId) {
      return this.config.poses.find((p) => p.id === poseId) || this.config.poses[0];
    },

    getSelectedPoses() {
      return this.state.selectedPoseIds.map((id) => this.getPose(id));
    },

    getTheme(themeId) {
      const id = themeId || this.state.themeId;
      return (
        this.config.stripThemes.find((t) => t.id === id) ||
        this.config.stripThemes[0]
      );
    },

    getActiveSide() {
      return this.state.role === 'first' ? 'left' : 'right';
    },

    getActivePhotosArray() {
      return this.state.role === 'first'
        ? this.state.leftPhotos
        : this.state.rightPhotos;
    },

    getActiveOriginalsArray() {
      return this.state.role === 'first'
        ? this.state.leftOriginals
        : this.state.rightOriginals;
    },

    getSlotFilter(side, slotIndex) {
      const s = side || this.getActiveSide();
      const idx = typeof slotIndex === 'number' ? slotIndex : this.state.currentSlot;
      const arr = this.state.slotFilters && this.state.slotFilters[s];
      return (arr && arr[idx]) || { id: 'natural', intensity: 100 };
    },

    setSlotFilter(side, slotIndex, filterId, intensity) {
      const s = side || this.getActiveSide();
      const idx = typeof slotIndex === 'number' ? slotIndex : this.state.currentSlot;
      if (!this.state.slotFilters) {
        this.state.slotFilters = { left: defaultSlotFilters(), right: defaultSlotFilters() };
      }
      this.state.slotFilters[s][idx] = {
        id: resolveFilter(filterId),
        intensity:
          typeof intensity === 'number' && !Number.isNaN(intensity)
            ? Math.max(0, Math.min(100, intensity))
            : 100,
      };
    },

    getCompletedCount(side) {
      const arr = side === 'left' ? this.state.leftPhotos : this.state.rightPhotos;
      return arr.filter(Boolean).length;
    },

    isActiveSideComplete() {
      return this.getActivePhotosArray().every(Boolean);
    },

    isStripComplete() {
      return (
        this.state.leftPhotos.every(Boolean) &&
        this.state.rightPhotos.every(Boolean)
      );
    },

    saveActiveSession() {
      try {
        const compact = buildCompactStorageCopy(this.state);
        const serialized = JSON.stringify(compact);
        safeSetStorage(STORAGE_ACTIVE_KEY, serialized);
        if (this.state.sessionId) {
          safeSetStorage(STORAGE_ARCHIVE_PREFIX + this.state.sessionId, serialized);
          pruneOldArchives();
        }
      } catch (err) {
        // Non-fatal in storage-restricted modes
      }
    },

    loadActiveSession() {
      try {
        const raw =
          global.localStorage.getItem(STORAGE_ACTIVE_KEY) ||
          global.localStorage.getItem('otherHalf_activeSession_v1');
        if (!raw) return null;
        const parsed = JSON.parse(raw);
        if (!parsed || !Array.isArray(parsed.leftPhotos)) return null;
        return restoreCompactStorageCopy(parsed, this.config);
      } catch (err) {
        return null;
      }
    },

    loadArchivedSession(sessionId) {
      if (!sessionId) return null;
      try {
        const raw = global.localStorage.getItem(STORAGE_ARCHIVE_PREFIX + sessionId);
        if (!raw) return null;
        return restoreCompactStorageCopy(JSON.parse(raw), this.config);
      } catch (err) {
        return null;
      }
    },

    clearActiveSession() {
      try {
        global.localStorage.removeItem(STORAGE_ACTIVE_KEY);
        global.localStorage.removeItem('otherHalf_activeSession_v1');
      } catch (err) {
        // Ignore
      }
    },

    sanitizeText,
  };

  global.OtherHalf = global.OtherHalf || {};
  global.OtherHalf.State = StateManager;
})(window);
