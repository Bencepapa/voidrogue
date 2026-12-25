import assert from "node:assert/strict";
import { test } from "node:test";
import { makeRng, makeStation } from "../src/core/gen.ts";
import { idx, tile } from "../src/core/grid.ts";
import { BUILD, inShape, KITS, SHAPE_SIZE, type Shape } from "../src/core/rooms.ts";
import { SCENES, SIGNATURE } from "../src/core/scenes.ts";
import { ROOMS } from "../src/core/text.ts";
import { DIRS, WALL } from "../src/core/types.ts";

test("every outline is one piece, keeps its middle and has a place for a door in each side", () => {
	const sizes = [...Object.entries(SHAPE_SIZE).flatMap(([s, all]) => all.map(([w, h]) => [s, w, h] as const)), ...[8, 9, 10, 12].flatMap(w => [6, 7, 8, 10].map(h => ["pillars", w, h] as const))];
	for (const [shape, w, h] of sizes) for (let turn = 0; turn < 4; turn++) {
		const at = (i: number, j: number) => i >= 0 && j >= 0 && i < w && j < h && inShape(shape as Shape, w, h, i, j, turn), m = `${shape} ${w}x${h} turned ${turn}`;
		assert.ok(at(w >> 1, h >> 1), m);
		const seen = new Set([`${w >> 1},${h >> 1}`]), todo = [[w >> 1, h >> 1]];
		for (let c; (c = todo.pop());) for (const [dx, dy] of [DIRS[0], DIRS[2], DIRS[4], DIRS[6]]) { const [i, j] = [c[0] + dx, c[1] + dy]; if (at(i, j) && !seen.has(`${i},${j}`)) { seen.add(`${i},${j}`); todo.push([i, j]); } }
		let n = 0;
		for (let i = 0; i < w; i++) for (let j = 0; j < h; j++) if (at(i, j)) n++;
		assert.equal(seen.size, n, m + " in one piece");
		const row = (j: number) => [...Array(w - 2).keys()].some(i => at(i + 1, j)), column = (i: number) => [...Array(h - 2).keys()].some(j => at(i, j + 1));
		assert.ok(row(0) && row(h - 1) && column(0) && column(w - 1), m + " doors");
	}
});
test("every room has furniture of its own, and the decks use what they are built of", () => {
	for (const names of ROOMS) for (const n of names) assert.ok(KITS[n], n);
	let joined = 0, odd = 0, rooms = 0, pieces = 0;
	for (let seed = 1; seed <= 40; seed++) for (const [deck, l] of makeStation(makeRng(seed)).levels.entries()) {
		rooms += l.rooms.length;
		for (const r of l.rooms) if (l.roomAt.filter(i => i === r.id).length < r.w * r.h) odd++;
		for (const c of l.cover) { if (c.dir !== undefined) pieces++; assert.ok(tile(l, c.x, c.y) !== WALL); }
		for (const c of l.chairs ?? []) assert.ok(!l.cover.some(q => q.x === c.x && q.y === c.y) && l.roomAt[idx(l, c.x, c.y)] >= 0);
		// floor between two rooms that is three wide and has no door
		for (let y = 1; y < l.h - 1; y++) for (let x = 1; x < l.w - 1; x++) if (tile(l, x, y) === 1 && l.roomAt[idx(l, x, y)] < 0) {
			const a = l.roomAt[idx(l, x - 1, y)], b = l.roomAt[idx(l, x + 1, y)], c = l.roomAt[idx(l, x, y - 1)], d = l.roomAt[idx(l, x, y + 1)];
			if ((a >= 0 && b >= 0 && a !== b) || (c >= 0 && d >= 0 && c !== d)) joined++;
		}
		assert.ok(BUILD[deck]);
	}
	console.log(`${rooms} rooms: ${odd} not rectangles, ${Math.round(joined / 3)} openings, ${(pieces / rooms).toFixed(1)} pieces of furniture each`);
	assert.ok(odd > rooms * 0.25 && joined > 300 && pieces > rooms * 2);
});
test("every station tells its stories: logs, bodies, and what did it, all within reach", () => {
	for (let seed = 1; seed <= 60; seed++) {
		const { levels } = makeStation(makeRng(seed)), texts = levels.flatMap(l => l.items.flatMap(i => i.kind === "log" ? [i.text] : []));
		assert.equal(new Set(texts).size, texts.length, `seed ${seed}: the same log twice`);
		assert.ok(texts.every(t => !/[{}]/.test(t)), "a name was not filled in");
		for (const [deck, l] of levels.entries()) {
			const m = `seed ${seed} deck ${deck}`;
			for (const text of SCENES[SIGNATURE[deck]].logs[0][1].split("{room}").slice(0, 1)) assert.ok(texts.some(t => t.startsWith(text)), m + " its own story");
			for (const q of l.remains ?? []) { assert.ok(l.roomAt[idx(l, q.x, q.y)] >= 0, m + " " + q.kind); assert.ok(!l.cover.some(c => c.x === q.x && c.y === q.y), `${m}: ${q.kind} under furniture`); }
			for (const t of l.traps ?? []) { assert.ok(t.vents.length); for (const v of t.vents) assert.equal(tile(l, v.x, v.y - 1), WALL, m + " a grating without a wall"); }
		}
		assert.ok(levels.some(l => l.traps?.length));
		assert.ok(levels.flatMap(l => l.remains ?? []).filter(q => q.kind === "body").length >= 12);
	}
});
