# Facade examples

These examples are procedural and runnable. They demonstrate the global and
module entrypoints without moving game-specific image files into the facade.

## Host choices

The canonical all-canvas examples set `host: "fullscreen"` in `GM.app.start`.
The facade owns only the required document, body, parent, and canvas inline
styles, snapshots their previous values, and restores them on destroy. They
use the canonical mobile head and have no visible DOM UI outside the canvas.

`native-app-shell.css` remains the shared choice for mixed DOM/canvas pages
that need safe-area overlays or deliberate DOM scroll regions. It owns only
the page shell; Phaser remains responsible for its backing-buffer resolution.

Use the local stylesheet in a downloaded package:

```html
<link rel="stylesheet" href="./native-app-shell.css">
<body data-gm-app-shell="locked">
    <div class="gm-app-shell">
        <div id="game" class="gm-app-surface gm-app-surface--full-bleed gm-app-surface--pixel-art gm-app-surface--integer-pixel-art"></div>
        <div class="gm-app-overlay gm-app-overlay--safe"></div>
    </div>
</body>
```

For a mixed DOM/canvas page, use the local stylesheet in a downloaded package:

```html
<link rel="stylesheet" href="./native-app-shell.css">
```

Use `gm-app-scroll-region` only around deliberate DOM content such as a
credits or settings panel. It restores vertical scrolling without unlocking
the game canvas page.

## Fruit Shot architecture matrix

- `fruit-shot-grout13.html`: preferred HTTP-served quick demo. A complete
  playable merge shooter in one import-map HTML file. It loads Phaser 4.2.1,
  the facade, Grout13, the bridge, and generated payloads from GitHub-backed
  paths. It intentionally requires HTTP because browser module imports are not
  file-origin safe.
- `fruit-shot.html`: complete playable core-facade version without Grout13.
  It is one plain HTML file and directly file-safe.
- `fruit-shot-modular.html`, `fruit-shot-modular.js`, and
  `fruit-shot-gameplay.js`: the same gameplay split into HTML import mapping,
  a small dependency launcher, and an owned gameplay module. Serve this form
  over HTTP; a direct file open shows a clear server instruction instead of
  attempting an unsafe module load.

All three implementations consume fire and restart edges in `input()`, once per
rendered frame. Their fixed `step()` callbacks own movement, spawning,
collisions and timers. A zero-step frame still consumes input; catch-up steps
cannot multiply an edge. Pointer cancellation abandons an aimed shot. Run
`node scripts/qualify-local.mjs` to exercise natural, zero-step and catch-up
cadence in explicitly selected Chrome and Edge lanes.

The modular source tree includes `fruit-shot/art.js`; copy it with the HTML,
launcher and gameplay module. `prototype-module.html` supplies a Phaser import
map for HTTP use; installed Vite consumers resolve the same peer through npm.

All Fruit Shot variants use 4x authored pixel source cells for glyphs and
fruit frames, native frame dimensions, nearest-neighbor rendering, source-pixel
coordinate snapping, and no arbitrary sprite rotation. The preferred Grout13
showcase is a fixed 720x720 playfield with `integerScaleStep: 0.25` and a
shared `GAME` spec from `fruit-shot/config.js` (`hud < danger < floor < cue`).
The core and modular pages remain the taller 720x1280 room with
`integerScaleStep: 0.5`. `renderResolution: "auto"` keeps both results sharp
on common high-DPI displays. Extremely compact viewports below the first
presentation step safely use the documented fit fallback rather than crop
content. Direct-pixel glyph assets avoid Grout13's optional bundled
`bitmap_text` row-order issue, so no `flipY` workaround is applied.

`prototype-module.html` remains the smallest local package module proof.
`prototype-cdn.html` remains the smallest plain-script global proof. Both use
Phaser 4.2.1 and GitHub-backed jsDelivr URLs for public browser loading.

## Full-canvas stack

`phaser4-facade-grout13-canvas-stack-clipped.html` is a module-based Grout13
proof for a single adaptive canvas with persistent underlay, world, frame, and
overlay planes. It consumes generated payloads, uses `GM.layer.compose()` and
`GM.camera.createRoomView()`, and uses a portable frame-cover fallback rather
than claiming renderer clipping. The `__canvasStackProof` object exposes the
asset, layer, camera, and input contract for browser checks.

The composer routes input once per rendered frame from the top plane downward,
then runs fixed simulation and drawing from the bottom plane upward. The room
view keeps world and scene coordinates explicit, so layout callbacks can
consume `GM.viewport.logicalRect` without rebuilding screen rectangles.

`grout-vault-all-in-one.html` is the maintained HAIOS successor for the original
Grout Vault experiment. It embeds the generated atlas and pixel-font payloads,
keeps the room/camera and plane-composition contracts, and includes visible
drone collection, pulse feedback, health, pause, loss/win, and restart paths.
The file is generated by `scripts/generate-grout-vault.mjs` from the canvas-stack
source example so the modular and all-in-one proofs cannot silently diverge.
Run `node scripts/test-grout-vault-example.mjs` for its source contract and
`node scripts/test-grout-vault-browser.mjs` for the playable browser sequence.

For a reproducible external preview, replace `@main` with a reviewed commit
SHA. Raw GitHub and Gist file URLs are source artifacts, not executable CDN
assets.

## Virtual joystick lab

`virtual-joystick.html` is the canonical all-canvas control proof. It uses the
facade pointer substrate for fixed and dynamic movement sticks, keeps a second
pointer available for an action button, places controls from the viewport safe
rectangle, and draws the joystick procedurally on the `controls` GUI plane.
The page also includes keyboard/WASD fallback, a modal cancellation path, a
debug activation zone, and responsive portrait/landscape layout behavior. It
contains no DOM control elements.

Open it through a local static server so the packaged Phaser/facade paths and
the CDN fallback can be resolved:

```powershell
python -m http.server 4000 --directory source/runtime/gm-phaser4
```

Then visit `http://localhost:4000/examples/virtual-joystick.html`.

Run the focused checks from this package:

```powershell
node scripts/test-fruit-shot-example.mjs
node scripts/test-fruit-shot-browser.mjs
node scripts/test-fruit-shot-file-origin.mjs
```
