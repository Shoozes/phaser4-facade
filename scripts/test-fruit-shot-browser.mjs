#!/usr/bin/env node
import assert from "node:assert/strict";
import fs from "node:fs";
import path from "node:path";
import { createRequire } from "node:module";
import { fileURLToPath } from "node:url";
import { resolveGrout13Fixture } from "./grout13-fixture.mjs";
import { assertLocalArtifactHashes, readArtifactQualification } from "./facade-artifact-qualification.mjs";
import { ensureFrontendDeps, launchBrowser, startStaticServer, stopServer } from "./smoke/smoke-server.mjs";

import { installCadence, assertCadence } from "./fruit-shot-cadence.mjs";

const CADENCE = process.env.FRUIT_SHOT_CADENCE || "natural";
const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "..");
const REPORT_ROOT = path.join(ROOT, "runtime-data", "screenshots", "facade-fruit-shot", `${process.env.SMOKE_BROWSER || "auto"}-${CADENCE}`);
const PORT = 4520;
const PHASER_GLOBAL_CDN = "https://cdn.jsdelivr.net/gh/phaserjs/phaser@v4.2.1/dist/phaser.min.js";
const PHASER_MODULE_CDN = "https://cdn.jsdelivr.net/gh/phaserjs/phaser@v4.2.1/dist/phaser.esm.js";
const FACADE_MAIN = "https://cdn.jsdelivr.net/gh/Shoozes/phaser4-facade@main/dist/";
const ARTIFACT_MANIFEST = readArtifactQualification(ROOT);
const FACADE_COMMIT = ARTIFACT_MANIFEST.publicCommit;
const FACADE_REVISIONS = new Set([FACADE_COMMIT, ...(ARTIFACT_MANIFEST.acceptedPins || [])]);
const FACADE_PIN = `https://cdn.jsdelivr.net/gh/Shoozes/phaser4-facade@${FACADE_COMMIT}/dist/`;
const GROUT_MAIN = "https://cdn.jsdelivr.net/gh/Shoozes/grout13@main/dist/";
const GROUT_PIN = "https://cdn.jsdelivr.net/gh/Shoozes/grout13@7546bfc198f16bc1c784e7c1af34de5e26550e86/dist/";
const PHASER_GLOBAL_DIST = path.join(ROOT, "node_modules", "phaser", "dist", "phaser.min.js");
const PHASER_MODULE_DIST = path.join(ROOT, "node_modules", "phaser", "dist", "phaser.esm.js");
const FACADE_GLOBAL_DIST = path.join(ROOT, "dist", "gm-phaser4.global.min.js");
const FACADE_MODULE_DIST = path.join(ROOT, "dist", "gm-phaser4.module.js");
const BRIDGE_GLOBAL_DIST = path.join(ROOT, "dist", "gm-phaser4-grout13.global.min.js");
const BRIDGE_MODULE_DIST = path.join(ROOT, "dist", "gm-phaser4-grout13.module.js");
const FRUIT_SHOT_CONFIG = path.join(ROOT, "examples", "fruit-shot", "config.js");
const FRUIT_SHOT_ART = path.join(ROOT, "examples", "fruit-shot", "art.js");
const FRUIT_SHOT_FONT_PAYLOAD = path.join(ROOT, "examples", "fruit-shot", "font-payload.js");
const GROUT_FIXTURE = resolveGrout13Fixture(ROOT);
const GROUT_GLOBAL_DIST = GROUT_FIXTURE.globalPath;
const GROUT_MODULE_DIST = GROUT_FIXTURE.modulePath;
const HAS_LOCAL_GROUT = Boolean(GROUT_GLOBAL_DIST && GROUT_MODULE_DIST && fs.existsSync(GROUT_GLOBAL_DIST) && fs.existsSync(GROUT_MODULE_DIST));
const HEADERS = { "access-control-allow-origin": "*" };

