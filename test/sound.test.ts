import assert from "node:assert/strict";
import { existsSync, readFileSync } from "node:fs";
import { after, test } from "node:test";
import { createServer } from "vite";
import { DOOR, type Level } from "../src/core/types.ts";
import { act, newGame } from "../src/core/game.ts";
import { DECKS } from "../src/core/text.ts";

const root = new URL("../", import.meta.url);

// (the model of sound is the engine's: it has to be bundled)
const server = await createServer({ root: root.pathname, configFile: false, appType: "custom", logLevel: "error", resolve: { alias: { "@engine": new URL("engine/src", root).pathname } }, server: { middlewareMode: true, hmr: false, ws: false }, optimizeDeps: { noDiscovery: true } });
after(() => server.close());
const { ringOf, voicesOf } = await server.ssrLoadModule("/src/ears.ts") as typeof import("../src/ears.ts");
const { heard, loopOf, sourcesOf, LOUD } = await server.ssrLoadModule("/src/hums.ts") as typeof import("../src/hums.ts");
const { NAMES, soundOf, turned } = await server.ssrLoadModule("/src/sound.ts") as typeof import("../src/sound.ts");

/** A deck drawn in letters: # wall, + door, digits the rooms; "." belongs to none, as corridors do. */
function deck(rows: string[], open = false): Level {
	const all = rows.join("");
	return { w: rows[0].length, h: rows.length, tiles: [...all].map(c => c === "#" ? 0 : c === "+" ? DOOR : 1), roomAt: [...all].map(c => /\d/.test(c) ? Number(c) : -1), rooms: [], doors: [...all].flatMap((c, i) => c === "+" ? [{ x: i % rows[0].length, y: Math.floor(i / rows[0].length), open }] : []) } as unknown as Level;
}
const hall = deck(["#".repeat(22), ...Array.from({ length: 12 }, () => `#${"0".repeat(20)}#`), "#".repeat(22)]);
test("near is louder than far, the side is right, and what is down the screen is duller than what is up", () => {
	const p = { x: 10, y: 6 }, one = (x: number, y: number) => { const v = voicesOf(hall, p, { x, y }); assert.equal(v.length, 1); return v[0]; };
	const near = one(11, 6), far = one(18, 6), left = one(2, 6), up = one(10, 2), down = one(10, 10);
	assert.ok(near.gain > far.gain && far.pan > near.pan && near.pan > 0 && far.wet > near.wet);
	assert.ok(Math.abs(far.pan + left.pan) < 1e-9 && far.pan < 0.9, "never in one ear alone");
	assert.ok(Math.abs(up.pan) < 1e-9 && Math.abs(down.pan) < 1e-9 && down.cutoff < up.cutoff && down.gain < up.gain);
	assert.equal(voicesOf(hall, { x: 1, y: 1 }, { x: 40, y: 1 }).length, 0);
});
test("a wall and a shut door dull a sound; an open door lets it in clear, from the side of the door", () => {
	const rows = ["###########", "#0000#1111#", "#0000#1111#", "#0000+1111#", "###########"], p = { x: 3, y: 1 }, at = { x: 7, y: 1 };
	const closed = voicesOf(deck(rows), p, at), open = voicesOf(deck(rows, true), p, at);
	assert.ok(closed.length === 1 && closed[0].cutoff < 1700);
	assert.ok(open.length === 2 && open[1].cutoff > 3 * open[0].cutoff && open[1].gain > open[0].gain && open[1].pan > 0);
});
test("a hall rings longer than a room, a room and a corridor are short", () => {
	const l = deck(["##########", "#0000#...#", "#0000#...#", "##########"]), room = ringOf(l, { x: 2, y: 1 }), way = ringOf(l, { x: 7, y: 1 }), big = ringOf(hall, { x: 5, y: 5 });
	assert.ok(big.decay > 3 * room.decay && big.reverb > way.reverb && way.reverb > room.reverb);
	for (let seed = 1; seed < 12; seed++) { const g = newGame(seed), r = ringOf(g.level, g.p); assert.ok(r.decay > 0.1 && r.decay < 4 && r.reverb <= 1.2); }
});
test("every event of the rules has a sound that exists", () => {
	const cues = /type Cue = ([^;]+);/.exec(readFileSync(new URL("src/core/types.ts", root), "utf8"))![1].match(/\w+/g)!;
	for (const c of cues) assert.ok(NAMES.includes(c), c);
	const source = readFileSync(new URL("src/sound.ts", root), "utf8");
	for (const n of NAMES) assert.match(source, new RegExp(`case "${n.replace(/^(pistol|shotgun|laser)\\d$/, "$1")}":`), n);
	const g = newGame(4);
	for (let i = 0; i < 60 && !g.over; i++) { act(g, i % 3 ? { type: "move", dx: (i >> 2) % 3 - 1, dy: (i >> 1) % 3 - 1 } : { type: "fire", x: g.p.x + 3, y: g.p.y }); for (const ev of g.events) { const s = soundOf(ev, g.p); if (s) assert.ok(NAMES.includes(s.name), s.name); } }
});
test("each deck has its music", () => {
	const names = /MUSIC = \[([^\]]+)\]/.exec(readFileSync(new URL("src/sound.ts", root), "utf8"))![1].match(/\w+/g)!;
	assert.equal(names.length, DECKS.length);
	for (const n of [...names, "step", "title"]) assert.ok(existsSync(new URL(`public/sounds/${n}.mp3`, root)), n);
});
test("every recorded effect is there", async () => {
	const { RECORDED } = await server.ssrLoadModule("/src/sound.ts") as typeof import("../src/sound.ts");
	for (const n of Object.keys(RECORDED)) assert.ok(existsSync(new URL(`public/sounds/fx/${n}.mp3`, root)), n);
});
test("steady sounds: loops without a seam, each as loud as it should be", () => {
	for (const kind of Object.keys(LOUD) as (keyof typeof LOUD)[]) {
		const d = loopOf(kind, 24000); let sum = 0, peak = 0, step = 0; for (let i = 0; i < d.length; i++) { sum += d[i] ** 2; peak = Math.max(peak, Math.abs(d[i])); if (i) step = Math.max(step, Math.abs(d[i] - d[i - 1])); }
		const rms = Math.sqrt(sum / d.length); assert.ok(Math.abs(rms / LOUD[kind] - 1) < 0.1, `${kind} ${rms}`); assert.ok(peak < 0.9, `${kind} ${peak}`); assert.ok(Math.abs(d[0] - d[d.length - 1]) <= step, `${kind} clicks`);
	}
});
test("steady sounds come from what burns, runs and turns: five at most", () => {
	const kinds = new Set<string>();
	for (let seed = 1; seed <= 25; seed++) { const g = newGame(seed); for (const l of [g.level, ...g.decks.flatMap(d => d ? [d.level] : [])]) {
		for (const s of sourcesOf(l)) kinds.add(s.kind);
		for (const at of l.lifts) { const h = heard({ ...g, level: l, p: { ...g.p, x: at.x, y: at.y } }); assert.ok(h.length <= 5); for (const s of h) { assert.ok(h.filter(o => o.kind === s.kind).length <= 2); assert.ok(s.voices.length <= 2); } }
	} }
	for (const k of ["fire", "server", "engine", "bubbles", "water"]) assert.ok(kinds.has(k), k);
	const g = newGame(1), l = g.level, near = { x: g.p.x + 1, y: g.p.y }; l.cover = []; l.fires = []; l.fuses = []; l.actors = [{ id: 1, kind: "turret", hp: 9, max: 9, dir: 0, state: "idle", t: 0, goal: null, home: 0, ...near }];
	// a sentry is heard when it turns, and only then
	const faces = new Map<number, number>(), turret = l.actors[0]; assert.equal(turned(g, faces).length, 0); assert.equal(turned(g, faces).length, 0); turret.dir = 1; assert.equal(turned(g, faces).length, 1); assert.equal(turned(g, faces).length, 0); turret.state = "off"; turret.dir = 2; assert.equal(turned(g, faces).length, 0); assert.equal(heard(g).length, 0);
	// a small fire from one cell, a big one from three; a tank from one, two from two, three in a row from four
	const from = (n: number, d: number, kind: "fire" | "tank") => { l.actors = []; const at = Array.from({ length: n }, (_, i) => ({ x: g.p.x + d + i, y: g.p.y })); l.fires = kind === "fire" ? at.map(c => ({ ...c, t: 3 })) : []; l.cover = kind === "tank" ? at.map(c => ({ ...c, kind, hp: 9, max: 9 })) : []; return sourcesOf(l).length === n && heard(g).length > 0; };
	const open = l.tiles; l.tiles = open.map(() => 1);
	assert.deepEqual([from(1, 1, "fire"), from(1, 2, "fire"), from(2, 2, "fire"), from(2, 3, "fire"), from(5, 3, "fire"), from(5, 4, "fire")], [true, false, true, false, true, false]);
	assert.deepEqual([from(1, 1, "tank"), from(1, 2, "tank"), from(2, 2, "tank"), from(2, 3, "tank"), from(3, 4, "tank"), from(3, 5, "tank")], [true, false, true, false, true, false]);
	l.tiles = open; l.fires = [];
	l.cover = [{ ...near, kind: "generator", hp: 9, max: 9, over: 10 }]; const early = heard(g)[0].rate; l.cover[0].over = 2; assert.ok(heard(g)[0].kind === "howl" && heard(g)[0].rate > early);
});
