import { decals, posts, postTypes } from "../src/view3d/decals.ts";
import assert from "node:assert/strict";
import { existsSync, readFileSync } from "node:fs";
import { test } from "node:test";
import { newGame, visible } from "../src/core/game.ts";
import { sees, tile } from "../src/core/grid.ts";
import { DIRS, DOOR, WALL, type Level, FLOOR } from "../src/core/types.ts";
import { readSettings } from "../src/settings.ts";
import { air, glints, isClear, mood, outlets } from "../src/view3d/air.ts";
import { edgeOf } from "../src/markers.ts";
import { makeRng, makeStation } from "../src/core/gen.ts";
import { doorTypes, guide, heights, lamps, openDoors, pillars, REMEMBERED, revealOf, toMapFile, windows, wreck } from "../src/view3d/level.ts";

const root = new URL("../", import.meta.url), engine = existsSync(new URL("engine/src/game/mapFormat.ts", root));

let made = -1, all: Level[] = [];
/** deck seed % 7 of a station (each is made once) */
const deckOf = (seed: number) => { const n = Math.floor(seed / 7); if (n !== made) { made = n; all = makeStation(makeRng(n + 1)).levels; } return all[seed % 7]; };

test("every floor cell has a lamp in sight, but where the party was", () => {
	for (let seed = 1; seed <= 140; seed++) {
		const l = deckOf(seed), all = lamps(l);
		for (let y = 0; y < l.h; y++) for (let x = 0; x < l.w; x++)
			if (tile(l, x, y) !== WALL && tile(l, x, y) !== DOOR && (l.disco === undefined || l.roomAt[y * l.w + x] !== l.disco)) assert.ok(all.some(o => sees(l, o, { x, y })), `dark at ${x},${y}, seed ${seed}`);
	}
});

test("windows look out of the deck, clear of doors and cameras", () => {
	let n = 0;
	for (let seed = 1; seed <= 300; seed++) {
		const l = deckOf(seed);
		for (const w of windows(l)) for (const c of w.cells) {
			const [dx, dy] = DIRS[w.side];
			n++;
			assert.ok(tile(l, c.x, c.y) !== WALL);
			assert.ok(!l.actors.some(a => a.kind === "camera" && a.x === c.x + dx && a.y === c.y + dy), `camera in a window, seed ${seed}`);
			for (let x = c.x + dx, y = c.y + dy; x >= 0 && y >= 0 && x < l.w && y < l.h; x += dx, y += dy) assert.equal(tile(l, x, y), WALL, `something behind a window, seed ${seed}`);
		}
	}
	assert.ok(n > 1500, `${n} panels`);
});

test("a torn out door stays the same to the engine, only open, with its pieces on free floor", () => {
	const l = deckOf(7), before = toMapFile(l, 0), d = l.doors[3];
	l.doors.splice(3, 1); l.tiles[d.y * l.w + d.x] = 1; l.broken = [{ x: d.x, y: d.y, dir: 2 }];
	assert.deepEqual(toMapFile(l, 0), before);
	assert.ok(openDoors(l).includes(`${d.x},${d.y}`));
	for (const dir of [0, 2, 4, 6] as const) for (const p of wreck(l, { x: d.x, y: d.y, dir })) assert.ok(tile(l, Math.round(p.x), Math.round(p.y)) !== WALL);
});

test("the light mask follows what was seen", () => {
	const g = newGame(3), i = g.level.actors.map(a => a.y * g.level.w + a.x).find(n => !g.explored[n])!;
	assert.equal(revealOf(g).levels[i], 0);
	g.explored[i] = 1;
	assert.equal(revealOf(g).levels[i], REMEMBERED);
	assert.ok(visible(g, g.p));
	assert.equal(revealOf(g).levels[g.p.y * g.level.w + g.p.x], 255);
});