const TEST_CASES = [
    { name: "grout13-module-phone-3x", kind: "grout13-module", relPath: "examples/fruit-shot-grout13.html", proofName: "__fruitMergeProof", render: "canvas", viewport: { width: 390, height: 844, deviceScaleFactor: 3 } },
    { name: "grout13-module-tablet-2x", kind: "grout13-module", relPath: "examples/fruit-shot-grout13.html", proofName: "__fruitMergeProof", render: "canvas", viewport: { width: 768, height: 1024, deviceScaleFactor: 2 } },
    { name: "grout13-module-desktop-webgl", kind: "grout13-module", relPath: "examples/fruit-shot-grout13.html", proofName: "__fruitMergeProof", render: "webgl", viewport: { width: 1366, height: 768, deviceScaleFactor: 1 } },
    { name: "grout13-module-compact", kind: "grout13-module", relPath: "examples/fruit-shot-grout13.html", proofName: "__fruitMergeProof", render: "canvas", viewport: { width: 320, height: 568, deviceScaleFactor: 2 } },
    { name: "core-phone-2x", kind: "core", relPath: "examples/fruit-shot.html", proofName: "__fruitShotProof", render: "canvas", viewport: { width: 390, height: 844, deviceScaleFactor: 2 }, pixelScale: 0.5, pixelMode: "integer" },
    { name: "core-compact-phone-2x", kind: "core", relPath: "examples/fruit-shot.html", proofName: "__fruitShotProof", render: "canvas", viewport: { width: 320, height: 568, deviceScaleFactor: 2 }, pixelScale: 568 / 1280, pixelMode: "fit-fallback" },
    { name: "core-desktop-webgl", kind: "core", relPath: "examples/fruit-shot.html", proofName: "__fruitShotProof", render: "webgl", viewport: { width: 1366, height: 768, deviceScaleFactor: 1 }, pixelScale: 0.5, pixelMode: "integer" },
    { name: "modular-phone-3x", kind: "module", relPath: "examples/fruit-shot-modular.html", proofName: "__fruitShotModularProof", render: "canvas", viewport: { width: 390, height: 844, deviceScaleFactor: 3 }, pixelScale: 0.5, pixelMode: "integer" },
    { name: "modular-desktop-webgl", kind: "module", relPath: "examples/fruit-shot-modular.html", proofName: "__fruitShotModularProof", render: "webgl", viewport: { width: 1366, height: 768, deviceScaleFactor: 1 }, pixelScale: 0.5, pixelMode: "integer" }
];

function fail(message) {
    throw new Error(message);
}

