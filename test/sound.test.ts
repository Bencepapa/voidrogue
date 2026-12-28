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
const { NAMES, soundOf } = await server.ssrLoadModule("/src/sound.ts") as typeof import("../src/sound.ts");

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
	for (const n of NAMES) assert.match(source, new RegExp(`case "${n}":`), n);
	const g = newGame(4);
	for (let i = 0; i < 60 && !g.over; i++) { act(g, i % 3 ? { type: "move", dx: (i >> 2) % 3 - 1, dy: (i >> 1) % 3 - 1 } : { type: "fire", x: g.p.x + 3, y: g.p.y }); for (const ev of g.events) { const s = soundOf(ev, g.p); if (s) assert.ok(NAMES.includes(s.name), s.name); } }
});
test("each deck has its music", () => {
	const names = /MUSIC = \[([^\]]+)\]/.exec(readFileSync(new URL("src/sound.ts", root), "utf8"))![1].match(/\w+/g)!;
	assert.equal(names.length, DECKS.length);
	for (const n of [...names, "step", "door", "title"]) assert.ok(existsSync(new URL(`public/sounds/${n}.mp3`, root)), n);
});
test("every recorded effect is there", async () => {
	const { RECORDED } = await server.ssrLoadModule("/src/sound.ts") as typeof import("../src/sound.ts");
	for (const n of Object.keys(RECORDED)) assert.ok(existsSync(new URL(`public/sounds/fx/${n}.mp3`, root)), n);
});
