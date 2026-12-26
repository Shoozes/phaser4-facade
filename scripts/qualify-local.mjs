import crypto from "node:crypto";
import fs from "node:fs";
import path from "node:path";
import { execFileSync, spawnSync } from "node:child_process";
import { fileURLToPath } from "node:url";

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "..");
const outParent = path.join(root, "runtime-data/qualification");
fs.mkdirSync(outParent, { recursive: true });
const out = fs.mkdtempSync(path.join(outParent, "repair-"));
const git = args => execFileSync("git", args, { cwd: root, encoding: "utf8" }).trim();
const files = git(["ls-files", "--cached", "--others", "--exclude-standard", "-z"]).split("\0").filter(Boolean);
const hashes = Object.fromEntries(files.map(file => [file, crypto.createHash("sha256").update(fs.readFileSync(path.join(root, file))).digest("hex")]));
const receipt = { source: { head: git(["rev-parse", "HEAD"]), dirty: Boolean(git(["status", "--porcelain"])), hashes },
    node: { executable: process.execPath, version: process.version },
    dependencies: Object.fromEntries(["phaser", "playwright-core", "esbuild", "typescript"].map(name => [name, JSON.parse(fs.readFileSync(path.join(root, "node_modules", name, "package.json"))).version])),
    startedAt: new Date().toISOString(), passed: false, commands: [] };
const run = (script, env = {}) => {
    const log = `${receipt.commands.length + 1}-${path.basename(script)}.log`;
    const result = spawnSync(process.execPath, [path.join(root, "scripts", script)], {
        cwd: root, env: { ...process.env, ...env }, encoding: "utf8", maxBuffer: 8 * 1024 * 1024
    });
    fs.writeFileSync(path.join(out, log), `${result.stdout || ""}${result.stderr || ""}`);
    receipt.commands.push({ executable: process.execPath, args: [`scripts/${script}`], env, exit: result.status, log });
    fs.writeFileSync(path.join(out, "receipt.json"), JSON.stringify(receipt, null, 2) + "\n");
    console.log(`[${result.status === 0 ? "ok" : "fail"}] ${script} ${JSON.stringify(env)}`);
    if (result.status !== 0) throw new Error(`${script}: ${result.error || result.stderr || result.stdout}`);
};
try {
    run("test-entity-context.mjs");
    run("check-generated.mjs");
    for (const browser of ["chrome", "edge"]) {
        run("test-smoke-control-geometry.mjs", { SMOKE_BROWSER: browser });
        for (const cadence of ["natural", "zero", "multi"]) run("test-fruit-shot-browser.mjs", { SMOKE_BROWSER: browser, FRUIT_SHOT_CADENCE: cadence });
    }
    for (const file of files) {
        if (crypto.createHash("sha256").update(fs.readFileSync(path.join(root, file))).digest("hex") !== hashes[file]) throw new Error(`Qualification source changed: ${file}`);
    }
    receipt.passed = true;
} finally {
    receipt.completedAt = new Date().toISOString();
    fs.writeFileSync(path.join(out, "receipt.json"), JSON.stringify(receipt, null, 2) + "\n");
    console.log(`Qualification receipt: ${out}`);
}
