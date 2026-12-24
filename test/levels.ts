import assert from "node:assert/strict";
import { test } from "node:test";
import { makeLevel, makeRng } from "../src/core/gen.ts";
import { coverAt, doorAt, flood, idx, same } from "../src/core/grid.ts";
import { DIRS, type Color, type Pos } from "../src/core/types.ts";

export const levels = (deck: number) => test(`1000 levels of deck ${deck}: every card is reachable without its own lock, and the lift with both`, () => {
	for (let seed = 1; seed <= 1000; seed++) {
		const l = makeLevel(makeRng(seed * 7919), deck), at = (p: Pos) => idx(l, p.x, p.y), msg = `deck ${deck} seed ${seed}`;
		const reach = (have: Color[]) => flood(l, l.start, (x, y) => !coverAt(l, x, y) && !same(l.terminal, { x, y }) && !(doorAt(l, x, y)?.lock && !have.includes(doorAt(l, x, y)!.lock!)));
		const card = (c: Color) => l.items.find(i => i.kind === "card" && i.color === c)!;
		const none = reach([]), red = reach(["red"]), all = reach(["red", "blue"]);
		assert.ok(none[at(card("red"))] > 0, msg + " red card");
		assert.ok(none[at(card("blue"))] < 0, msg + " blue card must need the red lock");
		assert.ok(red[at(card("blue"))] > 0, msg + " blue card");
		assert.ok(red[at(l.exit)] < 0, msg + " exit must need the blue lock");
		assert.ok(all[at(l.exit)] > 0, msg + " exit");
		for (const i of l.items) assert.ok(all[at(i)] >= 0, msg + " item " + i.kind);
		assert.ok(DIRS.some(([dx, dy]) => none[at({ x: l.terminal.x + dx, y: l.terminal.y + dy })] >= 0), msg + " console");
		assert.ok(l.actors.some(a => a.kind === "turret") && l.actors.some(a => a.kind === "camera"), msg + " turret and camera");
		assert.equal(new Set([...l.items, ...l.cover, ...l.actors, l.terminal].map(at)).size, l.items.length + l.cover.length + l.actors.length + 1, msg + " two things on one cell");
		for (const s of l.stripes) assert.ok(s.path.length > 5, msg + " stripe " + s.to);
		assert.equal(new Set(l.rooms.map(r => r.name)).size, l.rooms.length, msg + " room names");
	}
});
