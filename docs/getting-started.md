# Getting started

`phaser4-facade` is a small Phaser 4 runtime facade for procedural 2D game
templates. It owns lifecycle, room sizing, input, entities, drawing, UI
toolkit helpers, transitions, and compatibility aliases. It does not own game
images or consumer-specific content.

## Lifecycle ownership

Use `create` for owned resources and entities, `input` for pressed/released
edges once per rendered frame, `step(gm, deltaSeconds)` for simulation, `draw`
for presentation, and `layout` for viewport-dependent positions. Fruit Shot's
three implementations demonstrate this separation. Never poll transient input
in a fixed-step callback: a rendered frame can have zero simulation steps.
Nested entity creation/destruction restores its caller's implicit instance;
passing an instance from a different runtime cannot mutate it through alarms
or destruction. Errors from entity step/alarm/draw retain the failing identity.

Dispose consumer listeners and resources on shutdown. Phaser game destruction
is asynchronous: wait for its destroy event before starting another game in
the same runtime; do not overwrite the active game handle during teardown.

## Vite or npm module

Install Phaser and the facade in the consuming app, then import the facade once
before using `GM.*`:

```js
import { GM, installGMRuntime } from "phaser4-facade";
// Side-effect form also works: import "phaser4-facade";

GM.app.start({
    width: 720,
    height: 1280,
    // Optional: simulationHz: 60, randomSeed: 42, type: "WEBGL"
    create() {
        GM.layer.define("actors", 200);
        GM.entity.spawn({
            create() {
                // options.vars and options.name are available here
                this.x = GM.runtime.roomWidth / 2;
                this.y = GM.runtime.roomHeight / 2;
            },
            draw() {
                GM.draw.setColor(GM.color.LIME);
                GM.draw.circle(this.x, this.y, 60, false);
            }
        }, {
            layer: "actors",
            name: "hero",
            vars: { health: 10 }
        });
    }
});
```

The namespaced API is the default contract and legacy globals are disabled by
default. If an older prototype needs GML-style globals, set `globals: true` and
import `phaser4-facade/legacy-globals` for the matching TypeScript declarations.

Generated textures and atlases should register through `GM.asset.addCanvas`,
`GM.asset.addRgba`, or `GM.asset.addAtlas` (null-prototype frame maps are safe).
See `docs/gm-compatibility-matrix.md` for angle units, fixed-step, and input ownership notes.

For per-call presentation, use `GM.draw.textExt` / `GM.gui.textExt`, bounded
`textFit`, and the object overload of `GM.draw.spriteExt`. See
`docs/text-and-sprite-options.md` for the option contract.

The optional `phaser4-facade/grout13` entrypoint accepts an injected Grout13
module and delegates decoded atlas registration to `GM.asset.addAtlas`; the
core facade does not import Grout13.

## Pixel-perfect presentation

`pixelArt: true`, disabled antialiasing, and `roundPixels: true` preserve
nearest-neighbor sampling, but they cannot make a fractional room transform
pixel-perfect. For fixed-pixel games, declare a `viewport` contract and keep
the logical room immutable. Presentation scale, alignment, and safe-area
policy stay outside simulation.

```js
GM.app.start({
    parent: "game",
    viewport: {
        mode: "fixed",
        width: 720,
        height: 720,
        fit: "contain",
        scaleStep: 0.25,
        fitArea: "viewport",
        safeArea: "vertical",
        align: {
            portrait: { x: "center", y: "top" },
            landscape: { x: "center", y: "center" }
        }
    },
    pixelArt: true,
    antialias: false,
    roundPixels: true,
    renderResolution: "auto",
    maxRenderResolution: 3
});
```

`responsive: false` still means `viewport.mode = "fixed"`. `integerScaleStep`
still means `viewport.scaleStep`. `0`, `false`, and `null` disable stepping.
Read `GM.viewport.logicalRect`, `visibleRoomRect`, and `screenToRoom()` instead
of reconstructing `layout.x` / `layout.y`. Put the canvas on
`gm-app-surface--full-bleed` and keep HUD/DOM chrome on `gm-app-overlay--safe`.

For an all-canvas page, use the reversible host contract instead of authored
page CSS:

```js
GM.app.start({
    parent: "game",
    host: "fullscreen",
    input(gm) {
        // Poll screen-space controls once per rendered frame.
    },
    layout(gm, viewport, previousViewport) {
        // Reposition camera/controls after the initial or changed snapshot.
    }
});
```

The host restores document, body, parent, and canvas inline styles on destroy.
Use `GM.layer.compose()` for ordered plane dispatch and
`GM.camera.createRoomView()` for bounded room/world transforms. For compact
Grout13 delivery, register generated `addPayload()` and `addFontPayload()` data;
the compiler is optional and belongs to source-authoring workflows.

## Browser global

For development, load Phaser first, then the global artifact. This `@main`
example is mutable. For a release, replace it with the exact qualified commit
or serve the verified bundle included with your package:

```html
<script src="https://cdn.jsdelivr.net/gh/phaserjs/phaser@v4.2.1/dist/phaser.min.js"></script>
<script src="https://cdn.jsdelivr.net/gh/Shoozes/phaser4-facade@main/dist/gm-phaser4.global.min.js"></script>
```

The global entrypoint validates `window.Phaser` and installs `window.GM`.
The CDN prototype also rejects untrusted `?runtime=` script overrides; use the
versioned npm/jsDelivr path or a same-origin runtime bundle.

## Next steps

- Use `docs/how-to-procedural-ui.md` for panels, buttons, text, and hit regions.
- Use `examples/` for runnable module/global proofs.
- Keep images, audio, and game-specific data in the consuming template.