test("the engine reads 300 decks as they are", { skip: !engine && "no engine: git submodule update --init" }, async () => {
	const { createServer } = await import("vite");
	const server = await createServer({ root: root.pathname, configFile: false, appType: "custom", logLevel: "error", server: { middlewareMode: true, hmr: false, ws: false }, optimizeDeps: { noDiscovery: true } });
	try {
		const { parseMap } = await server.ssrLoadModule("/engine/src/game/mapFormat.ts");
		Object.assign((await server.ssrLoadModule("/engine/src/game/props.ts")).PROP_TYPES, postTypes());
		for (let seed = 1; seed <= 300; seed++) {
			const l = deckOf(seed), m = parseMap("t", toMapFile(l, seed % 7));
			// (what stands inside a room is raised floor)
			const low = new Set(pillars(l).map(p => p.y * l.w + p.x));
			assert.equal(m.doors.length, l.doors.length, `doors, seed ${seed}`);
			assert.equal(m.props?.length ?? 0, toMapFile(l, seed % 7).props.length, `props, seed ${seed}`);
			for (let y = 0; y < l.h; y++) for (let x = 0; x < l.w; x++) assert.equal(m.cells[y][x] === "wall", tile(l, x, y) === WALL && !low.has(y * l.w + x), `cell ${x},${y}, seed ${seed}`);
		}
	} finally { await server.close(); }
});

test("the listed engine pictures exist", { skip: !engine }, () => {
	for (const name of readFileSync(new URL("engine-files.txt", root), "utf8").split("\n").filter(s => s && !s.startsWith("#"))) assert.ok(existsSync(new URL("engine/public/" + name, root)), name);
});

test("floor lines side by side keep their distance, whichever way they run", () => {
	const w = 40, path = (steps: [number, number, number][]) => { let x = 20, y = 20; const out = [y * w + x]; for (const [dx, dy, n] of steps) for (let i = 0; i < n; i++) { x += dx; y += dy; out.push(y * w + x); } return out; };
	for (const bend of DIRS) {
		const p = path([[1, 0, 5], [bend[0], bend[1], 5]].filter(s => s[0] !== -1 || s[1]) as [number, number, number][]), a = guide(p, w, 0), b = guide(p, w, 0.2);
		for (let i = 1; i < p.length; i++) {
			const [q, r, o] = [a.points[i - 1], a.points[i], b.points[i]], n = Math.hypot(r.x - q.x, r.y - q.y);
			// (how far the line is from the one in the middle, across it)
			const d = ((r.x - q.x) * (o.y - q.y) - (r.y - q.y) * (o.x - q.x)) / n;
			assert.ok(d > 0.1 && d < 0.34, `${bend}: ${d}`);
			if (i !== 5 && i !== p.length - 1) assert.ok(Math.abs(d - 0.2) < 1e-9);
		}
		assert.ok(!a.arrow[0] && a.arrow.filter(Boolean).length >= 2);
	}
	assert.equal(guide(path([[1, 0, 1], [1, 1, 1], [1, 0, 1]]), w, 0).arrow.some(Boolean), false, "no arrow in a bend");
});
test("a high wall hides no floor: behind it lies as much wall as it is high", () => {
	let n = 0;
	for (let seed = 1; seed <= 140; seed++) {
		const l = deckOf(seed), low = new Set(pillars(l).map(p => p.y * l.w + p.x));
		heights(l).forEach((h, id) => {
			if (h > 1) n++;
			if (h > 1) l.roomAt.forEach((r, i) => {
				if (r !== id || tile(l, i % l.w, Math.floor(i / l.w)) === WALL || l.tiles[i - l.w] === DOOR || l.roomAt[i - l.w] === id || low.has(i - l.w)) return;
				for (let k = 1; k <= Math.ceil(h); k++) if (i - k * l.w >= 0) assert.equal(l.tiles[i - k * l.w], WALL, `seed ${seed}, ${l.rooms[id].name}`);
			});
		});
	}
	assert.ok(n > 100, `${n}`);
});
test("settings: what makes no sense falls back", () => {
	const plain = readSettings(null);
	assert.deepEqual(readSettings("{"), plain); assert.deepEqual(readSettings('{"tilt":5,"details":"yes"}'), plain);
	assert.deepEqual(readSettings('{"tilt":60,"details":true,"sound":0,"music":11,"echo":3,"rings":false,"hard":2}'), { tilt: 60, goal: true, details: true, sound: 0, music: 6, echo: 3, rings: false, outlines: true, pace: 3, fisheye: 0, glow: true, heat: true, sharp: 3, fog: true, mirror: false, relief: false, rim: true, full: true, hard: 2, blood: true, rev: 1, around: 6 });
	assert.deepEqual(readSettings("null"), plain);
	// a phone has the quick smoke, until somebody asks for the other
	assert.equal(readSettings(null, true).fog, false); assert.equal(readSettings('{"fog":true}', true).fog, false); assert.equal(readSettings('{"fog":true,"rev":1}', true).fog, true); assert.equal(readSettings('{"blood":false}').blood, false);
});

