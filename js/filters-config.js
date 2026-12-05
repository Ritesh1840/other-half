/**
 * filters-config.js
 * Declarative configuration for all 15 photography filters grouped into
 * Film, Cinematic, Soft & Dreamy, and Classic collections.
 * Separated from processing logic (filters-engine.js) for clean maintainability.
 */
(function (global) {
  'use strict';

  const FILTER_COLLECTIONS = [
    { id: 'all', label: 'All' },
    { id: 'film', label: 'Film' },
    { id: 'cinematic', label: 'Cinematic' },
    { id: 'soft', label: 'Soft & Dreamy' },
    { id: 'classic', label: 'Classic' },
  ];

  /**
   * Each filter defines:
   * - cssFilter: GPU-accelerated approximation for 60fps live video preview
   * - liveOverlay: subtle split-tone / glow / vignette overlay on live camera
   * - grade: exact pixel-level colour-grading recipe used by FiltersEngine
   *     lift:       [r, g, b] additive shadow shift (-0.25..0.25)
   *     gamma:      [r, g, b] midtone curve adjustment (0.7..1.4)
   *     gain:       [r, g, b] highlight multiplier (0.7..1.3)
   *     shadowTint: [r, g, b] colour added primarily to shadows (-40..40)
   *     midTint:    [r, g, b] colour added primarily to midtones (-30..30)
   *     highTint:   [r, g, b] colour added primarily to highlights (-35..35)
   *     contrast:   S-curve strength (-0.35..0.45)
   *     brightness: exposure offset (-0.15..0.15)
   *     saturation: saturation multiplier (0..1.35)
   *     skinGuard:  0..1 (reduces excess saturation/tint shift on warm skin hues)
   *     matteLift:  0..34 (raises true black floor for velvety matte/film fade)
   *     highlightCompress: 0..24 (softly rolls off clipped highlights)
   *     mono:       null or [wr, wg, wb] custom monochrome channel mixer
   *     bloom:      { strength, radius, tint } optional optical halation/glow
   *     grain:      0..18 subtle organic film grain amount
   *     vignette:   0..0.42 gentle optical corner falloff
   */
  const FILTERS = [
    // ==================== FILM COLLECTION ====================
    {
      id: 'kodak-portra-400',
      name: 'Kodak Portra 400',
      shortName: 'Portra 400',
      collection: 'film',
      description: 'Warm peach skin tones, airy lifted shadows, delicate pastel greens',
      cssFilter: 'contrast(0.97) brightness(1.04) saturate(1.04) sepia(0.10)',
      liveOverlay: {
        background: 'linear-gradient(180deg, rgba(255,232,208,0.12) 0%, rgba(240,210,185,0.06) 60%, rgba(185,198,195,0.08) 100%)',
        mixBlendMode: 'soft-light',
        opacity: 0.72,
      },
      grade: {
        lift: [0.02, 0.015, 0.005],
        gamma: [1.03, 1.01, 0.96],
        gain: [1.04, 1.01, 0.95],
        shadowTint: [4, 7, 4],
        midTint: [9, 3, -5],
        highTint: [10, 5, -4],
        contrast: -0.04,
        brightness: 0.03,
        saturation: 0.96,
        skinGuard: 0.65,
        matteLift: 10,
        highlightCompress: 6,
        mono: null,
        bloom: { strength: 0.08, radius: 10, tint: [255, 240, 224] },
        grain: 6,
        vignette: 0.10,
      },
    },
    {
      id: 'kodak-gold-200',
      name: 'Kodak Gold 200',
      shortName: 'Gold 200',
      collection: 'film',
      description: 'Sun-drenched amber mids, rich nostalgic warmth, golden highlights',
      cssFilter: 'contrast(1.05) brightness(1.02) saturate(1.13) sepia(0.18)',
      liveOverlay: {
        background: 'radial-gradient(circle at 50% 30%, rgba(255,214,138,0.18) 0%, rgba(196,136,68,0.08) 70%, rgba(60,38,20,0.16) 100%)',
        mixBlendMode: 'soft-light',
        opacity: 0.80,
      },
      grade: {
        lift: [0.025, 0.01, -0.015],
        gamma: [1.06, 1.02, 0.90],
        gain: [1.08, 1.03, 0.89],
        shadowTint: [10, 4, -8],
        midTint: [14, 7, -12],
        highTint: [18, 10, -10],
        contrast: 0.08,
        brightness: 0.01,
        saturation: 1.08,
        skinGuard: 0.55,
        matteLift: 6,
        highlightCompress: 4,
        mono: null,
        bloom: { strength: 0.06, radius: 8, tint: [255, 225, 175] },
        grain: 7,
        vignette: 0.14,
      },
    },
    {
      id: 'fuji-classic-chrome',
      name: 'Fuji Classic Chrome',
      shortName: 'Classic Chrome',
      collection: 'film',
      description: 'Editorial documentary tone with muted colours and crisp slate shadows',
      cssFilter: 'contrast(1.10) brightness(0.99) saturate(0.80) hue-rotate(-4deg)',
      liveOverlay: {
        background: 'linear-gradient(180deg, rgba(236,232,224,0.08) 0%, rgba(44,68,78,0.16) 100%)',
        mixBlendMode: 'soft-light',
        opacity: 0.72,
      },
      grade: {
        lift: [-0.015, 0.0, 0.015],
        gamma: [0.97, 0.99, 1.01],
        gain: [1.01, 1.00, 0.97],
        shadowTint: [-10, -2, 8],
        midTint: [-4, 1, 2],
        highTint: [4, 2, -3],
        contrast: 0.14,
        brightness: -0.01,
        saturation: 0.78,
        skinGuard: 0.75,
        matteLift: 8,
        highlightCompress: 8,
        mono: null,
        bloom: null,
        grain: 5,
        vignette: 0.16,
      },
    },
    {
      id: 'vintage-90s',
      name: 'Vintage 90s',
      shortName: 'Vintage 90s',
      collection: 'film',
      description: 'Point-and-shoot 35mm fade with cool green shadows and creamy highlights',
      cssFilter: 'contrast(0.93) brightness(1.01) saturate(0.86) sepia(0.16) hue-rotate(-8deg)',
      liveOverlay: {
        background: 'radial-gradient(circle at 50% 45%, rgba(255,228,214,0.12) 0%, rgba(42,88,78,0.18) 100%)',
        mixBlendMode: 'overlay',
        opacity: 0.50,
      },
      grade: {
        lift: [0.01, 0.035, 0.025],
        gamma: [1.00, 1.02, 0.96],
        gain: [1.03, 0.99, 0.92],
        shadowTint: [-8, 12, 7],
        midTint: [4, 4, -6],
        highTint: [12, 4, 2],
        contrast: -0.06,
        brightness: 0.0,
        saturation: 0.84,
        skinGuard: 0.55,
        matteLift: 18,
        highlightCompress: 10,
        mono: null,
        bloom: null,
        grain: 11,
        vignette: 0.24,
      },
    },

    // ==================== CINEMATIC COLLECTION ====================
    {
      id: 'cinemood',
      name: 'CineMood',
      shortName: 'CineMood',
      collection: 'cinematic',
      description: 'Teal-slate shadows balanced against warm amber skin and filmic contrast',
      cssFilter: 'contrast(1.13) brightness(0.97) saturate(0.95)',
      liveOverlay: {
        background: 'linear-gradient(155deg, rgba(255,190,130,0.14) 0%, rgba(24,78,92,0.22) 100%)',
        mixBlendMode: 'soft-light',
        opacity: 0.82,
      },
      grade: {
        lift: [-0.025, 0.005, 0.025],
        gamma: [1.02, 1.00, 0.98],
        gain: [1.06, 1.01, 0.93],
        shadowTint: [-18, 2, 14],
        midTint: [6, 1, -4],
        highTint: [16, 7, -10],
        contrast: 0.18,
        brightness: -0.02,
        saturation: 0.93,
        skinGuard: 0.70,
        matteLift: 7,
        highlightCompress: 6,
        mono: null,
        bloom: { strength: 0.07, radius: 10, tint: [255, 224, 190] },
        grain: 6,
        vignette: 0.24,
      },
    },
    {
      id: 'midnight-blue',
      name: 'Midnight Blue',
      shortName: 'Midnight Blue',
      collection: 'cinematic',
      description: 'Deep twilight indigo shadows and cool steel tones with crisp clarity',
      cssFilter: 'contrast(1.12) brightness(0.93) saturate(0.88) hue-rotate(8deg)',
      liveOverlay: {
        background: 'radial-gradient(circle at 50% 35%, rgba(130,165,220,0.14) 0%, rgba(14,28,68,0.34) 100%)',
        mixBlendMode: 'soft-light',
        opacity: 0.88,
      },
      grade: {
        lift: [-0.03, -0.015, 0.04],
        gamma: [0.93, 0.97, 1.07],
        gain: [0.96, 1.00, 1.08],
        shadowTint: [-14, -4, 24],
        midTint: [-8, -1, 14],
        highTint: [-4, 2, 12],
        contrast: 0.16,
        brightness: -0.04,
        saturation: 0.88,
        skinGuard: 0.72,
        matteLift: 5,
        highlightCompress: 6,
        mono: null,
        bloom: { strength: 0.06, radius: 10, tint: [185, 210, 255] },
        grain: 6,
        vignette: 0.28,
      },
    },
    {
      id: 'noir',
      name: 'Noir',
      shortName: 'Noir',
      collection: 'cinematic',
      description: 'Dramatic high-contrast silver-gelatin monochrome with sculpted shadows',
      cssFilter: 'grayscale(1) contrast(1.36) brightness(0.94)',
      liveOverlay: {
        background: 'radial-gradient(circle at 50% 42%, rgba(255,255,255,0.06) 25%, rgba(0,0,0,0.42) 100%)',
        mixBlendMode: 'multiply',
        opacity: 0.75,
      },
      grade: {
        lift: [-0.04, -0.04, -0.04],
        gamma: [0.95, 0.95, 0.95],
        gain: [1.08, 1.08, 1.08],
        shadowTint: [-4, -4, -2],
        midTint: [0, 0, 0],
        highTint: [6, 5, 4],
        contrast: 0.34,
        brightness: -0.03,
        saturation: 0.0,
        skinGuard: 0.0,
        matteLift: 2,
        highlightCompress: 2,
        mono: [0.42, 0.44, 0.14], // Red-weighted skin luminosity for classic cinema Noir
        bloom: null,
        grain: 11,
        vignette: 0.36,
      },
    },

    // ==================== SOFT & DREAMY COLLECTION ====================
    {
      id: 'dream-glow',
      name: 'Dream Glow',
      shortName: 'Dream Glow',
      collection: 'soft',
      description: 'Soft optical pro-mist halation bloom with warm luminous skin highlights',
      cssFilter: 'contrast(0.92) brightness(1.07) saturate(1.05) sepia(0.08)',
      liveOverlay: {
        background: 'radial-gradient(circle at 50% 35%, rgba(255,244,232,0.28) 0%, rgba(255,222,208,0.12) 60%, rgba(210,196,216,0.08) 100%)',
        mixBlendMode: 'screen',
        opacity: 0.56,
      },
      grade: {
        lift: [0.03, 0.025, 0.02],
        gamma: [1.04, 1.02, 1.00],
        gain: [1.05, 1.02, 0.99],
        shadowTint: [8, 4, 6],
        midTint: [8, 4, 0],
        highTint: [14, 10, 6],
        contrast: -0.10,
        brightness: 0.04,
        saturation: 1.02,
        skinGuard: 0.65,
        matteLift: 12,
        highlightCompress: 4,
        mono: null,
        bloom: { strength: 0.30, radius: 16, tint: [255, 240, 228] },
        grain: 3,
        vignette: 0.06,
      },
    },
    {
      id: 'creamy-pastel',
      name: 'Creamy Pastel',
      shortName: 'Creamy Pastel',
      collection: 'soft',
      description: 'Airy ivory highlights, delicate blush warmth, and soft low-contrast tones',
      cssFilter: 'contrast(0.90) brightness(1.08) saturate(0.84) sepia(0.11)',
      liveOverlay: {
        background: 'linear-gradient(180deg, rgba(255,243,234,0.26) 0%, rgba(244,225,228,0.16) 100%)',
        mixBlendMode: 'screen',
        opacity: 0.48,
      },
      grade: {
        lift: [0.045, 0.04, 0.035],
        gamma: [1.05, 1.03, 1.01],
        gain: [1.02, 1.00, 0.97],
        shadowTint: [12, 8, 8],
        midTint: [10, 6, 4],
        highTint: [12, 8, 2],
        contrast: -0.16,
        brightness: 0.06,
        saturation: 0.80,
        skinGuard: 0.60,
        matteLift: 20,
        highlightCompress: 12,
        mono: null,
        bloom: { strength: 0.14, radius: 12, tint: [255, 244, 236] },
        grain: 3,
        vignette: 0.04,
      },
    },
    {
      id: 'soft-matte',
      name: 'Soft Matte',
      shortName: 'Soft Matte',
      collection: 'soft',
      description: 'Velvety lifted blacks, gentle muted palette, editorial print finish',
      cssFilter: 'contrast(0.86) brightness(1.03) saturate(0.82) sepia(0.08)',
      liveOverlay: {
        background: 'linear-gradient(180deg, rgba(232,226,216,0.14) 0%, rgba(206,198,188,0.14) 100%)',
        mixBlendMode: 'lighten',
        opacity: 0.42,
      },
      grade: {
        lift: [0.04, 0.038, 0.035],
        gamma: [0.99, 0.99, 0.98],
        gain: [0.95, 0.94, 0.92],
        shadowTint: [10, 8, 6],
        midTint: [3, 2, -1],
        highTint: [-2, -3, -5],
        contrast: -0.14,
        brightness: 0.01,
        saturation: 0.82,
        skinGuard: 0.65,
        matteLift: 28,
        highlightCompress: 18,
        mono: null,
        bloom: null,
        grain: 5,
        vignette: 0.08,
      },
    },
    {
      id: 'golden-hour',
      name: 'Golden Hour',
      shortName: 'Golden Hour',
      collection: 'soft',
      description: 'Warm sunset honey-amber glow, sun-kissed highlights, flattering warmth',
      cssFilter: 'contrast(1.01) brightness(1.04) saturate(1.12) sepia(0.22)',
      liveOverlay: {
        background: 'linear-gradient(135deg, rgba(255,196,112,0.28) 0%, rgba(255,156,92,0.12) 55%, rgba(92,56,42,0.12) 100%)',
        mixBlendMode: 'soft-light',
        opacity: 0.88,
      },
      grade: {
        lift: [0.03, 0.01, -0.015],
        gamma: [1.08, 1.02, 0.88],
        gain: [1.10, 1.03, 0.86],
        shadowTint: [12, 4, -8],
        midTint: [18, 8, -14],
        highTint: [24, 14, -14],
        contrast: 0.02,
        brightness: 0.03,
        saturation: 1.06,
        skinGuard: 0.62,
        matteLift: 8,
        highlightCompress: 4,
        mono: null,
        bloom: { strength: 0.20, radius: 14, tint: [255, 212, 148] },
        grain: 4,
        vignette: 0.14,
      },
    },

    // ==================== CLASSIC COLLECTION ====================
    {
      id: 'natural',
      name: 'Natural',
      shortName: 'Natural',
      collection: 'classic',
      description: 'Clean, true-to-life optical photography with untouched colour fidelity',
      cssFilter: 'none',
      liveOverlay: null,
      grade: null, // Identity pass — zero pixel alteration
    },
    {
      id: 'black-and-white',
      name: 'Black & White',
      shortName: 'B&W',
      collection: 'classic',
      description: 'Balanced classic 35mm monochrome with smooth midtones and fine silver grain',
      cssFilter: 'grayscale(1) contrast(1.09) brightness(1.02)',
      liveOverlay: null,
      grade: {
        lift: [0.008, 0.008, 0.008],
        gamma: [1.01, 1.01, 1.01],
        gain: [1.02, 1.02, 1.02],
        shadowTint: [2, 2, 2],
        midTint: [0, 0, 0],
        highTint: [2, 2, 1],
        contrast: 0.10,
        brightness: 0.01,
        saturation: 0.0,
        skinGuard: 0.0,
        matteLift: 9,
        highlightCompress: 5,
        mono: [0.32, 0.56, 0.12], // Balanced natural portrait B&W
        bloom: null,
        grain: 7,
        vignette: 0.14,
      },
    },
    {
      id: 'polaroid',
      name: 'Polaroid',
      shortName: 'Polaroid',
      collection: 'classic',
      description: 'Instant-film cyan shadows, creamy ivory whites, and gentle retro fade',
      cssFilter: 'contrast(0.95) brightness(1.03) saturate(0.90) sepia(0.14)',
      liveOverlay: {
        background: 'linear-gradient(180deg, rgba(255,244,218,0.16) 0%, rgba(164,212,216,0.14) 100%)',
        mixBlendMode: 'soft-light',
        opacity: 0.78,
      },
      grade: {
        lift: [0.01, 0.028, 0.032],
        gamma: [1.02, 1.01, 0.96],
        gain: [1.05, 1.02, 0.92],
        shadowTint: [-10, 10, 14],
        midTint: [6, 4, -4],
        highTint: [16, 12, -4],
        contrast: -0.05,
        brightness: 0.02,
        saturation: 0.89,
        skinGuard: 0.58,
        matteLift: 16,
        highlightCompress: 10,
        mono: null,
        bloom: { strength: 0.06, radius: 8, tint: [255, 246, 224] },
        grain: 8,
        vignette: 0.22,
      },
    },
    {
      id: 'winter-haze',
      name: 'Winter Haze',
      shortName: 'Winter Haze',
      collection: 'classic',
      description: 'Crisp cool morning mist with silvery-blue highlights and gentle atmospheric fade',
      cssFilter: 'contrast(0.92) brightness(1.05) saturate(0.76) hue-rotate(6deg)',
      liveOverlay: {
        background: 'linear-gradient(180deg, rgba(214,232,248,0.26) 0%, rgba(186,204,224,0.16) 100%)',
        mixBlendMode: 'screen',
        opacity: 0.45,
      },
      grade: {
        lift: [0.025, 0.035, 0.055],
        gamma: [0.97, 1.00, 1.05],
        gain: [0.97, 1.01, 1.06],
        shadowTint: [-6, 4, 18],
        midTint: [-5, 1, 10],
        highTint: [-2, 6, 16],
        contrast: -0.10,
        brightness: 0.03,
        saturation: 0.74,
        skinGuard: 0.70,
        matteLift: 20,
        highlightCompress: 10,
        mono: null,
        bloom: { strength: 0.12, radius: 14, tint: [224, 238, 255] },
        grain: 4,
        vignette: 0.10,
      },
    },
  ];

  // Backwards compatibility map for earlier v1-v3 filter IDs
  const LEGACY_FILTER_MAP = {
    natural: 'natural',
    warm35: 'kodak-gold-200',
    bw: 'black-and-white',
    fade: 'soft-matte',
  };

  function resolveFilterId(filterId) {
    if (!filterId) return 'natural';
    if (FILTERS.some((f) => f.id === filterId)) return filterId;
    return LEGACY_FILTER_MAP[filterId] || 'natural';
  }

  function getFilterById(filterId) {
    const resolved = resolveFilterId(filterId);
    return FILTERS.find((f) => f.id === resolved) || FILTERS.find((f) => f.id === 'natural');
  }

  function getFiltersByCollection(collectionId) {
    if (!collectionId || collectionId === 'all') return FILTERS.slice();
    return FILTERS.filter((f) => f.collection === collectionId);
  }

  global.OtherHalf = global.OtherHalf || {};
  global.OtherHalf.FiltersConfig = {
    COLLECTIONS: FILTER_COLLECTIONS,
    FILTERS,
    LEGACY_FILTER_MAP,
    resolveFilterId,
    getFilterById,
    getFiltersByCollection,
  };
})(window);
