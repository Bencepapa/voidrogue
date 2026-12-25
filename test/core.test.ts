import assert from "node:assert/strict";
import { test } from "node:test";
import { act, aim, damageOf, danger, hitOnPlayer, liftTo, look, nameOf, newGame, objective, threats, visible } from "../src/core/game.ts";
import { makeActor, makeRng } from "../src/core/gen.ts";
import { ENEMIES } from "../src/core/text.ts";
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
	Object.assign(l, { cover: [], items: [], actors: [], doors: [], stripes: [], lifts: [], pod: null, terminal: { x: 1, y: 1, used: false } });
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
	for (let i = 0; i < 5; i++) act(g, { type: "wait" });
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

/** the lift that leads to another deck, and the player put beside it */
function beside(g: Game, to: number) {
	const x = g.level.lifts.find(x => x.to === to)!; g.level.actors = []; g.level.cover = [];
	g.p.x = x.x; g.p.y = x.y + 1; look(g);
	return x;
}
test("lifts lead both ways, and a deck stays as you left it", () => {
	const g = newGame(12); beside(g, 1);
	const item = g.level.items[0], n = g.level.items.length; g.level.items.shift(); assert.ok(item);
	const seen = g.explored.filter(Boolean).length;
	act(g, { type: "move", dx: 0, dy: -1 });
	assert.equal(g.deck, 1); assert.equal(g.decks[1], null); assert.ok(g.decks[0]);
	assert.ok(same(g.p, g.level.lifts.find(x => x.to === 0)!), "you stand in the lift you came with");
	act(g, { type: "lift" });
	assert.equal(g.deck, 0); assert.equal(g.level.items.length, n - 1); assert.ok(g.explored.filter(Boolean).length >= seen);
	assert.equal(g.level.actors.length, 0, "nobody moves in at once");
	act(g, { type: "lift" }); g.turn += 200; act(g, { type: "lift" });
	assert.ok(g.level.actors.length > 0, "but after a long time somebody does");
});
test("whoever stands in the lift makes room", () => {
	const g = newGame(12); beside(g, 1); act(g, { type: "move", dx: 0, dy: -1 }); act(g, { type: "lift" });
	const there = g.decks[1]!.level, x = there.lifts.find(x => x.to === 0)!;
	there.actors.push({ id: 900, kind: "trooper", x: x.x, y: x.y, hp: 9, max: 9, dir: 0, home: 0, state: "idle", t: 0, goal: null });
	act(g, { type: "lift" });
	const a = g.level.actors.find(a => a.id === 900)!; assert.ok(!same(a, g.p) && tile(g.level, a.x, a.y) !== WALL);
});
test("cards are kept from deck to deck, and one orange card opens every vault", () => {
	const g = newGame(12); g.p.cards = ["orange"]; beside(g, 1); act(g, { type: "move", dx: 0, dy: -1 });
	assert.deepEqual(g.p.cards, ["orange"]);
	const h = hall(); h.p.cards = ["orange"]; h.level.tiles[idx(h.level, 6, 5)] = 2; h.level.doors.push({ x: 6, y: 5, open: 0, lock: "orange" }); look(h);
	assert.equal(h.facts.find(f => f.color === "orange")!.doors.length, 1);
	act(h, { type: "move", dx: 1, dy: 0 });
	assert.equal(h.p.x, 6); assert.deepEqual(h.facts.find(f => f.color === "orange")!.doors, []); assert.ok(!h.facts.find(f => f.color === "orange")!.opened);
});
test("the objective names the lift to take", () => {
	const g = newGame(12); g.facts[0].opened = true; g.facts[1].card = { room: "X", deck: 6 };
	assert.equal(objective(g).deck, 6); assert.equal(liftTo(g, 6)!.to, 1); assert.match(objective(g).text, /lift to Concourse/);
});