function assertProof(report, testCase) {
    if (!report || report.failed || !report.complete) {
        fail(testCase.name + " Fruit Shot proof did not complete: " + JSON.stringify(report, null, 2));
    }
    if (testCase.kind === "grout13-module") {
        assert.deepEqual(report.errors, [], testCase.name + " proof errors");
        assert.equal(report.viewport, "720x720", testCase.name + " fixed room");
        assert.equal(report.render, testCase.render === "canvas" ? "CANVAS" : "WEBGL", testCase.name + " render mode");
        assert.equal(report.rendererType, testCase.render === "canvas" ? 1 : 2, testCase.name + " actual Phaser renderer");
        assert.equal(report.mouse, true, testCase.name + " exposes mouse input");
        assert.equal(report.touch, true, testCase.name + " exposes touch input");
        assert.equal(report.atlasText, true, testCase.name + " draws atlas text");
        assert.equal(report.grout13, true, testCase.name + " installs its Grout13 atlas");
        assert.equal(report.fixedSimulation, true, testCase.name + " advances fixed simulation");
        assert.equal(report.playable, true, testCase.name + " exposes playable state");
        return;
    }
    assert.equal(report.render, testCase.render === "canvas" ? "CANVAS" : "WEBGL", testCase.name + " render mode");
    assert.equal(report.pixelSourceScale, 4, testCase.name + " uses four-pixel authored source cells");
    assert.equal(report.nativeSpriteFrames, true, testCase.name + " uses native sprite frame dimensions");
    assert.equal(report.pixelTextSeen, true, testCase.name + " draws pixel text");
    assert.equal(report.pixelTextFlipY, false, testCase.name + " pixel text stays upright without a flip workaround");
    assert.equal(report.spriteOptionsSeen, true, testCase.name + " draws sprite frames");
    assert.equal(report.fixedStepsSeen, true, testCase.name + " advances fixed simulation steps");
    assert.equal(report.playable, true, testCase.name + " exposes a playable game");
    assert.equal(report.inputReady, true, testCase.name + " exposes player input");
    assert.ok(report.frames >= 8, testCase.name + " should report at least eight frames");
    assert.ok(report.headingDraws >= report.frames, testCase.name + " should draw its heading every frame");
    assert.ok(report.summaryDraws >= report.frames, testCase.name + " should draw its HUD every frame");
    assert.deepEqual(report.errors, [], testCase.name + " proof errors");
    assert.equal(report.pixelScaleStep, 0.5, testCase.name + " declares the half-step presentation contract");
    assert.ok(report.pixelPresentation, testCase.name + " reports its pixel presentation diagnostics");
    assert.ok(Math.abs(report.pixelPresentation.scale - testCase.pixelScale) < 0.000001, testCase.name + " uses the expected world scale");
    assert.equal(report.pixelPresentation.mode, testCase.pixelMode, testCase.name + " reports the expected presentation mode");
    if (testCase.pixelMode === "integer") {
        assert.equal(report.pixelPresentation.integer, true, testCase.name + " reports an integer pixel presentation");
        assert.ok(Number.isInteger(report.pixelPresentation.sourceCellCssPixels), testCase.name + " maps each authored cell to whole CSS pixels");
        assert.ok(Number.isInteger(report.pixelPresentation.sourceCellDevicePixels), testCase.name + " maps each authored cell to whole device pixels");
    }
    if (testCase.kind === "core") {
        assert.equal(report.architecture, "all-in-one-core");
        assert.equal(report.grout13, false);
        assert.equal(report.phaserSource, PHASER_GLOBAL_CDN);
        return;
    }
    assert.equal(report.grout13, true, testCase.name + " installs its Grout13 atlas");
    assert.ok(Number(report.grout13PayloadBytes) > 0, testCase.name + " reports a Grout13 payload");
    if (testCase.kind === "grout13") {
        assert.equal(report.architecture, "all-in-one-grout13");
        assert.equal(report.phaserSource, PHASER_GLOBAL_CDN);
        assert.equal(report.runtimeSource, testCase.runtimeFallback ? FACADE_PIN + "gm-phaser4.global.min.js" : FACADE_MAIN + "gm-phaser4.global.min.js");
        assert.equal(report.groutSource, GROUT_MAIN + "grout13.global.min.js");
        assert.equal(report.bridgeSource, testCase.runtimeFallback ? FACADE_PIN + "gm-phaser4-grout13.global.min.js" : FACADE_MAIN + "gm-phaser4-grout13.global.min.js");
        return;
    }
    assert.equal(report.architecture, "module-grout13");
}

async function assertViewportFit(page, testCase) {
    const metrics = await page.evaluate(() => {
        const canvas = document.querySelector("canvas");
        const rect = canvas?.getBoundingClientRect();
        const style = getComputedStyle(document.documentElement);
        return {
            innerWidth: window.innerWidth,
            innerHeight: window.innerHeight,
            scrollWidth: document.documentElement.scrollWidth,
            scrollHeight: document.documentElement.scrollHeight,
            shellVersion: style.getPropertyValue("--gm-native-app-shell-version").trim(),
            bodyOverflow: getComputedStyle(document.body).overflow,
            canvas: rect ? { x: rect.x, y: rect.y, width: rect.width, height: rect.height } : null
        };
    });
    const { width, height } = testCase.viewport;
    assert.equal(metrics.innerWidth, width, testCase.name + " viewport width");
    assert.equal(metrics.innerHeight, height, testCase.name + " viewport height");
    assert.equal(metrics.shellVersion, "", testCase.name + " should not depend on the DOM app shell stylesheet");
    assert.equal(metrics.bodyOverflow, "hidden", testCase.name + " fullscreen host should lock page scrolling");
    assert.ok(metrics.scrollWidth <= width, testCase.name + " must not create horizontal page scroll");
    assert.ok(metrics.scrollHeight <= height, testCase.name + " must not create vertical page scroll");
    assert.ok(metrics.canvas, testCase.name + " must expose a canvas");
    assert.ok(metrics.canvas.x >= -1 && metrics.canvas.y >= -1, testCase.name + " canvas starts inside the viewport");
    assert.ok(metrics.canvas.x + metrics.canvas.width <= width + 1, testCase.name + " canvas ends inside the viewport");
    assert.ok(metrics.canvas.y + metrics.canvas.height <= height + 1, testCase.name + " canvas ends inside the viewport");
}

