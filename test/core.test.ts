import { readFileSync } from "node:fs";
import { shipBay } from "../src/core/shipbay.ts";
import { breathless, shutter, sill } from "../src/core/bay.ts";
import assert from "node:assert/strict";
import { test } from "node:test";
import { enterDeck, strikes, act, aim, fells, HEAT, spray, damageOf, danger, hitOnActor, hitOnPlayer, liftTo, knowsWay, look, nameOf, newGame, objective, shieldWait, threats, toss, visible, rush, hoist, craneAt, entrance, epitaph, stepOut } from "../src/core/game.ts";
import { makeActor, makeRng, makeStation, mix } from "../src/core/gen.ts";
import { COMMON, jets, reflected, WORKS } from "../src/core/works.ts";
import { trialGame } from "../src/core/trial.ts";
import { foundOf, HINTS, knows, SECRETS } from "../src/core/secrets.ts";
import { DRAWER_LOGS, HOLDS, STASH_LOGS } from "../src/core/loot.ts";
import { markNames } from "../src/names.ts";
import { keysOf } from "../src/core/pages.ts";
import { ENEMIES, PACKS, SINCE } from "../src/core/text.ts";
import { coverAt, doorAt, flood, idx, line, low, path, same, sees, steps, tile } from "../src/core/grid.ts";
import { litAt } from "../src/core/lamps.ts";
import { DIRS, DOOR, FLOOR, WALL, type Action, type Actor, type ActorKind, type Color, type Game, type Level, type Pos } from "../src/core/types.ts";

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
	Object.assign(l, { cover: [], items: [], actors: [], doors: [], stripes: [], lifts: [], pod: null, fuses: undefined, pipes: undefined, terminal: { x: 1, y: 1, used: false } });
	g.explored = new Array(220).fill(0); g.p.x = 5; g.p.y = 5; g.p.shield = g.p.maxShield = 36; look(g);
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
	g.p.on = ["surge"]; assert.equal(hitOnPlayer(g, from, 20).dmg, 10);
	g.p.wares = ["aegis", "surge"]; g.p.on = [];
	act(g, { type: "ware", id: "surge" });
	act(g, { type: "wait" }); assert.equal(g.turn, 0); act(g, { type: "wait" }); assert.equal(g.turn, 1); assert.equal(g.p.energy, 17);
	act(g, { type: "ware", id: "surge" });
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
	act(g, { type: "wait" }); assert.ok(g.alarm > 0); assert.equal(g.level.actors.length, 1); const rings = () => g.events.some(e => e.type === "cue" && e.what === "bell"); assert.ok(g.level.coming && !rings());
	// (the bell tells that they are there, not that they were called)
	for (let i = 0; i < 3; i++) { assert.ok(!rings()); act(g, { type: "wait" }); }
	assert.ok(rings()); assert.equal(g.level.actors.length, 3); assert.ok(c);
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
	assert.ok(g.events.some(e => e.type === "impact" && e.kind === "door" && e.at.x === 10 && e.at.y === 5));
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
	assert.equal(objective(g).deck, 6); assert.equal(liftTo(g, 6)!.to, 1); assert.match(objective(g).text, /You do not know the way there yet/); assert.ok(!knowsWay(g, 1));
	// (once you have seen the way to the lift, it is named; the decks beyond stay unknown)
	g.facts[1].card = { room: "X", deck: 1 }; g.p.cards = ["red", "blue", "green", "violet", "white"]; g.explored.fill(1); assert.ok(knowsWay(g, 1)); assert.match(objective(g).text, /lift to Concourse/); assert.ok(!knowsWay(g, 6));
	g.p.cards = []; const l = g.level, x = l.lifts[0]; for (const d of l.doors) if (steps(d, x) > 1) d.lock = "violet"; assert.ok(!knowsWay(g, 1), "a lock without its card is no way");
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
	// a specimen tank leaves acid, or somebody who was not dead: about as often the one as the other
	const empty = hall(), again = () => structuredClone(empty); let acid = 0, alive = 0;
	for (let seed = 1; seed <= 60; seed++) {
		const h = again(); h.rng = seed * 7919; h.level.cover = [{ x: 10, y: 6, kind: "tank", hp: 5, max: 12 }]; look(h); act(h, { type: "fire", x: 10, y: 6 }); assert.equal(h.level.cover.length, 0);
		if (h.level.pools?.some(q => same(q, { x: 10, y: 6 }))) acid++; if (h.level.actors.length) { alive++; assert.equal(h.level.actors.length, 1); }
	}
	assert.equal(acid + alive, 60); assert.ok(alive > 15 && acid > 15, `${alive} of 60`);
	// and once in about twenty times it bursts when you come near, each time anew, but never in quarantine
	const comes = (deck: number) => { let n = 0; for (let seed = 1; seed <= 400; seed++) { const h = again(); h.deck = deck; h.rng = seed * 104729; h.level.cover = [{ x: 8, y: 5, kind: "tank", hp: 12, max: 12 }]; look(h); act(h, { type: "move", dx: 1, dy: 0 }); n += h.level.actors.length; } return n; };
	const n = comes(2); assert.ok(n >= 8 && n <= 36, `${n} of 400`); assert.equal(comes(0), 0);
});
test("the shotgun throws back who stands beside you, and he loses his turn; not the big ones, and not from farther off", () => {
	const shot = (kind: ActorKind, far: number) => { const g = hall(); g.p.weapons = [{ id: "shotgun", mk: 1, ammo: 9 }]; g.p.hand = 0; const a = foe(g, kind, g.p.x + far, g.p.y); a.hp = a.max = 200; a.state = "hunt"; a.goal = { x: g.p.x, y: g.p.y }; look(g); const hp = g.p.hp + g.p.shield, at = a.x; act(g, { type: "fire", x: a.x, y: a.y }); return { by: a.x - at, lost: hp - g.p.hp - g.p.shield, g }; };
	for (const kind of ["stalker", "trooper", "robot"] as const) { const s = shot(kind, 1); assert.equal(s.by, 1, kind); assert.equal(s.lost, 0, kind); assert.ok(knows(s.g, "shotgun.push")); }
	assert.ok(shot("brute", 1).by <= 0); assert.ok(shot("stalker", 2).by <= 0);
});
test("the test deck has every special room, no lock, and all of it is on the map", () => {
	const g = trialGame(), l = g.level; assert.deepEqual(new Set(l.works!.map(w => w.kind)), new Set(COMMON));
	assert.ok(l.disco !== undefined && l.rooms.some(r => r.name === "Cold Store") && l.cover.some(c => c.kind === "tank") && l.traps?.length); assert.ok(!l.doors.some(d => d.lock) && g.explored.every(Boolean));
	for (let i = 0; i < 5; i++) act(g, { type: "wait" });
});
test("a puddle beside a fire boils away, and nobody sees through its steam for a while; the shotgun holds twelve", () => {
	const g = hall(); g.level.wet = [{ x: 8, y: 5, size: 1.5, seed: 1 }, { x: 14, y: 5, size: 2, seed: 1 }]; look(g);
	act(g, { type: "wait" }); assert.equal(g.level.wet!.length, 2);
	g.level.pools = [{ x: 9, y: 5, t: 9, fire: true }]; act(g, { type: "wait" });
	assert.deepEqual(g.level.wet!.map(q => q.x), [14]); assert.ok(g.level.clouds!.some(q => same(q, { x: 8, y: 5 })));
	for (let i = 0; i < 9; i++) act(g, { type: "wait" }); assert.equal(g.level.clouds!.length, 0);
	g.p.weapons.push({ id: "shotgun", mk: 1, ammo: 5 }); for (const ammo of [11, 12]) { g.level.items = [{ kind: "shells", x: g.p.x + 1, y: g.p.y }]; act(g, { type: "move", dx: 1, dy: 0 }); assert.equal(g.p.weapons.at(-1)!.ammo, ammo); }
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

test("only the ladders lead into the pit and out, and whoever is above has its edge for cover", () => {
	const g = hall(), l = g.level;
	l.pit = { x: 7, y: 4, w: 4, h: 3, ladders: [{ x: 8, y: 4, dir: 0 }, { x: 10, y: 5, dir: 2 }] };
	g.p.x = 6; g.p.y = 5;
	assert.equal(act(g, { type: "move", dx: 1, dy: 0 }), false); assert.equal(act(g, { type: "move", dx: 1, dy: 1 }), false);
	assert.match(g.msgs[g.msgs.length - 1].text, /ladder/);
	const way = path(l, g.p, { x: 7, y: 5 }, () => true);
	assert.ok(way.some((c, i) => i && same(way[i - 1], { x: 8, y: 3 }) && same(c, { x: 8, y: 4 })), "by the ladder");
	const a = foe(g, "trooper", 9, 5);
	assert.equal(hitOnActor(g, a, 10).dmg, 10); assert.equal(hitOnPlayer(g, a, 10).dmg, 5);
	g.p.x = 8; g.p.y = 3; g.p.moved = false; act(g, { type: "move", dx: 0, dy: 1 }); assert.ok(low(l, g.p.x, g.p.y));
	// what rolls stays above, what bites comes down after you
	for (const [kind, comes] of [["brute", true], ["skitter", true]] as const) {
		l.actors = []; g.p.x = 9; g.p.y = 6; g.p.hp = 9000;
		const b = foe(g, kind, 14, 5); b.hp = b.max = 900;
		let down = false;
		for (let i = 0; i < 30; i++) { act(g, { type: "wait" }); down ||= low(l, b.x, b.y); assert.ok(comes || g.p.hp === 9000 || kind !== "brute"); }
		assert.equal(down, comes, kind);
	}
});

test("every station has a pit with two ladders you can reach, and floor all round it", () => {
	let pits = 0;
	for (let seed = 1; seed <= 60; seed++) {
		const l = makeStation(makeRng(seed)).levels[3], q = l.pit;
		if (!q) continue;
		pits++;
		const r = l.rooms[l.roomAt[idx(l, q.x, q.y)]], d = flood(l, l.start, (x, y) => !coverAt(l, x, y) && !same(l.terminal, { x, y }));
		assert.equal(r.name, "Crane Pit");
		for (let y = q.y - 1; y <= q.y + q.h; y++) for (let x: number = q.x - 1; x <= q.x + q.w; x++) assert.equal(tile(l, x, y), FLOOR);
		assert.equal(q.ladders.length, 2);
		for (const c of q.ladders) { assert.ok(low(l, c.x, c.y) && !low(l, c.x + DIRS[c.dir][0], c.y + DIRS[c.dir][1])); for (const k of [0, 1]) assert.ok(d[idx(l, c.x + DIRS[c.dir][0] * k, c.y + DIRS[c.dir][1] * k)] >= 0, `ladder, seed ${seed}`); }
		assert.ok(l.items.some(i => low(l, i.x, i.y))); assert.ok(l.actors.every(a => a.kind !== "brute" || !low(l, a.x, a.y)));
	}
	console.log(`${pits} of 60 stations have the pit`); assert.ok(pits > 55);
});

const hunting = (a: Actor) => { a.state = "hunt"; a.goal = { x: 5, y: 5 }; return a; };
test("a rewired husk gets up once, unless it is finished on the floor", () => {
	const g = hall(), a = foe(g, "rewired", 9, 5); a.hp = 5;
	act(g, { type: "fire", x: 9, y: 5 });
	assert.ok(a.down && a.state === "off" && g.level.actors.includes(a)); assert.equal(g.kills, 1); assert.ok(!threats(g).includes(a)); assert.match(g.msgs.at(-1)!.text, /^Rewired husk falls\.$/, "it does not say dead");
	for (let i = 0; i < 9 && a.down; i++) act(g, { type: "wait" });
	assert.ok(!a.down && (a.state as string) === "hunt" && a.hp === 10);
	a.hp = 5; act(g, { type: "fire", x: a.x, y: a.y }); assert.ok(!g.level.actors.includes(a), "the second time it stays down");
	const b = foe(g, "rewired", 6, 5); Object.assign(b, { again: true, down: 5, state: "off", hp: 1 });
	b.down = 1; act(g, { type: "move", dx: 1, dy: 0 }); assert.ok(g.p.x === b.x && b.down, "you stand on it: it waits");
	act(g, { type: "move", dx: -1, dy: 0 }); b.down = 5; b.state = "off"; b.hp = 1; act(g, { type: "fire", x: 6, y: 5 }); assert.ok(!g.level.actors.includes(b), "one shot on purpose"); assert.equal(g.kills, 1);
	// a cantor starts it sooner
	const c = foe(g, "rewired", 14, 8), k = foe(g, "cantor", 15, 9); k.id = 9; Object.assign(c, { again: true, down: 6, state: "off", hp: 1 });
	for (let i = 0; i < 3; i++) act(g, { type: "wait" }); assert.ok(!c.down);
});
test("a husk that only looks dead waits until you have been beside it", () => {
	const g = hall(), a = foe(g, "rewired", 12, 5); Object.assign(a, { down: 1, again: true, feign: true, state: "off", hp: 1 });
	for (let i = 0; i < 9; i++) act(g, { type: "wait" }); assert.ok(a.down && a.feign);
	g.p.x = 11; act(g, { type: "wait" }); assert.ok(a.down && !a.feign); for (let i = 0; i < 6 && a.down; i++) act(g, { type: "wait" }); assert.equal(a.state, "hunt");
	const b = foe(g, "rewired", 15, 5); Object.assign(b, { down: 1, again: true, feign: true, state: "off", hp: 1 }); g.level.actors = [b]; act(g, { type: "fire", x: 15, y: 5 }); assert.deepEqual(g.level.actors, [], "a shot in time");
});
test("a queen calls the eggs near her, and only those", () => {
	const g = hall(), q = foe(g, "queen", 13, 5), near = foe(g, "egg", 14, 7), far = foe(g, "egg", 3, 8); near.id = 2; far.id = 3; near.hp = far.hp = 6;
	for (let i = 0; i < 4; i++) { act(g, { type: "wait" }); assert.equal(g.level.actors.length, 3, "nothing without her"); if (q.state !== "idle") break; }
	for (let i = 0; i < 6; i++) act(g, { type: "wait" });
	assert.ok(!g.level.actors.includes(near) && g.level.actors.some(a => a.kind === "crawler")); assert.ok(g.level.actors.includes(far) && far.state === "idle");
});
test("under a controller robots fire without a pause, sentries cool faster, and those in store start up", () => {
	const shots = (led: boolean) => { const g = hall(); g.p.hp = g.p.maxHp = 9000; hunting(foe(g, "robot", 11, 5)); if (led) hunting(foe(g, "controller", 13, 5)).id = 2; let n = 0; for (let i = 0; i < 12; i++) { act(g, { type: "wait" }); if (g.events.some(e => e.type === "shot")) n++; } return n; };
	assert.ok(shots(true) > shots(false), `${shots(true)} and ${shots(false)}`);
	const g = hall(), c = hunting(foe(g, "controller", 13, 5)), a = foe(g, "robot", 14, 8), b = foe(g, "robot", 15, 8), far = foe(g, "robot", 3, 9); [c, a, b, far].forEach((x, i) => { x.id = i + 1; });
	for (const x of [a, b, far]) { x.dormant = true; x.state = "off"; }
	assert.ok(!threats(g).includes(a));
	act(g, { type: "wait" }); assert.equal([a, b, far].filter(x => x.dormant).length, 2, "one a turn");
	act(g, { type: "wait" }); assert.ok(!a.dormant && !b.dormant && far.dormant);
	// beside one that is off: pull its cell
	g.p.x = 4; g.p.y = 8; act(g, { type: "move", dx: -1, dy: 1 }); assert.ok(!g.level.actors.includes(far));
});
test("an override box turns a sentry round, from behind", () => {
	const g = hall(), t = foe(g, "turret", 7, 5, 2); g.p.overrides = 1; g.p.x = 6;
	const far = foe(g, "crawler", 16, 8); far.id = 8;
	act(g, { type: "move", dx: 1, dy: 0 }); assert.ok(t.state === "off" && !t.ally && Number(g.p.overrides) === 1, "first it is only off");
	act(g, { type: "move", dx: 1, dy: 0 }); assert.ok(far.state === "hunt", "its siren calls them"); g.level.actors = [t]; assert.ok(t.ally && g.p.overrides === 0 && !threats(g).includes(t));
	const a = hunting(foe(g, "trooper", 12, 5)); a.id = 2; a.hp = 30;
	for (let i = 0; i < 3; i++) act(g, { type: "wait" });
	assert.ok(!g.level.actors.includes(a), "it shoots the others"); assert.equal(act(g, { type: "move", dx: 1, dy: 0 }), false);
});
test("on a sealed deck the doors lock while something alien is in the room, and not for a robot", () => {
	const g = hall(), l = g.level; l.seal = true;
	l.roomAt = l.tiles.map((t, i) => t === FLOOR && i % 20 < 10 ? 0 : -1); l.tiles[5 * 20 + 10] = 2; l.doors = [{ x: 10, y: 5, open: 3, lock: null }];
	hunting(foe(g, "robot", 8, 8)); act(g, { type: "wait" }); assert.ok(!l.doors[0].sealed);
	const a = foe(g, "skitter", 8, 2); a.id = 2; act(g, { type: "wait" }); assert.ok(l.doors[0].sealed && !l.doors[0].open);
	l.actors = []; g.p.x = 9; g.p.y = 5; assert.equal(act(g, { type: "move", dx: 1, dy: 0 }), false);
	act(g, { type: "wait" }); assert.ok(!l.doors[0].sealed); assert.equal(act(g, { type: "move", dx: 1, dy: 0 }), true);
});
const wall = (x: number, fire?: true) => Array.from({ length: 9 }, (_, i) => ({ x, y: i + 1, ...(fire ? { t: 99, fire } : {}) }));
test("fire burns you and all that lives, machines less, and those beside it a little", () => {
	const g = hall(), l = g.level; l.fires = [{ x: 5, y: 5 }];
	act(g, { type: "wait" }); assert.equal(g.p.shield, 36 - HEAT.live); assert.ok(danger(g).some(q => q.fire));
	const h = hall(); h.level.pools = [{ x: 5, y: 6, t: 3, fire: true }]; act(h, { type: "wait" }); assert.equal(h.p.shield, 36 - HEAT.besideLive);
	const k = hall(); k.level.pools = [{ x: 12, y: 5, t: 9, fire: true }, { x: 12, y: 7, t: 9, fire: true }]; const a = foe(k, "rewired", 12, 5), b = foe(k, "robot", 12, 7); a.stun = b.stun = 9;
	act(k, { type: "wait" }); assert.equal(a.hp, 50 - HEAT.live); assert.equal(b.hp, 50 - HEAT.machine);
});
test("the simple ones walk through fire, the others round it, or wait until it is out", () => {
	const run = (kind: Actor["kind"], hp: number, fires: Pos[], turns = 7) => { const g = hall(); g.p.x = 2; g.p.hp = g.p.maxHp = 999; const a = hunting(foe(g, kind, 12, 5)); a.hp = a.max = hp; g.level.pools = fires as never; for (let i = 0; i < turns; i++) act(g, { type: "wait" }); return { a, g }; };
	assert.ok(run("rewired", 50, wall(8, true)).a.x < 8); assert.ok(run("robot", 50, wall(8, true), 14).a.x <= 12);
	assert.equal(run("skitter", 10, wall(8, true)).g.level.actors.length, 0, "it runs in and dies");
	assert.ok(run("queen", 10, wall(8, true), 20).a.x > 8, "she would die, so she waits"); assert.ok(run("queen", 90, wall(8, true), 20).a.x < 8, "she can take it");
	const round = run("queen", 90, wall(8, true).slice(0, 7), 26); assert.ok(round.a.x < 8 && round.a.hp > 90 - HEAT.live, "round the end of it, singed at most");
	const g = hall(), t = foe(g, "trooper", 12, 5); t.state = "aim"; g.level.pools = [{ x: 12, y: 5, t: 9, fire: true }]; act(g, { type: "wait" }); assert.ok(t.x !== 12 || t.y !== 5, "nobody clever stands in it");
});
test("fuel burns as one: from a shot, a dying robot, or a hit on you while you stand in it", () => {
	const spill = () => { const g = hall(); g.level.spills = [9, 10, 11, 12, 13].map(x => ({ x, y: 5 })); return g; };
	const g = spill(), s = aim(g, { x: 10, y: 5 }); assert.equal(s.fuel!.length, 5); assert.equal(act(g, { type: "fire", x: 10, y: 5 }), true); assert.equal(g.level.spills!.length, 0);
	assert.equal(g.level.pools!.filter(q => q.fire).length, 5); for (let i = 0; i < 6; i++) act(g, { type: "wait" }); assert.equal(g.level.pools!.length, 0, "out after six turns");
	const h = spill(), r = foe(h, "robot", 11, 5); r.hp = 1; r.stun = 9; h.p.weapons[0].id = "pistol"; act(h, { type: "fire", x: 11, y: 5 }); assert.ok(h.level.pools!.length > 3);
	const k = hall(); k.level.spills = [{ x: 5, y: 5 }, { x: 5, y: 6 }]; const t = foe(k, "trooper", 11, 5); t.state = "aim"; act(k, { type: "wait" }); assert.ok(k.level.pools!.some(q => q.fire && same(q, k.p))); assert.ok(k.p.shield >= 36 - 15, "and you have a turn to get out");
});
test("furniture burns for eight turns, sets fire to its neighbours now and then, and what holds fuel blows up a turn later", () => {
	const g = hall(), l = g.level; give(g, 1); l.cover = [{ x: 10, y: 5, kind: "crate", hp: 30, max: 30 }, { x: 11, y: 5, kind: "bed", hp: 1, max: 1, fixed: true }, { x: 10, y: 6, kind: "locker", hp: 34, max: 34 }];
	act(g, { type: "throw", id: "napalm", x: 10, y: 5 }); assert.ok(l.cover[0].lit && l.cover[1].lit && !l.cover[2].lit); assert.equal(l.pools!.filter(q => q.fire).length, 6);
	for (let i = 0; i < 8; i++) act(g, { type: "wait" }); assert.deepEqual(l.cover.map(c => c.kind), ["bed", "locker"]); assert.ok(l.cover[0].burnt && !l.cover[0].lit); assert.equal(l.pools!.length, 0);
	const h = hall(); give(h, 1); h.level.cover = [{ x: 11, y: 5, kind: "barrel", hp: 8, max: 8 }]; act(h, { type: "throw", id: "napalm", x: 10, y: 5 }); assert.equal(h.level.cover.length, 1); act(h, { type: "wait" }); assert.equal(h.level.cover.length, 0);
	let caught = 0; for (let i = 0; i < 200; i++) { const k = hall(); k.rng = i * 7919; k.level.cover = [{ x: 10, y: 5, kind: "crate", hp: 30, max: 30, lit: 8 }, { x: 11, y: 5, kind: "crate", hp: 30, max: 30 }]; for (let n = 0; n < 8; n++) act(k, { type: "wait" }); caught += Number(!!k.level.cover[0]?.lit || !k.level.cover.length); }
	assert.ok(caught > 100 && caught < 155, `${caught} of 200`);
});
test("what comes out of a duct into napalm does not get far", () => {
	const g = hall(), v = { x: 12, y: 1 }; g.hard = 3; g.p.hp = g.p.maxHp = 999; give(g, 2); g.level.traps = [{ ...v, room: 0, vents: [v], kind: "crawler", n: 0, sprung: true, more: 10 } as never]; g.p.x = 8; g.p.y = 5; look(g);
	let most = 0; for (let i = 0; i < 12; i++) { act(g, i === 0 || i === 6 ? { type: "throw", id: "napalm", x: 12, y: 1 } : { type: "wait" }); most = Math.max(most, g.level.actors.length); }
	assert.ok(g.kills >= 5, `${g.kills}`); assert.ok(most <= 3, `${most}`);
});
test("the cleaning robot mops up fuel and minds nobody", () => {
	const g = hall(); g.level.spills = [{ x: 10, y: 5 }, { x: 11, y: 5 }]; const a = foe(g, "cleaner", 14, 5); assert.equal(threats(g).length, 0);
	for (let i = 0; i < 40; i++) act(g, { type: "wait" }); assert.equal(g.level.spills.length, 0); assert.equal(g.p.shield, 36); assert.equal(a.state, "idle");
	a.x = 6; a.y = 5; act(g, { type: "move", dx: 1, dy: 0 }); assert.ok(g.p.x === 6 && a.x === 5, "it changes places with you");
});
test("cover shows that it took half: dust, and a word", () => {
	const g = hall(); g.level.cover = [{ x: 6, y: 5, kind: "crate", hp: 30, max: 30 }]; foe(g, "trooper", 12, 5).state = "aim"; act(g, { type: "wait" });
	assert.ok(g.events.some(e => e.type === "dust" && !e.hard && e.at.x === 6)); assert.ok(g.events.some(e => e.type === "float" && /-50%/.test(e.text)));
});
test("in smoke nobody sees far", () => {
	const g = hall(); g.level.smoke = true; const a = foe(g, "trooper", 12, 5); look(g);
	assert.ok(!visible(g, a)); for (let i = 0; i < 3; i++) { a.x = 12; a.y = 5; act(g, { type: "wait" }); } assert.notEqual(a.state, "aim");
	assert.ok(visible(g, { x: 9, y: 5 }));
});
test("every station has its nest, its stores, a sealed deck and loose ducts; hard has more of everything", () => {
	const count = [0, 0, 0], had = { queen: 0, store: 0, seal: 0, duct: 0, smoke: 0, fire: 0, box: 0 }, N = 40;
	for (const hard of [0, 1, 2] as const) for (let seed = 1; seed <= N; seed++) {
		const { levels } = makeStation(makeRng(seed), hard), all = levels.flatMap(l => l.actors);
		count[hard] += all.length;
		for (const l of levels) for (const a of l.actors) if (a.kind === "egg" || a.dormant) assert.ok(!l.items.some(i => same(i, a)));
		if (hard !== 1) continue;
		had.queen += +all.some(a => a.kind === "queen" && all.some(e => e.kind === "egg")); had.store += +all.some(a => a.dormant); had.seal += levels.filter(l => l.seal).length; had.duct += +levels.some(l => l.traps?.some(t => t.duct)); had.smoke += levels.filter(l => l.smoke).length; had.fire += levels.flatMap(l => l.fires ?? []).length; had.box += levels.flatMap(l => l.items).filter(i => i.kind === "override").length;
		assert.ok(!levels.some(l => l.smoke && l.dark));
	}
	console.log(JSON.stringify({ perStation: count.map(n => Math.round(n / N)), had, of: N }));
	assert.ok(count[0] < count[1] && count[1] < count[2]); assert.equal(had.seal, N); assert.ok(had.box >= 3 * N); assert.ok(had.queen > N * 0.8 && had.store > N * 0.8 && had.duct > N * 0.8 && had.smoke > N * 0.3 && had.smoke < N);
});

test("each deck brings only a few that you have not met: nobody comes before his deck, but for a nightmare", () => {
	for (const hard of [0, 1, 2] as const) for (let seed = 1; seed <= 30; seed++) makeStation(makeRng(seed * 7), hard).levels.forEach((l, d) => {
		for (const a of l.actors) assert.ok((SINCE[a.kind] ?? 0) <= d || a.feign, `${a.kind} on deck ${d + 1}, seed ${seed * 7}, ${hard}`);
		for (const t of l.traps ?? []) assert.ok((SINCE[t.kind] ?? 0) <= d, `${t.kind} in a trap on deck ${d + 1}`);
	});
	for (const [d, packs] of PACKS.entries()) for (const [, who] of packs) for (const k of who) assert.ok((SINCE[k] ?? 0) <= d, `${k} in the packs of deck ${d + 1}`);
});
test("the Overseer is stronger the harder it is, calls more, and has two sentries, well apart", () => {
	const at = (seed: number, hard: 0 | 1 | 2 | 3, choir = false) => { const { levels } = makeStation(makeRng(seed), hard, undefined, choir), l = levels.find(l => l.actors.some(a => a.kind === "overseer"))!, m = l.actors.find(a => a.kind === "overseer")!, r = l.roomAt[idx(l, m.x, m.y)]; return { m, guns: l.actors.filter(a => a.kind === "turret" && l.roomAt[idx(l, a.x, a.y)] === r), l }; };
	assert.deepEqual([at(1, 1).m.max, at(1, 2).m.max, at(1, 3).m.max, at(1, 3, true).m.max], [120, 120, 225, 300]);
	for (let seed = 1; seed <= 40; seed++) { const { guns, l } = at(seed, (seed % 4) as 0); assert.equal(guns.length, 2, `${seed}`); assert.ok(steps(guns[0], guns[1]) >= 3, `${seed}`); for (const t of guns) { const b = { x: t.x - DIRS[t.dir][0], y: t.y - DIRS[t.dir][1] }; assert.ok(tile(l, b.x, b.y) !== WALL && !l.cover.some(c => same(c, b)), `back of ${seed}`); } }
	const called = ([1, 2, 3] as const).map(hard => { const g = hall(), m = foe(g, "overseer", 13, 5); g.hard = hard; g.p.hp = g.p.maxHp = 9000; m.state = "hunt"; m.hp = 1; m.max = 100; act(g, { type: "wait" }); act(g, { type: "wait" }); return g.level.actors.length - 1; });
	assert.deepEqual(called, [4, 6, 8]);
});
test("the Overseer: his signal misses who steps off, he calls twice, holds the card, and the husks fall with him", () => {
	const g = hall(), l = g.level, m = foe(g, "overseer", 13, 5); Object.assign(m, { hp: 150, max: 150 }); g.p.hp = g.p.maxHp = 900;
	l.items.push({ kind: "card", color: "white", x: 5, y: 6 });
	act(g, { type: "wait" }); assert.equal(m.state, "hunt");
	act(g, { type: "wait" }); assert.equal(danger(g).length, 5);
	act(g, { type: "move", dx: 1, dy: 1 }); assert.equal(g.p.shield, 36, "one step aside is enough");
	for (let i = 0; i < 4 && (m.state as string) !== "aim"; i++) act(g, { type: "wait" });
	act(g, { type: "wait" }); assert.ok(g.p.shield < 36);
	g.p.x = 5; g.p.y = 5; act(g, { type: "move", dx: 0, dy: 1 }); assert.ok(!g.p.cards.includes("white"), "bound to him");
	m.hp = 90; for (let i = 0; i < 3; i++) act(g, { type: "wait" }); assert.equal(l.actors.filter(a => a.kind === "rewired").length, 2);
	m.hp = 40; for (let i = 0; i < 3; i++) act(g, { type: "wait" }); assert.ok(g.level.actors.some(a => a.kind === "controller") && m.calls === 2);
	m.hp = 1; Object.assign(m, { x: 9, y: 9 }); g.level.actors = g.level.actors.filter(a => a === m || (!same(a, m) && !line(g.p, m).some(c => same(c, a)))); look(g); act(g, { type: "fire", x: m.x, y: m.y });
	assert.ok(!g.level.actors.some(a => a.kind === "overseer" || a.kind === "rewired"));
	g.p.x = 4; g.p.y = 6; g.level.actors = []; act(g, { type: "move", dx: 1, dy: 0 }); assert.ok(g.p.cards.includes("white"));
	for (let seed = 1; seed <= 30; seed++) { const { levels } = makeStation(makeRng(seed)), at = levels.filter(l => l.actors.some(a => a.kind === "overseer")); assert.equal(at.length, 1); assert.ok(at[0].items.some(i => i.kind === "card" && i.color === "white")); }
});

const give = (g: Game, n: number) => { g.p.grenades = { frag: n, emp: n, smoke: n, napalm: n }; };
test("a frag: 75, 55, 35, cover halves it, and what is shown is what happens", () => {
	const g = hall(), [a, b, c, d] = [[10, 5], [11, 5], [12, 5], [13, 5]].map(([x, y], i) => { const f = foe(g, "brute", x, y); f.id = i + 1; f.hp = f.max = 500; return f; }); give(g, 2);
	const s = toss(g, "frag", a); assert.deepEqual(s.hits.map(h => h.dmg), [75, 55, 35]); assert.ok(!s.self);
	act(g, { type: "throw", id: "frag", x: 10, y: 5 }); assert.deepEqual([a, b, c, d].map(f => 500 - f.hp), [75, 55, 35, 0]); assert.equal(g.p.grenades!.frag, 1);
	const h = hall(), e = foe(h, "brute", 12, 5); e.hp = e.max = 500; h.level.cover = [{ x: 11, y: 5, kind: "crate", hp: 60, max: 60 }]; give(h, 1);
	act(h, { type: "throw", id: "frag", x: 10, y: 5 }); assert.equal(500 - e.hp, 18);
	assert.equal(act(h, { type: "throw", id: "frag", x: 10, y: 5 }), false, "none left");
	const k = hall(); give(k, 1); assert.ok(toss(k, "frag", { x: 7, y: 5 }).self); act(k, { type: "throw", id: "frag", x: 7, y: 5 }); assert.equal(k.p.shield, 1);
	assert.equal(toss(k, "emp", { x: 13, y: 5 }).why, "Too far");
});
test("an EMP stops machines for 6 turns, husks for 2, ends a husk on the floor, and costs you your shield", () => {
	const g = hall(), t = foe(g, "turret", 10, 5, 6), r = hunting(foe(g, "robot", 11, 7)), h = hunting(foe(g, "trooper", 12, 4)), d = foe(g, "rewired", 9, 7); [t, r, h, d].forEach((x, i) => { x.id = i + 1; }); Object.assign(d, { again: true, down: 5, state: "off", hp: 1 }); give(g, 2);
	t.state = "aim"; t.goal = { x: 5, y: 5 };
	act(g, { type: "throw", id: "emp", x: 11, y: 5 });
	assert.ok(!g.level.actors.includes(d)); assert.equal(g.p.shield, 36); assert.equal(t.stun, 6); assert.equal(h.stun, 2);
	g.level.actors = [t, r];
	for (let i = 0; i < 6; i++) { act(g, { type: "wait" }); assert.equal(g.p.shield, 36, `turn ${i}`); }
	assert.ok(!t.stun); act(g, { type: "wait" }); assert.ok(g.level.actors.some(a => a.state === "aim"));
	act(g, { type: "throw", id: "emp", x: 6, y: 5 }); assert.equal(g.p.shield, 0); assert.ok(g.p.energy <= 1);
});
test("smoke: one step of sight, for everybody, and then it is gone", () => {
	const g = hall(), a = hunting(foe(g, "trooper", 12, 5)); give(g, 1);
	act(g, { type: "throw", id: "smoke", x: 8, y: 5 }); assert.equal(g.level.clouds!.length, 9); assert.ok(!visible(g, a) && !sees(g.level, a, g.p));
	assert.ok(sees(g.level, { x: 7, y: 5 }, { x: 8, y: 5 }) && !sees(g.level, { x: 7, y: 5 }, { x: 9, y: 5 }));
	g.level.actors = []; for (let i = 0; i < 8; i++) act(g, { type: "wait" }); assert.equal(g.level.clouds!.length, 0);
});
test("a trap waits for them, adds up, goes off with other blasts, and can be taken up again", () => {
	const g = hall(), l = g.level; give(g, 4);
	for (let i = 0; i < 3; i++) act(g, { type: "throw", id: "frag", x: 5, y: 5 });
	assert.deepEqual(l.mines!.map(m => m.ids.length), [3]); assert.equal(g.p.shield, 36);
	for (const x of [4, 3, 2]) act(g, { type: "move", dx: -1, dy: 0 }) || assert.fail(String(x));
	const b = hunting(foe(g, "brute", 7, 5)); b.hp = b.max = 900; g.p.shield = 36; g.p.hp = 900;
	for (let i = 0; i < 9 && l.mines!.length; i++) act(g, { type: "wait" });
	assert.equal(l.mines!.length, 0); assert.equal(900 - b.hp, 3 * 55, "three at once, one cell away");
	// one blast sets off the next, and a shot does too
	const h = hall(); h.level.mines = [{ x: 10, y: 5, ids: ["frag"]}, { x: 12, y: 5, ids: ["frag", "frag"] }]; const c = foe(h, "turret", 14, 5); c.hp = c.max = 900;
	act(h, { type: "fire", x: 10, y: 5 }); assert.equal(h.level.mines.length, 0); assert.equal(900 - c.hp, 70);
	const k = hall(); k.level.mines = [{ x: 6, y: 5, ids: ["emp", "smoke"] }]; act(k, { type: "move", dx: 1, dy: 0 }); assert.deepEqual(k.p.grenades, { emp: 1, smoke: 1 }); assert.equal(k.level.mines.length, 0);
});
test("a power cell gives more shield than there is room for, until it is shot away", () => {
	const g = hall(); g.level.items.push({ kind: "cell", x: 6, y: 5 }); act(g, { type: "move", dx: 1, dy: 0 }); assert.equal(g.p.shield, 54);
	for (let i = 0; i < 9; i++) act(g, { type: "wait" }); assert.equal(g.p.shield, 54);
});
test("hard: two decks are dark, two in smoke; every station has frags for a trap", () => {
	for (let seed = 1; seed <= 25; seed++) for (const hard of [1, 2] as const) {
		const { levels } = makeStation(makeRng(seed), hard), n = levels.flatMap(l => l.items).reduce((n, i) => n + (i.kind === "grenade" && i.id === "frag" ? i.n : 0), 0);
		assert.ok(n >= 8, `${n}`); assert.equal(levels.filter(l => l.dark).length, hard); if (hard === 2) assert.equal(levels.filter(l => l.smoke).length, 2);
	}
});

test("traps sleep while you are beside them, so three can lie side by side; then they go off together", () => {
	const g = hall(), l = g.level; give(g, 3); g.p.hp = 900;
	const e = foe(g, "brute", 8, 5); e.hp = e.max = 900; e.stun = 99;
	for (let x = 7; x >= 5; x--) { g.p.x = x; act(g, { type: "throw", id: "frag", x, y: 5 }); if (x === 7) assert.equal(l.mines!.length, 1, "asleep beside you"); if (x > 5) e.x = 16; }
	assert.equal(l.mines!.length, 3); e.x = 8;
	for (let i = 0; i < 3; i++) act(g, { type: "wait" }); assert.equal(l.mines!.length, 0); assert.equal(900 - e.hp, 55 + 35, "7 is one cell away, 6 two, 5 three");
	assert.ok(g.p.shield < 36 || g.p.hp < 900, "the blast is real for you too");
	const h = hall(); h.level.mines = [{ x: 6, y: 5, ids: ["frag"] }]; const r = foe(h, "brute", 7, 5); r.stun = 99;
	act(h, { type: "wait" }); assert.equal(h.level.mines.length, 1); act(h, { type: "move", dx: -1, dy: 0 }); assert.equal(h.level.mines.length, 0, "you left, it was there");
});
test("generators and galleys blow up, a rack stops machines, and a grenade sets them off", () => {
	const put = (g: Game, kind: "generator" | "kitchen" | "rack" | "barrel", x: number, hp: number) => g.level.cover.push({ x, y: 5, kind, hp, max: hp });
	const g = hall(); put(g, "generator", 10, 50); put(g, "barrel", 11, 8); g.level.mines = [{ x: 12, y: 4, ids: ["frag"] }]; const a = foe(g, "brute", 10, 7); a.hp = a.max = 900; a.stun = 99;
	for (let i = 0; i < 5; i++) act(g, { type: "fire", x: 10, y: 5 });
	assert.deepEqual(g.level.cover, []); assert.equal(g.level.mines.length, 0); assert.ok(900 - a.hp >= 50 + 28); assert.ok(g.level.pools!.some(q => q.fire));
	assert.ok(g.events.some(e => e.type === "boom" && e.at.x === 10 && e.strength === 3));
	const h = hall(); put(h, "rack", 10, 10); const m = foe(h, "robot", 11, 6); m.dormant = undefined; m.state = "hunt"; act(h, { type: "fire", x: 10, y: 5 }); assert.deepEqual(h.level.cover, []); assert.equal(m.stun, 3);
	const k = hall(); put(k, "kitchen", 10, 34); give(k, 1); act(k, { type: "throw", id: "frag", x: 9, y: 5 }); assert.deepEqual(k.level.cover, []); assert.ok(k.msgs.some(q => /galley blows up/.test(q.text)));
});
test("a crawler goes two cells a turn, and bites only when it was beside you", () => {
	const g = hall(), a = hunting(foe(g, "crawler", 12, 5)); act(g, { type: "wait" }); assert.equal(a.x, 10); act(g, { type: "wait" }); act(g, { type: "wait" }); assert.equal(a.x, 6); assert.equal(g.p.shield, 36);
	act(g, { type: "wait" }); assert.ok(g.p.shield < 36);
	const c = hall(); c.hard = 0; const b = hunting(foe(c, "crawler", 12, 5)); act(c, { type: "wait" }); assert.equal(b.x, 11);
	// from Hard on: one step, and it bites; after two it does not
	const h = hall(); h.hard = 2; const d = hunting(foe(h, "crawler", 8, 5)); act(h, { type: "wait" }); assert.equal(d.x, 6); assert.equal(h.p.shield, 36); d.x = 7; act(h, { type: "wait" }); assert.equal(d.x, 6); assert.ok(h.p.shield < 36);
});
test("hard: they keep coming, a shot camera brings somebody, the shield waits longer; packs are mixed, and in a nightmare some are from below", () => {
	const come = [0, 0, 0, 0], far = [0, 0, 0, 0], mixed = [0, 0, 0, 0], own = PACKS.map(p => new Set(p.flatMap(([, who]) => who)));
	for (const hard of [0, 1, 2, 3] as const) {
		for (const seed of [5, 6, 7]) {
		// (without the Overseer, who sends some of his own)
		const g = newGame(seed, hard); g.marr = { said: ["dead"], quiet: 0 }; g.p.hp = g.p.maxHp = 1e6; const x = g.level.lifts.find(x => x.to === 1)!; g.level.actors = []; g.p.x = x.x; g.p.y = x.y; act(g, { type: "lift" });
		for (let i = 0; i < 400; i++) { g.level.actors = g.level.actors.filter(a => a.id < 1000 ? false : (come[hard]++, false)); act(g, { type: "wait" }); }
		}
		const r = makeRng(hard + 1); for (let i = 0; i < 700; i++) { const d = i % 7, pack = r.pick(PACKS[d].filter(([, who]) => who.length))[1], out = mix(r, pack, d, hard); if (out.some(k => !pack.includes(k))) mixed[hard]++; if (out.some(k => d < 3 && ["brute", "controller", "stalker"].includes(k) && !own[d].has(k))) far[hard]++; }
	}
	assert.deepEqual(come.slice(0, 2), [0, 0]); assert.ok(come[2] >= 6 && come[3] > come[2], come.join()); assert.deepEqual(mixed.slice(0, 2), [0, 0]); assert.ok(mixed[2] > 100 && mixed[3] > mixed[2], mixed.join()); assert.equal(far[2], 0); assert.ok(far[3] > 3, far.join());
	assert.equal(shieldWait({ hard: 1 } as Game), 6); assert.equal(shieldWait({ hard: 3 } as Game), 9);
	const g = newGame(5, 2), c = g.level.actors.find(a => a.kind === "camera")!; assert.equal(c.hp, 15);
});
test("a loader shows its line, runs down all that stands on it, then rests; off the line you are safe", () => {
	const g = hall(), b = hunting(foe(g, "brute", 12, 5)), c = foe(g, "crawler", 9, 5); b.hp = b.max = 900; c.id = 7; c.hp = 8; c.stun = 99; g.level.cover = [{ x: 8, y: 5, kind: "crate", hp: 60, max: 60 }]; g.p.hp = 900;
	act(g, { type: "wait" }); assert.equal(b.state, "aim"); const way = danger(g).filter(q => !q.acid); assert.ok(way.length >= 7 && way.every(q => q.y === 5) && way.some(q => q.x === 5)); assert.ok(!way.some(q => q.x === 12));
	act(g, { type: "wait" }); assert.ok(b.x < 5, `${b.x}`); assert.ok(!g.level.actors.includes(c)); assert.deepEqual(g.level.cover, []); assert.equal(g.p.shield, 0); assert.notEqual(g.p.y, 5); assert.equal(b.state, "cool");
	const x = b.x; act(g, { type: "wait" }); assert.equal(b.x, x, "it rests");
	const h = hall(), a = hunting(foe(h, "brute", 12, 5)); h.level.tiles[idx(h.level, 3, 5)] = WALL;
	act(h, { type: "wait" }); act(h, { type: "move", dx: 0, dy: 1 }); assert.equal(h.p.shield, 36); assert.equal(a.x, 4);
	assert.ok(h.events.some(e => e.type === "impact" && e.kind === "charge" && e.delay === 0));
	assert.ok(h.events.some(e => e.type === "impact" && e.kind === "ram" && e.at.x === 4 && e.delay === 8 * 45));
	// a locked door holds, a plain one does not
	const l = hall().level; assert.equal(rush(l, { x: 12, y: 5 }, { x: 10, y: 5 }).length, 10); l.cover = [{ x: 8, y: 5, kind: "crate", hp: 1, max: 1, fixed: true } as never]; assert.equal(rush(l, { x: 12, y: 5 }, { x: 10, y: 5 }).length, 3);
});
test("a loader hits for 50, and for 60 with a run-up, on every difficulty; in the choir all of them hit a fifth harder", () => {
	for (const hard of [0, 1, 2, 3] as const) {
		const g = hall(), b = hunting(foe(g, "brute", g.p.x + 1, g.p.y)); g.hard = hard; b.t = 2; g.p.hp = 900; g.p.shield = 0; act(g, { type: "wait" }); assert.equal(900 - g.p.hp, 50); assert.match(g.msgs.at(-1)!.text, /^Loader brute inflicted 50 health loss\.$/);
		const h = hall(), r = hunting(foe(h, "brute", 12, 5)); h.hard = hard; r.hp = r.max = 900; h.p.hp = 900; h.p.shield = h.p.maxShield = 0; act(h, { type: "wait" }); act(h, { type: "wait" }); assert.equal(900 - h.p.hp, 60);
	}
	const g = hall(), e = foe(g, "skitter", g.p.x + 1, g.p.y); g.p.moved = false; assert.equal(hitOnPlayer(g, e, 10, true).dmg, 10); g.choir = true; assert.equal(hitOnPlayer(g, e, 10, true).dmg, 12); assert.equal(hitOnPlayer(g, g.p, 10, true).dmg, 10, "fire and acid as before");
});
test("the harder, the more crawlers; and loaders bring company", () => {
	const r = makeRng(3), size = ([0, 1, 2, 3] as const).map(h => Math.max(...Array.from({ length: 200 }, () => mix(r, ["crawler", "crawler", "crawler", "crawler", "crawler"], 4, h).filter(k => k === "crawler").length)));
	assert.deepEqual(size.slice(0, 2), [4, 5]); assert.ok(size[2] >= 7 && size[3] >= 10, size.join());
	const herds = Array.from({ length: 200 }, () => mix(r, ["brute"], 3, 3)); assert.ok(herds.some(q => q.filter(k => k === "brute").length === 3)); assert.ok(herds.every(q => q.some(k => k !== "brute")));
});
test("a burst duct: on hard more keep coming for ten turns, on nightmare up to two at a time; on normal it is empty", () => {
	const total = ([1, 2, 3] as const).map(hard => { let sum = 0, most = 0; for (let k = 1; k <= 30; k++) { const g = hall(), l = g.level; g.hard = hard; g.rng = k * 7919; g.p.hp = 1e6; l.remains = [{ x: 7, y: 1, kind: "vent", dir: 4 }]; l.traps = [{ x: 5, y: 5, room: l.roomAt[5 * l.w + 5], vents: [{ x: 7, y: 1 }], kind: "crawler", n: 1, duct: true }]; let n = 0; act(g, { type: "move", dx: 1, dy: 0 }); n += l.actors.length; l.actors = []; for (let i = 0; i < 16; i++) { act(g, { type: "wait" }); n += l.actors.length; l.actors = []; } assert.equal(l.remains[0].kind, "vent_open"); sum += n; most = Math.max(most, n); } return [sum / 30, most]; });
	assert.deepEqual(total[0], [1, 1]); assert.ok(total[1][0] > 3.5 && total[1][0] < 8, total.join(" ")); assert.ok(total[2][0] > 8 && total[2][1] <= 21, total.join(" "));
});

const tank = (x: number, y: number) => ({ x, y, kind: "fueltank" as const, hp: 24, max: 24 });
test("a bullet makes a hole in a fuel tank: it runs out where the preview said, and a second one lights it", () => {
	const g = hall(), l = g.level; g.p.hp = g.p.maxHp = 999; l.cover = [tank(10, 5)];
	const seen = aim(g, { x: 10, y: 5 }).wet!; assert.equal(seen.length, 8); act(g, { type: "fire", x: 10, y: 5 }); assert.equal(l.cover.length, 1); assert.equal(l.spills!.length, 2);
	for (let i = 0; i < 3; i++) act(g, { type: "wait" }); assert.deepEqual(new Set(l.spills!.map(q => `${q.x},${q.y}`)), new Set(seen.map(q => `${q.x},${q.y}`)));
	act(g, { type: "fire", ...seen[0] }); assert.ok(l.pools!.some(q => q.fire)); for (let i = 0; i < 8; i++) act(g, { type: "wait" }); assert.equal(l.cover.length, 1, "empty: it does not blow up");
	const h = hall(); h.p.hp = h.p.maxHp = 999; h.level.cover = [tank(10, 5)]; act(h, { type: "fire", x: 10, y: 5 }); act(h, { type: "fire", x: 10, y: 5 }); act(h, { type: "wait" }); act(h, { type: "wait" }); act(h, { type: "wait" }); assert.equal(h.level.cover.length, 0, "the flames run up the leak");
	const k = hall(); k.level.cover = [tank(10, 5)]; k.p.weapons[0] = { id: "laser", mk: 1, ammo: 2 }; assert.ok(!aim(k, { x: 10, y: 5 }).wet); act(k, { type: "fire", x: 10, y: 5 }); assert.equal(k.level.cover.length, 0);
	const m = hall(); m.p.hp = m.p.maxHp = 999; m.level.cover = [tank(6, 5)]; foe(m, "trooper", 12, 5).state = "aim"; act(m, { type: "wait" }); assert.ok(m.level.cover[0].leak, "their shots do it too");
});
test("a pipe sprays into the room for six turns, and burns as long as it runs", () => {
	const pipe = () => { const g = hall(); g.p.hp = g.p.maxHp = 999; g.p.x = 5; g.p.y = 5; g.level.pipes = [{ cells: [8, 9, 10].map(x => ({ x, y: 1 })), side: 0 }]; return g; };
	const g = pipe(), l = g.level; for (const at of [{ x: 9, y: 1 }, { x: 9, y: 0 }]) assert.deepEqual(aim(g, at).wet, [1, 2, 3, 4].map(y => ({ x: 9, y })));
	assert.equal(act(g, { type: "fire", x: 9, y: 0 }), true); assert.equal(l.spills!.length, 2); act(g, { type: "wait" }); assert.equal(l.spills!.length, 4);
	act(g, { type: "fire", x: 9, y: 3 }); act(g, { type: "wait" }); assert.ok(l.pipes![0].lit); let n = 0; while (l.pools!.some(q => q.fire)) { act(g, { type: "wait" }); n++; assert.ok(n < 9); }
	assert.ok(!l.pipes![0].t); assert.equal(l.spills!.length, 0); assert.ok(!aim(g, { x: 9, y: 1 }).wet, "once only");
	const h = pipe(); h.p.x = 9; h.p.y = 1; foe(h, "trooper", 9, 7).state = "aim"; act(h, { type: "wait" }); assert.ok(h.level.pipes![0].hole);
	const k = pipe(); k.p.weapons[0] = { id: "laser", mk: 1, ammo: 2 }; act(k, { type: "fire", x: 9, y: 1 }); assert.ok(k.level.pipes![0].lit && k.level.pools!.some(q => q.fire));
});
test("tanks and pipes stand where decks run on fuel", () => {
	const n = Array(7).fill(0), kinds = [0, 0];
	for (let seed = 1; seed <= 40; seed++) makeStation(makeRng(seed)).levels.forEach((l, d) => {
		const tanks = l.cover.filter(c => c.kind === "fueltank").length, pipes = l.pipes ?? []; n[d] += tanks + pipes.length; kinds[0] += tanks; kinds[1] += pipes.length; assert.ok(tanks + pipes.length <= (d === 3 || d === 5 ? 6 : 3));
		for (const q of pipes) for (const c of q.cells) { const [dx, dy] = DIRS[q.side]; assert.ok(tile(l, c.x, c.y) === FLOOR && tile(l, c.x + dx, c.y + dy) === WALL && spray(l, q, c).length >= 3); }
	});
	assert.equal(n[0] + n[2], 0); assert.ok(n[3] >= 70 && n[5] >= 70 && n[1] > 5, n.join()); assert.ok(kinds[0] > 15 && kinds[1] > 15, kinds.join());
});
test("in a nightmare the dark hides who is in it: not close by, in light, taking aim, or with lamps of its own", () => {
	const g = hall(), l = g.level; l.dark = true; g.hard = 3; g.p.x = 3; g.p.y = 5; look(g); const x = 12, a = foe(g, "trooper", x, 5), r = foe(g, "robot", x, 7);
	assert.ok(!litAt(l, a)); assert.ok(!visible(g, a) && visible(g, { x, y: 5 }) && visible(g, r)); assert.deepEqual(threats(g).map(t => t.kind), ["robot"]);
	a.state = "aim"; assert.ok(visible(g, a)); a.state = "hunt"; l.pools = [{ x: x + 1, y: 5, t: 3, fire: true }]; assert.ok(visible(g, a)); l.pools = [];
	a.x = 6; assert.ok(visible(g, a));
	// on the other difficulties a little farther, and there the dark hides you as well
	{ const g = hall(), l = g.level; l.dark = true; g.hard = 1; g.p.x = 3; g.p.y = 5; look(g); const far = foe(g, "trooper", 12, 5), near = foe(g, "trooper", 8, 5); near.id = 5; far.dir = near.dir = 6;
		assert.ok(!litAt(l, g.p)); assert.ok(!visible(g, far) && visible(g, near)); act(g, { type: "wait" }); assert.equal(far.state, "idle"); assert.notEqual(near.state, "idle"); }
});
test("a camera console is pressed from the free cell before it", () => {
	for (let seed = 1; seed <= 20; seed++) for (const l of makeStation(makeRng(seed)).levels) {
		const t = l.terminal, solid = new Set([...l.cover, ...l.actors.filter(a => a.kind === "turret")].map(c => idx(l, c.x, c.y)));
		assert.equal(tile(l, t.x, t.y + 1), FLOOR); assert.ok(!solid.has(idx(l, t.x, t.y + 1))); assert.ok(flood(l, l.start, (x, y) => !solid.has(idx(l, x, y)) && !same(t, { x, y }))[idx(l, t.x, t.y + 1)] >= 0);
	}
});

test("the Overseer: his deeds come when they fit, and each ends as he said", async () => {
	const { DEEDS, MEETING, ORDERS, WORDS } = await import("../src/core/marr.ts"), ends = { help: 0, offer: 0, refused: 0, blast: 0, sleepers: 0 }; let bells = 0, orders = 0, spoken = 0;
	for (let seed = 1; seed <= 110; seed++) {
		const g = newGame(seed, 2); g.p.maxHp = 400;
		for (let deck = 1; deck < 6; deck++) {
			const lift = g.level.lifts.find(x => g.left[x.to] < 0); if (!lift) break;
			g.level.actors = []; g.p.x = lift.x; g.p.y = lift.y; act(g, { type: "lift" });
			g.level.actors = g.level.actors.filter(a => a.dormant); g.p.hp = 200; g.p.shield = 30;
			// into the middle of a room with something in it
			const l = g.level, r = [...l.rooms].sort((a, b) => b.w * b.h - a.w * a.h)[seed % 3], spot = l.tiles.findIndex((t, i) => t === FLOOR && l.roomAt[i] === r.id && !coverAt(l, i % l.w, Math.floor(i / l.w)) && i % l.w > r.x + 1 && Math.floor(i / l.w) > r.y + 1);
			if (spot < 0) continue;
			g.p.x = spot % l.w; g.p.y = Math.floor(spot / l.w); const stay = seed % 2; if (seed % 3 === 0) l.visit = 25;
			for (let i = 0; i < 70 && !g.over; i++) {
				const was = g.logs.length, had = l.actors.length;
				g.p.hp = 200; act(g, stay || i % 3 === 0 || !g.p.wares ? { type: "wait" } : { type: "weapon", i: (g.p.weapons.push({ id: "pistol", mk: 1, ammo: 8 }), g.p.weapons.length - 1) });
				for (const e of g.logs.slice(was).filter(e => e.way)) {
					spoken++;
					if (DEEDS.help.then.includes(e.text)) { ends.help++; assert.ok(l.actors.length >= had + 1); assert.ok(l.actors.filter(a => a.kind === "trooper" || a.kind === "rewired").length <= 6); }
					if (DEEDS.offer.then.includes(e.text)) { ends.offer++; assert.ok(g.p.hp > 200); }
					if (DEEDS.offer.no.includes(e.text)) ends.refused++;
					if (DEEDS.sleepers.said.includes(e.text)) ends.sleepers++;
					if (DEEDS.blast.said.some(t => e.text.startsWith(t.split("{")[0]))) { ends.blast++; assert.ok(l.cover.some(c => c.lit || c.over)); assert.doesNotMatch(e.text, /[{}]/); }
				}
				if (g.events.some(e => e.type === "cue" && e.what === "bell")) { bells++; assert.ok(!l.coming && l.actors.length > had); }
				l.actors = l.actors.filter(a => a.dormant);
			}
			orders += g.logs.filter(e => e.way === "speaker" && ORDERS.some(t => new RegExp("^" + t.replace(/[.?]/g, "\\$&").replace(/\{\w+\}/g, ".+") + "$").test(e.text))).length;
		}
	}
	console.log(JSON.stringify({ ...ends, bells, orders, spoken }));
	for (const [k, n] of Object.entries(ends)) assert.ok(n > 0, k);
	assert.ok(bells > 0 && orders > 0 && orders < bells);
	for (const t of [...WORDS.flatMap(w => w.lines), ...ORDERS, ...MEETING, ...Object.values(DEEDS).flatMap(d => Object.values(d).filter(v => Array.isArray(v)).flat())] as string[]) assert.ok(t.length < 200, t);
});

test("in the choir something may live behind the gratings of the passages, but not much, and nowhere else", () => {
	let all = 0, full = 0, most = 0;
	for (let seed = 1; seed <= 30; seed++) {
		assert.ok(!makeStation(makeRng(seed), 3).levels.some(l => l.traps?.some(t => t.room < 0)));
		makeStation(makeRng(seed), 3, new Set(), true).levels.forEach((l, d) => { for (const t of (l.traps ?? []).filter(t => t.room < 0)) { all++; if (t.n) full++; most = Math.max(most, t.n); assert.ok(d > 0 && tile(l, t.x, t.y) === FLOOR && l.remains!.some(r => r.kind === "vent" && same(r, t))); } });
	}
	assert.ok(all > 400 && full / all > 0.1 && full / all < 0.25 && most === 2, `${full}/${all}`);
	const g = newGame(4, 3, new Set(), true), l = [...g.decks].find(d => d?.level.traps?.some(t => t.room < 0))!.level, t = l.traps!.find(t => t.room < 0)!; t.n = 2; l.actors = []; g.level = l; const by = [1, -1].find(k => tile(l, t.x + k, t.y) === FLOOR)!; assert.ok(by); g.p.x = t.x + by; g.p.y = t.y; g.explored = l.tiles.map(() => 0); look(g);
	act(g, { type: "move", dx: -by, dy: 0 }); assert.ok(t.sprung && !t.more); for (let i = 0; i < 6; i++) { g.p.hp = 50; act(g, { type: "wait" }); } assert.ok(l.actors.filter(a => a.kind === "crawler").length <= 2);
});
test("from hard on a repair drone puts a shot robot together again, in three turns and only once", () => {
	const shot = (hard: 1 | 2) => { const g = hall(); g.hard = hard; g.p.hp = g.p.maxHp = 9999; g.p.x = 3; g.p.y = 5; look(g); const r = foe(g, "robot", 9, 5); r.id = 5; r.hp = 1; act(g, { type: "fire", x: 9, y: 5 }); assert.ok(!g.level.actors.includes(r)); const m = foe(g, "mender", 11, 5); m.id = 6; return { g, r, m }; };
	{ const { g, r } = shot(1); for (let i = 0; i < 12; i++) act(g, { type: "wait" }); assert.ok(!g.level.actors.includes(r) && !g.level.wrecks); }
	const { g, r, m } = shot(2), kills = g.kills; let first = 0, up = 0;
	for (let i = 1; i <= 12 && !up; i++) { act(g, { type: "wait" }); if (!first && g.level.wrecks?.[0]?.t) first = i; if (g.level.actors.includes(r)) up = i; }
	assert.ok(first && up === first + 2, `${first} ${up}`); assert.equal(r.hp, Math.ceil(r.max / 2)); assert.equal(g.level.wrecks!.length, 0); assert.equal(g.level.actors.filter(a => a === r).length, 1);
	r.hp = 1; r.x = 8; r.y = 5; m.x = 11; m.y = 8; act(g, { type: "fire", x: 8, y: 5 }); assert.ok(!g.level.actors.includes(r) && !g.level.wrecks!.length); assert.equal(g.kills, kills, "it counts once");
	// whoever stands on it keeps it down
	const k = shot(2); k.g.p.x = 9; k.g.p.y = 5; for (let i = 0; i < 12; i++) act(k.g, { type: "wait" }); assert.ok(!k.g.level.actors.includes(k.r));
	k.g.p.x = 3; for (let i = 0; i < 6; i++) act(k.g, { type: "wait" }); assert.ok(k.g.level.actors.includes(k.r));
});
test("the pistol runs dry, Surge or not, and a turn without a shot puts a round back", () => {
	const g = hall(), gun = g.p.weapons[0], at = { x: 9, y: 5 }, egg = foe(g, "egg", 9, 5); egg.hp = egg.max = 9999; assert.equal(gun.ammo, 8);
	for (let i = 0; i < 8; i++) assert.ok(act(g, { type: "fire", ...at })); assert.equal(gun.ammo, 0); assert.ok(!aim(g, at).ok); assert.ok(!act(g, { type: "fire", ...at }));
	for (let i = 0; i < 3; i++) act(g, { type: "wait" }); assert.equal(gun.ammo, 3);
	gun.mk = 3; for (let i = 0; i < 12; i++) act(g, { type: "wait" }); assert.equal(gun.ammo, 12);
	g.p.wares = ["surge"]; g.p.energy = 20; act(g, { type: "ware", id: "surge" }); for (let i = 0; i < 4; i++) act(g, { type: i % 2 ? "wait" : "fire", ...at } as Action); assert.equal(gun.ammo, 10, "a turn with one shot in it brings nothing back");
});
test("a shield passes on what it cannot hold on every difficulty, and takes energy to come back, before the laser does", () => {
	for (const hard of [0, 1, 2, 3] as const) { const g = hall(), b = hunting(foe(g, "brute", g.p.x + 1, g.p.y)); g.hard = hard; b.t = 2; g.p.hp = 60; g.p.shield = 4; act(g, { type: "wait" }); assert.equal(g.p.shield, 0); assert.equal(g.p.hp, 14); }
	const g = hall(), b = hunting(foe(g, "brute", g.p.x + 1, g.p.y)); b.t = 2; g.hard = 2; g.p.hp = 50; g.p.shield = 4; act(g, { type: "wait" });
	assert.equal(g.p.shield, 0); assert.equal(g.p.hp, 4); assert.match(g.msgs.at(-1)!.text, /inflicted 4 shield and 46 health loss\. Your shield is down!$/);
	const h = hall(); h.p.shield = 0; h.p.calm = 9; h.p.energy = 20; for (let i = 0; i < 9; i++) act(h, { type: "wait" }); assert.equal(h.p.shield, 36); assert.equal(h.p.energy, 11); act(h, { type: "wait" }); assert.equal(h.p.energy, 12);
	// (with none left it comes at half the pace)
	const k = hall(); k.p.shield = 0; k.p.calm = 9; k.p.energy = 0; for (let i = 0; i < 4; i++) act(k, { type: "wait" }); assert.equal(k.p.shield, 8); assert.equal(k.p.energy, 0);
	const m = hall(); m.p.weapons.push({ id: "laser", mk: 1, ammo: 1 }); m.p.shield = 32; m.p.calm = 9; act(m, { type: "wait" }); assert.equal(m.p.energy, 19); act(m, { type: "wait" }); assert.equal(m.p.energy, 16);
});
test("a better laser holds four charges, and fills them all", () => {
	const g = hall(); g.p.weapons.push({ id: "laser", mk: 2, ammo: 0 }); g.p.energy = 0; for (let i = 0; i < 40; i++) act(g, { type: "wait" }); assert.equal(g.p.weapons[1].ammo, 4);
	const h = hall(); h.p.weapons.push({ id: "laser", mk: 1, ammo: 0 }); for (let i = 0; i < 40; i++) act(h, { type: "wait" }); assert.equal(h.p.weapons[1].ammo, 2);
});
test("the Overseer gives the alarm when he sees you, sends the lift again and again, and minds a grenade only half", () => {
	const run = (hard: 1 | 3) => { const g = hall(), m = foe(g, "overseer", 13, 5); g.hard = hard; g.p.hp = g.p.maxHp = 1e6; m.hp = m.max = 1000; let hits = 0, rings = 0; act(g, { type: "wait" }); assert.ok(g.alarm > 0 && g.level.coming, "at once"); for (let i = 0; i < 100; i++) { const was = m.rang!.n, aims = m.state === "aim"; g.level.actors = [m]; act(g, { type: "wait" }); hits += Number(aims); rings += m.rang!.n - was; } return { hits, rings }; };
	const a = run(1), b = run(3); assert.equal(a.rings, 2); assert.equal(b.rings, 4); assert.ok(a.hits >= 30 && b.hits >= 45, `${a.hits} ${b.hits}`);
	const g = hall(), m = foe(g, "overseer", 12, 5); m.hp = m.max = 500; give(g, 1); act(g, { type: "throw", id: "frag", x: 12, y: 5 }); assert.equal(500 - m.hp, 38);
});
test("fewer warnings the harder it is: spitters and stalkers from Hard on; whoever shoots takes aim, in the choir too", () => {
	const at = (kind: Actor["kind"], x: number, hard: 1 | 2 | 3, choir = false) => { const g = hall(), a = foe(g, kind, x, 5); a.state = kind === "turret" || kind === "camera" ? "idle" : "hunt"; a.hp = a.max = 900; g.hard = hard; if (choir) g.choir = true; g.p.hp = g.p.maxHp = 900; g.p.shield = g.p.maxShield = 0; return { g, a }; }, wait = (g: Game) => act(g, { type: "wait" });
	for (const [hard, hurt] of [[1, false], [2, true], [3, true]] as const) { const { g, a } = at("spitter", 9, hard); wait(g); assert.equal(g.p.hp < 900, hurt, `spitter ${hard}`); assert.equal(a.state === "aim", !hurt); if (hurt) { const hp = g.p.hp; act(g, { type: "move", dx: 0, dy: 1 }); assert.equal(g.p.hp, hp, "it rests"); } }
	for (const [hard, hurt] of [[1, false], [2, true]] as const) { const { g, a } = at("stalker", 9, hard); wait(g); assert.equal(a.state, "aim"); assert.equal(danger(g).length, hurt ? 0 : 1); act(g, { type: "move", dx: 0, dy: 1 }); assert.equal(g.p.hp < 900, hurt, `stalker ${hard}`); assert.equal(steps(a, g.p) <= 1, true); }
	for (const kind of ["trooper", "turret"] as const) for (const choir of [false, true]) { const { g } = at(kind, 10, 3, choir); wait(g); assert.equal(g.p.hp, 900, `${kind} ${choir}`); wait(g); assert.ok(g.p.hp < 900, `${kind} ${choir}`); }
	for (const choir of [false, true]) { const { g } = at("camera", 10, 3, choir); wait(g); assert.equal(g.alarm, 0, `camera ${choir}`); }
	const { g, a } = at("robot", 10, 3, true); wait(g); assert.equal(a.state, "aim"); assert.equal(g.p.hp, 900);
});
test("a shot at a grating brings out who lives there, or bends it shut; one you have passed may still burst", () => {
	const duct = (n: number, hard: 1 | 3 = 1) => { const g = hall(), l = g.level, v = { x: 12, y: 1 }; g.hard = hard; g.p.hp = g.p.maxHp = 1e6; l.remains = [{ ...v, kind: "vent", dir: 4 }]; l.traps = [{ ...v, room: l.roomAt[idx(l, 12, 1)], vents: [v], kind: "crawler", n, duct: true }]; look(g); return g; };
	const g = duct(2); assert.ok(aim(g, { x: 12, y: 0 }).grate, "the wall it is in will do"); act(g, { type: "fire", x: 12, y: 0 });
	assert.equal(g.level.actors.length, 2); assert.equal(g.level.remains![0].kind, "vent_open"); assert.ok(g.level.actors.every(a => steps(a, g.p) > 1)); assert.equal(aim(g, { x: 12, y: 1 }).grate, undefined);
	const h = duct(0); act(h, { type: "fire", x: 12, y: 1 }); assert.equal(h.level.actors.length, 0); assert.equal(h.level.remains![0].kind, "vent_shut");
	const pass = (g: Game) => { let out = 0; for (let i = 0; i < 400; i++) { g.p.x = 5; g.p.y = 5; act(g, { type: "move", dx: 1, dy: 0 }); g.turn += 45; g.p.x = 11; g.p.y = 3; act(g, { type: "move", dx: 0, dy: -1 }); out += Number(g.level.actors.length > 0); g.level.actors = []; for (const r of g.level.remains!) if (r.kind === "vent_open") r.kind = "vent"; } return out; };
	assert.equal(pass(h), 0, "bent: never"); assert.equal(pass(duct(0)), 2, "twice on a deck at most"); assert.equal(pass(duct(0, 3)), 2);
	// a frag beside it does the same
	const f = duct(1); give(f, 1); f.p.x = 7; f.p.y = 3; look(f); act(f, { type: "throw", id: "frag", x: 12, y: 2 }); assert.notEqual(f.level.remains![0].kind, "vent");
});
test("the laser feeds on energy while there is enough, and Aegis minds itself", () => {
	const g = hall(); g.p.weapons.push({ id: "laser", mk: 1, ammo: 1 }); g.p.energy = 20; let n = 0;
	while (g.p.weapons[1].ammo < 2) { act(g, { type: "wait" }); n++; }
	assert.equal(n, 3); assert.equal(g.p.energy, 11);
	g.p.weapons[1].ammo = 1; g.p.energy = 0; n = 0; while (g.p.weapons[1].ammo < 2) { g.p.energy = 0; act(g, { type: "wait" }); n++; } assert.equal(n, 6);
	const k = hall(); k.p.wares = ["aegis"]; k.p.energy = 20; foe(k, "skitter", 6, 5).state = "hunt";
	for (let i = 0; i < 6 && !k.p.on.length; i++) act(k, { type: "wait" });
	assert.deepEqual(k.p.on, ["aegis"]); assert.ok(k.p.auto);
	act(k, { type: "ware", id: "aegis" }); assert.deepEqual(k.p.on, []); act(k, { type: "wait" }); assert.deepEqual(k.p.on, [], "what you switch off stays off in this fight");
	k.level.actors = []; for (let i = 0; i < 2; i++) act(k, { type: "wait" }); assert.ok(!k.p.hold);
	k.p.on = ["aegis"]; k.p.auto = true; for (let i = 0; i < 4; i++) act(k, { type: "wait" }); assert.deepEqual(k.p.on, []);
});

test("you wake beside a bed in a ward, somebody has a long table, and fuel stands on hatched floor", () => {
	let long = 0, pads = [0, 0, 0], N = 40; const tanks = new Set<number>();
	for (let seed = 1; seed <= N; seed++) {
		const { levels } = makeStation(makeRng(seed)), l = levels[0];
		assert.match(l.rooms[l.roomAt[l.start.y * l.w + l.start.x]].name, /^Ward [AB]$/);
		assert.ok(l.cover.some(c => c.kind === "bed" && steps(c, l.start) === 1), `no bed, seed ${seed}`);
		const tables = levels.flatMap(l => l.cover.filter(c => c.kind === "table" && l.cover.some(o => o.kind === "table" && o !== c && steps(o, c) === 1) && l.chairs?.some(s => steps(s, c) === 1)));
		if (tables.length >= 3) long++;
		levels.forEach((l, d) => { for (const q of l.pads ?? []) { pads[d === 3 ? 0 : d === 5 ? 1 : 2]++; const n = l.cover.filter(c => c.kind === "fueltank" && c.x >= q.x && c.y >= q.y && c.x < q.x + q.w && c.y < q.y + q.h).length; tanks.add(n); assert.ok([1, 2, 4].includes(n), `${n}`); } });
	}
	console.log(`long tables ${long}/${N}, fuel stores ${pads}`);
	assert.ok(long > N * 0.7 && pads[0] > N * 0.6 && pads[1] > N * 0.7 && tanks.size === 3, `${long} ${pads} ${[...tanks]}`);
	// four that go up at once do not kill a healthy one three steps away, nor one beside them outright
	const g = hall(); g.p.hp = g.p.maxHp = 50; g.p.shield = 36; g.level.cover = [[7, 5], [8, 5], [7, 6], [8, 6]].map(([x, y]) => ({ x, y, kind: "fueltank" as const, hp: 24, max: 24 }));
	g.p.weapons[0] = { id: "laser", mk: 1, ammo: 2 }; act(g, { type: "fire", x: 7, y: 5 }); assert.equal(g.level.cover.length, 0); assert.ok(!g.over && g.p.hp > 0);
});

test("a generator overloads: turned three times by hand it stops, left alone it blows up", () => {
	const gen = () => { const g = hall(); g.p.x = 5; g.p.y = 5; g.p.hp = g.p.maxHp = 200; g.level.cover = [{ x: 6, y: 5, kind: "generator", hp: 50, max: 50, over: 14, tried: true }]; return g; };
	const g = gen(); g.p.energy = 0; for (let i = 0; i < 3; i++) assert.ok(act(g, { type: "move", dx: 1, dy: 0 }));
	assert.ok(!g.level.cover[0].over && g.p.energy >= g.p.maxEnergy - 1 && g.p.x === 5 && g.saved === 1);
	for (let i = 0; i < 20; i++) act(g, { type: "wait" }); assert.equal(g.level.cover.length, 1); assert.equal(g.p.hp, 200);
	const k = gen(); let n = 0; while (k.level.cover.length && n < 30) { if (k.level.cover[0].over === 1) assert.ok(danger(k).some(q => same(q, k.p))); act(k, { type: "wait" }); n++; } assert.equal(n, 14); assert.ok(k.p.hp + k.p.shield < 236);
	// in real stations they do so on their own, and somebody tells how to stop it
	let some = 0, told = 0, grid = 0;
	for (let seed = 1; seed <= 24; seed++) {
		const g = newGame(seed), l = g.decks[5]!.level; if (l.items.some(i => i.kind === "log" && /wheel|by hand/.test(i.text))) told++; if ([5, 6].some(d => g.decks[d]!.level.items.some(i => i.kind === "log" && /generators\. Let them|heads at once/.test(i.text)))) grid++;
		const e = l.cover.find(c => c.kind === "generator"); if (!e) continue;
		g.decks[0] = { level: g.level, explored: g.explored }; g.level = l; g.decks[5] = null; g.deck = 5; g.left = [0, 1, 2, 3, 4, -1, -1]; l.actors = []; g.explored = new Array(l.w * l.h).fill(0);
		const by = DIRS.map(([dx, dy]) => ({ x: e.x + dx * 2, y: e.y + dy * 2 })).find(q => tile(l, q.x, q.y) === FLOOR && !coverAt(l, q.x, q.y)); if (!by) continue;
		Object.assign(g.p, by); act(g, { type: "wait" }); if (l.cover.some(c => c.over)) some++;
	}
	console.log(`overloads ${some}, told ${told}, grid ${grid} of 24`); assert.ok(some >= 5 && told >= 12 && grid >= 10);
});

test("whoever comes up in a lift leaves it, also those who cannot open a door", () => {
	for (let seed = 1; seed <= 4; seed++) {
		const g = newGame(seed, 2), l = g.decks[2]!.level;
		g.decks[0] = { level: g.level, explored: g.explored }; g.level = l; g.explored = g.decks[2]!.explored; g.decks[2] = null; g.deck = 2; g.left[2] = 0;
		l.actors = []; l.visit = 9999;
		const spot = l.rooms.flatMap(r => [{ x: r.x + 1, y: r.y + 1 }]).find(c => tile(l, c.x, c.y) === FLOOR && !coverAt(l, c.x, c.y) && l.lifts.every(x => steps(x, c) > 12)) ?? l.start;
		Object.assign(g.p, { x: spot.x, y: spot.y });
		l.coming = { t: 1, who: ["bomb", "crawler"], goal: { ...spot } };
		for (let n = 0; n < 40; n++) { g.p.hp = g.p.maxHp = 9999; act(g, { type: "wait" }); if (n === 0) assert.ok(l.actors.length, "they came"); }
		assert.ok(!l.actors.some(a => l.lifts.some(x => same(x, a))), `seed ${seed}: somebody still stands in the lift`);
	}
});

test("a bed can be shot to pieces, a pillar cannot be aimed at", () => {
	const g = newGame(1), l = g.level, bed = g.level.cover.find(c => c.kind === "bed" && !c.fixed);
	assert.ok(bed && bed.hp > 0 && bed.hp <= 34);
	l.cover = l.cover.filter(c => c === bed); l.actors = [];
	const at = DIRS.map(([dx, dy]) => ({ x: bed.x + dx, y: bed.y + dy })).find(c => tile(l, c.x, c.y) === FLOOR)!;
	Object.assign(g.p, at); g.p.hp = g.p.maxHp = 9999; look(g);
	for (let n = 0; n < 5 && l.cover.includes(bed); n++) act(g, { type: "fire", x: bed.x, y: bed.y });
	assert.ok(!l.cover.includes(bed), "it breaks");
	l.cover.push({ kind: "pillar", x: bed.x, y: bed.y, hp: 999, max: 999, fixed: true } as (typeof l.cover)[number]);
	const turn = g.turn; act(g, { type: "fire", x: bed.x, y: bed.y });
	assert.equal(g.turn, turn);
});

test("a camera is seen and hit from the room it looks into, not from behind its wall", () => {
	let tried = 0;
	for (let seed = 1; seed <= 30 && tried < 3; seed++) {
		const g = newGame(seed, 1);
		for (const d of [0, 1, 2, 3, 4, 5]) {
			const l = g.deck === d ? g.level : g.decks[d]!.level;
			for (const cam of l.actors.filter(a => a.kind === "camera")) {
				const [dx, dy] = DIRS[cam.home], back = { x: cam.x - dx * 2, y: cam.y - dy * 2 };
				if (tile(l, back.x, back.y) !== FLOOR || tile(l, cam.x - dx, cam.y - dy) !== FLOOR) continue;
				const h = { ...g, level: l, deck: d, explored: new Array(l.w * l.h).fill(0) } as Game;
				h.p = { ...g.p, ...back }; look(h);
				assert.ok(!threats(h).includes(cam) && !aim(h, cam).ok, `seed ${seed} deck ${d}: from behind`);
				h.p = { ...g.p, x: cam.x + dx, y: cam.y + dy }; look(h);
				assert.ok(threats(h).includes(cam) && aim(h, cam).ok, `seed ${seed} deck ${d}: from the front`);
				tried++;
			}
		}
	}
	assert.ok(tried > 0);
});

test("an EMP opens sealed doors and vaults for good, but no lock of a coloured card", () => {
	const g = newGame(3), l = g.level; l.actors = [];
	const [a, b, c] = l.doors.filter(d => !d.lift);
	a.lock = null; a.sealed = true; b.lock = "orange"; c.lock = "red";
	for (const d of [a, b, c]) {
		const at = DIRS.filter(([dx, dy]) => !dx || !dy).map(([dx, dy]) => ({ x: d.x + dx, y: d.y + dy })).find(q => tile(l, q.x, q.y) === FLOOR && !coverAt(l, q.x, q.y))!;
		Object.assign(g.p, at); g.p.grenades = { frag: 0, emp: 1, smoke: 0, napalm: 0 }; look(g);
		const s = toss(g, "emp", at); assert.ok(s.ok);
		const spot = DIRS.map(([dx, dy]) => ({ x: at.x + dx, y: at.y + dy })).find(q => toss(g, "emp", q).ok)!;
		act(g, { type: "throw", id: "emp", ...spot });
	}
	assert.ok(!a.sealed && a.dead); assert.equal(b.lock, null); assert.equal(c.lock, "red");
});

test("furniture shuts no corner of a room off, and none stands under a camera", () => {
	for (let seed = 1; seed <= 25; seed++) for (const l of makeStation(makeRng(seed * 7), 1).levels) {
		const solid = new Set([...l.cover, ...l.actors.filter(a => a.kind === "egg" || a.dormant), ...(l.fires ?? []), l.terminal].map(c => idx(l, c.x, c.y)));
		const bare = flood(l, l.start, (x, y) => idx(l, x, y) !== idx(l, l.terminal.x, l.terminal.y)), d = flood(l, l.start, (x, y) => !solid.has(idx(l, x, y)));
		l.tiles.forEach((t, i) => { if (t === FLOOR && l.roomAt[i] >= 0 && !solid.has(i) && bare[i] >= 0) assert.ok(d[i] >= 0, `seed ${seed} ${l.name}: ${i % l.w},${Math.floor(i / l.w)} in ${l.rooms.find(r => r.id === l.roomAt[i])?.name}`); });
		for (const a of l.actors) if (a.kind === "camera") assert.ok(!coverAt(l, a.x + DIRS[a.home][0], a.y + DIRS[a.home][1]), `seed ${seed} ${l.name}: under a camera`);
	}
});

test("the choir: most decks are dark, and a trooper gets up once more", () => {
	const g = newGame(4, 3, new Set(), true), dark = [g.level, ...g.decks.flatMap(d => d ? [d.level] : [])].filter(l => l.dark).length;
	assert.equal(dark, 4); assert.ok(g.choir && g.hard === 3);
	const h = hall(); h.choir = true;
	const a = foe(h, "trooper", 8, 5); a.hp = 1; look(h);
	act(h, { type: "fire", x: 8, y: 5 }); assert.ok(a.down && h.level.actors.includes(a), "he lies there");
	h.p.hp = h.p.maxHp = 9999;
	for (let n = 0; n < 20 && a.down; n++) act(h, { type: "wait" });
	assert.ok(!a.down && a.hp > 0, "and gets up");
	h.level.actors.splice(0); const b = foe(hall(), "trooper", 8, 5); assert.ok(!b.down);
});

test("finds in furniture are rare; each station has one or two stashes, and a page in reach tells which piece it is", () => {
	let small = 0, big = 0, decks = 0;
	for (let seed = 1; seed <= 40; seed++) {
		const { levels } = makeStation(makeRng(seed * 11), 1), stashes = levels.flatMap(l => l.cover.filter(c => c.stash).map(c => ({ l, c }))), pages = levels.flatMap(l => l.items.filter(i => i.kind === "log" && STASH_LOGS.some(q => q[0] === i.title && i.text.startsWith(q[1].slice(0, 20)))));
		assert.equal(pages.length, stashes.length, `seed ${seed}`); assert.ok(stashes.length <= 2); big += stashes.length;
		for (const { l, c } of stashes) {
			const room = l.rooms.find(r => r.id === l.roomAt[idx(l, c.x, c.y)])!.name;
			assert.ok(pages.some(i => i.kind === "log" && i.text.includes(`${room}, ${l.name}`) && !/[{}]/.test(i.text) && i.text.length < 300), `seed ${seed}: ${room}`); assert.ok(c.loot!.length >= 6);
		}
		for (const l of levels) { decks++; const n = l.cover.filter(c => c.loot && !c.stash); small += n.length; assert.ok(n.length <= 2); for (const c of n) assert.ok(HOLDS.has(c.kind)); }
	}
	assert.ok(big >= 50, `${big} stashes in 40 stations`); assert.ok(small / decks > 0.4 && small / decks < 1, `${small / decks} a deck`);
	for (const q of [...STASH_LOGS, ...DRAWER_LOGS]) assert.match(markNames(q[0]), /class="name"/, q[0]);
});
test("a piece of furniture gives what is in it when you walk into it, and when it breaks", () => {
	for (const how of ["open", "break"] as const) {
		const g = hall(), desk = { x: 6, y: 5, kind: "desk" as const, hp: 5, max: 28, loot: [{ kind: "med" as const }, { kind: "grenade" as const, id: "frag" as const, n: 2 }] };
		g.level.cover = [desk]; g.level.items = []; look(g); const turn = g.turn;
		if (how === "open") act(g, { type: "move", dx: 1, dy: 0 }); else act(g, { type: "fire", x: 6, y: 5 });
		assert.equal(g.level.items.length, 2, how); assert.equal(g.turn, turn + 1); assert.equal(g.level.cover.length, how === "open" ? 1 : 0); assert.ok(!desk.loot);
		assert.ok(g.level.items.every(i => !same(i, g.p) && tile(g.level, i.x, i.y) === FLOOR && !coverAt(g.level, i.x, i.y)));
		if (how === "open") { act(g, { type: "move", dx: 1, dy: 0 }); assert.equal(g.level.items.length, 2, "only once"); assert.equal(g.turn, turn + 1); }
	}
});

/** A room, a door in its right wall, and a passage behind it. */
function doorway() {
	const g = hall(), l = g.level;
	l.roomAt = l.tiles.map((t, i) => t === FLOOR && i % l.w < 9 ? 0 : -1);
	for (let y = 0; y < l.h; y++) for (let x = 9; x < l.w; x++) if (x === 9 || y !== 5) l.tiles[y * l.w + x] = WALL;
	l.tiles[5 * l.w + 9] = DOOR; const d = { x: 9, y: 5, open: 0, lock: null } as Level["doors"][number]; l.doors = [d];
	Object.assign(g.p, { x: 7, y: 5 }); g.p.weapons = [{ id: "laser", mk: 1, ammo: 2 }, { id: "pistol", mk: 1, ammo: 8 }]; g.p.hand = 0; look(g);
	return { g, l, d };
}
test("the laser welds a door shut and cuts it open again; a trooper takes ten turns to break it down", () => {
	const { g, l, d } = doorway();
	assert.equal(aim(g, d).weld, "weld"); act(g, { type: "fire", x: 9, y: 5 });
	assert.ok(d.weld! > 0); assert.equal(g.p.weapons[0].ammo, 1);
	const a = foe(g, "trooper", 12, 5); a.state = "hunt"; a.goal = { x: 7, y: 5 };
	let blows = 0, turns = 0;
	while (l.doors.includes(d) && turns++ < 30) { act(g, { type: "wait" }); blows += g.events.filter(e => e.type === "cue" && e.what === "bang").length; g.p.hp = 50; }
	assert.equal(blows, 10); assert.equal(tile(l, 9, 5), FLOOR);
	assert.ok(g.events.some(e => e.type === "impact" && e.kind === "door" && e.at.x === 9 && e.at.y === 5));
	const o = doorway(); act(o.g, { type: "fire", x: 9, y: 5 }); assert.equal(aim(o.g, o.d).weld, "cut"); act(o.g, { type: "fire", x: 9, y: 5 }); assert.ok(!o.d.weld && o.d.open);
});
test("what cannot open doors leaves a welded one alone; you can shoot and strike it down", () => {
	const { g, l, d } = doorway(); act(g, { type: "fire", x: 9, y: 5 });
	const a = foe(g, "skitter", 11, 5); a.state = "hunt"; a.goal = { x: 7, y: 5 };
	for (let i = 0; i < 6; i++) act(g, { type: "wait" });
	assert.equal(d.weld, 60);
	g.p.hand = 1; act(g, { type: "fire", x: 9, y: 5 }); assert.equal(d.weld, 50);
	g.p.x = 8; look(g); act(g, { type: "move", dx: 1, dy: 0 }); assert.equal(d.weld, 42); assert.equal(g.p.x, 8);
	assert.ok(l.doors.includes(d));
});
test("one who is followed does not stop in the door to shoot, but lets the others in", () => {
	const { g, l, d } = doorway(); g.p.x = 3; g.p.hp = g.p.maxHp = 9999; d.open = 3; look(g);
	const all = [10, 11, 12].map(x => foe(g, "trooper", x, 5)); all.forEach((a, i) => { a.state = "hunt"; a.goal = { x: 3, y: 5 }; a.id = 2 + 2 * i; });
	for (let i = 0; i < 14; i++) act(g, { type: "wait" });
	// (nobody is behind the last one: he may stay where he sees you)
	assert.ok(all.slice(0, 2).every(a => a.x < 8) && all[2].x <= 9, all.map(a => `${a.x},${a.y}`).join(" ")); assert.ok(l.doors.includes(d));
});
test("a step into fuel is heard", () => {
	const g = hall(), l = g.level; l.spills = [{ x: g.p.x + 1, y: g.p.y }]; look(g);
	act(g, { type: "move", dx: 1, dy: 0 }); assert.ok(g.events.some(e => e.type === "cue" && e.what === "splash"));
});
/** The hall as one room of works, with a door in its right wall. */
function workshop(kind: keyof typeof WORKS) {
	const g = hall(), l = g.level; l.rooms = [{ id: 0, name: "Test", zone: 0, x: 1, y: 1, w: 9, h: 7 }];
	l.tiles = l.tiles.map((_, i) => { const x = i % 20, y = Math.floor(i / 20); return x >= 1 && x <= 9 && y >= 1 && y <= 7 ? FLOOR : x > 10 && x < 19 && y === 4 ? FLOOR : x === 10 && y === 4 ? DOOR : WALL; });
	l.roomAt = l.tiles.map((t, i) => t === FLOOR && i % 20 < 10 ? 0 : -1); l.doors = [{ x: 10, y: 4, open: 0, lock: null }]; l.terminal = { x: 18, y: 4, used: true };
	const w = { kind, room: 0, state: "idle", t: 0, levers: kind === "burner" || kind === "crane" ? [{ x: 1, y: 0 }, { x: 9, y: 0 }] : [] } as NonNullable<Level["works"]>[number]; l.works = [w];
	Object.assign(g.p, { x: 9, y: 4, hp: 900, maxHp: 900 }); look(g);
	return { g, l, w, d: l.doors[0] };
}
const wait = (g: Game, n = 1) => { for (let i = 0; i < n; i++) act(g, { type: "wait" }); };
test("the wash shuts the doors two steps in, only stings you, kills what is alien, and lets you go for good", () => {
	const { g, w, d } = workshop("wash"); wait(g); assert.equal(w.state, "idle");
	act(g, { type: "move", dx: -1, dy: 0 }); assert.equal(w.state, "on"); assert.ok(d.sealed);
	const a = foe(g, "crawler", 5, 4); a.stun = 99; const was = g.p.hp + g.p.shield; assert.equal(danger(g).length, 0);
	const out = jets(g.level, w); assert.ok(out.length >= 5 && new Set(out.map(j => j.side)).size === 2);
	wait(g, 3); assert.ok(!d.sealed && w.done); wait(g, 3); assert.equal(w.state, "idle");
	assert.ok(!g.level.actors.includes(a)); const cost = was - g.p.hp - g.p.shield; assert.ok(cost > 0 && cost <= 6, `${cost}`);
	const { g: h } = workshop("wash"); wait(h); h.p.hp = 1; h.p.shield = 0; act(h, { type: "move", dx: -1, dy: 0 }); wait(h, 4); assert.equal(h.over, "");
});
test("the burner: a switch stops a stuck timer, then gives one flame, which is announced", () => {
	const { g, l, w } = workshop("burner"); w.auto = true; w.t = 1; const a = foe(g, "rewired", 5, 4); a.stun = 99; a.hp = a.max = 200;
	wait(g); assert.equal(danger(g).length, 9); wait(g); assert.ok(a.hp <= 170 && l.pools!.some(q => q.fire));
	Object.assign(g.p, { x: 1, y: 1 }); look(g); act(g, { type: "move", dx: 0, dy: -1 }); assert.ok(!w.auto); wait(g, 6); const hp = a.hp;
	assert.equal(danger(g).length, 0); act(g, { type: "move", dx: 0, dy: -1 }); assert.ok(a.hp === hp || w.state === "rest"); wait(g, 2); assert.ok(a.hp < hp);
	wait(g, 4); g.p.weapons = [{ id: "pistol", mk: 1, ammo: 8 }]; g.p.hand = 0; assert.ok(aim(g, { x: 9, y: 0 }).lever);
});
test("containment warns, counts to three, locks and gasses what is alien; robots do not set it off", () => {
	const { g, w, d } = workshop("purge"); const r = foe(g, "robot", 2, 2); r.stun = 99; wait(g); assert.equal(w.state, "idle"); g.level.actors = [];
	const a = foe(g, "stalker", 2, 4); a.stun = 99; a.hp = a.max = 42; wait(g); assert.equal(w.state as string, "warn"); const state = () => w.state as string;
	g.p.x = 12; wait(g, 3); assert.equal(w.state, "on"); assert.ok(d.sealed); const hp = g.p.hp + g.p.shield;
	wait(g, 4); assert.ok(!g.level.actors.includes(a)); assert.ok(!d.sealed); assert.equal(g.p.hp + g.p.shield, hp); assert.equal(w.state, "rest");
});
test("stations have these rooms now and then, whole and with their switches", () => {
	const n = Object.fromEntries(COMMON.map(k => [k, 0])), N = 60;
	for (let seed = 1; seed <= N; seed++) for (const l of makeStation(makeRng(seed * 31), 1).levels) for (const w of l.works ?? []) if (w.kind !== "fumes") {
		n[w.kind]++; const r = l.rooms[w.room]; assert.ok(!l.lifts.some(x => x.x >= r.x && x.x < r.x + r.w && x.y === r.y - 2));
		if (w.kind === "burner" || w.kind === "crane") { assert.ok(w.levers.length >= 1); for (const q of w.levers) assert.ok(tile(l, q.x, q.y) === WALL && tile(l, q.x, q.y + 1) === FLOOR && !coverAt(l, q.x, q.y + 1)); }
		if (w.kind === "gate") {
			// the only way from one half to the other is through the gate; the box can be reached from both sides
			assert.equal(tile(l, w.gate!.x, w.gate!.y), FLOOR); assert.ok(coverAt(l, w.box!.x, w.box!.y)?.fixed); for (const s of [-1, 1]) assert.ok(tile(l, w.box!.x + s, w.box!.y) === FLOOR && !coverAt(l, w.box!.x + s, w.box!.y));
			for (let y = r.y; y < r.y + r.h; y++) if (y !== w.gate!.y && y !== w.box!.y) assert.equal(tile(l, w.gate!.x, y), WALL);
		}
		if (w.kind === "spores") assert.ok(w.caps!.length >= 4); if (w.kind === "echo") assert.ok(w.other !== w.room && l.rooms[w.other!]);
		if (w.kind === "purge") assert.ok(!l.seal && l.actors.some(a => l.roomAt[idx(l, a.x, a.y)] === w.room));
	}
	console.log(JSON.stringify(n)); assert.ok(Object.values(n).every(k => k > N * 0.15 && k < N * 0.9), JSON.stringify(n));
});

test("the Overseer: in order, not everything, and other words in the next game", async () => {
	const { WORDS } = await import("../src/core/marr.ts"), order = WORDS.filter(w => !w.when).map(w => w.id); let said = 0; const N = 40, sets = new Set<string>();
	const play = (seed: number, known = new Set<string>()) => {
		const g = newGame(seed, 1, known), x = g.level.lifts[0]; g.level.actors = []; Object.assign(g.p, { x: x.x, y: x.y }); act(g, { type: "lift" }); g.kills = 30; g.saved = 1;
		for (let deck = 1; deck < 7; deck++) { g.deck = deck; for (let i = 0; i < 160; i++) { g.level.actors = []; g.level.coming = undefined; g.p.hp = g.p.maxHp = 50; g.over = ""; act(g, { type: "wait" }); } }
		return (g.marr!.lines ?? []).filter(k => WORDS.some(w => k.startsWith("say:" + w.id)));
	};
	for (let seed = 1; seed <= N; seed++) {
		const a = play(seed), ids = a.map(k => k.slice(4).replace(/\d+$/, "")), general = ids.filter(i => order.includes(i));
		assert.equal(ids[0], "hello"); assert.deepEqual(general, order.filter(i => general.includes(i))); assert.equal(new Set(ids).size, ids.length);
		said += ids.length; sets.add(a.join());
		const b = play(seed, new Set(a)); assert.ok(b.every(k => !a.includes(k)), "again the same words");
	}
	console.log(`he says ${said / N} of ${WORDS.length} sets a game`);
	assert.ok(said / N > WORDS.length * 0.35 && said / N < WORDS.length * 0.6); assert.ok(sets.size > N * 0.9);
});

test("puffballs burst beside you and when shot, and blind both sides", () => {
	const { g, l, w } = workshop("spores"); w.caps = [{ x: 7, y: 4 }, { x: 2, y: 4 }]; wait(g); assert.equal(w.caps.length, 2);
	act(g, { type: "move", dx: -1, dy: 0 }); assert.equal(w.caps.length, 1); assert.ok(l.clouds!.length >= 6); assert.ok(!sees(l, { x: 9, y: 4 }, { x: 4, y: 4 }));
	l.clouds = []; look(g); g.p.weapons = [{ id: "pistol", mk: 1, ammo: 8 }]; g.p.hand = 0; act(g, { type: "fire", x: 2, y: 4 }); assert.equal(w.caps.length, 0);
});
test("rain puts out fire, washes the floor, and hides a shot", () => {
	const { g, l, w } = workshop("rain"); w.levers = [{ x: 9, y: 0 }]; l.pools = [{ x: 3, y: 3, t: 9, fire: true }, { x: 4, y: 3, t: 9 }]; l.spills = [{ x: 2, y: 6 }]; Object.assign(g.p, { x: 9, y: 1 }); look(g);
	const a = foe(g, "trooper", 15, 4); act(g, { type: "move", dx: 0, dy: -1 }); assert.equal(w.state, "on"); assert.ok(!l.pools!.length && !l.spills!.length);
	g.p.weapons = [{ id: "shotgun", mk: 1, ammo: 6 }]; g.p.hand = 0; w.levers.push({ x: 7, y: 0 }); act(g, { type: "fire", x: 7, y: 0 }); assert.equal(a.state, "idle");
	wait(g, 30); assert.equal(w.state, "idle");
});
test("what is loud in the echo chamber sends them to another room", () => {
	const { g, l, w } = workshop("echo"); l.rooms.push({ id: 1, name: "Far", zone: 0, x: 14, y: 3, w: 3, h: 3 }); w.other = 1; const a = foe(g, "trooper", 12, 4);
	w.kind = "echo"; const m = { kind: "burner", room: 0, state: "idle", t: 0, levers: [{ x: 9, y: 0 }] } as NonNullable<Level["works"]>[number]; l.works!.push(m);
	act(g, { type: "fire", x: 9, y: 0 }); assert.equal(a.state, "hunt"); assert.deepEqual(a.goal, { x: 15, y: 4 });
});
test("between mirrors the laser goes on at the angle it came in, and the preview shows all of it", () => {
	const { g, l } = workshop("mirror"); g.p.weapons = [{ id: "laser", mk: 1, ammo: 2 }]; g.p.hand = 0; Object.assign(g.p, { x: 2, y: 2 }); look(g);
	const straight = reflected(l, { x: 2, y: 5 }, { x: 5, y: 5 }, 30); assert.ok(straight.cells.some(c => c.x === 1 && c.y === 5), "back past where you stand"); assert.ok(straight.path.every(([, y]) => Math.abs(y - 5) < 1e-6));
	const slant = reflected(l, { x: 2, y: 2 }, { x: 4, y: 4 }, 30); assert.ok(slant.path.length > 3);
	for (let i = 1; i < slant.path.length; i++) assert.ok(Math.abs(Math.abs(slant.path[i][0] - slant.path[i - 1][0]) - Math.abs(slant.path[i][1] - slant.path[i - 1][1])) < 1e-6);
	// somebody behind a corner of the way, not on the straight line
	const a = foe(g, "trooper", 8, 6); a.stun = 99; const s = aim(g, { x: 6, y: 6 }); assert.ok(s.path && s.hits.some(h => h.a === a) === s.cells.some(c => same(c, a)));
	const t = aim(g, { x: 5, y: 2 }); assert.ok(t.back! > 0 && t.self); const hp = g.p.hp + g.p.shield; a.x = 5; a.y = 2; look(g); act(g, { type: "fire", x: 5, y: 2 }); assert.ok(g.p.hp + g.p.shield < hp); assert.ok(g.events.some(e => e.type === "shot" && e.path!.length > 2));
});
test("the gate screams at weapons; the box takes them and gives them back on the other side", () => {
	const { g, l, w } = workshop("gate"); w.gate = { x: 5, y: 4 }; w.box = { x: 5, y: 3 }; l.cover = [{ x: 5, y: 3, kind: "locker", hp: 1, max: 1, fixed: true }]; for (let y = 1; y < 8; y++) if (y !== 3 && y !== 4) l.tiles[y * l.w + 5] = WALL;
	g.p.weapons = [{ id: "pistol", mk: 2, ammo: 10 }, { id: "laser", mk: 1, ammo: 1 }]; g.p.grenades = { frag: 2 }; l.terminal.used = false; Object.assign(g.p, { x: 6, y: 3 }); look(g);
	act(g, { type: "move", dx: -1, dy: 0 }); assert.equal(g.p.weapons[0].id, "hands"); assert.ok(w.kept);
	const f = foe(g, "trooper", 7, 3); f.stun = 9; const hp = f.hp; act(g, { type: "fire", x: 7, y: 3 }); assert.equal(f.hp, hp - 8); g.level.actors = [];
	for (const [dx, dy] of [[0, 1], [-1, 0], [-1, 0], [0, -1]]) act(g, { type: "move", dx, dy }); assert.deepEqual([g.p.x, g.p.y, g.alarm], [4, 3, 0]);
	act(g, { type: "move", dx: 1, dy: 0 }); assert.deepEqual(g.p.weapons.map(q => q.id + q.mk), ["pistol2", "laser1"]); assert.equal(g.p.grenades!.frag, 2); assert.ok(!w.kept);
	act(g, { type: "move", dx: 0, dy: 1 }); act(g, { type: "move", dx: 1, dy: 0 }); assert.ok(g.alarm > 0);
});
test("the gate screams at robots and armed husks who come through, not at beasts or bare hands, and not again while it screams", () => {
	const through = (kind: Actor["kind"]) => { const { g, l, w } = workshop("gate"); w.gate = { x: 5, y: 4 }; w.box = { x: 5, y: 3 }; l.cover = []; for (let y = 1; y < 8; y++) if (y !== 4) l.tiles[y * l.w + 5] = WALL; l.terminal.used = false; g.p.hp = g.p.maxHp = 9000; Object.assign(g.p, { x: 1, y: 4 }); const a = foe(g, kind, 7, 4); a.hp = a.max = 900; a.state = "hunt"; a.goal = { x: 1, y: 4 }; look(g); let n = 0; for (let i = 0; i < 14; i++) { act(g, { type: "wait" }); n += g.events.filter(e => e.type === "alarm").length; if ((a.state as string) === "idle") a.state = "hunt"; if ((a.state as string) === "hunt") a.goal = { x: 1, y: 4 }; } return { n, x: a.x }; };
	for (const kind of ["brute", "bomb"] as const) { const r = through(kind); assert.equal(r.n, 1, `${kind} ${JSON.stringify(r)}`); }
	for (const kind of ["crawler", "skitter", "rewired"] as const) { const r = through(kind); assert.ok(r.x < 5, `${kind} came through: ${r.x}`); assert.equal(r.n, 0, kind); }
	const { g, l, w } = workshop("gate"); w.gate = { x: 5, y: 4 }; l.terminal.used = false; const t = foe(g, "trooper", 5, 4); t.stun = 0; look(g); act(g, { type: "wait" }); assert.ok(g.alarm > 0, "an armed husk");
	const again = g.level.alarms; act(g, { type: "wait" }); assert.equal(g.level.alarms, again);
});
test("an alarm brings them to where it was raised, not to where you are by then", () => {
	const { g, l, w } = workshop("gate"); w.gate = { x: 5, y: 4 }; w.box = { x: 5, y: 3 }; l.cover = []; for (let y = 1; y < 8; y++) if (y !== 4) l.tiles[y * l.w + 5] = WALL; l.terminal.used = false; g.p.hp = g.p.maxHp = 9000; Object.assign(g.p, { x: 1, y: 1 });
	const t = foe(g, "trooper", 5, 4), far = foe(g, "skitter", 8, 7); t.id = 5; far.id = 6; far.stun = 1; look(g); act(g, { type: "wait" }); assert.ok(g.alarm > 0); assert.deepEqual([far.goal!.x, far.goal!.y], [5, 4]); assert.deepEqual([l.coming!.goal.x, l.coming!.goal.y], [5, 4]); assert.ok(g.msgs.some(m => /on its way to/.test(m.text)));
	// your own: where you stood, and it stays there when you go on
	const h = hall(), a = foe(h, "crawler", 17, 9); a.id = 7; a.stun = 5; const cam = foe(h, "camera", 5, 0, 4); cam.id = 8; for (let i = 0; i < 6 && !h.alarm; i++) { h.p.x = 5; h.p.y = 3; act(h, { type: "wait" }); }
	assert.ok(h.alarm > 0); const at = { ...a.goal! }; assert.deepEqual([at.x, at.y], [5, 3]); act(h, { type: "move", dx: -1, dy: 0 }); act(h, { type: "move", dx: -1, dy: 0 }); assert.deepEqual([a.goal!.x, a.goal!.y], [5, 3]);
});
test("a single barrel is pushed like a wheelchair, three of them are not", () => {
	const g = hall(); g.level.cover = [{ x: 6, y: 5, kind: "barrel", hp: 8, max: 8 }]; look(g); act(g, { type: "move", dx: 1, dy: 0 }); assert.deepEqual([g.p.x, g.level.cover[0].x], [6, 7]);
	g.level.cover[0].kind = "barrels"; act(g, { type: "move", dx: 1, dy: 0 }); assert.deepEqual([g.p.x, g.level.cover[0].x], [6, 7]);
});
test("in the cold machines freeze and take more, and everybody else is slow", () => {
	const { g, l } = workshop("echo"); l.works = []; l.rooms[0].name = "Cold Store"; const r = foe(g, "robot", 2, 2), n = foe(g, "rewired", 1, 6); n.id = 3; r.id = 2; for (const a of [r, n]) { a.state = "hunt"; a.goal = { x: 9, y: 4 }; }
	g.p.hp = 900; wait(g, 3); assert.ok(r.frozen && r.stun); assert.ok(hitOnActor(g, r, 10).dmg === 15);
	const t = g.turn; act(g, { type: "move", dx: 0, dy: 1 }); act(g, { type: "move", dx: 0, dy: -1 }); assert.equal(g.turn - t, 3);
	assert.ok(n.x <= 5, `${n.x}`);
});
test("the last room has three gates, one of them boards, and what you do is counted", () => {
	for (let seed = 1; seed <= 40; seed++) {
		const l = makeStation(makeRng(seed * 17)).levels[1], r = l.rooms.find(r => r.name === "Departures")!, on = l.gates!.filter(q => q.state === "BOARDING");
		assert.equal(l.gates!.length, 3); assert.equal(on.length, 1); assert.deepEqual([on[0].x, on[0].y - 1], [l.pod!.x, l.pod!.y]);
		for (const q of l.gates!) { assert.equal(l.roomAt[idx(l, q.x, q.y + 1)], r.id); assert.equal(tile(l, q.x, q.y), q === on[0] ? DOOR : WALL); }
	}
	const g = hall(), a = foe(g, "trooper", 8, 5); a.hp = 5; a.stun = 9; act(g, { type: "fire", x: 8, y: 5 }); act(g, { type: "move", dx: 0, dy: 1 });
	assert.equal(g.tally!.shots.pistol, 1); assert.equal(g.tally!.dealt, 5); assert.equal(g.tally!.fell.trooper, 1); assert.equal(g.tally!.steps, 1);
});
test("the crane drops its container a turn after you chose the cell, on whoever is there then, and takes it up again", () => {
	const { g, l, w } = workshop("crane"); assert.equal(hoist(g, { x: 4, y: 4 }).ok, false); assert.equal(act(g, { type: "crane", x: 4, y: 4 }), false);
	Object.assign(g.p, { x: 1, y: 1, shield: 0 }); look(g); assert.ok(craneAt(g));
	const a = foe(g, "rewired", 5, 4), b = foe(g, "robot", 6, 4), c = foe(g, "robot", 8, 4); [b, c].forEach((q, i) => { q.id = 700 + i; }); for (const q of [a, b, c]) { q.stun = 99; q.hp = q.max = 80; }
	l.cover = [{ x: 8, y: 6, kind: "pillar", hp: 1, max: 1, fixed: true }]; assert.equal(hoist(g, { x: 8, y: 6 }).ok, false); assert.equal(hoist(g, { x: 12, y: 4 }).ok, false);
	assert.deepEqual(hoist(g, { x: 5, y: 4 }).hits.map(h => h.dmg), [90, 30]);
	assert.ok(act(g, { type: "crane", x: 5, y: 4 })); assert.equal(a.hp, 80); assert.equal(danger(g).length, 9); assert.equal(hoist(g, { x: 4, y: 4 }).ok, false);
	wait(g); assert.ok(!l.actors.includes(a)); assert.equal(b.hp, 50); assert.equal(c.hp, 80); assert.equal(coverAt(l, 5, 4)?.kind, "container"); assert.equal(danger(g).length, 0);
	wait(g, 4); assert.ok(!coverAt(l, 5, 4)); assert.equal(w.state, "rest"); wait(g, 4); assert.equal(w.state, "idle");
	// on yourself: it hurts, and it does not bury you
	const hp = g.p.hp + g.p.shield; act(g, { type: "crane", x: 1, y: 1 }); wait(g); assert.ok(g.p.hp + g.p.shield <= hp - 20, `${hp} ${g.p.hp} ${g.p.shield} ${g.msgs.slice(-4).map(m => m.text).join("|")}`); assert.ok(!coverAt(l, 1, 1)); wait(g, 5); assert.equal(w.state, "idle");
	// walking into the panel costs no turn
	const t = g.turn; assert.equal(act(g, { type: "move", dx: 0, dy: -1 }), false); assert.equal(g.turn, t);
});
test("you walk out of a lift on a new deck only where nobody sees you and nothing waits, and it costs no turn", () => {
	let out = 0, all = 0; const ways = new Set<number>();
	for (let seed = 1; seed <= 25; seed++) for (const x of newGame(seed).level.lifts) {
		const g = newGame(seed); Object.assign(g.p, { x: x.x, y: x.y }); act(g, { type: "lift" }); assert.equal(g.deck, x.to); all++; ways.add(entrance(g));
		const from = { ...g.p }, turn = g.turn, hp = g.p.hp; if (!stepOut(g)) { assert.ok(same(g.p, from)); continue; }
		out++; assert.deepEqual([g.p.x, g.p.y, g.turn, g.p.hp], [from.x, from.y + 2, turn, hp]); assert.ok(!threats(g).some(t => t.kind !== "camera" && sees(g.level, t, g.p) && steps(t, g.p) < 8 && !t.stun && t.state !== "idle"));
	}
	assert.equal(ways.size, 3); assert.ok(out > all * 0.4, `${out} of ${all}`); console.log(`${out} of ${all} lifts let you out`);
});
test("a turret is cover whether it is on or not, and whoever stands in the way takes the shot first", () => {
	const g = hall(), l = g.level; Object.assign(g.p, { x: 2, y: 4 }); g.p.moved = false; look(g);
	const t = foe(g, "turret", 3, 4); t.state = "off"; t.id = 801; const s = foe(g, "trooper", 8, 4); s.id = 802;
	assert.equal(hitOnPlayer(g, s, 20).dmg, 10); t.state = "idle"; assert.equal(hitOnPlayer(g, s, 20).cover?.kind, "sentry"); l.actors = [s];
	assert.equal(hitOnPlayer(g, s, 20).dmg, 20);
	// one of his own before him: half for you, the other half for that one
	const b = foe(g, "rewired", 5, 4); b.id = 803; b.hp = b.max = 60; b.stun = 99; assert.equal(hitOnPlayer(g, s, 20).dmg, 10); assert.equal(hitOnPlayer(g, s, 20, true).dmg, 20);
	// the pistol stops in him, however good it is: only the laser goes on
	const c = foe(g, "rewired", 7, 4); c.id = 804; for (const q of [s, c]) { q.hp = q.max = 60; q.stun = 99; } g.p.hand = 0; const w = g.p.weapons[0]; assert.equal(w.id, "pistol"); w.mk = 1;
	const hits = () => aim(g, s).hits.map(h => [h.a.id, h.dmg]); assert.deepEqual(hits(), [[803, 10]]); assert.equal(aim(g, s).blocked, b);
	w.mk = 2; assert.deepEqual(hits(), [[803, 15]]); w.mk = 3; assert.deepEqual(hits(), [[803, 20]]);
	act(g, { type: "fire", x: 8, y: 4 }); assert.deepEqual([b.hp, c.hp, s.hp], [40, 60, 60]);
	// he shoots through the others
	for (const q of [b, c]) q.stun = 99; delete s.stun; s.state = "aim"; const was = b.hp + c.hp; act(g, { type: "wait" }); assert.ok(b.hp + c.hp < was);
});
test("what you died of is told in plain words", () => {
	const g = hall(), a = foe(g, "brute", g.p.x + 1, g.p.y); g.p.hp = 5; g.p.shield = 0; g.p.moved = false; a.state = "hunt"; a.goal = { x: g.p.x, y: g.p.y };
	for (let i = 0; i < 6 && !g.over; i++) { g.p.shield = 0; act(g, { type: "wait" }); }
	assert.equal(g.over, "dead"); assert.match(epitaph(g), /^A loader brute killed you on .+\. You had 5 health left and no shield, and it did \d+ damage\.$/); console.log(epitaph(g));
});
test("a fuel barrel that kills you is named as well", () => {
	const g = hall(), l = g.level; g.p.hp = 3; g.p.shield = 0; l.cover = [{ x: g.p.x + 1, y: g.p.y, kind: "barrel", hp: 1, max: 8 }]; look(g);
	act(g, { type: "fire", x: g.p.x + 1, y: g.p.y }); assert.equal(g.over, "dead"); assert.match(epitaph(g), /^An exploding .+ killed you on .+\. You had 3 health left and no shield, and it did \d+ damage\.$/); console.log(epitaph(g));
});
test("a camera that you see and that is near enough can be hit from there, however slanting the line, with every weapon", () => {
	let n = 0;
	for (let seed = 1; seed <= 12; seed++) { const g = newGame(seed); for (const d of [0, 1, 2, 3]) {
		const l = g.deck === d ? g.level : g.decks[d]!.level, all = l.actors; delete l.smoke;
		for (const cam of all.filter(a => a.kind === "camera")) { l.actors = [cam]; for (let y = cam.y - 8; y <= cam.y + 8; y++) for (let x = cam.x - 8; x <= cam.x + 8; x++) {
			if (tile(l, x, y) !== FLOOR || coverAt(l, x, y)) continue;
			const h = { ...g, level: l, deck: d, explored: new Array(l.w * l.h).fill(0) } as Game; h.p = { ...g.p, x, y, weapons: [{ id: "pistol", mk: 1, ammo: 8 }, { id: "laser", mk: 1, ammo: 2 }, { id: "shotgun", mk: 1, ammo: 6 }] }; look(h);
			if (!threats(h).includes(cam)) continue;
			for (const hand of Math.hypot(x - cam.x, y - cam.y) <= 5 ? [0, 1, 2] : [0, 1]) { h.p.hand = hand; const s = aim(h, { x: cam.x, y: cam.y }); assert.ok(s.ok && s.hits.some(q => q.a === cam), `seed ${seed} deck ${d} camera ${cam.x},${cam.y} from ${x},${y} weapon ${hand}: ${s.why}`); n++; }
		} } l.actors = all; } }
	assert.ok(n > 500); console.log(`${n} shots at cameras`);
});
test("secrets: nothing tells you, until it has happened; then it stays with you", () => {
	const g = hall(), l = g.level; g.p.grenades = { emp: 2 }; l.doors = [{ x: 9, y: 5, open: 0, lock: null, sealed: true }]; l.tiles[idx(l, 9, 5)] = DOOR; const h = foe(g, "trooper", 7, 5); h.hp = h.max = 90; look(g);
	assert.equal(foundOf(g, "emp").length, 0); assert.equal(toss(g, "emp", { x: 8, y: 5 }).hits.length, 0, "the preview gives nothing away");
	act(g, { type: "throw", id: "emp", x: 8, y: 5 }); assert.ok(knows(g, "emp.locks") && knows(g, "emp.husks")); assert.ok(g.msgs.some(m => m.text.startsWith("Discovered: "))); assert.equal(foundOf(g, "emp").length, 2);
	assert.deepEqual(newGame(3, 1, new Set(["found:emp.locks"])).found, ["emp.locks"]);
	for (const t of Object.values(SECRETS)) assert.ok(t.length < 110, t);
	let some = 0; for (let seed = 1; seed <= 80; seed++) some += makeStation(makeRng(seed * 7)).levels.flatMap(l => l.items).filter(i => i.kind === "log" && HINTS.some(q => q[1] === i.text)).length;
	assert.ok(some > 10 && some < 45, `${some} hints in 80 stations`);
});
test("pages he knows come up less often, hints take the place of some; cards, hiding places and special rooms are always told", () => {
	const pages = (levels: Level[]) => levels.flatMap(l => l.items).flatMap(i => i.kind === "log" ? [i] : []), N = 12, n = { first: 0, later: 0, hints: 0, hinted: 0 };
	const known = new Set([...keysOf(Array.from({ length: 12 }, (_, k) => pages(makeStation(makeRng(k + 900)).levels)).flat().map(i => i.text)).filter(k => !k.startsWith("hint")), "found:emp.locks"]);
	for (let seed = 1; seed <= N; seed++) {
		const one = pages(makeStation(makeRng(seed * 11)).levels), l2 = makeStation(makeRng(seed * 11), 1, known).levels, two = pages(l2);
		n.first += keysOf(one.map(i => i.text)).length; n.later += keysOf(two.map(i => i.text)).length;
		const hints = (all: typeof one) => all.filter(i => HINTS.some(q => q[1] === i.text)); n.hints += hints(one).length; n.hinted += hints(two).length;
		assert.ok(new Set(two.map(i => i.text)).size === two.length, "nothing twice"); assert.equal(two.filter(i => i.clue).length, one.filter(i => i.clue).length);
		for (const l of l2) for (const w of l.works ?? []) assert.ok(pages([l]).some(i => i.title === WORKS[w.kind].log[0] && i.text.includes(l.rooms[w.room].name)), w.kind);
	}
	console.log(JSON.stringify(n)); assert.ok(n.later < n.first * 0.75, "fewer of the old ones"); assert.ok(n.hinted > n.hints && n.hinted <= N * 2.5);
	for (const q of HINTS) { assert.ok(q[0].length + q[1].length < 312, q[1]); assert.match(markNames(q[0]), /class="name"/, q[0]); } assert.equal(new Set(HINTS.map(q => q[1])).size, HINTS.length);
	assert.deepEqual(keysOf([HINTS[2][1], "Somebody else wrote this."]), ["hint2"]);
});
test("a loader runs out of fuel when it falls: it gives no spark, but where it burns it burns", () => {
	const kill = (fire: boolean) => { const g = hall(), l = g.level, b = foe(g, "brute", 8, 5); b.hp = 1; b.stun = 9; if (fire) l.pools = [{ x: 9, y: 5, t: 9, fire: true }]; g.p.weapons = [{ id: "pistol", mk: 1, ammo: 8 }]; g.p.hand = 0; look(g); act(g, { type: "fire", x: 8, y: 5 }); assert.ok(!l.actors.includes(b)); return l; };
	const dry = kill(false); assert.ok(dry.spills!.length >= 4 && dry.spills!.some(q => q.x === 8 && q.y === 5)); assert.ok(!dry.pools?.some(q => q.fire));
	const hot = kill(true); assert.ok(hot.pools!.filter(q => q.fire).length >= 4);
});
test("a fuse box lets off its charge once: it hurts what stands before it, stops machines, and takes your shield", () => {
	const g = hall(), l = g.level; l.fuses = [{ x: 8, y: 0 }]; g.p.weapons = [{ id: "pistol", mk: 1, ammo: 8 }]; g.p.hand = 0; g.p.x = 8; g.p.y = 6; const r = foe(g, "robot", 8, 2), far = foe(g, "robot", 12, 2); r.id = 5; far.id = 6; r.hp = r.max = far.hp = far.max = 90; look(g);
	const s = aim(g, { x: 8, y: 0 }); assert.ok(s.ok && s.fuse && !s.self, s.why); act(g, { type: "fire", x: 8, y: 0 }); assert.equal(r.hp, 76); assert.equal(far.hp, 90); assert.ok((r.stun ?? 0) >= 2); assert.ok(l.fuses[0].out); assert.ok(!aim(g, { x: 8, y: 0 }).fuse);
	const h = hall(); h.level.fuses = [{ x: 8, y: 0 }]; h.p.weapons = [{ id: "pistol", mk: 1, ammo: 8 }]; h.p.hand = 0; h.p.x = 8; h.p.y = 2; h.p.hp = h.p.maxHp = 90; look(h); assert.match(aim(h, { x: 8, y: 0 }).self!, /no shield/); act(h, { type: "fire", x: 8, y: 0 }); assert.equal(h.p.shield, 0); assert.equal(h.over, "");
});
test("one shot is enough for a transformer: it hurts and stops all within three cells; three barrels reach farther than one", () => {
	const with_ = (kind: "transformer" | "barrel" | "barrels", hp: number) => { const g = hall(), l = g.level; g.p.weapons = [{ id: "pistol", mk: 1, ammo: 8 }]; g.p.hand = 0; g.p.x = 2; g.p.y = 5; l.cover = [{ x: 9, y: 5, kind, hp, max: hp }]; const near = foe(g, "robot", 9, 8), far = foe(g, "robot", 14, 5); near.id = 5; far.id = 6; near.hp = near.max = far.hp = far.max = 200; near.stun = far.stun = 0; look(g); let n = 0; while (l.cover.length && n++ < 3) act(g, { type: "fire", x: 9, y: 5 }); return { n, near, far }; };
	const t = with_("transformer", 8); assert.equal(t.n, 1); assert.equal(t.near.hp, 170); assert.ok((t.near.stun ?? 0) > 3); assert.equal(t.far.hp, 200);
	assert.equal(with_("barrel", 8).near.hp, 200); assert.equal(with_("barrels", 14).near.hp, 155);
});
test("no large room stands empty, the later decks have barrels and transformers, and a chair stands where the screen looks", () => {
	let bare = 0, rooms = 0, desks = 0; const n = { fuses: [0, 0, 0, 0, 0, 0, 0], barrels: 0, transformers: 0 }, N = 12;
	for (let seed = 1; seed <= N; seed++) makeStation(makeRng(seed * 19), 1).levels.forEach((l, d) => {
		n.fuses[d] += l.fuses?.length ?? 0; for (const f of l.fuses ?? []) assert.ok(tile(l, f.x, f.y) === WALL && tile(l, f.x, f.y + 1) === FLOOR && !coverAt(l, f.x, f.y + 1));
		if (d > 2) { n.barrels += l.cover.filter(c => c.kind === "barrel" || c.kind === "barrels").length; n.transformers += l.cover.filter(c => c.kind === "transformer").length; }
		for (const c of l.cover) if (c.kind === "desk") for (const s of l.chairs ?? []) if (s.kind === "swivel" && steps(s, c) === 1 && (s.x === c.x || s.y === c.y)) { const [dx, dy] = DIRS[c.dir!]; assert.ok((l.chairs ?? []).some(o => o.kind === "swivel" && o.x === c.x + dx && o.y === c.y + dy), `seed ${seed * 19} deck ${d + 1}: nobody sits before the screen at ${c.x},${c.y}`); desks++; }
		for (const r of l.rooms) if (r.w * r.h >= 30 && !l.works?.some(w => w.room === r.id)) { rooms++; if (l.cover.filter(c => l.roomAt[idx(l, c.x, c.y)] === r.id).length < 3) bare++; }
	});
	console.log(JSON.stringify({ rooms, bare, desks, ...n })); assert.ok(bare < rooms * 0.05, `${bare} of ${rooms}`); assert.ok(desks > N); assert.ok(n.fuses.slice(0, 3).every(k => k >= 2 * N), n.fuses.join()); assert.ok(n.barrels > 6 * N && n.transformers > 3 * N);
});
test("a sentry turns after you while it aims, and rests less the harder the game", () => {
	// turns from one burst to the next: calm, normal, hard
	const every = [0, 1, 2].map(hard => { const g = hall(), t = foe(g, "turret", 9, 5, 6), at: number[] = []; g.hard = hard as 0; for (let i = 0; i < 14; i++) { g.p.hp = g.p.maxHp = 900; act(g, { type: "wait" }); if (g.events.some(e => e.type === "shot")) at.push(i); } assert.ok(t.hp); return at[1] - at[0]; });
	assert.deepEqual(every, [5, 4, 3]);
	// one step round it is not enough any more, except when all is calm
	for (const hard of [0, 1] as const) { const g = hall(), t = foe(g, "turret", 9, 5, 6); g.hard = hard; t.state = "aim"; t.goal = { x: 8, y: 7 }; Object.assign(g.p, { x: 8, y: 7, hp: 900, maxHp: 900, shield: 0 }); look(g); act(g, { type: "move", dx: 1, dy: 0 }); assert.equal(g.p.hp < 900, hard > 0, `hard ${hard}`); }
});

test("a hangar: seen through the glass, not shot at; its door empties it, and only what is heavy stays", () => {
	const g = trialGame("hangar"), l = g.level, w = l.works![0], p = g.p;
	Object.assign(p, { x: 10, y: 14 }); look(g);
	const foe = l.actors.find(a => a.kind === "trooper")!;
	assert.ok(visible(g, foe)); assert.ok(!sees(l, p, foe)); assert.ok(!aim(g, foe).ok);
	act(g, { type: "move", dx: 0, dy: -1 }); assert.equal(w.state as string, "warn"); const state = () => w.state as string;
	const items = l.items.length;
	for (let i = 0; i < 12 && state() !== "rest"; i++) { act(g, { type: "wait" }); if (state() === "on") assert.ok(l.doors.find(d => d.x === 3 && d.y === 13)!.sealed); }
	assert.equal(w.state, "rest"); assert.ok(l.actors.some(a => a.kind === "brute")); assert.ok(l.actors.length <= 4, l.actors.map(a => a.kind).join()); assert.ok(g.kills >= 5); assert.ok(l.items.length < items); assert.ok(!l.cover.some(c => c.kind === "barrel"));
	assert.equal(p.hp, p.maxHp); assert.equal(g.over, "");
	for (let i = 0; i < 12; i++) act(g, { type: "wait" });
	assert.equal(w.state, "idle"); assert.ok(!l.doors.some(d => d.sealed));
	// in there yourself, with nothing to hold on to
	Object.assign(p, { x: 10, y: 7 }); l.actors = []; l.cover = []; p.energy = 5; w.state = "on"; w.t = 5; act(g, { type: "wait" }); assert.ok(p.y < 7);
	for (let i = 0; i < 6 && !g.over; i++) act(g, { type: "wait" }); assert.equal(g.over, "dead");
	// and behind something heavy
	const h = trialGame("hangar"); h.level.actors = []; Object.assign(h.p, { x: 9, y: 8 }); h.level.works![0].state = "on"; h.level.works![0].t = 5; act(h, { type: "wait" }); assert.deepEqual([h.p.x, h.p.y], [9, 8]);
});

test("both wetwares run at once, for the energy of both; Surge goes first when it runs out", () => {
	const g = hall(), p = g.p; p.wares = ["aegis", "surge"]; act(g, { type: "ware", id: "surge" }); act(g, { type: "ware", id: "aegis" }); assert.deepEqual([...p.on].sort(), ["aegis", "surge"]);
	act(g, { type: "wait" }); act(g, { type: "wait" }); assert.equal(g.turn, 1); assert.equal(p.energy, 16);
	p.energy = 7; act(g, { type: "wait" }); act(g, { type: "wait" }); assert.equal(p.energy, 3); assert.deepEqual(p.on, ["aegis"]);
	const h = hall(); h.p.wares = ["aegis", "surge"]; h.p.on = ["surge"]; foe(h, "skitter", 6, 5).state = "hunt"; for (let i = 0; i < 12 && h.p.on.length < 2; i++) act(h, { type: "wait" }); assert.ok(h.p.on.includes("aegis"), "it comes on by itself beside Surge");
});
test("the shield holds 30, and 20 from Hard on; power cells charge it to twice that, half of it each", () => {
	assert.deepEqual([0, 1, 2, 3].map(h => newGame(3, h as 0).p.maxShield), [30, 30, 20, 20]);
	const g = hall(), p = g.p, full: number[] = []; p.shield = 0; p.maxShield = 30; for (let i = 0; i < 3; i++) { g.level.items = [{ x: p.x + 1, y: p.y, kind: "cell" }]; act(g, { type: "move", dx: 1, dy: 0 }); full.push(p.shield); } assert.deepEqual(full, [45, 60, 60]); assert.equal(g.level.items.length, 1);
});
test("in a vacuum nothing charges: a full charge lasts until the door shuts, one that is not costs you", () => {
	const go = (energy: number) => { const g = trialGame("hangar"), p = g.p, w = g.level.works![0]; g.level.actors = []; Object.assign(p, { x: 9, y: 8, energy, shield: 0, calm: 20 }); w.state = "on"; w.t = 5; for (let i = 0; i < 5; i++) { act(g, { type: "wait" }); if (i < 4) assert.ok(p.grip); assert.equal(p.shield, 0); } assert.equal(w.state as string, "rest"); assert.equal(g.msgs.filter(m => /^You hold on to the crate/.test(m.text)).length, 1); act(g, { type: "wait" }); assert.equal(p.grip, undefined); return p.maxHp - p.hp; };
	assert.equal(go(20), 0); assert.equal(go(1), 125);
});
test("the vault of the laboratories: take the prize and there is just time to leave; the fumes hurt who stays, and pass", () => {
	let n = 0;
	for (let seed = 1; seed <= 24; seed++) for (const l of makeStation(makeRng(seed * 31), 1).levels) for (const w of l.works ?? []) if (w.kind === "fumes") {
		n++; assert.ok(w.prize, `seed ${seed}: nothing to guard`); assert.equal(l.rooms[w.room].name, "Fume Hall");
		for (const stay of [false, true]) {
			const g = newGame(seed), p = g.p; g.level = structuredClone(l); g.level.actors = []; g.level.traps = []; const o = g.level.works!.find(q => q.kind === "fumes")!, door = g.level.doors.find(d => d.lock === "orange")!; door.lock = null; g.level.items = [];
			Object.assign(p, { x: w.prize!.x, y: w.prize!.y, hp: 200, maxHp: 200, shield: 0, maxShield: 0 }); look(g); act(g, { type: "wait" }); assert.equal(o.state, "warn");
			for (let i = 0; i < 14; i++) { const way = stay || g.level.roomAt[idx(g.level, p.x, p.y)] !== o.room ? [] : path(g.level, p, door, (x, y) => !coverAt(g.level, x, y)); if (way.length > 1 || (way.length && !stay)) act(g, { type: "move", dx: way[0].x - p.x, dy: way[0].y - p.y }); else if (!stay && same(p, door)) { const out = DIRS.find(([dx, dy]) => (!dx || !dy) && tile(g.level, p.x + dx, p.y + dy) === FLOOR && g.level.roomAt[idx(g.level, p.x + dx, p.y + dy)] !== o.room)!; act(g, { type: "move", dx: out[0], dy: out[1] }); } else act(g, { type: "wait" }); }
			{ const lost = p.maxHp - p.hp; assert.ok(stay ? lost === 24 || lost === 32 : !lost, `seed ${seed}, ${stay ? "stays" : "leaves"}: ${lost}`); }; assert.equal(o.state as string, "rest"); assert.ok(!door.sealed);
		}
	}
	console.log(`${n} of 24 stations have it`); assert.ok(n > 3);
});

test("the Overseer wears a shield that comes back; at half his health he falls back into smoke, and still finds you", () => {
	const marr = () => { const g = hall(), m = foe(g, "overseer", 12, 5); Object.assign(m, { hp: 120, max: 120, state: "hunt", guard: { n: 30, most: 30, hit: -99 }, rang: { at: 0, n: 99 } }); g.p.hp = g.p.maxHp = 9000; return { g, m }; };
	{ const { g, m } = marr(); m.guard!.n = 5; m.guard!.hit = g.turn; for (let i = 0; i < 3; i++) act(g, { type: "wait" }); assert.equal(m.guard!.n, 5); for (let i = 0; i < 6; i++) act(g, { type: "wait" }); assert.equal(m.guard!.n, 30); act(g, { type: "wait" }); give(g, 1); act(g, { type: "throw", id: "emp", x: 12, y: 5 }); assert.equal(m.guard!.n, 0); }
	const { g, m } = marr(); give(g, 9); assert.ok(!fells(m, 900));
	for (let i = 0; i < 6 && m.broke === undefined; i++) { m.x = 12; act(g, { type: "throw", id: "frag", x: 12, y: 5 }); }
	assert.equal(m.hp, 60, "no more than half at once"); assert.equal(m.guard!.n, 30); assert.ok(g.level.coming || g.level.actors.length > 1, "more are on their way");
	g.level.actors = [m]; delete g.level.coming; const from = m.x, was = g.p.shield + g.p.hp; for (let i = 0; i < 4; i++) act(g, { type: "wait" }); g.level.actors = [m]; look(g);
	assert.ok(m.x > from, "he backs away"); assert.ok(!sees(g.level, g.p, m), "in smoke"); assert.ok(g.p.shield + g.p.hp < was, "and burns you all the same");
	for (let i = 0; i < 8 && !m.mark; i++) act(g, { type: "wait" }); assert.equal(danger(g).filter(q => !q.acid && !q.fire).length, 5, "the mark shows");
	m.guard!.n = 0; assert.ok(fells(m, 60));
});

test("who falls lies there for good, holds a door open, and is pulled out before it is welded", () => {
	const g = hall(), l = g.level, door = { x: 9, y: 5, open: 3, lock: null } as unknown as Level["doors"][number]; for (let y = 1; y < 10; y++) if (y !== 5) l.tiles[y * 20 + 9] = WALL; l.tiles[5 * 20 + 9] = 2 as never; l.doors.push(door);
	const a = foe(g, "trooper", 9, 5); a.hp = 1; g.p.weapons[0].ammo = 8; for (let i = 0; i < 6 && l.actors.length; i++) act(g, { type: "fire", x: 9, y: 5 });
	assert.deepEqual(l.fallen!.map(f => [f.kind, f.x, f.y]), [["trooper", 9, 5]]); for (let i = 0; i < 12; i++) act(g, { type: "wait" }); assert.ok(door.open, "the body is in its way");
	g.p.weapons.push({ id: "laser", mk: 1, ammo: 2 }); g.p.hand = 1; look(g); assert.match(aim(g, { x: 9, y: 5 }).why, /Go up/); g.p.x = 8; look(g); act(g, { type: "fire", x: 9, y: 5 }); assert.ok(door.weld); assert.ok(!same(l.fallen![0], door));
	l.fallen = [{ id: 5, kind: "crawler", x: 9, y: 5, dir: 4 }]; delete door.weld; door.open = 3; for (let i = 0; i < 5; i++) act(g, { type: "wait" }); assert.equal(door.open, 0, "a crawler is too small");
});
test("fire and force leave marks on the floor", () => {
	const g = hall(), l = g.level; l.cover.push({ x: 10, y: 5, kind: "generator", hp: 1, max: 50 }, { x: 7, y: 8, kind: "crate" as never, hp: 1, max: 20 }); g.p.hp = g.p.maxHp = 900; look(g); give(g, 2); act(g, { type: "throw", id: "frag", x: 10, y: 6 }); act(g, { type: "throw", id: "frag", x: 7, y: 7 }); for (let i = 0; i < 10; i++) act(g, { type: "wait" });
	const kinds = new Set(l.marks!.map(m => m.kind)); assert.ok(l.marks!.some(m => m.x === 10 && m.y === 5 && m.kind === "crater" && m.size > 2)); assert.ok(kinds.has("chips") && kinds.has("burn"), JSON.stringify(l.marks)); assert.ok(l.marks!.length <= 120);
});
test("come back later, and those who moved in stand round the dead; they notice you late", () => {
	let husks = 0, beasts = 0;
	for (let seed = 1; seed <= 12; seed++) for (const hard of [1, 2] as const) {
		const g = newGame(seed, hard); g.p.hp = g.p.maxHp = 9000; const lift = g.level.lifts[0]; g.p.x = lift.x; g.p.y = lift.y; act(g, { type: "lift" } as never); if (g.deck === 0) continue;
		const back = g.deck, l = g.level; l.actors = []; g.explored.fill(1);
		l.fallen = l.rooms.map((r, i) => ({ id: 5000 + i, kind: (i % 2 ? "trooper" : "spitter") as Actor["kind"], x: r.x + (r.w >> 1), y: r.y + (r.h >> 1), dir: 4 as never })).filter(f => tile(l, f.x, f.y) === FLOOR && !coverAt(l, f.x, f.y));
		const home = l.lifts.find(x => x.to === 0); if (!home) continue; g.p.x = home.x; g.p.y = home.y; act(g, { type: "lift" } as never); g.turn += 900; const up = g.level.lifts.find(x => x.to === back)!; g.p.x = up.x; g.p.y = up.y; act(g, { type: "lift" } as never); assert.equal(g.deck, back);
		for (const a of g.level.actors.filter(a => a.busy)) { const dead = [...g.level.fallen!, ...g.level.remains ?? []].filter(f => steps(f, a) === 1); assert.ok(dead.length, `${a.kind} beside nobody`); if (a.kind === "trooper" || a.kind === "rewired") husks++; else beasts++; }
	}
	console.log(`husks ${husks}, beasts ${beasts}`); assert.ok(husks > 5 && beasts > 0);
	const g = hall(), a = foe(g, "crawler", 14, 5); a.busy = true; act(g, { type: "wait" }); act(g, { type: "wait" }); assert.equal(a.state, "idle"); g.p.x = 11; act(g, { type: "wait" }); act(g, { type: "wait" }); assert.notEqual(a.state, "idle"); assert.ok(!a.busy);
});

test("a sergeant throws his grenade at who sits still from Hard on, round a corner too; you have two turns; he drops it if he dies first", () => {
	const at = (hard: 1 | 2, x = 12, y = 5) => { const g = hall(), a = foe(g, "trooper", x, y); g.hard = hard; Object.assign(a, { elite: true, state: "hunt", hp: 900, max: 900, goal: { x: 5, y: 5 } }); g.p.hp = g.p.maxHp = 900; g.p.shield = g.p.maxShield = 0; return { g, a }; };
	{ const { g } = at(1); for (let i = 0; i < 12; i++) act(g, { type: "wait" }); assert.ok(!g.level.live && !g.level.marks, "not on Normal"); }
	const { g, a } = at(2); let n = 0; while (!g.level.live && n++ < 12) act(g, { type: "wait" }); assert.ok(g.level.live && n >= 3 && n < 8, `${n}`); assert.ok(a.threw); assert.equal(danger(g).length, 0); a.stun = 99;
	act(g, { type: "move", dx: 0, dy: 1 }); assert.equal(danger(g).length, 9); const hp = g.p.hp; act(g, { type: "move", dx: 0, dy: 1 }); assert.equal(g.p.hp, hp, "two steps are enough"); assert.ok(!g.level.live && g.level.marks!.some(m => m.kind === "crater"));
	const s = at(2); n = 0; while (!s.g.level.live && n++ < 12) act(s.g, { type: "wait" }); s.a.stun = 99; const was = s.g.p.hp; act(s.g, { type: "wait" }); act(s.g, { type: "wait" }); assert.equal(was - s.g.p.hp, 30);
	// a wall between, and a way round it
	const c = at(2, 9, 7); for (let y = 1; y < 8; y++) c.g.level.tiles[y * 20 + 7] = WALL; look(c.g); n = 0; assert.ok(!sees(c.g.level, c.a, c.g.p)); c.g.sat = { x: 5, y: 5, n: 9 }; act(c.g, { type: "wait" }); assert.ok(c.g.level.live, "round the corner"); assert.equal(c.g.events.filter(e => e.type === "toss").length, 2);
	const d = at(1); d.a.hp = 1; act(d.g, { type: "fire", x: d.a.x, y: d.a.y }); assert.ok(d.g.level.items.some(i => i.kind === "grenade" && i.id === "frag"));
});
test("acid runs out of a dead spitter; the console has no hold on the sentries beside the Overseer", () => {
	const g = hall(), a = foe(g, "spitter", 8, 5); a.hp = 1; act(g, { type: "fire", x: 8, y: 5 }); assert.ok(g.level.pools!.filter(q => !q.fire).length >= 2);
	const h = hall(), m = foe(h, "overseer", 15, 5), t = foe(h, "turret", 14, 8); m.stun = t.stun = 99; h.level.terminal = { x: 5, y: 4, used: false }; act(h, { type: "move", dx: 0, dy: -1 }); assert.notEqual(t.state, "off"); assert.ok(h.msgs.some(q => /does not answer/.test(q.text)));
	h.level.actors = [t]; h.level.terminal.used = false; act(h, { type: "move", dx: 0, dy: -1 }); assert.equal(t.state, "off");
});

test("the console burns out all cameras and sentries of the deck but yours; an override box takes one of them", () => {
	const g = hall(), l = g.level, p = g.p; l.terminal = { x: 6, y: 5, used: false };
	const gun = makeActor(50, "turret", { x: 12, y: 3 }, 6), mine = makeActor(51, "turret", { x: 12, y: 7 }, 6), eye = makeActor(52, "camera", { x: 9, y: 0 }, 4); mine.ally = true; l.actors = [gun, mine, eye]; look(g);
	act(g, { type: "move", dx: 1, dy: 0 });
	assert.ok(l.terminal.used); assert.equal(gun.state, "off"); assert.equal(eye.state, "off"); assert.notEqual(mine.state, "off"); assert.equal(l.smoulder!.length, 2);
	for (let i = 0; i < 14; i++) act(g, { type: "wait" }); assert.equal(l.smoulder!.length, 0);
	Object.assign(p, { x: 11, y: 3, overrides: 1 }); act(g, { type: "move", dx: 1, dy: 0 }); assert.ok(gun.ally); assert.equal(p.overrides, 0);
});

test("who clears a hangar by hand may see the Overseer come to its panel; who comes up finds nobody", () => {
	const start = () => { const g = trialGame("hangar"), l = g.level; l.actors = []; g.kills = 8; Object.assign(g.p, { x: 9, y: 8 }); look(g); let n = 0; while (!l.actors.length && n++ < 80) act(g, { type: "wait" }); assert.ok(l.actors[0]?.visit, "he comes"); return { g, l, w: l.works![0] }; };
	const { g, l, w } = start();
	for (let i = 0; i < 12 && w.his !== "on"; i++) act(g, { type: "wait" });
	assert.equal(w.his, "on"); assert.equal(w.state, "warn"); assert.ok(l.doors.find(d => d.y === 13)!.sealed); assert.ok(visible(g, l.actors[0])); assert.ok(!aim(g, l.actors[0]).ok);
	// (behind the crate at 9,7 you hold on)
	for (let i = 0; i < 9; i++) act(g, { type: "wait" });
	assert.equal(g.over, ""); assert.equal(w.his as string, "done"); assert.deepEqual([g.p.x, g.p.y], [9, 8]); assert.equal(l.actors.length, 0); assert.ok(g.logs.some(q => q.way === "head"));
	for (let i = 0; i < 40; i++) act(g, { type: "wait" }); assert.equal(l.actors.length, 0, "once");
	const b = start(); Object.assign(b.g.p, { x: 3, y: 14 }); look(b.g); act(b.g, { type: "wait" }); assert.equal(b.l.actors.length, 0); assert.equal(b.w.state, "idle");
});

test("that a sentry has a cable at its back and a robot in store a cell stands nowhere, until you have pulled it", () => {
	for (const id of ["turret", "robot"]) assert.doesNotMatch(ENEMIES[id as "turret"].help, /strike|pull|cable/i);
	const g = hall(), gun = makeActor(50, "turret", { x: 6, y: 5 }, 2), bot = makeActor(51, "robot", { x: 5, y: 6 }, 4); bot.dormant = true; g.level.actors = [gun, bot]; look(g);
	act(g, { type: "move", dx: 1, dy: 0 }); assert.equal(gun.state, "off"); assert.ok(knows(g, "turret.back")); act(g, { type: "move", dx: 0, dy: 1 }); assert.ok(knows(g, "robot.cell")); assert.equal(foundOf(g, "robot").length, 1);
});
test("a jammer's charge stops what stands right beside it and takes your shield there; a broken loader smokes", () => {
	const kill = (x: number) => { const g = hall(), j = foe(g, "cantor", x, 5), r = foe(g, "robot", x + 1, 4), far = foe(g, "robot", x + 3, 5); j.id = 5; r.id = 6; far.id = 7; j.hp = 1; r.stun = far.stun = 2; g.p.weapons = [{ id: "pistol", mk: 1, ammo: 8 }]; g.p.hand = 0; look(g); act(g, { type: "fire", x, y: 5 }); assert.ok(!g.level.actors.includes(j)); return { g, r, far }; };
	const a = kill(9); assert.ok(a.r.stun! >= 5); assert.ok((a.far.stun ?? 0) < 2); assert.ok(a.g.p.shield > 0);
	const b = kill(6); assert.equal(b.g.p.shield, 0);
	const g = hall(), l = foe(g, "brute", 9, 5); l.hp = 1; l.stun = 9; g.p.weapons = [{ id: "pistol", mk: 1, ammo: 8 }]; g.p.hand = 0; look(g); act(g, { type: "fire", x: 9, y: 5 }); assert.ok(g.level.clouds!.some(c => c.x === 9 && c.y === 5));
});
test("the first turn in a camera's light says so once; from Hard on a repair drone keeps Marr company", () => {
	const g = hall(), c = foe(g, "camera", 9, 5); g.hard = 3; act(g, { type: "wait" }); assert.equal(g.suspicion, 1); assert.ok(g.events.some(e => e.type === "cue" && e.what === "seen")); assert.equal(g.alarm, 0); assert.ok(c);
	act(g, { type: "wait" }); assert.ok(g.alarm > 0); assert.ok(!g.events.some(e => e.type === "cue" && e.what === "seen"));
	const beside = (hard: 1 | 2 | 3) => { const s = newGame(7, hard), l = s.decks.flatMap(d => d ? [d.level] : []).find(l => l.actors.some(a => a.kind === "overseer"))!, m = l.actors.find(a => a.kind === "overseer")!, room = l.roomAt[m.y * l.w + m.x]; return l.actors.filter(a => a.kind === "mender" && l.roomAt[a.y * l.w + a.x] === room).length; };
	assert.equal(beside(1), 0); assert.ok(beside(2) >= 1); assert.ok(beside(3) >= 1);
});
test("nothing is wasted: what is left of a packet of shells stays, and a stored robot gives its cell", () => {
	const g = hall(); g.p.weapons.push({ id: "shotgun", mk: 1, ammo: 11 }); g.level.items = [{ kind: "shells", x: 6, y: 5 }]; act(g, { type: "move", dx: 1, dy: 0 });
	const gun = g.p.weapons.find(w => w.id === "shotgun")!, left = g.level.items[0]; assert.equal(gun.ammo, 12); assert.ok(left.kind === "shells" && left.n === 5); gun.ammo = 3; act(g, { type: "move", dx: -1, dy: 0 }); act(g, { type: "move", dx: 1, dy: 0 }); assert.equal(gun.ammo, 8); assert.equal(g.level.items.length, 0);
	const h = hall(), r = foe(h, "robot", 6, 5); r.dormant = true; h.p.energy = 1; act(h, { type: "move", dx: 1, dy: 0 }); assert.equal(h.p.shield, 54); assert.ok(h.p.energy > 1); assert.equal(h.level.items.length, 0);
	const f = hall(), q = foe(f, "robot", 6, 5); q.dormant = true; f.p.shield = 72; act(f, { type: "move", dx: 1, dy: 0 }); assert.deepEqual(f.level.items.map(i => [i.kind, i.x, i.y]), [["cell", 6, 5]]);
});
test("a stronger one leaves a cell or a grenade, once; a sergeant his own grenade", () => {
	const kill = (kind: Actor["kind"], elite: boolean, more: Partial<Actor> = {}) => { const g = hall(), a = foe(g, kind, 8, 5); Object.assign(a, { hp: 1, stun: 9, ...(elite ? { elite: true } : {}), ...more }); g.p.weapons = [{ id: "pistol", mk: 1, ammo: 8 }]; g.p.hand = 0; look(g); act(g, { type: "fire", x: 8, y: 5 }); return g.level.items; };
	assert.equal(kill("robot", false).length, 0); const [it] = kill("robot", true); assert.ok(it.kind === "cell" || it.kind === "grenade"); assert.equal(kill("robot", true, { robbed: true }).length, 0);
	assert.deepEqual(kill("trooper", true).map(i => i.kind === "grenade" && i.id), ["frag"]); assert.equal(kill("trooper", true, { threw: true }).length, 1);
});
test("who will strike you next turn is known before: beside you, and a crawler two cells off from Hard on", () => {
	const g = hall(), a = foe(g, "skitter", 6, 5); assert.ok(!strikes(g, a)); a.state = "hunt"; assert.ok(strikes(g, a)); const was = g.p.shield; act(g, { type: "wait" }); assert.ok(g.p.shield < was); a.x = 8; assert.ok(!strikes(g, a));
	const h = hall(), c = foe(h, "crawler", 7, 5); c.state = "hunt"; h.hard = 1; assert.ok(!strikes(h, c)); h.hard = 2; assert.ok(strikes(h, c)); const s = h.p.shield; act(h, { type: "wait" }); assert.ok(h.p.shield < s); const t = foe(h, "trooper", 6, 6); t.state = "hunt"; assert.ok(!strikes(h, t));
});
test("the Ship Bay: every room can be reached, nothing stands in anything, each hangar has a panel above its floor and a door at its edge", () => {
	const l = shipBay(3), solid = (x: number, y: number) => l.cover.some(c => c.x === x && c.y === y) || l.actors.some(a => a.kind === "turret" && a.x === x && a.y === y), taken = new Set<number>();
	for (const o of [...l.cover, ...l.actors.filter(a => a.kind !== "camera"), l.terminal]) { const k = o.y * l.w + o.x; assert.ok(!taken.has(k) && tile(l, o.x, o.y) === FLOOR, `${o.x},${o.y}`); taken.add(k); }
	for (const r of l.rooms) for (let y = r.y; y < r.y + r.h; y++) for (let x = r.x; x < r.x + r.w; x++) if (l.roomAt[y * l.w + x] === r.id && !solid(x, y) && !(x === l.start.x && y === l.start.y)) assert.ok(path(l, l.start, { x, y }, (a, b) => !solid(a, b)).length, `${r.name} ${x},${y}`);
	for (const a of l.actors) if (a.kind === "camera") assert.ok(tile(l, a.x, a.y) === WALL && tile(l, a.x, a.y + 1) === FLOOR, `${a.x},${a.y}`); assert.equal(l.rooms[l.roomAt[l.terminal.y * l.w + l.terminal.x]].name, "Glass Cabin");
	const bays = l.works!.filter(w => w.kind === "bay"); assert.equal(bays.length, 7);
	// (nothing but doors leads out of a hangar: those lock while there is no air)
	for (const w of bays) l.roomAt.forEach((r, i) => { if (r === w.room) for (const [dx, dy] of [[0, 1], [0, -1], [1, 0], [-1, 0]]) { const x = i % l.w + dx, y = Math.floor(i / l.w) + dy; assert.ok(l.roomAt[y * l.w + x] === w.room || tile(l, x, y) !== FLOOR, `${l.rooms[w.room].name} ${x},${y}`); } });
	for (const w of bays) { for (const q of sill(w)) { assert.equal(l.roomAt[q.y * l.w + q.x], w.room); assert.ok(low(l, q.x, q.y)); } for (let y = 0; y < l.h; y++) for (let x = 0; x < l.w; x++) if (shutter(w, { x, y })) assert.equal(tile(l, x, y), WALL); const at = w.levers[0]; assert.ok(!low(l, at.x, at.y + 1) && tile(l, at.x, at.y + 1) === FLOOR); }
});
test("a door in the side wall pulls to its side; a husk in a space suit stays where it is, and a long fight there breaks nothing", () => {
	const g = trialGame("bay"), l = g.level, w = l.works!.find(w => w.mouth!.side === 6)!, q = { x: sill(w)[0].x + 6, y: sill(w)[3].y }; l.cover = l.cover.filter(c => l.roomAt[c.y * l.w + c.x] !== w.room); l.actors = [];
	const husk = foe(g, "trooper", q.x, q.y), diver = foe(g, "diver", q.x + 2, q.y); husk.id = 5; diver.id = 6; diver.stun = husk.stun = 99; w.state = "warn"; w.t = 1; const at = w.levers[0]; g.p.x = at.x; g.p.y = at.y + 1; act(g, { type: "wait" });
	assert.ok(!l.actors.includes(husk) || husk.x < q.x); act(g, { type: "wait" }); assert.ok(!l.actors.includes(husk)); assert.ok(l.actors.includes(diver) && diver.x === q.x + 2 && diver.hp === 50);
	const f = trialGame("bay"); f.p.hp = f.p.maxHp = 1e6; for (let i = 0; i < 160; i++) act(f, i % 40 === 5 ? { type: "move", dx: 0, dy: -1 } : { type: "wait" }); assert.equal(f.over, "");
});
test("the jammed hangar has no wind and no air; Marr's ship and the liner want the white card, at the door and at the panel", () => {
	const g = trialGame("bay"), l = g.level, w = l.works!.find(w => w.gaping)!, r = l.rooms[w.room]; l.actors = []; const at = { x: r.x + 6, y: r.y + 1 }; Object.assign(g.p, at, { energy: 5, shield: 0 }); assert.ok(breathless(l, g.p)); const hp = g.p.hp;
	act(g, { type: "wait" }); assert.deepEqual([g.p.x, g.p.y, g.p.energy, g.p.hp], [at.x, at.y, 1, hp]); act(g, { type: "wait" }); assert.equal(g.p.hp, hp - 25); assert.deepEqual([g.p.x, g.p.y], [at.x, at.y]);
	const ours = l.works!.filter(w => w.card); assert.equal(ours.length, 2); for (const w of ours) { const d = l.doors.filter(d => d.lock === "white" && (l.roomAt[(d.y - 1) * l.w + d.x] === w.room)); assert.equal(d.length, 1); }
	for (const w of l.works!.filter(w => w.kind === "bay")) { const q = w.levers[0]; Object.assign(g.p, { x: q.x, y: q.y + 1, hp: 500 }); w.state === "idle" && act(g, { type: "move", dx: 0, dy: -1 }); assert.equal(w.state, w.gaping ? "on" : w.card ? "idle" : "warn", l.rooms[w.room].name); }
	g.p.cards.push("white"); { const w = ours[0], q = w.levers[0]; Object.assign(g.p, { x: q.x, y: q.y + 1 }); act(g, { type: "move", dx: 0, dy: -1 }); assert.equal(w.state, "warn"); }
});
test("a loader that has a corner between you and itself takes a step to where it has a run at you; what runs out of one in the pit stays in the pit", () => {
	const g = hall(), l = g.level; l.cover = [{ x: 8, y: 5, kind: "pillar", hp: 1, max: 1, fixed: true }]; const b = hunting(foe(g, "brute", 11, 5)); g.p.hp = 900; act(g, { type: "wait" }); assert.notEqual(b.y, 5); assert.equal(b.state, "hunt"); act(g, { type: "wait" }); assert.equal(b.state, "aim");
	const h = hall(); h.level.pit = { x: 8, y: 3, w: 4, h: 4, ladders: [] }; const c = foe(h, "brute", 8, 6); c.hp = 1; c.stun = 9; h.p.weapons = [{ id: "pistol", mk: 1, ammo: 8 }]; h.p.hand = 0; look(h); act(h, { type: "fire", x: 8, y: 6 }); assert.ok(!h.level.actors.includes(c)); assert.ok(h.level.spills!.length >= 3 && h.level.spills!.every(q => low(h.level, q.x, q.y)));
});
test("one liner at one of three places, a lift from its gate, and a hatch in each ship that ends the game", () => {
	for (const berth of [0, 1, 2]) { const l = shipBay(3, berth); assert.equal(l.ships!.filter(s => s.kind === "liner").length, 1); assert.equal(l.ships!.find(s => s.kind === "liner")!.x, l.berths![berth].x); assert.equal(l.gates!.findIndex(q => q.state === "BOARDING"), berth); assert.equal(l.lifts[0].x, l.gates![berth].x); }
	for (const ship of ["marr", "liner"] as const) { const g = trialGame("bay"), q = g.level.hatches!.find(q => q.ship === ship)!; g.level.actors = []; Object.assign(g.p, { x: q.x, y: q.y }); act(g, { type: "lift" }); assert.equal(g.over, "won"); assert.equal(g.ship, ship); }
});
test("what lies in the crates of a hangar is still there when the air has gone", () => {
	const g = trialGame("bay"), l = g.level, w = l.works!.find(w => w.kind === "bay" && !w.card && !w.gaping)!, mine = () => l.cover.filter(c => c.loot && l.roomAt[c.y * l.w + c.x] === w.room).length, n = mine(), q = w.levers[0]; assert.ok(n >= 2); assert.ok(l.works!.filter(w => w.kind === "bay" && !w.card).every(w => l.cover.some(c => c.loot && l.roomAt[c.y * l.w + c.x] === w.room)));
	l.actors = []; const r = l.rooms[w.room]; l.items.push({ x: r.x + 4, y: r.y + 2, kind: "med" }); const loose = l.items.length; Object.assign(g.p, { x: q.x, y: q.y + 1 }); act(g, { type: "move", dx: 0, dy: -1 }); for (let i = 0; i < 9; i++) act(g, { type: "wait" }); assert.equal(mine(), n); assert.equal(l.items.length, loose - 1);
});
test("a sentry is something to hold on to; and once Marr is dead nobody comes to the panel", () => {
	const g = trialGame("hangar"), l = g.level, w = l.works![0], p = g.p; l.actors = []; l.cover = []; const s = sill(w)[3]; Object.assign(p, { x: s.x, y: s.y + 4, energy: 20 }); foe(g, "turret", s.x, s.y + 3).state = "off"; w.state = "on"; w.t = 4; const at = [p.x, p.y]; act(g, { type: "wait" }); assert.deepEqual([p.x, p.y], at); assert.ok(p.grip);
	const h = trialGame("hangar"); h.level.actors = []; h.kills = 8; h.marr = { said: ["dead"], quiet: 0 }; Object.assign(h.p, { x: 9, y: 8 }); look(h); for (let i = 0; i < 80; i++) act(h, { type: "wait" }); assert.ok(!h.level.actors.length); assert.equal(h.over, "");
});
test("a leader who is shot at stops leading and fights; those behind him wait and do not go round", () => {
	// a door with a passage behind it that bends down to a second door
	const run = (shot: boolean, held: boolean) => {
		const { g, l, d } = doorway(); g.p.x = 6; g.p.y = 9; g.p.hp = g.p.maxHp = 9999; d.open = 3; for (let y = 5; y < 10; y++) { l.tiles[idx(l, 10, y)] = FLOOR; l.roomAt[idx(l, 10, y)] = -1; } l.tiles[idx(l, 9, 9)] = DOOR; l.doors.push({ x: 9, y: 9, open: 0, lock: null }); look(g);
		const lead = foe(g, "trooper", 9, 5), next = [foe(g, "trooper", 10, 5), foe(g, "trooper", 10, 6)]; [lead, ...next].forEach((a, i) => { a.state = "hunt"; a.goal = { x: 6, y: 9 }; a.id = [2, 4, 5][i]; a.hp = a.max = 400; });
		let round = false, fired = -1; for (let i = 0; i < 6; i++) { if (held) { lead.x = 9; lead.y = 5; } if (shot) lead.stung = g.turn; act(g, { type: "wait" }); round ||= next.some(a => !!a.via); if (fired < 0 && g.events.some(e => e.type === "shot")) fired = i; }
		return { round, fired };
	};
	assert.ok(run(false, true).round, "stopped for no reason, they look for another door"); assert.ok(!run(true, true).round, "shot at, they wait for him");
	assert.equal(run(true, false).fired, 1, "he aims at once, and shoots"); assert.ok(run(false, false).fired !== 1);
	const g = hall(), a = foe(g, "trooper", 8, 5); a.hp = a.max = 90; act(g, { type: "fire", x: 8, y: 5 }); assert.ok(a.stung !== undefined);
});

/** Marr's control room without anybody else in it, and you somewhere in there. */
const control = () => { const g = trialGame("bay"), l = g.level, w = l.works!.find(w => w.kind === "pane")!, r = l.rooms[w.room], m = l.actors.find(a => a.kind === "overseer")!; l.actors = [m]; g.hard = 1; Object.assign(g.p, { x: r.x + 5, y: r.y + 5, hp: 500 }); look(g); return { g, l, w, r, m }; };
const go = (g: ReturnType<typeof trialGame>, to: { x: number; y: number }, most = 40) => { for (let i = 0; i < most && !g.over && !(g.p.x === to.x && g.p.y === to.y); i++) { const l = g.level, q = path(l, g.p, to, (x, y) => tile(l, x, y) !== WALL && !l.cover.some(c => c.x === x && c.y === y) && !l.actors.some(a => a.x === x && a.y === y))[0]; if (!q) break; act(g, { type: "move", dx: (q.x - g.p.x) as 0, dy: (q.y - g.p.y) as 0 }); } };
test("Marr falls at his desks: the husks stand still, the card lies there; once you have it he gets up, nothing hurts him, and in the cabin you see him go", () => {
	const { g, l, w, m } = control(), husk = foe(g, "trooper", l.rooms[w.room].x + 1, l.rooms[w.room].y + 1); husk.id = 700; husk.state = "hunt";
	assert.equal(l.rooms[l.roomAt[m.y * l.w + m.x]].name, "Flight Control"); assert.ok(!l.items.some(i => i.kind === "card"));
	delete m.guard; m.hp = 1; m.stun = 9; act(g, { type: "throw", id: "frag", x: m.x, y: m.y - 1 }); act(g, { type: "wait" });
	assert.ok(!l.actors.includes(m)); assert.ok(husk.still); const card = l.items.find(i => i.kind === "card")!; assert.ok(card); const at = [husk.x, husk.y]; assert.equal(w.state, "idle");
	const cracked = w.cracks ?? 0; go(g, { x: g.p.x, y: g.p.y }); go(g, card); assert.ok(g.p.cards.includes("white")); assert.deepEqual([husk.x, husk.y], at); assert.ok(cracked <= 1);
	const cabin = l.rooms.find(r => r.name === "Glass Cabin")!, safe = { x: cabin.x + 1, y: cabin.y + 1 };
	for (let i = 0; i < 6 && w.state === "idle"; i++) go(g, safe, 1); assert.equal(w.state, "warn"); const he = l.actors.find(a => a.kind === "revenant")!; assert.ok(he); assert.ok(l.doors.some(d => d.sealed)); assert.ok(!l.doors.find(d => d.x === w.cabin!.x && d.y === w.cabin!.y)!.sealed);
	go(g, safe); assert.deepEqual([g.p.x, g.p.y], [safe.x, safe.y]); assert.equal(g.over, "");
	for (let i = 0; i < 30 && !w.done; i++) act(g, { type: "wait" });
	assert.ok(w.done); assert.equal(g.over, ""); assert.ok(!l.actors.includes(he) && !l.actors.includes(husk)); assert.ok(!l.doors.some(d => d.works && d.y > 31)); assert.ok(g.p.hp > 440);
	for (const ship of [l.hatches![0], l.hatches![1]]) { const f = structuredClone(g); go(f, ship, 200); assert.deepEqual([f.p.x, f.p.y], [ship.x, ship.y]); act(f, { type: "lift" }); assert.equal(f.over, "won"); }
});
test("who does not reach the cabin goes with the window; and if it is shot out while Marr stands, both of you do", () => {
	const a = control(); a.l.actors = []; a.w.state = "warn"; a.w.t = 2; act(a.g, { type: "wait" }); assert.equal(a.g.over, ""); act(a.g, { type: "wait" }); assert.equal(a.g.over, "dead"); assert.ok(!a.g.both);
	const b = control(); b.m.stun = 99; const q = { x: b.r.x + 6, y: b.r.y + b.r.h }; Object.assign(b.g.p, { x: q.x, y: q.y - 2 }); b.g.p.weapons = [{ id: "pistol", mk: 1, ammo: 20 }]; b.g.p.hand = 0; look(b.g);
	assert.equal(aim(b.g, q).self, "it cracks the window"); for (const n of [1, 2]) { act(b.g, { type: "fire", ...q }); assert.equal(b.w.cracks, n); assert.equal(b.g.over, ""); } act(b.g, { type: "fire", ...q }); assert.equal(b.g.over, "dead"); assert.ok(b.g.both);
	// (from outside the room: he goes, and the card stays)
	const c = control(); Object.assign(c.g.p, { x: c.g.level.start.x, y: c.g.level.start.y }); c.w.cracks = 2; c.w.state = "warn"; c.w.t = 1; for (let i = 0; i < 14; i++) act(c.g, { type: "wait" }); assert.ok(c.w.done); assert.ok(!c.l.actors.some(a => a.kind === "overseer" || a.kind === "revenant")); assert.ok(c.l.items.some(i => i.kind === "card")); assert.equal(c.g.over, "");
});
test("from Nightmare on the Cargo Hold has a freight lift behind a violet lock, two by two, down to the Ship Bay; its liner lies at the gate that boards", () => {
	for (let seed = 1; seed <= 24; seed++) {
		const { levels, station } = makeStation(makeRng(seed * 31), 3), l = levels[3], bay = levels[7], down = l.lifts.filter(x => x.to === 7); assert.equal(levels.length, 8); assert.equal(down.length, 2, `seed ${seed}`);
		const doors = l.doors.filter(d => d.wide); assert.equal(doors.length, 2); for (const d of doors) { assert.equal(d.lock, "violet"); assert.equal(tile(l, d.x, d.y - 2), 3); }
		// (every violet card can be had without it, and the room it is in can be reached with that card)
		const solid = (x: number, y: number) => tile(l, x, y) === WALL || l.cover.some(c => c.fixed && c.x === x && c.y === y) || ["white", "orange"].includes(l.doors.find(d => d.x === x && d.y === y)?.lock ?? ""); assert.ok(path(l, l.start, down[0], (x, y) => !solid(x, y)).length, `seed ${seed}`);
		assert.equal(bay.gates!.findIndex(q => q.state === "BOARDING"), levels[1].gates!.findIndex(q => q.state === "BOARDING")); assert.equal(station.decks.length, 7);
	}
	assert.equal(makeStation(makeRng(31), 2).levels.length, 7);
});
test("down with the freight lift and back; from the liner up to its gate; and Marr falls only once", () => {
	const g = newGame(5, 3), l = g.decks[3]!.level; enterDeck(g, 3); g.p.hp = g.p.maxHp = 1e6; const x = l.lifts.find(x => x.to === 7)!, at = { x: x.x, y: x.y + 2 }; l.actors = []; Object.assign(g.p, at); look(g);
	assert.equal(act(g, { type: "move", dx: 0, dy: -1 }), false); assert.equal(g.deck, 3); g.p.cards.push("violet"); act(g, { type: "move", dx: 0, dy: -1 }); assert.ok(l.doors.filter(d => d.wide).every(d => !d.lock && d.open)); assert.ok(!g.facts.find(f => f.color === "violet")!.opened);
	act(g, { type: "move", dx: 0, dy: -1 }); assert.equal(g.deck, 7); assert.equal(g.level.name, "Ship Bay"); assert.ok(g.level.lifts.some(q => q.x === g.p.x && q.y === g.p.y)); assert.ok(knowsWay(g, 3)); assert.equal(liftTo(g, 1)?.to, 3);
	for (let i = 0; i < 80; i++) act(g, i % 9 ? { type: "wait" } : { type: "move", dx: 0, dy: 1 }); assert.equal(g.over, "");
	const signal = g.decks[6]!.level, bay = g.level; assert.ok(signal.actors.some(a => a.kind === "overseer")); const m = bay.actors.find(a => a.kind === "overseer")!, w = bay.works!.find(w => w.kind === "pane")!, r = bay.rooms[w.room]; bay.actors = [m]; delete m.guard; m.hp = 1; m.stun = 9; Object.assign(g.p, { x: r.x + 5, y: r.y + 5 }); look(g); act(g, { type: "throw", id: "frag", x: m.x, y: m.y }); if (bay.actors.includes(m)) { g.p.grenades = { frag: 9 }; act(g, { type: "throw", id: "frag", x: m.x, y: m.y - 1 }); }
	act(g, { type: "wait" }); assert.ok(!signal.actors.some(a => a.kind === "overseer")); assert.ok(!signal.items.some(i => i.kind === "card" && i.color === "white"));
	const up = bay.lifts.find(x => x.oneway)!; bay.actors = []; Object.assign(g.p, { x: up.x, y: up.y + 2 }); look(g); act(g, { type: "move", dx: 0, dy: -1 }); act(g, { type: "move", dx: 0, dy: -1 }); assert.equal(g.deck, 1); assert.deepEqual([g.p.x, g.p.y], [g.level.pod!.x, g.level.pod!.y + 2]); assert.doesNotThrow(() => objective(g));
});
test("Marr in the Ship Bay: no blast cracks the window; he comes up to you; behind the shut glass he cannot reach you, but he knocks, and then the door opens", () => {
	const { g, l, w, r, m } = control(); g.p.hp = g.p.maxHp = 9000; delete m.guard; m.hp = m.max = 5000; Object.assign(g.p, { x: r.x + 6, y: r.y }); look(g);
	for (let i = 0; i < 4; i++) act(g, { type: "throw", id: "frag", x: m.x, y: m.y }); assert.equal(w.cracks, undefined); m.stun = 0; l.coming = undefined;
	for (let i = 0; i < 12; i++) { l.actors = [m]; act(g, { type: "wait" }); } assert.ok(steps(m, g.p) <= 5, `${steps(m, g.p)}`);
	const c = l.rooms.find(r => r.name === "Glass Cabin")!, d = l.doors.find(d => d.x === w.cabin!.x && d.y === w.cabin!.y)!; Object.assign(g.p, { x: c.x + 2, y: c.y + 1 }); d.open = 0; delete m.mark; m.state = "hunt"; look(g);
	let shut = 0, was = g.p.hp + g.p.shield; for (let i = 0; i < 40 && !d.open; i++) { l.actors = [m]; act(g, { type: "wait" }); if (!d.open) { shut++; assert.ok(g.p.hp + g.p.shield >= was); was = g.p.hp + g.p.shield; } }
	assert.ok(d.open, "he opens it"); assert.ok(shut >= 5);
});
test("from the glass cabin you see who stands right before its shut door, and no shot goes through it", () => {
	const { g, l, w, m } = control(), d = l.doors.find(d => d.x === w.cabin!.x && d.y === w.cabin!.y)!; m.stun = 99; Object.assign(m, { x: d.x - 1, y: d.y }); Object.assign(g.p, { x: d.x + 1, y: d.y }); d.open = 0; g.p.weapons = [{ id: "pistol", mk: 1, ammo: 8 }]; g.p.hand = 0; look(g);
	assert.ok(visible(g, m)); assert.ok(!aim(g, m).ok); assert.ok(!sees(l, m, g.p));
});
test("the late game to try out: the Signal Deck on Nightmare with everything but the white card, and the way down to the Ship Bay is open to you", () => {
	for (let seed = 1; seed <= 12; seed++) {
		const g = trialGame("signal", seed), p = g.p; assert.equal(g.seed, seed); assert.equal(g.hard, 3); assert.equal(g.level.name, "Signal Deck"); assert.deepEqual([p.hp, p.maxHp, p.shield], [70, 70, p.maxShield]); assert.ok(p.weapons.every(w => w.mk === (w.id === "pistol" ? 3 : 2))); assert.ok(!p.cards.includes("white") && p.cards.includes("violet") && p.cards.includes("orange"));
		assert.ok(g.level.actors.some(a => a.kind === "overseer")); assert.ok(knowsWay(g, 3) || g.level.doors.some(d => d.lock)); objective(g); for (let i = 0; i < 20; i++) act(g, { type: "wait" });
		// (and the freight lift takes that card)
		enterDeck(g, 3); const l = g.level, x = l.lifts.find(x => x.to === 7)!; Object.assign(p, { x: x.x, y: x.y + 2, hp: 1e5 }); look(g); act(g, { type: "move", dx: 0, dy: -1 }); act(g, { type: "move", dx: 0, dy: -1 }); assert.equal(g.deck, 7);
	}
});
test("the husks that stand still since Marr fell let you by: you change places, nothing aims at them, and no blow is struck", () => {
	const { g, l, w, m } = control(), r = l.rooms[w.room], husk = foe(g, "trooper", r.x + 2, r.y + 2); husk.id = 701; delete m.guard; m.hp = 1; m.stun = 9; act(g, { type: "throw", id: "frag", x: m.x, y: m.y }); act(g, { type: "wait" }); assert.ok(husk.still);
	Object.assign(g.p, { x: husk.x - 1, y: husk.y }); look(g); const hp = husk.hp, kills = g.kills; assert.ok(!threats(g).includes(husk));
	act(g, { type: "move", dx: 1, dy: 0 }); assert.deepEqual([g.p.x, g.p.y, husk.x, husk.y], [r.x + 2, r.y + 2, r.x + 1, r.y + 2]); assert.equal(husk.hp, hp); assert.equal(g.kills, kills); for (let i = 0; i < 5; i++) act(g, { type: "wait" }); assert.deepEqual([husk.x, husk.y], [r.x + 1, r.y + 2]); assert.ok(aim(g, husk).ok);
});
test("everybody in the queue has a suitcase beside him, and the vacuum takes both", () => {
	const l = shipBay(3, 1), cases = l.remains!.filter(r => r.kind === "case"), queue = l.actors.filter(a => a.trance); assert.equal(queue.length, 7); assert.ok(queue.every(a => cases.some(c => c.x === a.x && c.y === a.y))); assert.ok(cases.every(c => tile(l, c.x, c.y) === FLOOR && !l.cover.some(o => o.x === c.x && o.y === c.y)));
	const g = trialGame("bay3"), d = g.level, room = d.roomAt[queue[0].y * d.w + queue[0].x], w = d.works!.find(w => w.kind === "bay" && w.room === room)!; w.state = "warn"; w.t = 1; for (let i = 0; i < 8; i++) act(g, { type: "wait" });
	assert.ok(!d.remains!.some(r => r.kind === "case" && d.roomAt[r.y * d.w + r.x] === room)); assert.ok(d.actors.filter(a => a.trance && d.roomAt[a.y * d.w + a.x] === room).length < 7);
});
test("a skitter steps and bites, from Normal on; on Calm you can walk away from it", () => {
	const g = hall(), a = foe(g, "skitter", 7, 5); a.state = "hunt"; assert.ok(strikes(g, a)); const was = g.p.shield; act(g, { type: "wait" }); assert.ok(g.p.shield < was); assert.equal(a.x, 6);
	const c = hall(); c.hard = 0; const b = foe(c, "skitter", 7, 5); b.state = "hunt"; assert.ok(!strikes(c, b)); const s = c.p.shield; act(c, { type: "wait" }); assert.equal(c.p.shield, s);
	// (from beside you, as you step away)
	const h = hall(), d = foe(h, "skitter", 6, 5); d.state = "hunt"; for (let i = 0; i < 2; i++) { const n = h.p.shield; act(h, { type: "move", dx: -1, dy: 0 }); assert.ok(h.p.shield < n, `step ${i}`); }
});
test("a queen is slow, and spits at five cells: a slanting step gets you out of them", () => {
	const g = hall(), q = foe(g, "queen", 14, 5); q.state = "hunt"; q.goal = { x: 5, y: 5 }; q.t = 99; for (let i = 0; i < 6; i++) act(g, { type: "wait" }); assert.equal(q.x, 11);
	for (const [dx, dy, hit] of [[-1, 0, true], [-1, -1, false]] as const) {
		const h = hall(), a = foe(h, "queen", 10, 5); a.state = "hunt"; act(h, { type: "wait" }); assert.equal(a.state, "aim"); assert.equal(danger(h).length, 5);
		const was = h.p.shield; act(h, { type: "move", dx, dy }); assert.equal(h.p.shield < was, hit); assert.equal(h.level.pools!.filter(o => !o.fire).length, 5);
	}
});
test("whoever is sent for has somebody with him who opens doors", () => {
	for (const seed of [1, 2, 3, 4, 5, 6, 7, 8]) { const g = newGame(seed, 3); for (let i = 0; i < 260 && !g.over; i++) { g.p.hp = g.p.maxHp = 9999; const was = g.level.coming; act(g, { type: "wait" }); const c = g.level.coming; if (c && c !== was) assert.ok(c.who.some(k => ENEMIES[k].opens), c.who.join()); } }
});
test("to every card there is a way that does not squeeze slantwise between two pieces of furniture", () => {
	for (let seed = 1; seed <= 12; seed++) for (const hard of [1, 2, 3] as const) for (const l of makeStation(makeRng(seed === 1 ? 6231 : seed * 101), hard).levels) {
		const solid = new Set([...l.cover, ...l.actors.filter(a => a.kind === "turret" || a.dormant || a.kind === "egg"), ...(l.fires ?? []), l.terminal].map(a => idx(l, a.x, a.y))), d = flood(l, l.start, (x, y) => !solid.has(idx(l, x, y)), true);
		for (const it of l.items) if (it.kind === "card") assert.ok(d[idx(l, it.x, it.y)] >= 0, `${seed}/${hard} ${l.name}: ${it.color}`);
	}
});
test("nobody in the logs has two jobs", () => {
	const jobs = new Map<string, Set<string>>();
	for (const f of ["loot", "scenes", "secrets", "text", "works"]) for (const m of readFileSync(new URL(`../src/core/${f}.ts`, import.meta.url), "utf8").matchAll(/"((?:[A-Z][a-z]+ )+|[A-Z][a-z]+ [a-z]+ )([A-Z][a-z]+)", "[^"]{50}/g)) jobs.set(m[2], (jobs.get(m[2]) ?? new Set()).add(m[1].trim()));
	assert.ok(jobs.size > 30); for (const [name, of] of jobs) assert.equal(of.size, 1, `${name}: ${[...of].join(", ")}`);
});
test("they bear more the harder it is, and most in the choir; a crawler still falls to one shot", () => {
	const all = (choir: boolean) => makeStation(makeRng(77), 3, undefined, choir).levels.slice(1).flatMap(l => l.actors);
	for (const a of all(true)) { if (a.kind === "trooper") assert.equal(a.max, Math.round(30 * 1.4 * (a.elite ? 1.7 : 1)) , "trooper"); if (a.kind === "crawler" && !a.elite) assert.equal(a.max, 8); assert.ok(a.hp <= a.max); }
	for (const a of all(false)) if (a.kind === "trooper" && !a.elite) assert.equal(a.max, 38);
});
