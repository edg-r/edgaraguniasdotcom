# Edgar Agunias

A personal portfolio site built around film photography, quiet typography, and scroll-led transitions.

The opening experience is intentionally minimal: a full-bleed photograph, a small set of destinations, and one carefully paced transition into the About Me section. The visual language takes cues from the spacious typography and image-led compositions of mid-century corporate annual reports.

## Current experience

- Full-bleed film photograph of globes as the landing view.
- Large white Helvetica-style type for `Edgar Mikael Agunias`.
- Right-justified navigation for `About Me`, `Research Projects`, `Resume`, and `Photography`.
- Scroll-linked vertical push into the About Me view: the globe photograph exits upward while the graduation photograph enters from below.
- The existing `About Me` navigation link stays solid while sliding beside the clickable `Edgar Mikael Agunias` in the upper-right black space; it grows to the same size and its comma fades in, while the other navigation items fade away.
- Responsive layout with reduced-motion support and keyboard-visible focus states.

The Resume section (`#career`) shows the resume as a pointer-responsive card that opens the PDF, with a download link and a link to LinkedIn. The Photography section is a tabletop where film prints drop in from above the screen: drag them around, pull one out from under the others and watch them tip up, click one to pick it up and turn it in the hand, then put it down somewhere else.

## Tech stack

- Preact 11
- Vite 6
- WebGL2, without a library, for the prints on the photo table
- Plain CSS for layout, typography, motion, and responsive behavior
- GitHub Pages deployment for the public frontend

## Run locally

```bash
npm install
npm run dev
```

Vite will print the local preview URL. To create a production build and preview it:

```bash
npm run build
npm run preview
```

## Arrange the photographs

Double-click `Arrange Photos.command` in Finder, or run:

```bash
npm run arrange
```

This opens the photo table in the browser, on this Mac only. Drag prints to move them, turn them, change what lies on top, add photographs (JPEG, PNG, HEIC, WebP) or take them off, separately for desktop and phone. **Save** writes `src/photo-layout.json` and prepares the pictures in `public/images/gallery/`. It does not publish: the site changes when those files are committed and pushed. It needs macOS and `cwebp` (`brew install webp`), and is not part of the built site.

## Validate the project

The repository includes the checks used by the GitHub Pages build:

```bash
npm run build
```

The production build renders the page to HTML so the hero can paint before JavaScript loads. Preact then attaches the interactions to that markup. The GitHub Pages workflow publishes only `dist/client`. The build-time renderer stays in `dist/server`.

## Project structure

```text
src/
  App.jsx          Scroll story and page composition
  PhotoTable.jsx   The photo table section
  photo-layout.json  Which photographs are on the table and where; written by arrange mode
  photoPlacement.js  How far a print may hang off the table
  photoTableMotion.js  Falling, dragging, picking up, turning, and dropping prints
  photoPaper.js    How a stiff print tips up and pushes on the prints above it
  photoTableGL.js  Draws the bent prints with WebGL2
  styles.css       Typography, layout, responsive rules, and transitions
  main.jsx         Preact entry point
arrange/           Arrange mode, a local tool that is never published
public/images/     Optimized user-supplied photography and visual references
source-images/     Full-resolution originals; scripts/optimize-images.sh encodes them into public/images/
  gallery/         Originals for the photo table; arrange mode encodes these
.github/workflows/ GitHub Pages deployment workflow
```

## Image rights

The photographs in `public/images/` were supplied for this personal site by Edgar Agunias. Keep the image files with the project when moving or deploying the site.
