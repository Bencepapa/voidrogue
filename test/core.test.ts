import assert from "node:assert/strict";
import { test } from "node:test";
import { act, aim, hitOnPlayer, look, newGame, threats, visible } from "../src/core/game.ts";
import { makeRng } from "../src/core/gen.ts";
import { coverAt, doorAt, flood, idx, line, path, same, sees, steps, tile } from "../src/core/grid.ts";
import { DIRS, FLOOR, WALL, type Action, type Actor, type Color, type Game, type Level, type Pos } from "../src/core/types.ts";

test("sight and cover lines are the same both ways", () => {
	const r = makeRng(5);
	for (let i = 0; i < 2000; i++) {
		const a = { x: r.int(20), y: r.int(20) }, b = { x: r.int(20), y: r.int(20) };
		assert.deepEqual(line(a, b), line(b, a).reverse());
		assert.equal(line(a, b).length, steps(a, b) + 1);
	}
});

/** an empty hall with the player at 5,5 */
function hall(): Game {
	const g = newGame(1), l: Level = g.level;
	l.w = 20; l.h = 11; l.tiles = Array.from({ length: 220 }, (_, i) => i % 20 === 0 || i % 20 === 19 || i < 20 || i >= 200 ? WALL : FLOOR);
	Object.assign(l, { cover: [], items: [], actors: [], doors: [], stripes: [], exit: { x: 18, y: 9 }, terminal: { x: 1, y: 1, used: false } });
	g.explored = new Array(220).fill(0); g.p.x = 5; g.p.y = 5; look(g);
	return g;
}
const foe = (g: Game, kind: Actor["kind"], x: number, y: number, dir = 6): Actor => {
	const a: Actor = { id: 1, kind, x, y, hp: 50, max: 50, dir: dir as Actor["dir"], home: dir as Actor["dir"], state: "idle", t: 0, goal: null };
	g.level.actors.push(a); look(g); return a;
};

test("a turret aims, fires three shots and cools; cover halves the hits and wears out", () => {
	const g = hall(), t = foe(g, "turret", 12, 5);
	g.level.cover.push({ x: 6, y: 5, kind: "crate", hp: 30, max: 30 });
	act(g, { type: "wait" }); assert.equal(t.state, "aim"); assert.equal(g.p.shield, 36);
	act(g, { type: "wait" }); assert.equal(t.state, "cool");
	assert.equal(g.p.shield, 36 - 3 * 6); assert.equal(g.level.cover[0].hp, 30 - 3 * 6);
	act(g, { type: "wait" }); act(g, { type: "wait" }); act(g, { type: "wait" }); act(g, { type: "wait" });
	assert.equal(g.level.cover.length, 0, "the crate holds for exactly two bursts");
});

test("a turret is armoured in front and open at the back", () => {
	const g = hall(); foe(g, "turret", 12, 5, 6);
	assert.equal(aim(g, { x: 12, y: 5 }).hits[0].dmg, 5);
	g.p.x = 15; look(g);
	assert.equal(aim(g, { x: 12, y: 5 }).hits[0].dmg, 20);
});

test("wetware does what its text says", () => {
	const g = hall(), from = { x: 12, y: 5 };
	assert.equal(hitOnPlayer(g, from, 20).dmg, 20);
	g.p.moved = true; assert.equal(hitOnPlayer(g, from, 20).dmg, 15);
	g.p.on = "surge"; assert.equal(hitOnPlayer(g, from, 20).dmg, 10);
	g.p.wares = ["aegis", "surge"]; g.p.on = null;
	act(g, { type: "ware", id: "surge" });
	act(g, { type: "wait" }); assert.equal(g.turn, 0); act(g, { type: "wait" }); assert.equal(g.turn, 1); assert.equal(g.p.energy, 18);
	act(g, { type: "ware", id: "aegis" }); foe(g, "skitter", 6, 5).state = "hunt";
	act(g, { type: "wait" }); assert.equal(g.p.shield, 30, "11 damage costs 6 shield");
});

test("the laser goes through everybody and over cover, twice", () => {
	const g = hall(); foe(g, "trooper", 9, 5); foe(g, "trooper", 12, 5); g.level.cover.push({ x: 8, y: 5, kind: "crate", hp: 30, max: 30 });
	g.p.weapons.push({ id: "laser", mk: 1, ammo: 2 }); g.p.hand = 1;
	const s = aim(g, { x: 9, y: 5 });
	assert.deepEqual(s.hits.map(h => h.dmg), [25, 25]);
	act(g, { type: "fire", x: 9, y: 5 }); act(g, { type: "fire", x: 9, y: 5 });
	assert.equal(g.p.weapons[1].ammo, 0); assert.equal(aim(g, { x: 9, y: 5 }).ok, false);
});

test("a skitter cannot open a door, a trooper can", () => {
	for (const [kind, through] of [["skitter", false], ["trooper", true]] as const) {
		const g = hall(), l = g.level;
		for (let y = 1; y < 10; y++) l.tiles[idx(l, 9, y)] = WALL;
		l.tiles[idx(l, 9, 5)] = 2; l.doors.push({ x: 9, y: 5, open: 0, lock: null }); look(g);
		const a = foe(g, kind, 13, 5); a.state = "hunt"; a.goal = { x: 5, y: 5 };
		let passed = false;
		for (let i = 0; i < 12; i++) { act(g, { type: "wait" }); passed ||= l.doors[0].open > 0; }
		assert.equal(passed, through, kind);
	}
});

test("two turns in a camera's light raise the alarm", () => {
	const g = hall(), c = foe(g, "camera", 5, 0, 4); g.level.start = { x: 17, y: 5 };
	act(g, { type: "wait" }); assert.equal(g.suspicion, 1); assert.equal(g.alarm, 0);
	act(g, { type: "wait" }); assert.ok(g.alarm > 0); assert.equal(g.level.actors.length, 3); assert.ok(c);
});

test("a game saved as JSON goes on the same way", () => {
	const g = newGame(77), r = makeRng(3), acts: Action[] = Array.from({ length: 200 }, () => { const [dx, dy] = r.pick(DIRS); return { type: "move", dx, dy }; });
	acts.slice(0, 100).forEach(a => act(g, a));
	const copy: Game = JSON.parse(JSON.stringify(g));
	acts.slice(100).forEach(a => { act(g, a); act(copy, a); });
	assert.deepEqual(JSON.parse(JSON.stringify(copy)), JSON.parse(JSON.stringify(g)));
});

test("what you see, you can shoot", () => {
	const g = newGame(4); assert.ok(visible(g, g.p)); assert.ok(sees(g.level, g.p, g.p));
});

test("a brute tears out a door; the wreck is remembered and saved", () => {
	const g = hall(), l = g.level;
	for (let y = 1; y < 10; y++) l.tiles[y * 20 + 10] = y === 5 ? 2 : WALL;
	l.doors.push({ x: 10, y: 5, open: 0, lock: null });
	const b = foe(g, "brute", 11, 5); b.state = "hunt"; b.goal = { x: 5, y: 5 };
	for (let i = 0; i < 4 && l.doors.length; i++) act(g, { type: "wait" });
	assert.equal(l.doors.length, 0); assert.equal(tile(l, 10, 5), FLOOR);
	assert.deepEqual(JSON.parse(JSON.stringify(g)).level.broken, [{ x: 10, y: 5, dir: 6 }]);
});
