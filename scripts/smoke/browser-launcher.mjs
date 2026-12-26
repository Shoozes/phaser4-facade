/** Explicit lanes never fall back to a different browser. */
export async function launchBrowser(chromium, options = {}) {
    const requested = options.browser || process.env.SMOKE_BROWSER || "auto";
    const lanes = {
        chrome: { channel: "chrome", label: "Chrome" },
        edge: { channel: "msedge", label: "Microsoft Edge" }
    };
    if (requested !== "auto" && !lanes[requested]) throw new Error(`Unknown smoke browser: ${requested}`);
    const attempts = requested === "auto" ? Object.values(lanes) : [lanes[requested]];
    const errors = [];
    for (const attempt of attempts) {
        let browser;
        try {
            browser = await chromium.launch({ channel: attempt.channel, headless: true, args: ["--enable-automation"] });
            const session = await browser.newBrowserCDPSession();
            let executable;
            try {
                const command = await session.send("Browser.getBrowserCommandLine");
                executable = command.arguments[0];
                if (!executable) throw new Error("Browser did not identify its executable");
            } finally { await session.detach(); }
            const identity = {
                requested, channel: attempt.channel, executable, version: browser.version()
            };
            console.log(`[browser] ${JSON.stringify(identity)}`);
            return { browser, label: attempt.label, identity };
        } catch (error) {
            if (browser) await browser.close();
            errors.push(`${attempt.label}: ${error.message}`);
        }
    }
    throw new Error(`Requested smoke browser ${requested} unavailable. Install the requested branded browser for playwright-core.\n${errors.join("\n")}`);
}
