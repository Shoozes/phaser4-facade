import assert from "node:assert/strict";
import fs from "node:fs";
import path from "node:path";
import { spawnSync } from "node:child_process";
import { fileURLToPath } from "node:url";

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "..");
const parent = path.join(root, "runtime-data");
fs.mkdirSync(parent, { recursive: true });
const scratch = fs.mkdtempSync(path.join(parent, "generated-check-"));
try {
    for (const [script, args] of [["build-runtime.mjs", []], ["generate-grout-vault.mjs", ["--check"]], ["generate-fruit-shot-spec.mjs", ["--check"]]]) {
        const result = spawnSync(process.execPath, [path.join(root, "scripts", script), ...args], {
            cwd: root, env: { ...process.env, FACADE_DIST_ROOT: scratch }, encoding: "utf8"
        });
        assert.equal(result.status, 0, `${script}: ${result.stderr || result.stdout}`);
    }
    const files = fs.readdirSync(scratch).sort();
    assert.deepEqual(fs.readdirSync(path.join(root, "dist")).sort(), files, "Generated file inventory drift");
    for (const file of files) {
        const actual = fs.readFileSync(path.join(root, "dist", file), "utf8").replace(/\r\n/g, "\n");
        const expected = fs.readFileSync(path.join(scratch, file), "utf8").replace(/\r\n/g, "\n");
        if (actual !== expected) throw new Error(`${file} drifted; run npm run generate intentionally`);
    }
    console.log(`[ok] Check-only generation: ${files.length} artifacts and two example contracts; checked-in files untouched.`);
} finally {
    assert.equal(path.dirname(scratch), parent);
    fs.rmSync(scratch, { recursive: true, force: true });
}
