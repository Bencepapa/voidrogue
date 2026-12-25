import assert from "node:assert/strict";
import { test } from "node:test";
import { makeRng, makeStation } from "../src/core/gen.ts";
import { coverAt, doorAt, flood, idx, same } from "../src/core/grid.ts";
import { CHAIN, DECK_COUNT, HUB, QUARANTINE } from "../src/core/station.ts";
import { DECKS, PACKS } from "../src/core/text.ts";
import { DIRS, type Color, type Level, type Pos } from "../src/core/types.ts";

/**
 * Walks the finished station cell by cell, over all decks, and knows nothing of the plan behind it: which cells can be
 * reached with these cards alone? Lifts lead both ways.
 */
export function reach(levels: Level[], have: readonly Color[]) {
	const seen = levels.map(l => new Uint8Array(l.w * l.h)), queue: { deck: number; at: Pos }[] = [{ deck: 0, at: levels[0].start }], done = new Set<string>();
	for (let q; (q = queue.pop());) {
		const l = levels[q.deck], key = `${q.deck}:${q.at.x},${q.at.y}`;
		if (done.has(key)) continue;
		done.add(key);
		flood(l, q.at, (x, y) => !coverAt(l, x, y) && !same(l.terminal, { x, y }) && !(doorAt(l, x, y)?.lock && !have.includes(doorAt(l, x, y)!.lock!))).forEach((d, i) => { if (d >= 0) seen[q!.deck][i] = 1; });
		for (const x of l.lifts) if (seen[q.deck][idx(l, x.x, x.y)]) queue.push({ deck: x.to, at: levels[x.to].lifts.find(b => b.to === q!.deck)! });
	}
	return (deck: number, p: Pos) => !!seen[deck][idx(levels[deck], p.x, p.y)];
}

