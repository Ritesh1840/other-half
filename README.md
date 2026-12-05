# Other Half — Photography Studio & Strict 3:4 Split-Frame Photobooth (v4)

A lightweight, mobile-first, purely client-side collaborative photobooth (`4 poses · 1 song · 2 cities`) upgraded with a **15-filter professional colour-grading studio** (live camera + non-destructive post-capture editing) and **strict 3:4 portrait aspect ratio geometry** across every preview, capture, strip frame, and export.

---

## What's New in v4

### 1. Professional 15-Filter Photography System
Every filter uses its own distinct colour-grading curve (per-channel lift/gamma/gain LUT, luminance-masked 3-way split-toning, S-curve contrast, skin-tone protection, subtle film grain, radial vignette, and optional optical highlight halation) separated cleanly into `js/filters-config.js` and `js/filters-engine.js`:

- **Film Collection:** `Kodak Portra 400`, `Kodak Gold 200`, `Fuji Classic Chrome`, `Vintage 90s`
- **Cinematic Collection:** `CineMood`, `Midnight Blue`, `Noir`
- **Soft & Dreamy Collection:** `Dream Glow`, `Creamy Pastel`, `Soft Matte`, `Golden Hour`
- **Classic Collection:** `Natural`, `Black & White`, `Polaroid`, `Winter Haze`

**Works in Two Stages (Non-Destructive):**
- **Live Camera Preview:** Instant 60fps GPU filter + split-tone overlay preview before you capture; captured frames automatically match your selected live filter.
- **Post-Capture Editing (In-Booth & Final Strip):** Switch filters without retaking, adjust **Intensity (0–100%)**, toggle **Compare** (Original vs Filtered), tap **Reset** to restore the untouched original, or export an individual **3:4 PNG (`600 × 800 px`)** directly.

### 2. Complete Strict 3:4 Portrait Aspect Ratio
Consistent `3:4` (`width : height = 0.75`) geometry end-to-end with zero face stretching:
- **Camera Preview:** Each half frame (`your half` / `their half`) is strictly `3:4` inside a centered `3:2` split booth, requesting native `3:4` portrait sensor resolution at the widest available optical zoom (`zoom.min`) plus optional `wide` toggle and `0.75×–1.6×` zoom slider.
- **Actual Photo Capture & Uploads:** Canvas-cropped to exact **`600 × 800 px` (`3:4`)** with natural portrait headroom (`42%` vertical anchor).
- **Filter Thumbnails & Invite Previews:** Exact `3:4` (`72 × 96 px` and CSS `aspect-ratio: 3 / 4`).
- **Final Photo Strip (`900 × 2520 px` PNG):** Every individual half-photo frame on the strip is **`396 × 528 px` (exact `3:4`)**.
- **QR Sprite Encoding:** All adaptive WebP/JPEG sprite presets use exact `3:4` dimensions (`60×80`, `48×64`, `42×56`, `36×48`, `30×40`, `24×32`) and unpack cleanly to `600 × 800 px`.

### 3. Preserved Core Features
- Zero-dependency ISO/IEC 18004 QR code generator + branded downloadable `900 × 1140 px` QR cards (`js/qr.js`).
- Compact sprite-sheet URL sharing + Web Share API + in-app QR image gallery reader.
- 3 original royalty-free `.wav` tracks with BPM beat-sync countdowns and Web Audio shutter SFX.
- 4 archival strip paper themes (`classic cream`, `ink noir`, `cherry press`, `warm film`), seam toggle, retake/reset, and no-camera `upload photo` / `demo shot` fallbacks.

---

## Project Structure

```text
other-half/
├── index.html                  # Root entry point (GitHub Pages ready)
├── css/
│   └── style.css               # Mobile-first archival photobooth & 3:4 filter studio styles
├── js/
│   ├── filters-config.js       # Declarative config for all 15 filters across 4 collections
│   ├── filters-engine.js       # Non-destructive Canvas colour-grading engine & live GPU preview
│   ├── filter-ui.js            # Reusable horizontal 3:4 filter thumbnail rail & tabs
│   ├── state.js                # Config loader, non-destructive originals & LocalStorage
│   ├── music.js                # Royalty-free audio playback, BPM clock & Web Audio SFX
│   ├── photo-generator.js      # Strict 3:4 capture, upload crop, single export & strip renderer
│   ├── qr.js                   # Zero-dependency ISO 18004 QR encoder + PNG QR card renderer
│   ├── sharing.js              # Strict 3:4 sprite-sheet URL encoder, Web Share API & clipboard
│   └── app.js                  # Main UI controller, camera lifecycle & interaction routing
├── assets/
│   ├── images/
│   │   ├── favicon.svg
│   │   ├── star-mark.svg
│   │   └── pose-guides/        # 6 split-frame alignment silhouette SVGs
│   ├── audio/                  # 3 original royalty-free WAV beat loops
│   └── fonts/
│       └── README.txt
├── data/
│   └── config.json             # Songs, poses, themes & 15-filter metadata
└── README.md
```

---

## How to Run Locally

Webcam access (`getUserMedia`) requires `localhost` or `HTTPS`:

```bash
unzip other-half-v4.zip
cd other-half
python3 -m http.server 8000
```
Open `http://localhost:8000` in Chrome, Safari, or Edge.

## Deploying on GitHub Pages

1. Push the contents of `other-half/` directly to the root of a public GitHub repository (`index.html` at the top level).
2. Open **Settings → Pages** → **Deploy from a branch** → select **`main`** and **`/ (root)`** → **Save**.
3. Open your live `https://<username>.github.io/<repo-name>/` HTTPS URL on mobile or desktop.
