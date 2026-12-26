import assert from "node:assert/strict";

export async function installCadence(page, cadence) {
    assert.ok(["natural", "zero", "multi"].includes(cadence));
    await page.evaluate(cadence => {
        const runtime = window.GM.runtime.active;
        const original = runtime.tick;
        window.__cadence = { cadence, edgeFrames: 0, steps: [] };
        runtime.tick = function (time, delta) {
            const state = runtime.state;
            const edge = Object.values(state.keysPressed).some(Boolean) || Object.values(state.mouse.pressed).some(Boolean) ||
                Object.values(state.mouse.released).some(Boolean) || [...state.pointers.values()].some(p => p.pressed || p.released);
            original.call(this, time, edge && cadence !== "natural" ? (cadence === "zero" ? 0 : 85) : delta);
            if (edge) {
                window.__cadence.edgeFrames++;
                window.__cadence.steps.push(state.simulation.stepsThisFrame);
            }
        };
    }, cadence);
}

export async function assertCadence(page, cadence) {
    const result = await page.evaluate(() => window.__cadence);
    assert.ok(result.edgeFrames >= 2, "Actual pointer input must exercise cadence");
    if (cadence === "zero") assert.ok(result.steps.every(value => value === 0), "Every input edge occurs without simulation");
    if (cadence === "multi") assert.ok(result.steps.every(value => value >= 4), "Every input edge occurs on catch-up simulation");
    return result;
}
