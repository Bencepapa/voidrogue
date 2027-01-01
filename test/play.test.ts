import assert from "node:assert/strict";
import { test } from "node:test";
import { enterDeck, act, aim, backOf, danger, levelOf, newGame, threats, visible } from "../src/core/game.ts";
import { makeRng } from "../src/core/gen.ts";
import { canCut, coverAt, doorAt, flood, idx, inCone, path, same, sees, steps, tile } from "../src/core/grid.ts";
import { DIRS, FLOOR, WALL, type Action, type Actor, type Color, type Game, type Level, type Pos } from "../src/core/types.ts";

function check(g: Game, seed: number) {
	const p = g.p, l = g.level;
	assert.ok(p.hp >= 0 && p.hp <= p.maxHp && p.shield >= 0 && p.shield <= 2 * p.maxShield && p.energy >= 0 && p.energy <= p.maxEnergy, `stats, seed ${seed}`);
	assert.ok(tile(l, p.x, p.y) !== WALL && !coverAt(l, p.x, p.y), `player inside something, seed ${seed}`);
	const up = l.actors.filter(a => !a.down); assert.equal(new Set(up.map(a => idx(l, a.x, a.y))).size, up.length, `two enemies on one cell, seed ${seed}`);
	assert.ok(!l.actors.some(a => !a.down && same(a, p)), `enemy on the player, seed ${seed}`);
}
const GAMES = Number(process.env.GAMES ?? 16), HARD = Number(process.env.HARD ?? 0) as 0 | 1 | 2, g0 = newGame(1);
test("random play breaks nothing", () => {
	for (let seed = 1; seed <= 60; seed++) {
		const g = newGame(seed), r = makeRng(seed); g.p.wares = ["aegis", "surge"]; g.p.grenades = { frag: 9, emp: 9, smoke: 9 }; g.p.weapons.push({ id: "shotgun", mk: 1, ammo: 99 }, { id: "laser", mk: 1, ammo: 2 });
		for (let i = 0; i < 400 && !g.over; i++) {
			const [dx, dy] = r.pick(DIRS), t = threats(g), roll = r.next();
			act(g, t.length && roll < 0.4 ? { type: "fire", ...pos(r.pick(t)) } : roll < 0.43 ? { type: "throw", id: r.pick(["frag", "emp", "smoke"]), x: g.p.x + r.int(7) - 3, y: g.p.y + r.int(7) - 3 } : roll < 0.45 ? { type: "weapon", i: r.int(3) } : roll < 0.5 ? { type: "ware", id: r.pick(["aegis", "surge"]) } : { type: "move", dx, dy });
			if (!g.over) check(g, seed);
		}
	}
});
test("random play in the Ship Bay breaks nothing", () => {
	for (let seed = 1; seed <= 24; seed++) {
		const g = newGame(seed, 3, undefined, seed % 4 === 0), r = makeRng(seed); enterDeck(g, 7); g.p.hp = g.p.maxHp = 900; g.p.grenades = { frag: 9, emp: 9, smoke: 9 }; g.p.cards.push("white", "violet"); g.p.weapons.push({ id: "shotgun", mk: 1, ammo: 99 }, { id: "laser", mk: 1, ammo: 2 });
		// (every other time beside the big window)
		if (seed % 2) { const w = g.level.works!.find(w => w.kind === "pane")!, q = g.level.rooms[w.room]; Object.assign(g.p, { x: q.x + 9, y: q.y + 4 }); }
		for (let i = 0; i < 300 && !g.over; i++) {
			const [dx, dy] = r.pick(DIRS), t = threats(g), roll = r.next();
			act(g, t.length && roll < 0.4 ? { type: "fire", ...pos(r.pick(t)) } : roll < 0.45 ? { type: "throw", id: r.pick(["frag", "emp", "smoke"]), x: g.p.x + r.int(7) - 3, y: g.p.y + r.int(7) - 3 } : roll < 0.47 ? { type: "weapon", i: r.int(3) } : { type: "move", dx, dy });
			if (!g.over) check(g, seed);
		}
	}
});
const pos = (a: Pos) => ({ x: a.x, y: a.y });

