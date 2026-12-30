import assert from "node:assert/strict";
import { test } from "node:test";
import { makeRng, makeStation } from "../src/core/gen.ts";
import { idx, same, tile } from "../src/core/grid.ts";
import { BUILD, inShape, KITS, SHAPE_SIZE, type Shape } from "../src/core/rooms.ts";
import { LORE, PARTY_LOGS, PARTY_ROOMS, SCENES, SIGNATURE, TRAP_LOGS } from "../src/core/scenes.ts";
import { markNames } from "../src/names.ts";
import { ROOMS } from "../src/core/text.ts";
import { DIRS, FLOOR, WALL } from "../src/core/types.ts";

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
	let bodies = 0;
	for (let seed = 1; seed <= 60; seed++) {
		const { levels } = makeStation(makeRng(seed)), texts = levels.flatMap(l => l.items.flatMap(i => i.kind === "log" ? [i.text] : []));
		assert.equal(new Set(texts).size, texts.length, `seed ${seed}: the same log twice`);
		assert.ok(texts.every(t => !/[{}]/.test(t)), "a name was not filled in");
		for (const [deck, l] of levels.entries()) {
			const m = `seed ${seed} deck ${deck}`;
			assert.ok(l.tales?.length, m + " a story");
			for (const q of l.remains ?? []) { assert.ok(l.roomAt[idx(l, q.x, q.y)] >= 0, m + " " + q.kind); assert.ok(!l.cover.some(c => c.x === q.x && c.y === q.y), `${m}: ${q.kind} under furniture`); }
			for (const t of l.traps ?? []) { assert.ok(t.vents.length); for (const v of t.vents) assert.equal(tile(l, v.x, v.y - 1), WALL, m + " a grating without a wall"); }
		}
		assert.ok(levels.some(l => l.traps?.length));
		const here = levels.flatMap(l => l.remains ?? []).filter(q => q.kind === "body").length; assert.ok(here >= 3, `seed ${seed}: ${here} bodies`); bodies += here;
	}
	assert.ok(bodies / 60 >= 10, `${bodies / 60} bodies a station`);
});
test("places, people and cards stand out in the logs, and nothing else gets into the page", () => {
	assert.equal(markNames("Abara <b> is in Ward A, on the Reactor, with the red card."), '<b class="name" style="color:#ffd76a">Abara</b> &#60;b&#62; is in <b class="name" style="color:#8fb8e6">Ward A</b>, on the <b class="name" style="color:#f09a86">Reactor</b>, with the <b class="name" style="color:#ff4d5e">red card</b>.');
	assert.match(markNames("See Dr. Halloran's Office"), />Dr\. Halloran&#39;s Office</);
	// everybody who wrote something is known by name
	for (let seed = 1; seed <= 30; seed++) for (const l of makeStation(makeRng(seed)).levels) for (const i of l.items) if (i.kind === "log" && !/^Safety/.test(i.title)) assert.match(markNames(i.title), /class="name"/, i.title);
});

test("no two stations tell the same: every story comes up, some of them seldom", () => {
	const seen = new Map<string, number>(), N = 120; let traps = 0, lore = 0, both = 0; const sets: Set<string>[] = [];
	for (let seed = 1; seed <= N; seed++) {
		const { levels } = makeStation(makeRng(seed * 13)), ids = levels.flatMap(l => l.tales ?? []).filter(t => t in SCENES), logs = levels.flatMap(l => l.items.flatMap(i => i.kind === "log" ? [i.text] : []));
		assert.equal(new Set(ids).size, ids.length, `seed ${seed}: twice`); sets.push(new Set(ids));
		for (const id of ids) seen.set(id, (seen.get(id) ?? 0) + 1);
		traps += TRAP_LOGS.filter(q => logs.includes(q[1])).length; lore += LORE.filter(q => logs.includes(q[1])).length;
		assert.ok((levels[0].tales ?? []).filter(t => t in SCENES).every(t => t === "ward" || t === "morgue" || t === "hoard" || SCENES[t as keyof typeof SCENES].calm), "quarantine");
		if (seed > 1) both += [...sets.at(-1)!].filter(id => sets.at(-2)!.has(id)).length / sets.at(-1)!.size;
	}
	console.log(`${Object.keys(SCENES).length} stories, ${(sets.reduce((n, q) => n + q.size, 0) / N).toFixed(1)} a station, ${Math.round(100 * both / (N - 1))}% of them also in the next one: ${JSON.stringify(Object.fromEntries([...seen].sort((a, b) => b[1] - a[1])))}`);
	for (const id of Object.keys(SCENES)) assert.ok(seen.get(id)! >= 3, `${id} never comes up`);
	assert.equal(lore, 3 * N); assert.ok(traps > N * 0.35 && traps < N * 0.65);
	// what the player has met before comes less often
	const known = new Set(["friend", "bait", "pet", "chess", "deserter"]); let old = 0, now = 0;
	for (let seed = 1; seed <= 60; seed++) { const count = (k?: Set<string>) => makeStation(makeRng(seed * 13), 1, k).levels.flatMap(l => l.tales ?? []).filter(t => known.has(t)).length; old += count(known); now += count(); }
	assert.ok(old < now * 0.6, `${old} of ${now}`);
	for (const q of [...LORE, ...TRAP_LOGS, ...Object.values(SCENES).flatMap(q => q.logs)]) { assert.ok(q[0].length + q[1].length < 312, q[1]); assert.match(markNames(q[0]), /class="name"/, q[0]); }
	for (const t of TRAP_LOGS) assert.doesNotMatch(t[1], /trap/i);
});
test("now and then a kitchen had a party: a ball, two notes, bottles, and coloured lamps for the plain ones", () => {
	let rooms = 0, parties = 0;
	for (let seed = 1; seed <= 120; seed++) {
		const { levels } = makeStation(makeRng(seed * 7));
		for (const l of levels) { rooms += l.rooms.filter(r => PARTY_ROOMS.includes(r.name)).length; if (l.disco === undefined) continue; parties++; assert.ok(!l.dark && PARTY_ROOMS.includes(l.rooms[l.disco].name)); assert.equal(l.items.filter(i => i.kind === "log" && PARTY_LOGS.some(([who, text]) => i.title === who && i.text === text.replaceAll("{room}", l.rooms[l.disco!].name))).length, 2); }
	}
	assert.ok(parties > 0 && parties < rooms * 0.1, `${parties} of ${rooms}`); console.log(`${parties} parties in ${rooms} kitchens of 120 stations`);
	for (const q of PARTY_LOGS) assert.ok(q[0].length + q[1].length < 312, q[1]);
});
test("puddles lie on open floor, off the lines and away from old fires", () => {
	let n = 0; for (let seed = 1; seed <= 30; seed++) for (const l of makeStation(makeRng(seed * 7)).levels) for (const q of l.wet ?? []) { n++; assert.equal(tile(l, q.x, q.y), FLOOR); assert.ok(!l.cover.some(c => same(c, q)) && !l.fires?.some(f => Math.hypot(f.x - q.x, f.y - q.y) < 3)); }
	assert.ok(n > 100, `${n}`);
});
