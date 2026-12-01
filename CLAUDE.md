# CLAUDE.md

This file provides guidance to Claude Code (claude.ai/code) when working with code in this repository.

- Don't add new comments when editing code.

## Commands

```bash
npm run dev      # Dev server at localhost:5173
npm run build    # Production build (outputs to dist/)
npm run lint     # ESLint
npm run preview  # Preview production build locally
npm run build:cpanel  # Build client (dist/) + bundle server (server-build/) for cPanel
npm start        # Run the production server (app.cjs)
```

No test suite exists in this project.

## Architecture

**Stack**: React 18 + Vite 6 + Tailwind CSS v3 + React Router DOM 7 + Radix UI (shadcn-style components)

**Path alias**: `@/` maps to `src/`

**Deployment**: cPanel "Setup Node.js App" at https://readdown.robertjamesdriscoll.com (Node 22, production mode, application root `readdown-app`, startup file `app.cjs`). One Express server (`server/`) serves both `/api/*` and the built client from `dist/`. DNS is managed in Namecheap PremiumDNS (A record `readdown`), not cPanel's Zone Editor. Deploys are manual: run `npm run build:cpanel`, upload `dist/`, `server-build/`, `app.cjs`, `package.json`, `package-lock.json` via FTP into `readdown-app/`, run NPM Install if dependencies changed, then Restart the app in cPanel. Secrets (`FIREFLY_API_KEY`, AWS keys) are set as cPanel app environment variables, and locally in `.env`.

The app is served from the root (`base: '/'` in `vite.config.js`, no router `basename`). Locally, `npm run dev` runs the Express server on port 3001 and Vite proxies `/api` to it. In production the server listens on cPanel's `PORT` and only serves `dist/` when `NODE_ENV=production`. Default images/assets reference `./images/` which resolves relative to the base.

### Design tokens

CSS custom properties (Radix UI / shadcn convention) are defined inline in `src/pages/Layout.jsx` — not in a separate CSS file. Both light and dark mode tokens live there.

### Data flow

All state lives in a single `useReducer` in `src/hooks/usePatternState.js`, backed by `src/state/patternReducer.js`. The reducer module also exports `createActions` (action creator factory) and `createSelectors` (computed value selectors). The main orchestrator is `src/pages/PatternGenerator.jsx`, which owns rendering logic and passes state + actions down to `Sidebar` and `PatternPreview`.

### Pattern generation (canvas-based, two-step)

The active path in `PatternGenerator.jsx` uses two exports from `src/components/pattern/patternGenerator.jsx`:

1. **`generateBackgroundPattern()`** — Draws tiled/scattered image objects onto a 2400×2400 master canvas with seeded randomness, then crops to the target size. Returns a data URL stored in `state.backgroundCache`.
2. **`compositeOverlayOnBackground()`** — Takes a cached background data URL and layers overlays (transparent, solid color, book covers, text) on top. Returns a composited data URL stored in `state.compositedPatterns`.

A third export, `generatePatternFromSettings()`, combines both steps in one pass and is still present but not used by the main rendering path.

Pattern keys in both caches are `"WIDTHxHEIGHT"` strings (e.g. `"1200x628"`). The `emailVariant: 'both'` case for 1080×1080 generates two keys: `"1080x1080-text"` and `"1080x1080-books"`.

Canvas utilities (image loading, tinting, seeded random, text wrapping) live in `src/utils/patternUtils.js`. These utilities are dual-context: they use `OffscreenCanvas`/`createImageBitmap` in a worker environment and fall back to `HTMLCanvasElement`/`HTMLImageElement` on the main thread.

A web worker (`src/workers/patternWorker.js`) exists but is currently disabled — `forceMainThread = true` in `PatternGenerator.jsx` routes all work to the main thread.

### Keyboard shortcuts

Handled by `src/hooks/useKeyboardShortcuts.js`: `Ctrl/Cmd+Enter` (render), `Ctrl/Cmd+S` (download), `Ctrl/Cmd+Z` / `Ctrl/Cmd+Shift+Z` (undo/redo). Shortcuts are suppressed when focus is inside an `<input>` or `<textarea>`.

### Component structure

- `src/components/pattern/` — feature components: `Sidebar` (flat white section cards, Winter 2027 genre list, read-only current colors), `PatternPreview` (assets stacked in channel sections, slide-up spec sheet drawer, full-screen lightbox with Fit/100%, per-asset download), `SizeSelector`, `ImageUploader`, `BookUploader`
- `src/components/ui/` — generic Radix UI wrapper components (button, dialog, select, toast, etc.)

### Sizes & collections

Defined as constants at the top of `PatternGenerator.jsx`. A "size" is a `{width, height, name}` object; a "collection" groups multiple sizes. The `selectedSizeKey` can be either a single size key (`"1200x628"`) or a collection key (`"all-sizes"`). Email (1080×1080) renders text or a book-cover grid, with `-text`/`-books` keys in `'both'` mode. Instagram Post (1080×1350) and Story (1080×1920) render one combined layout via `drawSocialTextAndBooks()` in `patternGenerator.jsx`: overlay text above a single row of book covers (width-fit, capped at 380px tall), vertically centered as a group, modeled on a 1080×1080 reference layout. Post content stays inside the centered 1080×1080 safe area inset 104px. Story (from a 2:3 reference) uses a narrower 728px column so text wraps tighter, and lays covers in up to 2 rows (a 2×2 grid for 4 books, capped at 400px tall). Per-size values live in `getSocialLayout()`. The overlay style is fixed at `'transparent'`; the sidebar no longer offers None/Solid. When any collection is selected, `PatternGenerator.jsx` forces the email variant to `'both'` (`effectiveEmailVariant`) and the sidebar hides the Email Variant radio. Changing the size selection does not re-render; `PatternPreview` falls back to whichever email keys exist in the cache.

### Genre color palettes

Defined in `src/data/2027-winter-palette-by-genre.json` and imported into `PatternGenerator.jsx` as `GENRE_COLORS_OBJ`. Each of the 13 genres maps to a `[dark, light]` pair from PRH's "Coming Soon — Winter 2027" palette. Selecting a genre replaces `colors` with its pair; there is no custom color editing. Colors extracted from uploaded book covers can still replace or be added to the current colors.

### Asset preview

`PatternPreview.jsx` groups rendered assets into vertically stacked sections by channel (Web, Email, Social, from `CHANNEL_BY_SIZE_KEY`). Each section is one row whose height makes its assets fill the measured viewport width (via `ResizeObserver`), capped at 60% of the viewport height; within a section assets go narrowest to widest. The "Specs" button opens a drawer with a spec table (pixels, ratio, channel from `CHANNEL_BY_SIZE_KEY`, and file type/size read from each image's blob). Clicking any asset opens the lightbox.