async function installRoutes(page, testCase) {
    await page.route(/^https:\/\/cdn\.jsdelivr\.net\/gh\//, async (route) => {
        const url = route.request().url();
        const facadeRevision = url.match(/\/Shoozes\/phaser4-facade@([^/]+)\//)?.[1] || null;
        const facadeRevisionAllowed = facadeRevision === "main" || FACADE_REVISIONS.has(facadeRevision);
        const fulfill = (filePath, contentType) => route.fulfill({ path: filePath, contentType, headers: HEADERS });
        if (url === PHASER_GLOBAL_CDN) return fulfill(PHASER_GLOBAL_DIST, "text/javascript; charset=utf-8");
        if (url === PHASER_MODULE_CDN || /\/phaserjs\/phaser@[^/]+\/dist\/phaser\.esm\.js$/.test(url)) {
            return fulfill(PHASER_MODULE_DIST, "text/javascript; charset=utf-8");
        }
        if (url === GROUT_MAIN + "grout13.global.min.js" || url === GROUT_PIN + "grout13.global.min.js" ||
            /\/Shoozes\/grout13@[^/]+\/dist\/grout13\.global\.min\.js$/.test(url)) {
            return HAS_LOCAL_GROUT ? fulfill(GROUT_GLOBAL_DIST, "text/javascript; charset=utf-8") : route.continue();
        }
        if (url === GROUT_MAIN + "grout13.mjs" || url === GROUT_PIN + "grout13.mjs" ||
            /\/Shoozes\/grout13@[^/]+\/dist\/grout13\.mjs$/.test(url)) {
            return HAS_LOCAL_GROUT ? fulfill(GROUT_MODULE_DIST, "text/javascript; charset=utf-8") : route.continue();
        }
        if (/\/Shoozes\/phaser4-facade@[^/]+\/dist\/gm-phaser4\.global\.min\.js$/.test(url)) {
            if (!facadeRevisionAllowed) return route.abort("failed");
            return testCase.runtimeFallback ? route.abort("failed") : fulfill(FACADE_GLOBAL_DIST, "text/javascript; charset=utf-8");
        }
        if (/\/Shoozes\/phaser4-facade@[^/]+\/dist\/gm-phaser4-grout13\.global\.min\.js$/.test(url)) {
            if (!facadeRevisionAllowed) return route.abort("failed");
            return testCase.runtimeFallback ? route.abort("failed") : fulfill(BRIDGE_GLOBAL_DIST, "text/javascript; charset=utf-8");
        }
        if (/\/Shoozes\/phaser4-facade@[^/]+\/dist\/gm-phaser4\.module\.js$/.test(url)) {
            if (!facadeRevisionAllowed) return route.abort("failed");
            return fulfill(FACADE_MODULE_DIST, "text/javascript; charset=utf-8");
        }
        if (/\/Shoozes\/phaser4-facade@[^/]+\/dist\/gm-phaser4-grout13\.module\.js$/.test(url)) {
            if (!facadeRevisionAllowed) return route.abort("failed");
            return fulfill(BRIDGE_MODULE_DIST, "text/javascript; charset=utf-8");
        }
        if (/\/Shoozes\/phaser4-facade@[^/]+\/examples\/fruit-shot\/config\.js$/.test(url)) {
            if (!facadeRevisionAllowed) return route.abort("failed");
            return fulfill(FRUIT_SHOT_CONFIG, "text/javascript; charset=utf-8");
        }
        if (/\/Shoozes\/phaser4-facade@[^/]+\/examples\/fruit-shot\/art\.js$/.test(url)) {
            if (!facadeRevisionAllowed) return route.abort("failed");
            return fulfill(FRUIT_SHOT_ART, "text/javascript; charset=utf-8");
        }
        return route.abort("blockedbyclient");
    });
}

