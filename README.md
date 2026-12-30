# NOOR — A Cinematic 3D Romantic Experience

A quiet, interactive, golden-hour 3D flower garden built with **Three.js**, **GSAP**, **Lenis**, and **Vite**.

Designed to feel like stepping into a short animated film: misty dawn light opening into a meadow of thousands of swaying flowers, fluttering butterflies, drifting petals, a sunset horizon unveiling floating Polaroid photographs, an interactive memory clearing, a quiet bench with a handwritten note, and a golden-hour finale.

---

## Project Structure

```
noor/
├── index.html
├── package.json
├── vite.config.js
├── .github/workflows/deploy.yml     # Automated GitHub Pages deployment
├── public/
│   ├── audio/
│   │   └── background-music.m4a     # Default ambient felt-piano loop (replace with .mp3 anytime)
│   └── images/
│       └── girlfriend/
│           ├── photo-01.jpg         # Replace these directly — no JS edits needed
│           ├── photo-02.jpg
│           ├── ...
│           └── photo-08.jpg
└── src/
    ├── main.js                      # Renderer, post-processing, scroll & interaction loop
    ├── style.css                    # Editorial typography & minimal cinema UI
    ├── config.js                    # Editable letter, captions, memories, & audio settings
    ├── scenes/
    │   ├── openingScene.js          # Dawn mist veil & opening sequence
    │   ├── gardenScene.js           # Meadow, trees, arch, bench, flowers & butterflies
    │   ├── terrain.js               # Deterministic heightfield & stepping-stone pathway
    │   ├── moodTimeline.js          # Dawn -> Meadow -> Sunset -> Twilight -> Finale lighting
    │   ├── sunsetScene.js           # Lightbox viewer for the floating photo gallery
    │   └── finaleScene.js           # Love letter paper & Golden Hour closing scene
    ├── components/
    │   ├── flowerSystem.js          # Instanced procedural roses, tulips, daisies, lavender & wildflowers
    │   ├── environmentProps.js      # Sky dome shader, sun, clouds, ridges, trees, arch & bench
    │   ├── particleSystem.js        # 3D floating petals, sunlit dust, fireflies & bursts
    │   ├── butterflies.js           # Flapping curved-wing butterflies
    │   ├── photoGallery.js          # Floating 3D Polaroid frames with graceful missing-file skip
    │   ├── cameraController.js      # Choreographed Catmull-Rom cinematic camera splines
    │   ├── musicController.js       # Persistent audio fade, volume, & soft bloom chimes
    │   └── transitions.js           # Chapter HUD & memory blossom note overlays
    └── utils/
        ├── performance.js           # Device quality tiers, PRNG, noise & disposal helpers
        ├── responsive.js            # Adaptive mobile FOV & resize listeners
        └── textures.js              # Procedural CanvasTexture generators
```

---

## Running Locally

```bash
npm install
npm run dev
```

Then open the local URL shown in your terminal (typically `http://localhost:5173`).

To create and preview the production build:

```bash
npm run build
npm run preview
```

---

## Replacing the Photographs (No Code Edits Needed)

1. Navigate to `public/images/girlfriend/`.
2. Replace any or all of the placeholder images using these exact filenames:
   - `photo-01.jpg`
   - `photo-02.jpg`
   - `photo-03.jpg`
   - `photo-04.jpg`
   - `photo-05.jpg`
   - `photo-06.jpg`
   - `photo-07.jpg`
   - `photo-08.jpg`
3. Both portrait and landscape images are automatically cropped smoothly (`cover`) inside the 3D Polaroid frames.
4. If you only have fewer than 8 photos (for example, 5), simply delete the extra placeholder files — the experience gracefully skips missing photos with zero errors.
5. Optional: edit captions for each photo in `src/config.js` under `photos.captions`.

---

## Replacing the Background Music

- Simply drop your chosen audio file into `public/audio/` named:
  ```
  public/audio/background-music.mp3
  ```
- The app automatically detects `background-music.mp3` first and falls back to the included ambient track (`background-music.m4a`) only if no MP3 is present.
- Audio never autoplays before user interaction — clicking **Enter my little world** gently fades the music in and keeps it playing smoothly across every scene.
- Hover over the **Sound / Playing** pill in the top right on desktop to adjust volume.

---

## Editing Personal Messages & the Letter

All copy lives inside **`src/config.js`**:

- **Opening lines**: `opening.line1`, `opening.line2`, `opening.cta`
- **Memory Garden flowers**: `memories` array (each entry corresponds to a glowing interactive blossom — including the one marked `isHidden: true`)
- **Love Letter**: `letter.salutation`, `letter.paragraphs`, `letter.signoff`, `letter.signature`
- **Photo captions**: `photos.captions`
- **Finale closing message**: `chapters` → `id: 'finale'`

---

## Deploying to GitHub Pages

This project uses `base: './'` in `vite.config.js`, so relative asset paths work seamlessly on any GitHub Pages repository URL (`https://<username>.github.io/<repo>/`) or custom domain.

1. Create a new GitHub repository and push this project to the `main` branch:
   ```bash
   git init
   git add .
   git commit -m "Initial Project NOOR"
   git branch -M main
   git remote add origin https://github.com/<your-username>/<repo-name>.git
   git push -u origin main
   ```
2. In your GitHub repository, open **Settings → Pages**.
3. Under **Build and deployment → Source**, choose **GitHub Actions**.
4. The workflow in `.github/workflows/deploy.yml` will automatically build and publish your site on every push to `main`.

---

## Features & Performance Notes

- **Instanced procedural flora**: Roses, tulips, daisies, lavender, wildflowers, and thousands of grass blades share instanced geometries with custom GLSL wind sway, cursor parting, and warm backlit petal glow.
- **Adaptive quality tiers**: Automatically scales flower counts, grass density, particles, shadow maps, post-processing bloom, and pixel ratio for desktop, tablet, and mobile devices.
- **Reduced motion support**: Respects `prefers-reduced-motion` system settings.
- **Graceful asset fallbacks**: Missing photos are skipped cleanly; missing MP3 falls back to the built-in ambient track or synthesized Web Audio pad.
