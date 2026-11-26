// Renders ads.html at every standard web banner size into favicon/og/ads/<w>x<h>.png.
//
//   node favicon/og/build-ads.mjs
//
// Needs chrome-headless-shell from the Playwright cache and network access for
// the Google Fonts the banners use.

import fs from "fs";
import os from "os";
import path from "path";
import { spawnSync } from "child_process";
import { fileURLToPath } from "url";

const HERE = path.dirname(fileURLToPath(import.meta.url));
const SRC = path.join(HERE, "ads.html");
const OUT = path.join(HERE, "ads");

export const SIZES = [
    [88, 31], [120, 60], [120, 90], [100, 100], [234, 60], [468, 60], [728, 90], [300, 100],
    [180, 150], [250, 250], [300, 250], [336, 280], [240, 400], [720, 300],
    [120, 240], [120, 600], [160, 600], [300, 600]
];

function findShell() {
    const root = path.join(process.env.LOCALAPPDATA || path.join(os.homedir(), "AppData", "Local"), "ms-playwright");
    if (!fs.existsSync(root)) return null;
    const dirs = fs.readdirSync(root).filter(d => d.startsWith("chromium_headless_shell")).sort().reverse();
    for (const d of dirs) {
        const exe = path.join(root, d, "chrome-headless-shell-win64", "chrome-headless-shell.exe");
        if (fs.existsSync(exe)) return exe;
    }
    return null;
}

const shell = findShell();
if (!shell) throw new Error("chrome-headless-shell not found in the Playwright cache");
fs.mkdirSync(OUT, { recursive: true });

for (const [w, h] of SIZES) {
    const out = path.join(OUT, `${w}x${h}.png`);
    if (fs.existsSync(out)) fs.rmSync(out);
    const url = "file:///" + SRC.replace(/\\/g, "/") + `?w=${w}&h=${h}`;
    const res = spawnSync(shell, [
        "--headless", "--disable-gpu", "--hide-scrollbars", "--no-sandbox", "--force-device-scale-factor=1",
        "--allow-file-access-from-files", "--virtual-time-budget=8000",
        `--user-data-dir=${path.join(os.tmpdir(), "og-ads-profile")}`,
        `--screenshot=${out}`, `--window-size=${w},${h}`, url
    ], { encoding: "utf8", timeout: 90000 });
    if (res.error) throw res.error;
    if (!fs.existsSync(out)) throw new Error(`screenshot failed for ${w}x${h}:\n${res.stderr}`);
    console.log(`wrote ads/${w}x${h}.png`);
}
