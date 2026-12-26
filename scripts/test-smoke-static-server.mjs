#!/usr/bin/env node
import assert from "node:assert/strict";
import fs from "node:fs";
import { mock } from "node:test";
import path from "node:path";
import { Readable } from "node:stream";
import { fileURLToPath } from "node:url";

import { startStaticServer } from "./smoke/smoke-server.mjs";

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "..");
async function runStaticServerSafetyChecks() {
    const scratch = fs.mkdtempSync(path.join(ROOT, "runtime-data", "smoke-server-test-"));
    const root = path.join(scratch, "root");
    const outside = path.join(scratch, "outside");
    fs.mkdirSync(root, { recursive: true });
    fs.mkdirSync(outside, { recursive: true });
    fs.mkdirSync(path.join(root, ".tools", ".secrets"), { recursive: true });
    fs.mkdirSync(path.join(root, ".git"));
    fs.mkdirSync(path.join(root, "credentials"));
    for (const filename of [".tools/.secrets/fixture.txt", ".git/config", ".env", ".env.local", "credentials/gt.txt"]) {
        fs.writeFileSync(path.join(root, filename), "harmless private-route fixture");
    }
    fs.writeFileSync(path.join(root, "index.html"), "<!doctype html><title>ok</title>");
    fs.writeFileSync(path.join(root, "index.mjs"), "export default 'ok';");
    fs.writeFileSync(path.join(root, "index.js"), "export default 'ok';");
    fs.writeFileSync(path.join(root, "payload.unknown"), "opaque fixture bytes");
    fs.writeFileSync(path.join(outside, "secret.js"), "export default 'secret';");
    let symlinkCreated = false;
    let directoryLinkCreated = false;
    try {
        try {
            fs.symlinkSync(path.join(outside, "secret.js"), path.join(root, "leak.js"), "file");
            symlinkCreated = true;
        } catch (error) {
            if (!error || !["EPERM", "EACCES"].includes(error.code)) throw error;
            console.log("[skip] File symlink containment lane unavailable on this host.");
        }
        try {
            fs.symlinkSync(outside, path.join(root, "outside-dir"), process.platform === "win32" ? "junction" : "dir");
            directoryLinkCreated = true;
        } catch (error) {
            if (!error || !["EPERM", "EACCES"].includes(error.code)) throw error;
            console.log("[skip] Directory symlink/junction containment lane unavailable on this host.");
        }
        const server = await startStaticServer(root, 0);
        const port = server.port;
        try {
            for (const privateRoute of ["/.tools/.secrets/fixture.txt", "/%2Etools/%2Esecrets/fixture.txt", "/.git/config", "/.env", "/.env.local", "/credentials/gt.txt", "/.tools/missing.js"]) {
                const response = await fetch(`http://127.0.0.1:${port}${privateRoute}`, { headers: { accept: "text/html" } });
                assert.equal(response.status, 403, `Private route must be denied before reads or SPA fallback: ${privateRoute}`);
                assert.equal(await response.text(), "Forbidden");
            }
            for (const [route, status] of [["/%ZZ", 400], ["/missing.mjs", 404], ["/missing.png", 404]]) {
                const response = await fetch(`http://127.0.0.1:${port}${route}`);
                assert.equal(response.status, status); await response.text();
            }
            const moduleResponse = await fetch(`http://127.0.0.1:${port}/index.mjs`);
            assert.equal(moduleResponse.status, 200);
            assert.match(moduleResponse.headers.get("content-type") || "", /text\/javascript/);
            assert.equal(moduleResponse.headers.get("x-content-type-options"), "nosniff");
            await moduleResponse.text();
            const jsResponse = await fetch(`http://127.0.0.1:${port}/index.js`);
            assert.equal(jsResponse.status, 200);
            assert.match(jsResponse.headers.get("content-type") || "", /text\/javascript/);
            await jsResponse.text();
            const unknownResponse = await fetch(`http://127.0.0.1:${port}/payload.unknown`);
            assert.equal(unknownResponse.status, 200);
            assert.equal(unknownResponse.headers.get("content-type"), "application/octet-stream");
            assert.equal(unknownResponse.headers.get("x-content-type-options"), "nosniff");
            await unknownResponse.text();
            const privateFallback = await startStaticServer(root, 0, { fallbackPath: ".env" });
            try {
                const response = await fetch(`http://127.0.0.1:${privateFallback.port}/missing`, { headers: { accept: "text/html" } });
                assert.equal(response.status, 403, "A private fallback cannot bypass route protection.");
                await response.text();
            } finally { await privateFallback.close(); }
            const privateLink = path.join(root, "private-link");
            try {
                fs.symlinkSync(path.join(root, ".tools", ".secrets"), privateLink, process.platform === "win32" ? "junction" : "dir");
                const response = await fetch(`http://127.0.0.1:${port}/private-link/fixture.txt`);
                assert.equal(response.status, 403, "A private realpath cannot be served through a public alias.");
                await response.text();
            } catch (error) {
                if (!["EPERM", "EACCES"].includes(error.code)) throw error;
                console.log("[skip] Private directory link lane unavailable on this host.");
            }
            fs.mkdirSync(path.join(root, "room"));
            const directoryResponse = await fetch(`http://127.0.0.1:${port}/room`, { headers: { accept: "text/html" } });
            assert.equal(directoryResponse.status, 200, "Contained directory routes retain SPA fallback.");
            await directoryResponse.text();
            if (symlinkCreated) {
                const leakResponse = await fetch(`http://127.0.0.1:${port}/leak.js`);
                assert.equal(leakResponse.status, 403, "Static server must reject symlinks escaping its root.");
                await leakResponse.text();
            }
            if (directoryLinkCreated) {
                const directoryLeakResponse = await fetch(`http://127.0.0.1:${port}/outside-dir/secret.js`);
                assert.equal(directoryLeakResponse.status, 403, "Static server must reject directory links escaping its root.");
                await directoryLeakResponse.text();
            }
            if (symlinkCreated) {
                const fallbackLink = path.join(root, "escape-fallback.html");
                fs.symlinkSync(path.join(outside, "secret.js"), fallbackLink, "file");
                const fallbackServer = await startStaticServer(root, 0, { fallbackPath: "escape-fallback.html" });
                try {
                    const fallbackResponse = await fetch(`http://127.0.0.1:${fallbackServer.port}/missing`, { headers: { accept: "text/html" } });
                    assert.equal(fallbackResponse.status, 403, "Static server must reject an escaping fallback symlink.");
                    await fallbackResponse.text();
                } finally {
                    await fallbackServer.close();
                }
            }
        } finally {
            await server.close();
        }
    } finally {
        fs.rmSync(scratch, { recursive: true, force: true });
    }
}

