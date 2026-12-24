import assert from "node:assert/strict";
import { test } from "node:test";
import { act, aim, newGame, threats, visible } from "../src/core/game.ts";
import { makeRng } from "../src/core/gen.ts";
import { coverAt, doorAt, flood, idx, line, path, same, sees, steps, tile } from "../src/core/grid.ts";
import { DIRS, FLOOR, WALL, type Action, type Actor, type Color, type Game, type Level, type Pos } from "../src/core/types.ts";

function check(g: Game, seed: number) {
	const p = g.p, l = g.level;
	assert.ok(p.hp >= 0 && p.hp <= p.maxHp && p.shield >= 0 && p.shield <= p.maxShield && p.energy >= 0 && p.energy <= p.maxEnergy, `stats, seed ${seed}`);
	assert.ok(tile(l, p.x, p.y) !== WALL && !coverAt(l, p.x, p.y), `player inside something, seed ${seed}`);
	assert.equal(new Set(l.actors.map(a => idx(l, a.x, a.y))).size, l.actors.length, `two enemies on one cell, seed ${seed}`);
	assert.ok(!l.actors.some(a => same(a, p)), `enemy on the player, seed ${seed}`);
}
test("random play breaks nothing", () => {
	for (let seed = 1; seed <= 60; seed++) {
		const g = newGame(seed), r = makeRng(seed); g.p.wares = ["aegis", "surge"]; g.p.weapons.push({ id: "shotgun", mk: 1, ammo: 99 }, { id: "laser", mk: 1, ammo: 2 });
		for (let i = 0; i < 400 && !g.over; i++) {
			const [dx, dy] = r.pick(DIRS), t = threats(g), roll = r.next();
			act(g, t.length && roll < 0.4 ? { type: "fire", ...pos(r.pick(t)) } : roll < 0.45 ? { type: "weapon", i: r.int(3) } : roll < 0.5 ? { type: "ware", id: r.pick(["aegis", "surge"]) } : { type: "move", dx, dy });
			if (!g.over) check(g, seed);
		}
	}
});
const pos = (a: Pos) => ({ x: a.x, y: a.y });

/** A plain player: shoots what it sees, steps behind cover, follows the cards. Shows whether the game can be won and how hard it is. */
function bot(g: Game): Action {
	const l = g.level, p = g.p, foes = threats(g).filter(a => a.kind !== "camera"), pass = (x: number, y: number) => !coverAt(l, x, y) && !same(l.terminal, { x, y }) && !l.actors.some(a => a.x === x && a.y === y && visible(g, a)) && !(doorAt(l, x, y)?.lock && !p.cards.includes(doorAt(l, x, y)!.lock!));
	if (foes.length) {
		if (!p.on && p.wares.includes("aegis") && p.energy > 5) return { type: "ware", id: "aegis" };
		const near = foes.filter(a => aim(g, a).ok).sort((a, b) => steps(a, p) - steps(b, p))[0], sg = p.weapons.findIndex(w => w.id === "shotgun"), want = sg > 0 && p.weapons[sg].ammo && near && steps(near, p) <= 3 ? sg : 0;
		if (p.hand !== want) return { type: "weapon", i: want };
		if (near) return { type: "fire", ...pos(near) };
	} else if (p.on) return { type: "ware", id: p.on };
	else if (p.shield < p.maxShield && !g.alarm) return { type: "wait" };
	const want = l.items.filter(i => !(i.kind === "med" && p.hp === p.maxHp) && !(i.kind === "shells" && p.weapons.every(w => w.id !== "shotgun" || w.ammo === 6)) && i.kind !== "cell");
	const ways = want.map(t => path(l, p, t, pass)).filter(w => w.length).sort((a, b) => a.length - b.length), way = ways[0] ?? path(l, p, l.exit, pass);
	if (way.length) return { type: "move", dx: way[0].x - p.x, dy: way[0].y - p.y };
	return { type: "wait" };
}
test("a simple bot can finish the game, but not always", () => {
	const ends = { won: 0, dead: 0, stuck: 0 }, decks = [0, 0, 0], killers: Record<string, number> = {}; let turns = 0;
	for (let seed = 1; seed <= 40; seed++) {
		const g = newGame(seed * 31);
		for (let i = 0; i < 2500 && !g.over; i++) { act(g, bot(g)); if (!g.over) check(g, seed); }
		ends[g.over || "stuck"]++; turns += g.turn; decks[g.deck]++; if (g.over === "dead") killers[g.killer] = (killers[g.killer] ?? 0) + 1;
	}
	console.log(JSON.stringify({ ends, endedOnDeck: decks, averageTurns: Math.round(turns / 40), killers }));
	assert.ok(ends.won > 5 && ends.dead > 5, "too hard or too easy"); assert.ok(ends.stuck <= 1, "stuck games");
});
