import { makeLevel, makeRng, party } from "./gen.ts";
import { enterDeck, holds, newGame } from "./game.ts";
import { near, SLOTS, type DeckPlan } from "./station.ts";
import { tile } from "./grid.ts";
import { COVER_HP } from "./rooms.ts";
import { FLOOR, WALL, type Game, type Level, type WorksKind } from "./types.ts";
import { WORKS } from "./works.ts";

/** For trying things out (`?test`): one deck with every room that does something itself, a kitchen where the ball turns, a cold one, tanks and loose gratings. */
const DECK = 4;
export function trialLevel(seed = 1): Level {
	const kinds = Object.keys(WORKS) as WorksKind[];
	for (let n = seed; ; n++) {
		const rng = makeRng(n * 7919), slots = [...Array(SLOTS).keys()], root = 0, order = rng.shuffle(slots.filter(s => s !== root)), works = new Map(kinds.map((k, i) => [order[i], k]));
		const names = slots.map(s => s === root ? "Sample Store" : works.has(s) ? WORKS[works.get(s)!].name : s === order[kinds.length] ? "Canteen" : "Cold Store");
		const plan: DeckPlan = { deck: DECK, danger: 2, root, slots, up: DECK - 1, edges: slots.flatMap(a => near(a).filter(b => b > a).map(b => ({ a, b, lock: null }))), lifts: [], pod: null, vault: null, cards: [], special: [root], order: new Map(slots.map(s => [s, 0])) };
		const l = makeLevel(rng, plan, names, [], { story: [], more: [] }, false, { works, ducts: true, hard: 1 });
		party([l], 1);
		if (kinds.every(k => l.works?.some(w => w.kind === k)) && l.disco !== undefined && l.items.length) return stocked(l);
		if (n > seed + 200) return l;
	}
}
/** One of each thing that a shot sets off, where there is room: in the cold store, or else in the echo room. */
function stocked(l: Level): Level {
	const busy = (x: number, y: number) => [...l.cover, ...l.items, ...l.actors, ...(l.chairs ?? []), ...(l.remains ?? []), l.terminal].some(o => o.x === x && o.y === y) || l.doors.some(d => Math.abs(d.x - x) + Math.abs(d.y - y) < 2);
	const rooms = ["Cold Store", "Echo Chamber", "Mirror Room"].flatMap(name => l.rooms.filter(r => r.name === name)), open = (id: number, x: number, y: number) => tile(l, x, y) === FLOOR && l.roomAt[y * l.w + x] === id && !busy(x, y);
	const walls = rooms.map(r => ({ r, xs: [...Array(r.w).keys()].map(i => r.x + i).filter(x => tile(l, x, r.y - 1) === WALL && open(r.id, x, r.y)) }));
	if (!l.fuses) { const at = walls.find(q => q.xs.length); if (at) l.fuses = [{ x: at.xs.pop()!, y: at.r.y - 1 }]; }
	if (!l.pipes) for (const { r, xs } of walls) { const run = xs.map(x => { const out = [x]; while (out.length < 4 && xs.includes(out.at(-1)! + 1) && !l.fuses?.some(f => f.y === r.y - 1 && f.x === out.at(-1)! + 1)) out.push(out.at(-1)! + 1); return out; }).sort((a, b) => b.length - a.length)[0]; if (run?.length > 1) { l.pipes = [{ side: 0, cells: run.map(x => ({ x, y: r.y })) }]; break; } }
	for (const kind of ["transformer", "barrels", "barrel"] as const) {
		if (l.cover.some(c => c.kind === kind)) continue;
		// (with nothing round it, so that the way stays open)
		const at = rooms.flatMap(r => [...Array(r.w * r.h).keys()].map(i => ({ r, x: r.x + i % r.w, y: r.y + Math.floor(i / r.w) }))).find(({ r, x, y }) => y > r.y + 1 && [-1, 0, 1].every(dy => [-1, 0, 1].every(dx => open(r.id, x + dx, y + dy)))), hp = COVER_HP[kind]!;
		if (at) l.cover.push({ x: at.x, y: at.y, kind, hp, max: hp, dir: 4 });
	}
	return l;
}
/** Strong, with everything in his hands, and the whole deck on the map. */
export function trialGame(): Game {
	const g = newGame(7, 1), level = trialLevel(); g.decks[DECK] = { level, explored: new Array(level.w * level.h).fill(1) }; g.msgs = [];
	enterDeck(g, DECK);
	const p = g.p; p.hp = p.maxHp = 500; p.wares = ["aegis", "surge"]; p.grenades = { frag: 30, emp: 30, smoke: 30, napalm: 30 };
	p.weapons = [{ id: "pistol", mk: 3, ammo: 0 }, { id: "shotgun", mk: 2, ammo: 0 }, { id: "laser", mk: 2, ammo: 0 }]; for (const w of p.weapons) w.ammo = w.id === "shotgun" ? 99 : holds(w);
	g.msgs.push({ turn: g.turn, text: "Test deck: every special room is here, and nothing is saved.", tone: "good" });
	return g;
}