test("one deck of a station is dark, never the first or the last, and somebody left lights there", () => {
	for (let seed = 1; seed <= 60; seed++) {
		const { levels } = makeStation(makeRng(seed)), dark = levels.flatMap((l, d) => l.dark ? [d] : []);
		assert.equal(dark.length, 1); assert.ok(dark[0] > 0 && dark[0] < levels.length - 1);
		const lights = levels[dark[0]].remains!.filter(q => q.kind === "lantern" || q.kind === "torch");
		assert.ok(lights.length >= 4, `seed ${seed}: ${lights.length}`);
		assert.ok(levels.every((l, d) => d === dark[0] || !l.remains?.some(q => q.kind === "lantern" || q.kind === "torch")));
	}
});
test("light falls through free windows only, as wide as they are; the same every time", () => {
	let with_ = 0, without = 0;
	for (let seed = 1; seed <= 140; seed++) {
		const l = deckOf(seed), a = air(l, seed % 7), beams = a.smokes.filter(s => (s as { effect: string }).effect === "beam" && !(s as { beam: { round: boolean } }).beam.round) as { beam: { width: number } }[];
		assert.deepEqual(a, air(l, seed % 7));
		assert.equal(beams.length, mood(l, seed % 7).shafts ? windows(l).filter(w => isClear(l, w)).length : 0);
		if (mood(l, seed % 7).shafts) with_++; else without++;
		assert.ok(beams.every(b => b.beam.width <= 4));
	}
	assert.ok(with_ > 60 && without > 15, `${with_} ${without}`);
});
test("arrows stand on the edge, toward what is off the screen", () => {
	const free = { left: 0, top: 100, right: 360, bottom: 500 };
	assert.equal(edgeOf({ x: 100, y: 200 }, free), null);
	const e = edgeOf({ x: 900, y: 300 }, free)!; assert.ok(Math.abs(e.at.x - 338) < 1 && Math.abs(e.at.y - 300) < 1 && Math.abs(e.turn) < 0.01);
	const up = edgeOf({ x: 180, y: -400 }, free)!; assert.ok(Math.abs(up.at.y - 122) < 1 && up.turn < 0);
});