async function waitForPressedSimulationFrame(page, proofName) {
    await page.waitForFunction(() => Boolean(window.GM?.input?.primaryPointer?.()?.down), null, { timeout: 3000 });
    const pressedFrame = await page.evaluate((name) => Number(window[name]?.frames || 0), proofName);
    await page.waitForFunction(({ name, frame }) => Number(window[name]?.frames || 0) > frame, {
        name: proofName,
        frame: pressedFrame
    }, { timeout: 3000 });
}

async function releasePointer(page, testCase) {
    if (testCase.kind === "grout13" || testCase.kind === "grout13-module") {
        await page.mouse.up();
        await page.waitForFunction(() => window.GM?.input?.primaryPointer?.()?.down !== true, null, { timeout: 3000 });
        return;
    }

    const before = await page.evaluate((name) => ({
        proofFrames: Number(window[name]?.frames || 0),
        runtimeFrame: Number(window.GM?.runtime?.state?.frameId || 0)
    }), testCase.proofName);
    await page.mouse.up();
    await page.waitForFunction(({ name, beforeRelease }) => {
        const proof = window[name];
        const pointer = window.GM?.input?.primaryPointer?.();
        const mouse = window.GM?.runtime?.state?.mouse;
        const releaseObserved = Boolean(pointer?.released || mouse?.released?.left || Number(proof?.shotsFired || 0) >= 1);
        const frameAdvanced = Number(proof?.frames || 0) > beforeRelease.proofFrames ||
            Number(window.GM?.runtime?.state?.frameId || 0) > beforeRelease.runtimeFrame;
        return releaseObserved && frameAdvanced;
    }, { name: testCase.proofName, beforeRelease: before }, { timeout: 3000 });
}

async function playOneShot(page, testCase) {
    await page.waitForFunction((proofName) => {
        const gate = window.GM?.runtime?.state?.inputGate;
        const proof = window[proofName];
        return Boolean(gate && gate.transitions === 0 && window.GM.runtime.currentTime >= gate.pausedUntil &&
            proof?.playable === true && proof.failed !== true &&
            (proof.inputReady === undefined || proof.inputReady === true));
    }, testCase.proofName, { timeout: 5000 });
    await page.waitForTimeout(120);
    const box = await page.locator("canvas").boundingBox();
    if (!box) fail(testCase.name + " canvas has no bounding box.");
    const centerX = box.x + box.width * 0.5;
    if (testCase.kind === "grout13" || testCase.kind === "grout13-module") {
        await page.mouse.move(centerX, box.y + box.height * 0.87);
        await page.mouse.down();
        await page.waitForFunction(() => {
            const pointer = window.GM?.input?.primaryPointer?.();
            return Boolean(pointer?.down);
        }, null, { timeout: 3000 });
        await page.waitForTimeout(80);
        await page.mouse.move(centerX, box.y + box.height * 0.33, { steps: 6 });
        await page.waitForTimeout(80);
        await releasePointer(page, testCase);
    } else {
        await page.mouse.move(centerX, box.y + box.height * 0.84);
        await page.mouse.down();
        await waitForPressedSimulationFrame(page, testCase.proofName);
        await page.waitForTimeout(80);
        await releasePointer(page, testCase);
    }
    try {
        await page.waitForFunction((name) => window[name]?.shotsFired >= 1, testCase.proofName, { timeout: 10000 });
    } catch (error) {
        const report = await page.evaluate((name) => window[name] || null, testCase.proofName);
        fail(testCase.name + " did not observe a shot: " + JSON.stringify(report));
    }
    if (testCase.kind !== "grout13" && testCase.kind !== "grout13-module") {
        await page.waitForFunction((name) => window[name]?.merges >= 1, testCase.proofName, { timeout: 10000 });
    }
}

ensureFrontendDeps(ROOT);
assertLocalArtifactHashes(ARTIFACT_MANIFEST, ROOT);
if (GROUT_FIXTURE.hasOverride && !HAS_LOCAL_GROUT) {
    fail("Fruit Shot browser proof received an incomplete GROUT13_* fixture override.");
}
for (const assetPath of [
    PHASER_GLOBAL_DIST,
    PHASER_MODULE_DIST,
    FACADE_GLOBAL_DIST,
    FACADE_MODULE_DIST,
    BRIDGE_GLOBAL_DIST,
    BRIDGE_MODULE_DIST,
    FRUIT_SHOT_FONT_PAYLOAD
]) {
    if (!fs.existsSync(assetPath)) fail("Fruit Shot browser proof needs local fixture: " + assetPath);
}
fs.mkdirSync(REPORT_ROOT, { recursive: true });

