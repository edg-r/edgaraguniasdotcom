# Edgar Agunias

A personal portfolio site built around film photography, quiet typography, and scroll-led transitions.

The opening experience is intentionally minimal: a full-bleed photograph, a small set of destinations, and one carefully paced transition into the About Me section. The visual language takes cues from the spacious typography and image-led compositions of mid-century corporate annual reports.

## Current experience

- Full-bleed film photograph of globes as the landing view.
- Large white Helvetica-style type for `Edgar Agunias`.
- Right-justified navigation for `About Me`, `Career`, and `Photography`.
- Scroll-linked vertical push into the About Me view: the globe photograph exits upward while the graduation photograph enters from below.
- The existing `About Me` navigation link stays solid while sliding beside the clickable `Edgar Agunias` in the upper-right black space; it grows to the same size and its comma fades in, while the other navigation items fade away.
- Responsive layout with reduced-motion support and keyboard-visible focus states.

The Career section shows the resume as a pointer-responsive card that opens the PDF, with a download link and a link to LinkedIn. The Photography section is a tabletop where film prints flutter down from above the screen: drag them around, pull one out from under the others and watch them bend, click one to pick it up and turn it in the hand, then put it down somewhere else.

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
  PhotoTable.jsx   Photographs and where they lie on the table
  photoTableMotion.js  Falling, dragging, picking up, turning, and dropping prints
  photoPaper.js    How a sheet of paper bends and pushes on the sheets above it
  photoTableGL.js  Draws the bent prints with WebGL2
  styles.css       Typography, layout, responsive rules, and transitions
  main.jsx         Preact entry point
public/images/     Optimized user-supplied photography and visual references
source-images/     Full-resolution originals; scripts/optimize-images.sh encodes them into public/images/
.github/workflows/ GitHub Pages deployment workflow
```

## Image rights

The photographs in `public/images/` were supplied for this personal site by Edgar Agunias. Keep the image files with the project when moving or deploying the site.