test("every door has a type the engine is given, and they open to the side", () => {
	const types = doorTypes();
	for (let deck = 0; deck < 7; deck++) for (const d of toMapFile(deckOf(deck + 1), deck).doors) assert.ok(types[d.type]);
	assert.ok(Object.values(types).every(t => (t.motion === "slide" || t.motion === "split") && t.tuck));
});
test("signs, gratings and posts: on walls and floors that are there, by the same rule every time, and in no one's way", () => {
	let blowing = 0, still = 0;
	for (let seed = 1; seed <= 12; seed++) makeStation(makeRng(seed)).levels.forEach((l, deck) => {
		const all = decals(l, deck) as { decal: string; x: number; y: number; surface: string; px: number }[]; assert.deepEqual(all, decals(l, deck)); assert.ok(all.length >= 8, `${seed}/${deck}: ${all.length}`);
		for (const d of all) { assert.ok(tile(l, d.x, d.y) !== WALL); const [dx, dy] = ({ N: [0, -1], E: [1, 0], W: [-1, 0] } as Record<string, number[]>)[d.surface] ?? []; if (dx !== undefined) assert.equal(tile(l, d.x + dx, d.y + dy), WALL, d.decal); assert.ok(d.px < 128, d.decal); }
		const types = postTypes(), free = l.cover.filter(c => c.kind === "pillar"), ribs = posts(l, deck).filter(p => p.offset);
		for (const p of posts(l, deck)) assert.ok(tile(l, p.x, p.y) === FLOOR && !l.doors.some(d => d.x === p.x && d.y === p.y));
		// (half of a sunken one is in the wall; those in the middle of a room are cover, and even in number)
		for (const p of ribs) { const [dx, dy] = p.offset!; assert.ok(tile(l, p.x + Math.sign(dx), p.y) === WALL || tile(l, p.x, p.y + Math.sign(dy)) === WALL); }
		assert.equal(posts(l, deck).length, ribs.length + free.length); assert.ok(free.every(c => c.fixed) && free.length % 2 === 0);
		if (deck === 2 || deck === 4) assert.equal(posts(l, deck).length, 0);
		for (const p of toMapFile(l, deck).props as unknown as { prop: string }[]) if (/^(post|rib)/.test(p.prop)) assert.ok(types[p.prop], p.prop);
		// (many gratings are dry now, so a small deck may have none that blows)
		if (outlets(l, deck).length) blowing++; else still++;
	});
	assert.ok(still <= (blowing + still) * 0.15, `${still} of ${blowing + still} decks have no steam at all`);
});

test("a flashlight glints at its glass, not where its beam lands", () => {
	let n = 0;
	for (let seed = 1; seed <= 12; seed++) makeStation(makeRng(seed)).levels.forEach((l, deck) => { if (l.dark) for (const q of l.remains ?? []) if (q.kind === "torch") { n++; assert.equal(glints(l, deck).filter(o => o.color === "#dfeaff" && o.x === q.x && o.y === q.y).length, 1); } });
	assert.ok(n > 0);
});

test("a pillar in a wall is cut where the wall begins", async () => {
	const THREE = await import("three"), { slice } = await import("../src/view3d/ribs.ts");
	const box = new THREE.BoxGeometry(0.4, 1, 0.4), size = (cut: [number, number]) => { const g = slice(box, new THREE.Matrix4(), cut); let area = 0; const p = g.getAttribute("position"), t = new THREE.Triangle(), i = g.index!; const b = new THREE.Box3(); for (let k = 0; k < i.count; k += 3) { t.setFromAttributeAndIndices(p, i.getX(k), i.getX(k + 1), i.getX(k + 2)); area += t.getArea(); b.expandByPoint(t.a).expandByPoint(t.b).expandByPoint(t.c); } return { area, b }; };
	const half = size([1, 0]), corner = size([-1, -1]);
	assert.ok(Math.abs(half.b.max.x) < 1e-6 && Math.abs(half.b.min.x + 0.2) < 1e-6 && Math.abs(half.area - (0.4 + 0.2 * 2 + 0.08 * 2)) < 1e-6, `${half.area}`);
	assert.ok(Math.abs(corner.b.min.x) < 1e-6 && Math.abs(corner.b.min.z) < 1e-6 && Math.abs(corner.area - (0.2 * 2 + 0.04 * 2)) < 1e-6, `${corner.area}`);
});

test("signs and pillars stay where they are when a game is loaded in which furniture was broken and things were taken", () => {
	for (let seed = 1; seed <= 6; seed++) for (const deck of [0, 2, 4]) {
		const g = newGame(seed), l = structuredClone(deck ? g.decks[deck]!.level : g.level), was = [decals(l, deck), posts(l, deck).filter(p => p.prop === "rib")], after = structuredClone(l);
		after.marks = after.cover.filter(c => c.kind !== "pillar" && !c.fixed).map(c => ({ x: c.x, y: c.y, kind: "chips" as const, size: 1, of: c.kind })); after.cover = after.cover.filter(c => c.kind === "pillar" || c.fixed); after.items = [];
		assert.deepEqual([decals(after, deck), posts(after, deck).filter(p => p.prop === "rib")], was, `${seed}/${deck}`);
	}
});