const requireFromRoot = createRequire(path.join(ROOT, "package.json"));
const { chromium } = requireFromRoot("playwright-core");
const launch = await launchBrowser(chromium);
const server = await startStaticServer(ROOT, PORT, { fallbackPath: "examples/fruit-shot-grout13.html" });
const results = [];

try {
    for (const testCase of TEST_CASES) {
        const context = await launch.browser.newContext({
            viewport: { width: testCase.viewport.width, height: testCase.viewport.height },
            deviceScaleFactor: testCase.viewport.deviceScaleFactor, hasTouch: true
        });
        const page = await context.newPage();
        const pageErrors = [];
        const consoleErrors = [];
        const engineWarnings = [];
        let injectingNativeCancel = false;
        page.on("pageerror", (error) => pageErrors.push(error.message));
        page.on("console", (message) => {
            // Phaser 4.2.1 calls preventDefault on noncancelable native touchcancel.
            // Bound this known engine diagnostic to the injected cancellation only.
            if (injectingNativeCancel && message.text() === "Ignored attempt to cancel a touchcancel event with cancelable=false, for example because scrolling is in progress and cannot be interrupted.") {
                engineWarnings.push(message.text()); return;
            }
            if (message.type() === "error" && !message.text().startsWith("Failed to load resource:")) consoleErrors.push(message.text());
        });
        try {
            await installRoutes(page, testCase);
            await page.goto("http://127.0.0.1:" + PORT + "/" + testCase.relPath + "?render=" + testCase.render, {
                waitUntil: "domcontentloaded",
                timeout: 20000
            });
            await page.waitForFunction((name) => {
                const proof = window[name];
                return Boolean(proof?.complete || proof?.failed);
            }, testCase.proofName, { timeout: 20000 });
            let report = await page.evaluate((name) => window[name], testCase.proofName);
            assertProof(report, testCase);
            await installCadence(page, CADENCE);
            await playOneShot(page, testCase);
            report = await page.evaluate((name) => window[name], testCase.proofName);
            assert.ok(report.shotsFired >= 1, testCase.name + " must accept a player shot");
            if (testCase.kind !== "grout13" && testCase.kind !== "grout13-module") {
                assert.ok(report.merges >= 1, testCase.name + " player shot must resolve a merge");
            }
            if (testCase.kind === "grout13-module") {
                await page.evaluate((name) => window[name].forceGameOver(), testCase.proofName);
                const box = await page.locator("canvas").boundingBox();
                if (!box) fail(testCase.name + " canvas has no bounding box for restart");
                await page.mouse.click(box.x + box.width * 0.5, box.y + box.height * 0.5);
                await page.waitForFunction((name) => window[name]?.restarts >= 1 && window[name]?.state === "running", testCase.proofName, { timeout: 10000 });
            }
            await page.evaluate(name => window[name].forceGameOver(), testCase.proofName);
            const restartBefore = await page.evaluate(name => window[name].restarts, testCase.proofName);
            await page.keyboard.down("Space");
            await page.waitForFunction(({ name, count }) => window[name].restarts === count + 1,
                { name: testCase.proofName, count: restartBefore });
            const shotsAfterRestart = await page.evaluate(name => window[name].shotsFired, testCase.proofName);
            await page.keyboard.down("Space");
            const heldFrame = await page.evaluate(() => window.GM.runtime.state.frameId);
            await page.waitForFunction(frame => window.GM.runtime.state.frameId > frame + 1, heldFrame);
            assert.equal(await page.evaluate(name => window[name].shotsFired, testCase.proofName), shotsAfterRestart, "Held restart key cannot also fire");
            await page.keyboard.up("Space");
            await page.keyboard.down("Space");
            await page.waitForFunction(({ name, before }) => window[name].shotsFired === before + 1, { name: testCase.proofName, before: shotsAfterRestart });
            await page.keyboard.down("Space");
            await page.keyboard.up("Space");
            assert.equal(await page.evaluate(name => window[name].shotsFired, testCase.proofName), shotsAfterRestart + 1, "One action per keyboard edge");
            await page.evaluate(name => window[name].forceGameOver(), testCase.proofName);
            const cancelledRestart = await page.evaluate(name => window[name].restarts, testCase.proofName);
            const cancelBox = await page.locator("canvas").boundingBox();
            await page.mouse.move(cancelBox.x + cancelBox.width/2, cancelBox.y + cancelBox.height/2);
            await page.mouse.down();
            await page.waitForFunction(() => window.GM.input.primaryPointer()?.down === true);
            await page.mouse.move(-20, -20);
            await page.mouse.up();
            const cancelFrame = await page.evaluate(() => window.GM.runtime.state.frameId);
            await page.waitForFunction(frame => window.GM.runtime.state.frameId > frame + 1, cancelFrame);
            assert.equal(await page.evaluate(name => window[name].restarts, testCase.proofName), cancelledRestart, "Outside release cancels restart");
            await page.mouse.move(cancelBox.x + cancelBox.width/2, cancelBox.y + cancelBox.height/2);
            await page.waitForFunction(() => window.GM.runtime.currentTime >= window.GM.runtime.state.inputGate.pausedUntil);
            await page.keyboard.press("Enter");
            await page.waitForFunction(({ name, before }) => window[name].restarts === before + 1, { name: testCase.proofName, before: cancelledRestart });
            const cancelledShot = await page.evaluate(name => window[name].shotsFired, testCase.proofName);
            const touch = await context.newCDPSession(page);
            await touch.send("Input.dispatchTouchEvent", { type: "touchStart", touchPoints: [{ x: cancelBox.x + cancelBox.width/2, y: cancelBox.y + cancelBox.height*.87, id: 1 }] });
            await page.waitForFunction(() => window.GM.input.primaryPointer()?.down === true);
            injectingNativeCancel = true;
            await touch.send("Input.dispatchTouchEvent", { type: "touchCancel", touchPoints: [] });
            const touchFrame = await page.evaluate(() => window.GM.runtime.state.frameId);
            await page.waitForFunction(frame => window.GM.runtime.state.frameId > frame + 1, touchFrame);
            assert.equal(await page.evaluate(name => window[name].shotsFired, testCase.proofName), cancelledShot, "Native touch cancellation never fires");
            injectingNativeCancel = false;
            assert.ok(engineWarnings.length <= 1, "At most one known Phaser touchcancel diagnostic");
            await touch.detach();
            const cadence = await assertCadence(page, CADENCE);
            assert.equal(await page.locator("canvas").count(), 1, testCase.name + " Fruit Shot should create one canvas");
            await assertViewportFit(page, testCase);
            assert.equal(pageErrors.length, 0, testCase.name + " page errors: " + pageErrors.join(" | "));
            assert.equal(consoleErrors.length, 0, testCase.name + " console errors: " + consoleErrors.join(" | "));
            const screenshot = "fruit-shot-" + testCase.name + ".png";
            await page.screenshot({ path: path.join(REPORT_ROOT, screenshot) });
            results.push({ name: testCase.name, cadence, frames: report.frames, shotsFired: report.shotsFired, merges: report.merges, screenshot, keyboard: true, outsideRelease: true, touchCancel: true, engineWarnings });
            await page.evaluate(() => window.GM.phaser.game.destroy(true));
            await page.waitForFunction(() => document.querySelectorAll("canvas").length === 0);
        } finally {
            await context.close();
        }
    }
} finally {
    await launch.browser.close();
    await stopServer(server);
}

fs.writeFileSync(path.join(REPORT_ROOT, "report.json"), JSON.stringify({ browser: launch.identity, cadence: CADENCE, results }, null, 2) + "\n", "utf8");
console.log("[ok] Fruit Shot all-in-one, Grout13, and modular playable browser proofs passed across Canvas, WebGL, phone, tablet, desktop, compact-fallback, and pinned-fallback lanes using " + launch.label + " with " + (HAS_LOCAL_GROUT ? "the " + GROUT_FIXTURE.source + " Grout13 fixture." : "the GitHub Grout13 CDN."));