export const stations = (from: number, to: number) => test(`stations ${from} to ${to} can be finished, and no card lies behind its own lock`, () => {
	let turrets = 0, elsewhere = 0, back = 0, chain = 0;
	for (let seed = from; seed <= to; seed++) {
		const { levels, station } = makeStation(makeRng(seed * 7919)), msg = `seed ${seed}`, colors: Color[] = [...CHAIN, "orange"];
		assert.equal(levels.length, DECK_COUNT);
		const cards = levels.flatMap((l, deck) => l.items.flatMap(i => i.kind === "card" ? [{ deck, color: i.color, at: i as Pos }] : []));
		const locks = levels.flatMap((l, deck) => l.doors.flatMap(d => d.lock ? [{ deck, color: d.lock, at: d as Pos }] : []));
		assert.deepEqual(cards.map(c => c.color).sort(), [...colors].sort(), msg + " one card of each colour");
		for (const c of CHAIN) assert.equal(locks.filter(d => d.color === c).length, 1, msg + " one lock " + c);
		assert.ok(locks.filter(d => d.color === "orange").length >= 3, msg + " vaults");
		for (const [deck, l] of levels.entries()) assert.equal(new Set(l.doors.filter(d => d.lock).map(d => d.lock)).size, l.doors.filter(d => d.lock).length, `${msg} deck ${deck}: two locks of one colour`);

		// every card can be had with all doors of its own colour shut
		for (const c of cards) assert.ok(reach(levels, colors.filter(o => o !== c.color))(c.deck, c.at), `${msg}: the ${c.color} card needs its own lock`);
		// the boat needs its lock, and each lock of the chain matters: without its card there is no way out
		const pod = levels[HUB].pod!;
		for (const c of CHAIN) {
			let have: Color[] = [], more = true;
			while (more) { const can = reach(levels, have), next = cards.filter(k => k.color !== c && can(k.deck, k.at)).map(k => k.color); more = next.length > have.length; have = next; }
			assert.ok(!reach(levels, have)(HUB, pod), `${msg}: the way out does not need the ${c} card`);
		}
		// play it: take what can be reached, open what it opens
		const have: Color[] = [];
		for (;;) {
			const can = reach(levels, have), next = cards.filter(k => !have.includes(k.color) && can(k.deck, k.at));
			if (!next.length) break;
			for (const k of next) have.push(k.color);
		}
		assert.equal(have.length, colors.length, msg + " all cards"); 
		const all = reach(levels, have);
		assert.ok(all(HUB, pod), msg + " the lifeboat");
		assert.ok(reach(levels, ["red"])(HUB, levels[HUB].start) && !reach(levels, [])(HUB, levels[HUB].start), msg + " red opens quarantine");
		for (const c of CHAIN.slice(1)) { chain++; const card = cards.find(k => k.color === c)!, lock = locks.find(k => k.color === c)!; if (card.deck !== lock.deck) elsewhere++; }
		back += station.rides;

		for (const [deck, l] of levels.entries()) {
			const at = (p: Pos) => idx(l, p.x, p.y), m = `${msg} deck ${deck}`;
			assert.equal(l.name, DECKS[deck]);
			assert.equal(l.lifts.length === 0, false, m + " lifts");
			for (const x of l.lifts) assert.ok(levels[x.to].lifts.some(b => b.to === deck), m + " a lift leads back");
			for (const i of l.items) assert.ok(all(deck, i), `${m} item ${i.kind}`);
			for (const x of l.lifts) assert.ok(all(deck, x), m + " lift");
			assert.ok(DIRS.some(([dx, dy]) => all(deck, { x: l.terminal.x + dx, y: l.terminal.y + dy })), m + " console");
			assert.ok(l.actors.some(a => a.kind === "turret") && l.actors.some(a => a.kind === "camera"), m + " turret and camera");
			assert.equal(new Set([...l.items, ...l.cover, ...l.actors, l.terminal].map(at)).size, l.items.length + l.cover.length + l.actors.length + 1, m + " two things on one cell");
			for (const x of [...l.lifts, ...(l.pod ? [l.pod] : [])]) assert.ok(![...l.items, ...l.cover, ...l.actors, l.terminal].some(o => same(o, x)), m + " something in the lift");
			// each lift (and the lifeboat) is a closet of its own: one door, in the upper wall of a room, and nothing else beside it
			for (const x of [...l.lifts, ...(l.pod ? [l.pod] : [])]) {
				const door = doorAt(l, x.x, x.y + 1);
				assert.ok(door?.lift && !door.lock, m + " lift door"); assert.ok(l.tiles[idx(l, x.x, x.y + 2)] === 1, m + " in front of the lift");
				for (const [dx, dy] of [[-1, 0], [1, 0], [0, -1], [-1, 1], [1, 1], [-1, -1], [1, -1]]) assert.equal(l.tiles[idx(l, x.x + dx, x.y + dy)], 0, m + " lift wall");
			}
			// a turret can be reached from behind, and does not look at the door you come in by
			for (const a of l.actors) if (a.kind === "turret" && l.tiles[idx(l, a.x - 1, a.y)] === 1) { const [dx, dy] = DIRS[a.dir]; assert.ok(all(deck, { x: a.x - dx, y: a.y - dy }), `${m} behind the turret ${a.x},${a.y} dir ${a.dir} ${l.rooms[l.roomAt[idx(l, a.x, a.y)]]?.name}`); turrets++; }
			assert.ok(PACKS[deck][0][1].every(k => l.actors.some(a => a.kind === k)), m + " what lives here");
			for (const s of l.stripes) { assert.ok(s.path.length > 1, `${m} stripe ${s.to}`); assert.ok(s.lane < 3); }
			assert.ok(l.stripes.length > 0 || deck !== QUARANTINE, m + " no stripes");
			assert.equal(new Set(l.rooms.map(r => r.name)).size, l.rooms.length, m + " room names");
			// a hint for a lock never lies behind it
			for (const i of l.items) if (i.kind === "log" && i.clue) assert.ok(reach(levels, colors.filter(o => o !== i.clue!.color))(deck, i), `${m} the ${i.clue.color} hint is behind its lock`);
		}
	}
	const n = to - from + 1;
	console.log(`${n} stations: ${Math.round(100 * elsewhere / chain)}% of the cards on another deck than their lock, ${(back / n).toFixed(1)} lift rides at least`);
	assert.ok(turrets > n * 7, "turrets");
	assert.ok(elsewhere / chain > 0.6, "too few cards on other decks");
});