/** A plain player: shoots what it sees, steps behind cover, follows the cards. Shows whether the game can be won and how hard it is. */
function bot(g: Game): Action {
	const l = g.level, p = g.p, foes = threats(g).filter(a => a.kind !== "camera"), pass = (x: number, y: number) => !l.fires?.some(q => q.x === x && q.y === y) && !doorAt(l, x, y)?.sealed && !coverAt(l, x, y) && !same(l.terminal, { x, y }) && !l.actors.some(a => a.kind !== "cleaner" && a.x === x && a.y === y && !a.down && (visible(g, a) || !!a.dormant || !!a.ally)) && !(doorAt(l, x, y)?.lock && !p.cards.includes(doorAt(l, x, y)!.lock!));
	// off the cells that are about to hurt, and behind a turret that cannot turn in time
	const bad = danger(g), hot = (c: Pos) => bad.some(q => same(q, c)), ways = DIRS.map(([dx, dy]) => ({ x: p.x + dx, y: p.y + dy, dx, dy })).filter(c => pass(c.x, c.y) && tile(l, c.x, c.y) !== WALL && !l.lifts.some(q => same(q, c)) && canCut(l, p.x, p.y, c.dx, c.dy));
	if (hot(p)) { const c = ways.filter(c => !hot(c)).sort((a, b) => Math.min(9, ...foes.map(f => steps(f, b))) - Math.min(9, ...foes.map(f => steps(f, a))))[0]; if (c) return { type: "move", dx: c.dx, dy: c.dy }; }
	for (const t of foes) if (t.kind === "turret" && foes.length === 1 && (t.state === "cool" || !inCone(t, t.dir, p, Math.PI / 4))) {
		const b = backOf(t), way = path(l, p, b, pass);
		if (same(b, p) && canCut(l, p.x, p.y, t.x - p.x, t.y - p.y)) return { type: "move", dx: t.x - p.x, dy: t.y - p.y };
		if (tile(l, b.x, b.y) !== WALL && way.length && way.length <= Math.max(2, t.t)) return { type: "move", dx: way[0].x - p.x, dy: way[0].y - p.y };
	}
	if (foes.length) {
		// out of the line of a sentry that aims, and of everybody when the shield is down
		const dodge = foes.filter(a => (a.kind === "turret" && a.state === "aim") || (p.shield < 12 && a.kind !== "turret" && a.kind !== "skitter" && a.state === "aim"));
		if (dodge.length) {
			const spot = DIRS.map(([dx, dy]) => ({ x: p.x + dx, y: p.y + dy, dx, dy })).find(c => pass(c.x, c.y) && tile(l, c.x, c.y) !== WALL && !l.lifts.some(q => same(q, c)) && canCut(l, p.x, p.y, c.dx, c.dy) && !dodge.some(a => sees(l, a, c)));
			if (spot) return { type: "move", dx: spot.dx, dy: spot.dy };
		}
		if (!p.on.length && p.wares.includes("aegis") && p.energy > 5) return { type: "ware", id: "aegis" };
		const first = (a: Actor) => steps(a, p) - (a.kind === "cantor" || a.kind === "bomb" || a.kind === "mender" || a.kind === "controller" ? 4 : 0), near = foes.filter(a => aim(g, a).ok).sort((a, b) => first(a) - first(b))[0], sg = p.weapons.findIndex(w => w.id === "shotgun"), want = sg > 0 && p.weapons[sg].ammo && near && steps(near, p) <= 3 ? sg : 0;
		if (p.hand !== want) return { type: "weapon", i: want };
		if (near) return { type: "fire", ...pos(near) };
		// (the pistol is empty: with the fists, or a breath for the next round)
		if (!p.weapons[p.hand].ammo) { const by = foes.find(a => steps(a, p) === 1 && canCut(l, p.x, p.y, a.x - p.x, a.y - p.y) && a.kind !== "turret" && a.kind !== "camera"); return by ? { type: "move", dx: by.x - p.x, dy: by.y - p.y } : { type: "wait" }; }
	} else if (p.on.length) return { type: "ware", id: p.on[0] };
	else if (p.shield < p.maxShield && !g.alarm) return { type: "wait" };
	// what lies about, then a lock we have the card for, then the lift to a deck with something left to do
	const want: Pos[] = l.items.filter(i => !(i.kind === "med" && p.hp === p.maxHp) && !(i.kind === "shells" && p.weapons.every(w => w.id !== "shotgun" || w.ammo === 12)) && i.kind !== "cell");
	const off = (to: Pos) => (x: number, y: number) => pass(x, y) && (same(to, { x, y }) || !(l.lifts.some(q => q.x === x && q.y === y) || (l.pod && l.pod.x === x && l.pod.y === y)));
	const go = (to: Pos[]) => to.map(t => path(l, p, t, off(t))).filter(w => w.length).sort((a, b) => a.length - b.length)[0];
	const step = (way: Pos[]): Action => ({ type: "move", dx: way[0].x - p.x, dy: way[0].y - p.y });
	const here = (l.pod && go([l.pod])) ?? go(want) ?? go(l.doors.filter(d => d.lock && p.cards.includes(d.lock)));
	if (here) return step(here);
	const at = (deck: number) => { const o = levelOf(g, deck), d = flood(o, o.start, (x, y) => !coverAt(o, x, y) && !same(o.terminal, { x, y }) && !(doorAt(o, x, y)?.lock && !p.cards.includes(doorAt(o, x, y)!.lock!))); return (q: Pos) => d[idx(o, q.x, q.y)] >= 0; };
	// how many lifts to the nearest deck with something to do
	const far = (to: number, from: number): number => {
		const o = levelOf(g, to), can = at(to);
		if ([...o.items.filter(i => i.kind === "card" || g.left[to] < 0), ...o.doors.filter(q => q.lock && p.cards.includes(q.lock)), ...(o.pod ? [o.pod] : [])].some(can)) return 1;
		return 1 + Math.min(Infinity, ...o.lifts.filter(x => x.to !== from && can(x)).map(x => far(x.to, to)));
	};
	const x = l.lifts.map(x => ({ x, n: far(x.to, g.deck) })).filter(({ x, n }) => n < Infinity && (same(x, p) || go([x]))).sort((a, b) => a.n - b.n)[0]?.x;
	if (x) return same(x, p) ? { type: "lift" } : step(go([x])!);
	return { type: "wait" };
}
test("a simple bot can finish the game, but not always", () => {
	const ends = { won: 0, dead: 0, stuck: 0 }, decks = g0.decks.map(() => 0), killers: Record<string, number> = {}; let turns = 0, wins = 0;
	for (let seed = 1; seed <= GAMES; seed++) {
		const g = newGame(seed * 31, HARD);
		for (let i = 0; i < 9000 && !g.over; i++) { act(g, bot(g)); if (!g.over) check(g, seed); }
		ends[g.over || "stuck"]++; decks[g.deck]++; if (g.over === "dead") killers[g.killer] = (killers[g.killer] ?? 0) + 1;
		if (g.over === "won") { turns += g.turn; wins++; }
		if (!g.over) console.log("stuck", seed * 31, g.deck, g.p.cards.join(), g.p.x, g.p.y, JSON.stringify(bot(g)));
	}
	console.log(JSON.stringify({ ends, endedOnDeck: decks, turnsToWin: Math.round(turns / (wins || 1)), killers }));
	assert.ok(ends.won >= Math.floor(GAMES / 32) && ends.dead >= GAMES / 8, "too hard or too easy"); assert.ok(ends.stuck <= 1, "stuck games");
});