test("a turret sees only its cone, cannot turn while it cools, and one strike from behind ends it", () => {
	const g = hall(), t = foe(g, "turret", 12, 5, 2);
	for (let i = 0; i < 12; i++) act(g, { type: "wait" });
	assert.equal(g.p.shield, 36, "it never looks this way");
	t.state = "cool"; t.t = 3; t.dir = 2;
	act(g, { type: "wait" }); act(g, { type: "wait" }); assert.equal(t.dir, 2);
	g.p.x = 11; act(g, { type: "move", dx: 1, dy: 0 });
	assert.equal(t.state, "off"); for (let i = 0; i < 5; i++) act(g, { type: "wait" });
	assert.equal(g.p.shield, 36);
	// a repair drone brings it back
	foe(g, "mender", 14, 5); for (let i = 0; i < 3; i++) act(g, { type: "wait" });
	assert.notEqual(t.state, "off");
});
test("spit and leaps hit the marked cell only", () => {
	for (const kind of ["spitter", "stalker"] as const) for (const stay of [true, false]) {
		const g = hall(), a = foe(g, kind, 9, 5); a.state = "hunt"; a.goal = { x: 5, y: 5 };
		act(g, { type: "wait" }); assert.equal(a.state, "aim"); assert.deepEqual(a.mark, { x: 5, y: 5 }); assert.ok(danger(g).some(c => same(c, g.p)));
		act(g, stay ? { type: "wait" } : { type: "move", dx: 0, dy: 1 });
		assert.equal(g.p.shield < 36, stay, kind);
		if (kind === "spitter") assert.ok(g.level.pools!.length); else assert.ok(steps(a, g.p) <= 1);
	}
});
test("a rolling charge beeps for a turn, and takes its friends along", () => {
	const g = hall(), b = foe(g, "bomb", 6, 5); b.state = "hunt"; b.goal = { x: 5, y: 5 }; foe(g, "crawler", 7, 5);
	act(g, { type: "wait" }); assert.equal(b.state, "aim");
	act(g, { type: "move", dx: -1, dy: 0 });
	assert.deepEqual(g.level.actors.map(a => a.hp), [50 - 28]); assert.equal(g.p.shield, 36);
});
test("a wheelchair rolls ahead of you, bolted furniture takes no harm, a tank leaves acid", () => {
	const g = hall(), chair = { x: 6, y: 5, kind: "wheelchair" as const, hp: 14, max: 14 }, bed = { x: 9, y: 5, kind: "bed" as const, hp: 1, max: 1, fixed: true as const };
	g.level.cover = [chair, bed]; look(g);
	act(g, { type: "move", dx: 1, dy: 0 }); assert.equal(g.p.x, 6); assert.equal(chair.x, 7);
	act(g, { type: "move", dx: 1, dy: 0 }); act(g, { type: "move", dx: 1, dy: 0 }); assert.equal(g.p.x, 7, "the bed stops it"); assert.equal(chair.x, 8);
	act(g, { type: "fire", x: 8, y: 5 }); act(g, { type: "fire", x: 8, y: 5 }); assert.deepEqual(g.level.cover, [bed]);
	act(g, { type: "fire", x: 9, y: 5 }); assert.deepEqual(g.level.cover, [bed]);
	g.level.cover = [{ x: 10, y: 6, kind: "tank", hp: 5, max: 12 }]; act(g, { type: "fire", x: 10, y: 6 });
	assert.equal(g.level.cover.length, 0); assert.ok(g.level.pools!.some(q => same(q, { x: 10, y: 6 })));
});
test("a cantor stops the shield from recharging, and a strong one of a kind is stronger", () => {
	const g = hall(), c = foe(g, "cantor", 11, 5); c.state = "hunt"; g.p.shield = 10; g.p.calm = 9;
	for (let i = 0; i < 8; i++) act(g, { type: "wait" });
	assert.equal(g.p.shield, 10); assert.ok(g.p.energy < 20);
	const e = makeActor(1, "crawler", { x: 1, y: 1 }, 0, true); assert.ok(e.hp > ENEMIES.crawler.hp && damageOf(e) > ENEMIES.crawler.dmg && nameOf(e) !== ENEMIES.crawler.name);
});
test("gratings: a warning when you come in, then five at once, and a turn to see them", () => {
	const g = hall(); g.level.rooms = [{ id: 0, x: 0, y: 0, w: g.level.w, h: g.level.h, name: "Hall", zone: 0 }]; g.level.roomAt.fill(0);
	g.level.remains = [{ x: 14, y: 1, kind: "vent", dir: 4 }]; g.level.traps = [{ x: 9, y: 5, room: 0, vents: [{ x: 14, y: 3 }], kind: "crawler", n: 5 }];
	act(g, { type: "move", dx: 1, dy: 0 }); assert.ok(g.level.traps[0].heard && !g.level.traps[0].sprung); assert.ok(g.events.some(e => e.type === "cue" && e.what === "scratch"));
	act(g, { type: "move", dx: 1, dy: 0 });
	assert.ok(g.level.traps[0].sprung); assert.equal(g.level.actors.length, 5); assert.equal(g.p.shield, 36); assert.ok(g.level.actors.every(a => steps(a, g.p) > 1));
	act(g, { type: "wait" }); act(g, { type: "wait" }); act(g, { type: "wait" }); for (let i = 0; i < 4; i++) act(g, { type: "wait" }); assert.ok(g.p.shield < 36); assert.equal(g.level.actors.length, 5);
});
test("those in a trance do not mind you until you are beside one: then all wake", () => {
	const g = hall(), a = foe(g, "trooper", 9, 5), b = foe(g, "trooper", 11, 5); a.trance = b.trance = true;
	for (let i = 0; i < 6; i++) act(g, { type: "wait" });
	assert.equal(g.p.shield, 36); assert.equal(a.state, "idle");
	for (let i = 0; i < 3; i++) act(g, { type: "move", dx: 1, dy: 0 });
	assert.ok(!a.trance && !b.trance && a.state !== "idle" && b.state !== "idle");
});
