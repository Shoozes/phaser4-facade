import assert from "node:assert/strict";
import { launchBrowser } from "./smoke/browser-launcher.mjs";
const calls = [];
const chromium = { async launch({ channel }) {
    calls.push(channel);
    if (channel === "chrome") throw new Error("not installed");
    return { version: () => "123.test", async close() {}, async newBrowserCDPSession() {
        return { async send() { return { arguments: ["C:/browser/msedge.exe"] }; }, async detach() {} };
    } };
} };
await assert.rejects(launchBrowser(chromium, { browser: "chrome" }), /chrome unavailable/);
assert.deepEqual(calls, ["chrome"], "strict qualification cannot fall back");
calls.length = 0;
const edge = await launchBrowser(chromium, { browser: "edge" });
assert.deepEqual(calls, ["msedge"]);
assert.deepEqual(edge.identity, { requested: "edge", channel: "msedge", executable: "C:/browser/msedge.exe", version: "123.test" });
calls.length = 0;
await launchBrowser(chromium, { browser: "auto" });
assert.deepEqual(calls, ["chrome", "msedge"]);
await assert.rejects(launchBrowser(chromium, { browser: "typo" }), /Unknown smoke browser/);
console.log("[ok] Strict browser selection, unavailable lanes, convenience fallback and identity.");
