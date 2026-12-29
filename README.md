# Plotline

Turn images into plotter-style single line drawings. Everything runs in the browser, so your images never leave your device.

Plotline is a remake of [pintr](https://javier.xyz/pintr) with a different interface and a few additions. It uses the same line search and the same frame pacing, so a drawing comes out the same way and at the same speed.

![Plotline](docs/screenshot.png)

## Features

- **Workspace layout.** The drawing stays in view while you adjust controls. On phones the stage stays pinned at the top.
- **Compare.** Split view with a draggable divider, or hold Compare (or Space) to flash the source.
- **Zoom and pan.** Wheel, pinch or the zoom buttons. The drawing is re-rendered crisply at any zoom.
- **Live preview.** Controls update the drawing while you drag. Long drawings are capped at 900 lines until you let go, then they finish.
- **Reproducible.** The same image and settings always give the same drawing. Press R for a new one.
- **Presets, undo and redo.** Five starting points, Ctrl/Cmd+Z, and a reset button on every control.
- **Exports.** PNG at 1×, 2× or 4×, SVG, plain x,y coordinates, and G-code for plotters.
- **Light and dark themes.** Paper by day, blueprint by night.
- **Private.** No uploads, no accounts, no analytics.

## Using it

1. Drop an image on the page, paste one from the clipboard, or use **Open image**. Faces, light backgrounds and strong contrast work best.
2. Adjust the controls.
   - **Lines**: how much of the drawing is shown. Lowering it only hides the tail; raising it continues the same drawing.
   - **Contrast**: how strongly drawn areas are lightened, which pushes ink into areas that still need it.
   - **Definition**: how many candidate lines are tried for each new line. Higher is more precise and slower per line.
   - **Single line**: one continuous path, or separate strokes.
   - **Stroke width**: thickness in pixels. It also changes which lines are picked, because thicker lines cover more of the image.
   - **Canvas**: aspect ratio, padding, image extension and vignette.
3. Export.

### Export formats

| Format | What you get |
| --- | --- |
| PNG | Raster at 1×, 2× or 4× with a transparent, white or paper background. |
| SVG | One `<path>` in drawing pixels with round joins. |
| TXT | `x,y` per row, a blank line between paths, origin top left. Same layout as pintr. |
| G-code | Millimetres, fitted to A4, A3 or Letter with a 10 mm margin, origin bottom left, Z5 pen up and Z0 pen down. |

### Keyboard shortcuts

| Key | Action |
| --- | --- |
| O | Open an image |
| Ctrl/Cmd + V | Paste an image |
| V | Cycle drawing, split and source view |
| Space (hold) | Compare with the source |
| + / − / 0 | Zoom in, zoom out, fit |
| R | Redraw with a new seed |
| Ctrl/Cmd + Z, Ctrl/Cmd + Shift + Z | Undo, redo |
| T | Toggle the theme |
| ? | Show the shortcuts |

## How it works

1. The image is decoded at 1080 px on the longest side, converted to grayscale and normalised so the darkest tone is black and the lightest is white.
2. Starting at the centre, each new line is chosen by trying a number of random destinations, scoring every candidate by the average darkness along it and keeping the darkest. In single line mode the next line starts where the last one ended.
3. Every so often the strokes already drawn are lightened in a working copy, so the search moves on to areas that still need ink.
4. Lines are generated in batches under a 15 ms budget per animation frame and stroked onto the canvas as they are produced.

## Performance

Plotline uses pintr's line search and its frame pacing.

- **Same algorithm.** Given the same image, settings and seed, both produce the same lines. This was checked for the first 400 lines in single line and separate stroke modes.
- **Same pacing.** Lines are generated for 15 ms per animation frame and stroked as they come, so the main thread is busy to the same degree.

Measured in headless Chromium with software rendering on a 2-core sandbox, using pintr's test image, the same settings and a 1080 × 1080 canvas on both sides:

| Case | pintr | Plotline |
| --- | --- | --- |
| Definition 80, 1,766 lines (6 runs each) | 8.32 s | 7.44 s |
| Definition 55, 1,766 lines (3 runs each) | 5.11 s | 4.96 s |
| Definition 55, 1,766 to 10,000 lines (2 runs each) | 32.0 s, 32.4 s | 27.6 s, 28.5 s |
| Lines per 15 ms frame, definition 80 | 22 | 24.5 |
| Lines per 15 ms frame, definition 55 | 41 | 41 |

Plotline was not slower in any case. The line search on its own (Node, 20,000 lines per case) runs 9–13% faster than pintr's, which is why the long drawing finishes sooner. In this software-rendered setup the frame time is dominated by painting the page and is 3–7% longer than pintr's; with a GPU the frame time is the display's refresh interval for both. The first line is drawn 0.8–1.0 s after navigation, against 1.2–1.6 s for pintr.

The frame budget is the `BUDGET_MS` constant in `src/render/plotter.ts`.

## Development

Requires Node 22.12 or newer.

```
npm install
npm run dev      # development server
npm run build    # type check and production build in dist/
npm test         # unit tests
npm run bench    # line search throughput on this machine
```

The production build is a static site with relative asset paths, so `dist/` can be hosted from any folder or sub-path.

### Layout

| Path | Contents |
| --- | --- |
| `src/engine` | Line search: random numbers, candidate scoring, stroke feedback |
| `src/pipeline` | Image decoding, grayscale, framing, extension, vignette |
| `src/render` | Canvas scheduler that paces the line search per frame |
| `src/export` | PNG, SVG, TXT and G-code writers |
| `src/state` | Settings, presets and the controller that ties everything together |
| `src/components` | Interface |
| `tests` | Unit tests for the engine, pipeline, exporters and settings |
| `scripts` | Line search benchmark |

## Credits

- The line search and image preparation follow [pintr](https://github.com/javierbyte/pintr) by Javier Bórquez (BSD 3-Clause). See `THIRD_PARTY_NOTICES.md`.
- Sample photographs are CC0 images from The Cleveland Museum of Art Open Access programme.
- Fonts: Space Grotesk and IBM Plex Mono (SIL Open Font License 1.1).

## Licence

MIT
