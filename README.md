# Phaser 4 Facade

`phaser4-facade` is a reusable GM-compatible Phaser 4 mobile 2D runtime
facade for procedural game templates. It owns lifecycle, room sizing, input,
entities, drawing, UI helpers, transitions, and compatibility aliases. It does
not own game images, audio, story data, or consumer-specific content.

## Source and build contract

- Runtime source: `src/gm-phaser4.js` and `src/core/`
- Module entrypoint: `src/index.module.js`
- Global entrypoint: `src/index.global.js`
- Declarations: `types/gm-phaser4.d.ts`
- Optional bridge declarations: `types/grout13.d.ts`
- Consumer guides: `docs/`
- Procedural proofs: `examples/`
- Checked-in build artifacts: `dist/`

The module entry uses `import * as Phaser from "phaser"` and exports
`{ installGMRuntime, GM }`. The global entry requires a usable global Phaser
before installing `GM`.

For tests, SSR-like setup, or multiple Phaser roots, use the pure installer
entrypoint instead of the compatibility module entrypoint:

```js
import * as Phaser from "phaser";
import { createGMRuntime } from "phaser4-facade/install";

const GM = createGMRuntime(globalThis, Phaser);
```

`phaser4-facade/install` does not install onto `globalThis` during import. The
default `phaser4-facade` entry remains the backwards-compatible browser entry
and installs its shared runtime as before.

## Durable runtime behavior

- Namespaced `GM.*` APIs are primary; legacy GML-style globals are opt-in.
- Numeric colors use GameMaker BGR ordering at render boundaries.
- Rotation uses GameMaker degrees.
- Fixed simulation is opt-in through `simulationHz`, `maxFrameDeltaMs`, and
  `maxCatchUpSteps`.
- Seeded randomness is opt-in through `randomSeed` or `GM.math.setSeed`; it does
  not replace `Math.random`.
- Generated textures and atlases use `GM.asset.addCanvas`, `addRgba`, and
  `addAtlas`. `addAtlas` also accepts a `{ width, height, rgba }` source.
  Null-prototype maps, `Map` instances, tuples, and ordinary frame objects are
  normalized.
- Pointer ownership is explicit through `GM.input` helpers; a joystick does
  not globally block unrelated pointers.

## Presentation helpers

`GM.draw.textExt` and `GM.gui.textExt` accept per-call font, size, color,
alignment, degree rotation, scale, and origin options without changing
persistent draw state. `textFit` variants measure Phaser text bounds within a
required `maxWidth` and optional `maxHeight`, searching down to `minSize` with
a bounded loop. They do not enable wrapping or rich text.

`GM.draw.spriteExt` preserves its positional overload and also accepts an
options object for scale, rotation, tint, alpha, origin, flips, and display
`width`/`height`. A single display dimension preserves aspect ratio; display
sizing cannot be combined with scale options, and trimmed-frame source-size
metadata is preferred. Primitive draw calls also accept stateless presentation
options, and `GM.draw.polyline` validates object or flat points.

See [`docs/text-and-sprite-options.md`](docs/text-and-sprite-options.md) and
[`docs/migrations/0.2.0.md`](docs/migrations/0.2.0.md).

For fixed-pixel games, declare `viewport.mode: "fixed"` so the logical room
never changes with the device. `viewport.scaleStep` (or the older
`integerScaleStep`) quantizes presentation scale; `0`, `false`, and `null`
mean continuous scaling. Read `GM.viewport` for room/screen rectangles and
transforms instead of mutating `runtime.state.layout`.

All-canvas consumers can set `host: "fullscreen"` to let the facade own the
document, body, parent, and canvas sizing contract. The host snapshots every
inline style it changes and restores those values on destroy; consumers that
omit the option retain their existing DOM behavior. `input(gm)` runs once per
rendered frame after control polling, before fixed simulation catch-up. An
optional `layout(gm, viewport, previousViewport)` callback runs after the
initial layout and only when the public viewport snapshot changes.

`GM.layer.compose(definitions)` provides a small pure plane scheduler: input
routes from the highest order down until consumed, while layout, step, and draw
run from the lowest order up. `GM.camera.createRoomView(options)` provides a
pure nested room view with bounded aspect, follow/clamp, and explicit
`worldToScene` / `sceneToWorld` conversions.

## Optional Grout13 bridge

