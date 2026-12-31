import { CARGO, SHIP_BAY } from "./text.ts";
import { shipBay } from "./shipbay.ts";
import { makeActor, makeLevel, makeRng, party } from "./gen.ts";
import { enterDeck, holds, newGame } from "./game.ts";
import { near, SLOTS, type DeckPlan } from "./station.ts";
import { tile } from "./grid.ts";
import { COVER_HP } from "./rooms.ts";
import { DOOR, FLOOR, WALL, type ActorKind, type CoverKind, type Dir, type Game, type Level } from "./types.ts";
import { COMMON, WORKS } from "./works.ts";

/** For trying things out (`?test`): one deck with every room that does something itself, a kitchen where the ball turns, a cold one, tanks and loose gratings. */
const DECK = 4;
export function trialLevel(seed = 1): Level {
	const kinds = COMMON;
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
/** `?test=hangar`: one hangar with the room above it, before there is a deck of them. */
export function hangarLevel(): Level {
	const w = 18, h = 25, l: Level = { w, h, name: "Ship Bay", danger: 3, tiles: new Array(w * h).fill(WALL), rooms: [], roomAt: new Array(w * h).fill(-1), doors: [], cover: [], items: [], actors: [], stripes: [], start: { x: 9, y: 21 }, lifts: [], pod: null, terminal: { x: 0, y: 0, used: true } };
	const room = (name: string, x: number, y: number, w: number, h: number) => { const id = l.rooms.length; l.rooms.push({ id, name, x, y, w, h } as Level["rooms"][number]); for (let j = y; j < y + h; j++) for (let i = x; i < x + w; i++) { l.tiles[j * l.w + i] = FLOOR; l.roomAt[j * l.w + i] = id; } return id; };
	const door = (x: number, y: number) => { l.tiles[y * w + x] = DOOR; l.doors.push({ x, y, open: 0, lock: null }); };
	const bay = room("Hangar 1", 2, 4, 14, 9); room("Observation 1", 2, 14, 14, 3); room("Loading Bay", 5, 18, 8, 5); door(3, 13); door(9, 17);
	// a gallery on the left, level with the room above, and from it two ladders down
	l.pit = { x: 4, y: 4, w: 12, h: 9, deep: 1, ladders: [{ x: 4, y: 6, dir: 6 }, { x: 4, y: 11, dir: 6 }] };
	l.glass = [...Array(10).keys()].map(i => ({ x: 6 + i, y: 13 }));
	l.works = [{ kind: "bay", room: bay, state: "idle", t: 0, levers: [{ x: 10, y: 13 }], mouth: { x: 7, y: 3, w: 6 } }];
	const put = (kind: CoverKind, x: number, y: number, dir: Dir = 4) => { const hp = COVER_HP[kind] ?? 30; l.cover.push({ x, y, kind, hp, max: hp, dir }); };
	put("crate", 6, 8); put("crate", 13, 9); put("crate", 13, 10); put("crate", 9, 7); put("barrel", 7, 10); put("barrel", 14, 5); put("barrel", 11, 11); put("wheelchair", 12, 7);
	l.chairs = [{ x: 8, y: 11, kind: "stool", dir: 0 }, { x: 14, y: 8, kind: "swivel", dir: 2 }];
	l.items.push({ x: 10, y: 9, kind: "med" }, { x: 7, y: 6, kind: "cell" }, { x: 14, y: 11, kind: "shells" });
	([["trooper", 7, 9], ["trooper", 11, 6], ["rewired", 10, 10], ["rewired", 12, 11], ["rewired", 8, 8], ["crawler", 14, 7], ["crawler", 6, 11], ["robot", 13, 5], ["brute", 12, 9]] as [ActorKind, number, number][]).forEach(([kind, x, y], i) => l.actors.push(makeActor(900 + i, kind, { x, y }, 4)));
	return l;
}
const SIGNAL = 6;
/** A Nightmare station near its end: you step out of the lift on the Signal Deck with what one can have by then, and only the white card is missing. The decks behind you are known, empty and searched. */
function lateGame(seed: number): Game {
	const g = newGame(seed || 1 + Math.floor(Math.random() * 1e6), 3), p = g.p; g.msgs = [];
	enterDeck(g, SIGNAL);
	for (let d = 0; d < SIGNAL; d++) {
		const { level: l, explored } = g.decks[d]!; explored.fill(1); g.left[d] = g.turn;
		l.actors = l.actors.filter(a => a.kind === "camera" || a.kind === "turret"); l.items = l.items.filter(i => i.kind === "log"); for (const q of l.doors) if (q.lock !== "white" && !q.wide) q.lock = null;
	}
	for (const f of g.facts) if (f.color !== "white") { f.have = f.opened = true; p.cards.push(f.color); }
	p.hp = p.maxHp = 70; p.shield = p.maxShield; p.energy = p.maxEnergy; p.wares = ["aegis", "surge"]; p.grenades = { frag: 4, emp: 3, smoke: 3, napalm: 2 };
	p.weapons = (["pistol", "shotgun", "laser"] as const).map(id => ({ id, mk: id === "pistol" ? 3 : 2, ammo: 0 })); for (const w of p.weapons) w.ammo = holds(w);
	g.msgs.push({ turn: g.turn, text: `Test: the end of a Nightmare station, number ${g.seed}. You have everything but the white card. Nothing is saved.`, tone: "good" });
	return g;
}
/** Strong, with everything in his hands, and the whole deck on the map. */
export function trialGame(which = "", seed = 0): Game {
	if (which === "signal") return lateGame(seed);
	// (`bay` as on Normal, `bay3` as it is in a station)
	const real = which === "bay3", bay = which === "bay" || real, hangar = which === "hangar" || bay, deck = bay ? SHIP_BAY : hangar ? CARGO : DECK, g = newGame(bay ? 1 + Math.floor(Math.random() * 99) : 7, bay ? 3 : 1), level = bay ? real ? g.decks[SHIP_BAY]!.level : shipBay(1, g.decks[SHIP_BAY]!.level.gates!.findIndex(q => q.state === "BOARDING")) : hangar ? hangarLevel() : trialLevel(); g.decks[deck] = { level, explored: new Array(level.w * level.h).fill(hangar ? 0 : 1) }; g.msgs = [];
	enterDeck(g, deck);
	if (bay) { const f = g.facts.find(f => f.color === "white")!; if (!real) { g.hard = 1; g.p.shield = g.p.maxShield = 30; } f.card = { room: "Flight Control", deck }; f.doors = [{ room: "Hangar 3", deck }, { room: "Hangar 7", deck }]; }
	const p = g.p; p.hp = p.maxHp = 500; p.wares = ["aegis", "surge"]; p.grenades = { frag: 30, emp: 30, smoke: 30, napalm: 30 };
	p.weapons = [{ id: "pistol", mk: 3, ammo: 0 }, { id: "shotgun", mk: 2, ammo: 0 }, { id: "laser", mk: 2, ammo: 0 }]; for (const w of p.weapons) w.ammo = w.id === "shotgun" ? 99 : holds(w);
	g.msgs.push({ turn: g.turn, text: bay ? "Test deck: the Ship Bay as it is so far. Nothing is saved." : hangar ? "Test deck: a hangar. Its panel is under the glass in the room above it. Nothing is saved." : "Test deck: every special room is here, and nothing is saved.", tone: "good" });
	return g;
}
