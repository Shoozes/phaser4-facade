import assert from "node:assert/strict";
import { createRuntimeInstance as spawn, destroyRuntimeInstance as destroy,
    stepRuntimeInstances as step, drawRuntimeInstances as draw, setRuntimeAlarm as alarm,
    runtimeInstanceErrorContext as errorContext } from "../src/core/entity.js";
import { installGMRuntime } from "../src/gm-phaser4.js";
import { createFakeRuntimeHarness } from "./runtime-contract-harness.mjs";

function runtime() {
    const state = { instances: [], instanceOwner: {}, nextInstanceId: 1, currentInstance: null, stepFrame: 0 };
    const api = { spawn: (def) => spawn(state, api, 0, 0, "Instances", def),
        destroy: (inst) => destroy(state, api, inst), alarm: (frames, inst) => alarm(state, 0, frames, inst) };
    return { state, api };
}

for (const phase of ["create", "step", "alarm0", "draw"]) {
    const { state, api } = runtime();
    let child;
    const parent = api.spawn({ [phase]() {
        child = api.spawn({ create() { api.alarm(9); } });
        assert.equal(state.currentInstance, this, `${phase} restores parent`);
        api.alarm(4);
        api.destroy();
    } });
    if (phase === "alarm0") api.alarm(1, parent);
    if (phase === "step" || phase === "alarm0") step(state, api);
    if (phase === "draw") draw(state, api);
    assert.equal(parent.alarm[0], 4);
    assert.equal(parent.__active, false);
    assert.equal(child.alarm[0], 9);
    assert.equal(state.currentInstance, null);
}

{
    const { state, api } = runtime();
    const child = api.spawn({ destroy() { assert.equal(state.currentInstance, this); api.alarm(8); } });
    const parent = api.spawn({ step() { api.destroy(child); api.alarm(3); } });
    step(state, api);
    assert.equal(child.alarm[0], 8);
    assert.equal(parent.alarm[0], 3);
    const foreign = runtime().api.spawn({});
    api.alarm(7, foreign);
    api.destroy(foreign);
    assert.equal(foreign.alarm[0], -1);
    assert.equal(foreign.__active, true);
}

for (const phase of ["create", "step", "alarm0", "draw", "destroy"]) {
    const { state, api } = runtime();
    const failure = new Error(`failed ${phase}`);
    let failedChild;
    const parent = api.spawn({ step() {
        try {
            api.spawn({ create() { failedChild = this; throw failure; } });
        } catch (error) { assert.equal(error, failure); }
        assert.equal(state.currentInstance, this);
        api.alarm(5);
    } });
    step(state, api);
    assert.equal(parent.alarm[0], 5);
    assert.equal(state.instances.includes(failedChild), false);
    const def = { [phase]() { throw failure; } };
    let target;
    assert.throws(() => {
        target = api.spawn(def);
        if (phase === "step") step(state, api);
        if (phase === "alarm0") { api.alarm(1, target); step(state, api); }
        if (phase === "draw") draw(state, api);
        if (phase === "destroy") api.destroy(target);
    }, (error) => error === failure);
    assert.equal(errorContext(state, failure).objectDefinition, def);
    assert.equal(errorContext(state, failure).instanceId, target?.id ?? state.nextInstanceId - 1);
    assert.equal(errorContext(state, new Error()).instanceId, null);
    assert.equal(state.currentInstance, null);
}
console.log("[ok] Nested create/step/alarm/draw/destroy context, errors and foreign ownership.");

for (const phase of ["step", "alarm0", "draw"]) {
    const { fakeRoot } = createFakeRuntimeHarness(installGMRuntime);
    const gm = fakeRoot.GM;
    const failure = new Error(`dispatch ${phase}`);
    const def = { [phase]() { throw failure; } };
    let target, diagnostic;
    const game = gm.app.start({ width: 320, height: 240, curtain: false, stage: false, globals: false,
        create() { target = gm.entity.spawn(def, { x: 0, y: 0 }); },
        onError(error, context) { assert.equal(error, failure); diagnostic = context; }
    });
    if (phase === "alarm0") alarm(gm.runtime.state, 0, 1, target);
    try {
        assert.throws(() => game.tick(17, 17), error => error === failure);
        assert.equal(diagnostic.instanceId, target.id);
        assert.equal(diagnostic.objectDefinition, def);
        assert.equal(gm.runtime.state.currentInstance, null);
    } finally { game.destroy(); }
}
console.log("[ok] Runtime onError retains entity identity after dispatch unwinds.");
