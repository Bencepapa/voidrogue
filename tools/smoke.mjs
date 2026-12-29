// Does a packaged game run? node tools/smoke.mjs <debugging port> <picture.png>
// Joins the running program (Electron or an Android WebView) over the DevTools protocol and starts a new game in it.
// With a third argument it only asks for that expression, and fails if it is not true.
import fs from "node:fs";

const [port, picture, only] = process.argv.slice(2), wait = ms => new Promise(r => setTimeout(r, ms));
let target;
for (let i = 0; !target; i++) try { target = (await (await fetch(`http://127.0.0.1:${port}/json`)).json()).find(t => t.type === "page"); if (!target) throw new Error("no page yet"); } catch (e) { if (i > 60) throw e; await wait(1000); }
const socket = new WebSocket(target.webSocketDebuggerUrl), waiting = new Map(), bad = [];
await new Promise((ok, no) => { socket.onopen = ok; socket.onerror = no; });
socket.onmessage = m => {
	const d = JSON.parse(m.data);
	if (d.id) { waiting.get(d.id)?.(d); waiting.delete(d.id); }
	else if (d.method === "Runtime.exceptionThrown") bad.push(d.params.exceptionDetails.exception?.description ?? d.params.exceptionDetails.text);
	else if (d.method === "Runtime.consoleAPICalled" && d.params.type === "error") bad.push(d.params.args.map(a => a.value ?? a.description).join(" "));
	else if (d.method === "Log.entryAdded" && d.params.entry.level === "error") bad.push(`${d.params.entry.text} ${d.params.entry.url ?? ""}`);
};
let last = 0;
const send = (method, params = {}) => new Promise((ok, no) => { const id = ++last; waiting.set(id, d => d.error ? no(new Error(`${method}: ${d.error.message}`)) : ok(d.result)); socket.send(JSON.stringify({ id, method, params })); });
/** A function, or an expression in a string, run in the page. */
const ask = async f => { const r = await send("Runtime.evaluate", { expression: typeof f === "string" ? f : `(${f})()`, awaitPromise: true, returnByValue: true }); if (r.exceptionDetails) throw new Error(r.exceptionDetails.exception?.description ?? r.exceptionDetails.text); return r.result.value; };
const until = async (f, seconds = 240) => { for (const end = Date.now() + seconds * 1000; !await ask(f); await wait(500)) if (Date.now() > end) throw new Error(`waited in vain for ${f}`); };
await send("Runtime.enable"); await send("Log.enable");
if (only) { const is = await ask(only); console.log(only, "=", is); process.exit(is === true ? 0 : 1); }

console.log("page", target.url);
await until(() => !!document.querySelector("#title[open]"));
console.log("version", await ask(() => document.getElementById("version").textContent));
await ask(() => { document.getElementById("t-new").click(); document.getElementById("t-start").requestSubmit(); });
await until(() => !!document.querySelector("#intro[open]"));
await ask(() => { document.getElementById("intro").close(); });
// the 3D picture comes in its own time, slowly where there is no graphics card
const since = Date.now();
await until(() => document.body.classList.contains("drawn"), 600);
console.log("the deck is drawn after", Math.round((Date.now() - since) / 1000), "s");
await wait(Number(process.env.WAIT ?? 20_000));
const found = await ask(async () => {
	const part = await fetch("sounds/title.mp3", { headers: { Range: "bytes=100-199" } }), a = new Audio("sounds/title.mp3");
	const length = await new Promise(r => { a.onloadedmetadata = () => r(a.duration); a.onerror = () => r(0); setTimeout(() => r(-1), 20_000); });
	const seeks = await new Promise(r => { a.onseeked = () => r(a.currentTime > 5); a.currentTime = 10; setTimeout(() => r(false), 20_000); });
	return { saved: !!localStorage.getItem("voidrogue.save.6"), part: [part.status, (await part.arrayBuffer()).byteLength], length, seeks, size: [innerWidth, innerHeight], fullScreenSetting: !document.getElementById("o-full").hidden, broken: document.getElementById("broken").open, agent: navigator.userAgent, gl: (() => { const g = document.createElement("canvas").getContext("webgl2"); return g && g.getParameter(g.VERSION); })() };
});
console.log(JSON.stringify(found, null, 1));
if (picture) try { fs.writeFileSync(picture, Buffer.from((await Promise.race([send("Page.captureScreenshot", { format: "png" }), wait(60_000).then(() => { throw new Error("too slow"); })])).data, "base64")); } catch (e) { console.log("no picture:", String(e)); }
console.log("errors", bad);
if (!found.saved || found.broken || found.part[0] !== 206 || found.part[1] < 100 || !(found.length > 1) || !found.seeks || bad.length) { console.log("FAILED"); process.exit(1); }
console.log("OK");
process.exit(0);
