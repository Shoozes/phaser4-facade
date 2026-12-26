import assert from "node:assert/strict";
import fs from "node:fs";
import path from "node:path";
import { createRequire } from "node:module";
import { fileURLToPath } from "node:url";
import { launchBrowser, readUiControlStates, startStaticServer } from "./smoke/smoke-server.mjs";

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "..");
const dependencyRoot = fs.existsSync(path.join(ROOT, "node_modules/phaser")) ? ROOT : path.join(ROOT, "source/templates/phaser4-mobile2d/frontend");
const require = createRequire(path.join(dependencyRoot, "package.json"));
const { chromium } = require("playwright-core");
const server = await startStaticServer(dependencyRoot, 0, { fallbackPath: "package.json" });
let browser;
try {
    ({ browser } = await launchBrowser(chromium));
    for (const dpr of [1, 2, 3]) {
        const page = await browser.newPage({ viewport: { width: 640, height: 480 }, deviceScaleFactor: dpr });
        await page.route("**/geometry.html", route => route.fulfill({ contentType: "text/html", body: `<!doctype html>
<style>body{margin:0}#game{position:absolute;left:32px;top:24px;width:320px;height:240px;overflow:hidden}</style><div id="game"></div>
<script src="/node_modules/phaser/dist/phaser.min.js"></script><script>
window.hits=0;
new Phaser.Game({type:Phaser.CANVAS,parent:'game',width:320*${dpr},height:240*${dpr},scene:{create(){
 const outer=this.add.container(0,0).setScale(${dpr}*.5);
 const button=this.add.container(100,100).setSize(48,48);
 const zone=this.add.zone(0,0,48,48).setInteractive();
 button.add(zone); outer.add(button);button.hitZone=zone;button.label={text:'Test'};
 zone.on('pointerup',()=>window.hits++);
 window.outer=outer;window.button=button;
 window.GM={runtime:{scene:this,roomWidth:320,roomHeight:240,state:{uiButtons:new Map([['test',button]])}}};
 this.game.canvas.style.width='320px';this.game.canvas.style.height='240px';this.scale.refresh();
}}});</script>` }));
        await page.goto(`http://127.0.0.1:${server.port}/geometry.html`);
        await page.waitForFunction(() => window.GM?.runtime.scene.cameras.main.width > 0);
        const measure = async () => (await readUiControlStates(page, ["test"], { minWidth: 44, minHeight: 44 }))[0];
        let result = await measure();
        assert.equal(result.logicalWidth, 48);
        assert.equal(result.width, 24, `DPR ${dpr} measures CSS size`);
        assert.equal(result.isStable, false, "24 CSS pixels must never qualify as 44");
        assert.equal(result.clickX, 82, "Canvas offset is included once");
        await page.evaluate(dpr => window.outer.setScale(dpr), dpr);
        result = await measure();
        assert.equal(result.width, 48);
        assert.equal(result.isStable, true);
        // setInteractive queues the zone until pre-update, even when its bounds are already stable.
        await page.mouse.move(result.clickX, result.clickY);
        await page.waitForFunction(() => {
            const input = window.GM.runtime.scene.input;
            return input.hitTestPointer(input.activePointer).includes(window.button.hitZone);
        }, null, { timeout: 5000 });
        await page.mouse.click(result.clickX, result.clickY);
        assert.equal(await page.evaluate(() => window.hits), 1, "Measured center hits actual Phaser zone");
        await page.evaluate(() => {
            // The facade separates CSS gameSize from its DPR-scaled baseSize.
            window.GM.runtime.scene.scale.gameSize.setSize(320, 240);
        });
        result = await measure();
        assert.equal(result.width, 48, "CSS gameSize must not apply DPR a second time");
        assert.equal(result.clickX, 132);
        assert.equal(result.isStable, true);
        await page.mouse.click(result.clickX, result.clickY);
        assert.equal(await page.evaluate(() => window.hits), 2, "DPR-separated geometry still matches actual hit testing");
        await page.evaluate(() => {
            const scene=window.GM.runtime.scene;
            const nested=scene.add.container(12,8).setScale(.5);
            window.outer.add(nested);nested.add(window.button);
        });
        result = await measure();
        assert.equal(result.width, 24, "Nested transform is measured");
        assert.equal(result.isStable, false);
        await page.evaluate(() => window.button.parentContainer.setScale(1));
        await page.evaluate(() => { document.querySelector('#game').style.width='125px'; });
        result = await measure();
        assert.equal(result.contained, false, "Ancestor clipping is visible to qualification");
        assert.equal(result.isStable, false);
        await page.evaluate(() => {
            document.querySelector('#game').style.width='320px';
            window.GM.runtime.scene.cameras.main.setViewport(0,0,115*window.devicePixelRatio,240*window.devicePixelRatio);
        });
        result = await measure();
        assert.equal(result.contained, false, "Camera clipping is measured");
        await page.close();
    }
    console.log("[ok] Actual Phaser hit geometry: CSS downscale, DPR 1–3, canvas offsets, nested transforms, clipping and pointer activation.");
} finally { await browser?.close(); await server.close(); }
