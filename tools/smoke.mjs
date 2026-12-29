// Does a packaged game run? node tools/smoke.mjs <debugging port> <picture.png>
// Joins the running program (Electron or an Android WebView) and starts a new game in it. Needs playwright-core.
import fs from "node:fs";
import { chromium } from "playwright-core";

const [port, picture] = process.argv.slice(2);
let browser;
for (let i = 0; !browser; i++) try { browser = await chromium.connectOverCDP(`http://127.0.0.1:${port}`); } catch (e) { if (i > 60) throw e; await new Promise(r => setTimeout(r, 1000)); }
const page = browser.contexts()[0].pages()[0], bad = [];
page.on("pageerror", e => bad.push(String(e)));
page.on("console", m => { if (m.type() === "error") bad.push(m.text()); });
page.setDefaultTimeout(240_000);
console.log("page", page.url());
await page.waitForSelector("#title[open]");
console.log("version", await page.textContent("#version"));
await page.evaluate(() => document.getElementById("t-new").click());
await page.evaluate(() => document.getElementById("t-start").requestSubmit());
await page.waitForSelector("#intro[open]");
await page.evaluate(() => { document.getElementById("intro").close(); });
// the 3D picture comes in its own time, slowly where there is no graphics card
await page.waitForFunction(() => document.querySelector("#stage canvas") && !document.getElementById("stage").hidden);
await page.waitForTimeout(Number(process.env.WAIT ?? 20_000));
const found = await page.evaluate(async () => {
	const part = await fetch("sounds/title.mp3", { headers: { Range: "bytes=100-199" } }), a = new Audio("sounds/title.mp3");
	const length = await new Promise(r => { a.onloadedmetadata = () => r(a.duration); a.onerror = () => r(0); setTimeout(() => r(-1), 20_000); });
	const seeks = await new Promise(r => { a.onseeked = () => r(a.currentTime > 5); a.currentTime = 10; setTimeout(() => r(false), 20_000); });
	return { saved: !!localStorage.getItem("voidrogue.save.6"), part: [part.status, (await part.arrayBuffer()).byteLength], length, seeks, size: [innerWidth, innerHeight], fullScreenSetting: !document.getElementById("o-full").hidden, broken: document.getElementById("broken").open, agent: navigator.userAgent, gl: (() => { const g = document.createElement("canvas").getContext("webgl2"); return g && g.getParameter(g.VERSION); })() };
});
console.log(JSON.stringify(found, null, 1));
if (picture) try { fs.writeFileSync(picture, await page.screenshot({ timeout: 60_000 })); } catch (e) { console.log("no picture:", String(e).split("\n")[0]); }
console.log("errors", bad);
await browser.close();
if (!found.saved || found.broken || found.part[0] !== 206 || found.part[1] !== 100 || !(found.length > 1) || !found.seeks || bad.length) { console.log("FAILED"); process.exit(1); }
console.log("OK");
process.exit(0);