The optional `phaser4-facade/grout13` entrypoint accepts an injected object
with required `decodeGrout13Atlas()` and optional `compileGrout13Atlas()`
functions plus the `GM.asset.frameExists` contract. Payload-first consumers
use `addPayload()` and `addFontPayload()` without a browser compiler; compiler
methods remain available when authoring source assets. The bridge exposes
frozen capability flags, transactional replacement, idempotent disposal, and
`listFonts()` / `removeFont()`. The core facade never imports Grout13, executes
generated scripts, fetches data, or adds a model/network boundary.

```js
import { GM } from "phaser4-facade";
import { installGrout13Bridge } from "phaser4-facade/grout13";
import * as GROUT13 from "grout13";

installGrout13Bridge(GM, GROUT13);
GM.grout13.addAtlas("fruit-atlas", assets, {
    preset: "pixel"
});

GM.grout13.addFontPayload("pixel-3x5", FONT_PAYLOAD, GLYPHS, METRICS);
```

Bridge artifacts are separate from the core files:

- `dist/gm-phaser4-grout13.module.js`
- `dist/gm-phaser4-grout13.global.js`
- `dist/gm-phaser4-grout13.global.min.js`
- `dist/grout13.d.ts`

## Verification

Run from the complete canonical maintainer checkout:

```powershell
npm ci
npm run verify
npm run pack:check
```

`verify` checks the existing core and bridge artifacts without rewriting them,
checks package exports, syntax and deterministic dist reproducibility, runs text/sprite and bridge
contract tests including primitive/display-size coverage, compiles TypeScript
consumers, runs the packed browser matrix, and runs the deterministic soak.
The repository is locally qualified; npm publication, tags, and hosted CI are
separate release decisions.

After an intentional source change, run `npm run generate` before verification.
The flattened buyer runtime does not include these maintainer commands.

## Examples

- `examples/prototype-module.html`: module boot proof.
- `examples/prototype-cdn.html`: plain-script/global boot proof.
- `examples/fruit-shot-grout13.html`: recommended HTTP-served import-map
  playable merge shooter with payload-backed Grout13.
- `examples/fruit-shot.html`: directly-openable all-in-one core-facade
  playable merge shooter without Grout13.
- `examples/phaser4-facade-grout13-canvas-stack-clipped.html`: module-based
  full-canvas stack proof with payload-backed Grout13 assets, a room-view
  frame-cover fallback, and persistent underlay/world/frame/overlay planes.
- `examples/fruit-shot-modular.html`: HTTP-served import-map architecture
  split between a dependency launcher and `examples/fruit-shot-gameplay.js`.

`examples/native-app-shell.css` remains available for mixed DOM/canvas consumers
that need safe-area overlays or deliberate scroll regions. The canonical
all-canvas examples use `host: "fullscreen"` and contain no linked stylesheet
or visible DOM UI outside the Phaser canvas.

## Local verification lanes

From this canonical checkout run `npm ci` (Node 22.12 or newer), and install
Google Chrome and Microsoft Edge for the two branded Playwright lanes. Browser
binaries are separate from `playwright-core`; `npx playwright-core install chrome
msedge` can install them when authorized. An unavailable requested lane fails.

- `npm run generate`: intentionally rebuild runtime artifacts and generated examples.
- `npm run verify:fast`: local structural, unit, type, and loopback-server checks;
  no browser launch or dependency installation.
- `npm run verify:generated`: compare a disposable build and generated examples
  without rewriting accepted files (text line endings are normalized).
- `$env:SMOKE_BROWSER='chrome'; npm run verify:browser`: installed consumer and
  browser checks; repeat with `edge`. Browser logs name the requested lane,
  actual executable, channel and version. Unset selection allows convenience
  fallback only; it does not qualify both browsers.
- `node scripts/qualify-local.mjs`: source-hashed Chrome/Edge Fruit Shot natural,
  zero-step and catch-up input checks plus CSS hit geometry at DPR 1-3.
- `npm run pack:check`: one aggregate verification followed by npm package dry-run.

Browser consumer installation may access npm. Run dependency setup before an
offline check; retain exact versions from package-lock.json. Qualification
receipts under runtime-data/qualification bind commands, exits, dependency
versions and source hashes; a dirty checkout receipt is candidate evidence,
not a published revision. Preserve failures until resolved. Private-template
integration and extracted buyer ZIP checks are additional consumer gates.

Development CDN URLs using `@main` are mutable examples, not release pins.
Release dependencies must identify the qualified revision or ship the tested
implementation locally. Keep Grout13 optional and separately identified.
