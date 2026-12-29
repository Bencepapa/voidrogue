// The game in a window of its own. It is the same build as the web page, served from the folder next to the program.
const { app, BrowserWindow, protocol, shell } = require("electron");
const fs = require("node:fs"), path = require("node:path"), { Readable } = require("node:stream");

const game = app.isPackaged ? path.join(process.resourcesPath, "game") : path.join(__dirname, "../../dist");
const HOME = "app://voidrogue/"; // saved games belong to this address: never change it
const TYPES = { ".html": "text/html", ".js": "text/javascript", ".css": "text/css", ".json": "application/json", ".webmanifest": "application/manifest+json", ".png": "image/png", ".webp": "image/webp", ".jpg": "image/jpeg", ".svg": "image/svg+xml", ".mp3": "audio/mpeg", ".wasm": "application/wasm", ".woff2": "font/woff2" };

protocol.registerSchemesAsPrivileged([{ scheme: "app", privileges: { standard: true, secure: true, supportFetchAPI: true, stream: true } }]);

function answer(request) {
	const name = decodeURIComponent(new URL(request.url).pathname), file = path.join(game, name === "/" ? "index.html" : name);
	const stat = file.startsWith(game + path.sep) && fs.statSync(file, { throwIfNoEntry: false });
	if (!stat?.isFile()) return new Response("", { status: 404 });
	const headers = { "Content-Type": TYPES[path.extname(file)] ?? "application/octet-stream", "Accept-Ranges": "bytes" };
	// (music is asked for in parts, and could not start again from its beginning without them)
	const part = /^bytes=(\d+)-(\d*)$/.exec(request.headers.get("range") ?? "");
	const from = part ? Number(part[1]) : 0, to = Math.min(part?.[2] ? Number(part[2]) : Infinity, stat.size - 1);
	if (part && from > to) return new Response("", { status: 416, headers: { "Content-Range": `bytes */${stat.size}` } });
	if (part) headers["Content-Range"] = `bytes ${from}-${to}/${stat.size}`;
	headers["Content-Length"] = String(stat.size ? to - from + 1 : 0);
	return new Response(stat.size ? Readable.toWeb(fs.createReadStream(file, { start: from, end: to })) : "", { status: part ? 206 : 200, headers });
}

function open() {
	const win = new BrowserWindow({ width: 1280, height: 800, minWidth: 640, minHeight: 420, show: false, backgroundColor: "#0b0e14", title: "Voidrogue", autoHideMenuBar: true, webPreferences: { autoplayPolicy: "no-user-gesture-required" } });
	win.removeMenu();
	win.webContents.on("before-input-event", (e, key) => {
		if (key.type !== "keyDown" || key.isAutoRepeat) return;
		if (key.key === "F11" || (key.alt && key.key === "Enter")) { win.setFullScreen(!win.isFullScreen()); e.preventDefault(); }
	});
	// nothing but the game opens in this window
	win.webContents.setWindowOpenHandler(({ url }) => { if (url.startsWith("https://")) void shell.openExternal(url); return { action: "deny" }; });
	win.webContents.on("will-navigate", (e, url) => { if (!url.startsWith(HOME)) e.preventDefault(); });
	win.once("ready-to-show", () => { win.maximize(); win.show(); });
	void win.loadURL(HOME);
}

// two of them would write over each other's saved game
if (!app.requestSingleInstanceLock()) app.quit();
else {
	app.on("second-instance", () => { const w = BrowserWindow.getAllWindows()[0]; if (w?.isMinimized()) w.restore(); w?.focus(); });
	app.on("window-all-closed", () => app.quit());
	void app.whenReady().then(() => { protocol.handle("app", answer); open(); });
}
