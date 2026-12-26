# Phaser 4 Facade Skill

Use this skill when building a small Phaser 4 game or tutorial that should use
the reusable `phaser4-facade` runtime.

## Contract

- The canonical API is namespaced under `GM.*`; GML-style globals are legacy
  compatibility aliases.
- Load Phaser before the global browser bundle.
- The module entrypoint installs the facade when imported by a Vite/npm app:

```js
import "phaser4-facade";
```

- The global browser bundle is available at `phaser4-facade/global.min.js`.
  This development example follows mutable `@main`; releases must use an exact
  qualified commit or the verified local bundle:

```html
<script src="https://cdn.jsdelivr.net/gh/phaserjs/phaser@v4.2.1/dist/phaser.min.js"></script>
<script src="https://cdn.jsdelivr.net/gh/Shoozes/phaser4-facade@main/dist/gm-phaser4.global.min.js"></script>
```

- Keep game-specific content in the consuming project. This package includes
  procedural drawing/UI examples only; do not move game image assets into it.
- Prefer `GM.app.start`, `GM.entity.spawn`, `GM.draw`, `GM.ui`, and
  `GM.runtime` before creating a second engine-facing abstraction.
- Register generated art through `GM.asset.addCanvas` / `addRgba` / `addAtlas`
  rather than constructing Phaser atlas JSON by hand.
- Use `GM.draw.textExt` / `GM.gui.textExt` for bounded per-call presentation
  changes, `textFit` for measured single-line fitting, and `spriteExt` object
  options when positional arguments become unclear.
- Use `phaser4-facade/grout13` only with an explicitly injected, reviewed
  `GROUT13` implementation. It is an optional bridge, not a core dependency.
- Use `GM.layer.define` for stable instance depths and `GM.entity.spawn`
  `vars` for pre-Create instance fields.
- Optional fixed step: `simulationHz` / `maxFrameDeltaMs` / `maxCatchUpSteps`.
- Optional seedable RNG: `randomSeed` or `GM.math.setSeed` (does not replace
  `Math.random`).
- For a canvas-only page, set `host: "fullscreen"`; the facade restores all
  inline styles it owns when the game is destroyed. Keep the shared
  `native-app-shell.css` for mixed DOM/canvas pages.
- Put once-per-render input polling in `input(gm)` and viewport-dependent
  positioning in `layout(gm, viewport, previousViewport)`. Do not put either
  responsibility in fixed-step callbacks.
- Use `GM.layer.compose()` for ordered, state-free plane dispatch and
  `GM.camera.createRoomView()` for bounded nested-room transforms. Keep game
  state, scene transitions, and gameplay rules in the consumer.
- For Grout13 delivery, prefer `addPayload()` and `addFontPayload()` with a
  decoder-only bridge. Treat compilation as an authoring capability and use
  the bridge's idempotent disposal/replacement contracts.

## Workflow

1. Read `README.md` and `docs/getting-started.md`.
2. Start from an example in `examples/` and keep the first proof procedural.
3. Add a facade API only when it belongs to reusable `GM.*` behavior and can be
   typed, documented, and tested.
4. Run `npm run pack:check` from this package before handing off a candidate.

## Verification

The package build is generated from `src/` and checked in two stages:

1. `scripts/test-runtime-package.mjs` — package shape, syntax, types, fixture presence
2. `scripts/test-runtime-behavior.mjs` — packed consumer install + browser matrix
   (module/global/minified × WebGL/Canvas × Phaser 4.2.1)
3. `scripts/test-runtime-reproducibility.mjs` — deterministic dist drift check

Generate intentionally with `npm run generate`; verification never silently repairs generated drift.
Run `npm run verify` from this package for all stages. For qualification, select
`SMOKE_BROWSER=chrome` and `SMOKE_BROWSER=edge` explicitly; use
`node scripts/qualify-local.mjs` for controlled input cadence. Browser fixtures live
under `tests/browser/`. The host template remains the integration consumer and
must continue to pass the repository verification gate.