async function runStaticServerReadFailureCheck() {
    const scratch = fs.mkdtempSync(path.join(ROOT, "runtime-data", "smoke-server-read-error-test-"));
    const root = path.join(scratch, "root");
    fs.mkdirSync(root, { recursive: true });
    fs.writeFileSync(path.join(root, "index.html"), "<!doctype html><title>ok</title>");
    const server = await startStaticServer(root, 0);
    const port = server.port;
    const createReadStream = mock.method(fs, "createReadStream", () => {
        const stream = new Readable({ read() {} });
        process.nextTick(() => stream.destroy(new Error("controlled read failure")));
        return stream;
    });
    try {
        const failedResponse = await fetch(`http://127.0.0.1:${port}/index.html`, { signal: AbortSignal.timeout(2000) });
        assert.equal(failedResponse.status, 500, "Pre-open static read failures must return HTTP 500.");
        assert.equal(await failedResponse.text(), "Unable to read file");

        createReadStream.mock.restore();
        const postOpen = mock.method(fs, "createReadStream", () => {
            const stream = new Readable({ read() {} });
            process.nextTick(() => {
                stream.emit("open", 1);
                stream.push("partial");
                setTimeout(() => stream.destroy(new Error("controlled mid-read failure")), 10);
            });
            return stream;
        });
        try {
            await assert.rejects(async () => {
                const response = await fetch(`http://127.0.0.1:${port}/index.html`, { signal: AbortSignal.timeout(2000) });
                await response.text();
            }, /terminated|fetch failed/i, "A mid-read failure must abort the response before the request timeout.");
        } finally {
            postOpen.mock.restore();
        }
        let disconnectedStream;
        const disconnect = mock.method(fs, "createReadStream", () => {
            const stream = disconnectedStream = new Readable({ read() {} });
            process.nextTick(() => { stream.emit("open", 1); stream.push("partial"); });
            return stream;
        });
        try {
            const controller = new AbortController();
            const response = await fetch(`http://127.0.0.1:${port}/index.html`, { signal: controller.signal });
            await response.body.getReader().read(); controller.abort();
            const deadline = Date.now() + 2000;
            while (!disconnectedStream.destroyed && Date.now() < deadline) await new Promise(resolve => setTimeout(resolve, 10));
            assert.equal(disconnectedStream.destroyed, true, "Disconnected clients release owned read streams");
        } finally { disconnect.mock.restore(); }
        const healthyResponse = await fetch(`http://127.0.0.1:${port}/index.html`);
        assert.equal(healthyResponse.status, 200, "A read failure must not poison later requests.");
        await healthyResponse.text();
    } finally {
        createReadStream.mock.restore();
        await server.close();
        fs.rmSync(scratch, { recursive: true, force: true });
    }
}

fs.mkdirSync(path.join(ROOT, "runtime-data"), { recursive: true });
await runStaticServerSafetyChecks();
await runStaticServerReadFailureCheck();
console.log("[ok] Static smoke containment, missing assets, read failures and teardown.");
