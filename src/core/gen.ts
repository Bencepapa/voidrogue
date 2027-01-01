import { hide } from "./loot.ts";
import { inCone, dirTo, flood, idx, low, path, same, tile, steps } from "./grid.ts";
import { BUILD, CHAIR, COVER_HP, inShape, KITS, PILLARS, PLACE, SHAPE_SIZE, type Shape } from "./rooms.ts";
import { KEY, LAYOUTS } from "./layouts.ts";
import { HOARD_PLAN, litter, LORE, MARR_LOGS, PARTY_LOGS, PARTY_ROOMS, SCENES, SIGNATURE, TRAP_LOGS, type SceneId, type Stage } from "./scenes.ts";
import { COMMON, grating, WORKS } from "./works.ts";
import { HINTS } from "./secrets.ts";
import { wetOf } from "./water.ts";
import { CHAIN, COLS, HUB, planStation, ROWS, type DeckPlan, type Edge, type Station } from "./station.ts";
import { windows } from "./lamps.ts";
import { fresher, refresh } from "./pages.ts";
import { goDown, shipBay } from "./shipbay.ts";
import { CARGO, CLEANER_LOGS, CLUE_LOGS, DECKS, ELITE, ENEMIES, FUEL_LOGS, GRATE_LOGS, GRID_LOGS, MARR, SURGE_LOGS, MARR_GUARD, NEST_LOG, OVERRIDE_LOG, many, PACKS, SINCE, PIT_LOG, PIT_PACKS, PIT_ROOM, ROOMS, SEAL_LOG, STORE_LOG, STORY_LOGS, WHEELS, ORANGE_LOGS, WHITE_LOGS } from "./text.ts";
import { DIRS, DOOR, FLOOR, LIFT, WALL, type Actor, type ActorKind, type Color, type Cover, type CoverKind, type Dir, type FurnitureKind, type Hardness, type Item, type Level, type Place, type Pos, type Room, type Works, type WorksKind } from "./types.ts";

export interface Rng { next(): number; int(n: number): number; pick<T>(a: readonly T[]): T; shuffle<T>(a: readonly T[]): T[]; state(): number }
/** mulberry32: the state is one number, so it fits in a save */
export function makeRng(state: number): Rng {
	const next = () => {
		state = (state + 0x6d2b79f5) | 0;
		let t = Math.imul(state ^ (state >>> 15), 1 | state);
		t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
		return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
	};
	const int = (n: number) => Math.floor(next() * n);
	return {
		next, int, pick: a => a[int(a.length)], state: () => state,
		shuffle: a => { const b = [...a]; for (let i = b.length - 1; i > 0; i--) { const j = int(i + 1); [b[i], b[j]] = [b[j], b[i]]; } return b; },
	};
}

const SW = 13, SH = 11;
export const COLOR_HEX: Record<Color, string> = { red: "#ff4d5e", blue: "#4aa8ff", green: "#5fe08a", violet: "#c58bff", white: "#f2f5ff", orange: "#ff7f2a" };
export const LIFT_HEX = "#ffc65c";

/** From hard on they come in better company: shooters with those that bite, biters with those that shoot; in a nightmare also somebody from farther down. */
export function mix(rng: Rng, pack: ActorKind[], deck: number, hard: Hardness): ActorKind[] {
	if (!pack.length || !deck) return pack;
	// crawlers come in greater numbers the harder it is
	const swarm = pack.filter(k => k === "crawler").length;
	if (swarm > 2) pack = [...many("crawler", swarm + [-1, 0, 2 + rng.int(2), 3 + rng.int(4)][hard]), ...pack.filter(k => k !== "crawler")];
	if (hard < 2) return pack;
	// loaders: more than one, and never without somebody who keeps you busy
	if (pack.includes("brute")) return [...many("brute", hard === 3 ? 1 + rng.int(3) : 1 + Number(rng.next() < 0.35)), ...rng.pick<ActorKind[]>([many("crawler", 5 + rng.int(hard === 3 ? 6 : 3)), ["trooper", "trooper", ...(hard === 3 ? ["trooper" as const] : [])], ["robot", deck < SINCE.mender! ? "robot" : "mender", ...(hard === 3 ? ["robot" as const] : [])]])];
	const more: ActorKind[] = [], has = (kinds: ActorKind[]) => pack.some(k => kinds.includes(k)), odds = hard === 3 ? 0.75 : 0.5;
	const bites = has(["crawler", "skitter", "stalker", "rewired", "brute"]), shoots = has(["trooper", "robot", "spitter"]);
	if (bites && !shoots && rng.next() < odds) for (let n = hard === 3 && rng.next() < 0.5 ? 2 : 1; n > 0; n--) more.push(rng.pick(deck > 2 ? ["trooper", "robot", "spitter"] : deck === 2 ? ["trooper", "spitter"] : ["trooper"]));
	else if (shoots && !bites && rng.next() < odds) more.push(...rng.pick<ActorKind[]>(deck > 2 ? [["skitter", "skitter"], ["crawler", "crawler", "crawler"], ["bomb"]] : [["skitter"], ["crawler", "crawler", "crawler"]]));
	if (hard === 3 && rng.next() < 0.2) { const here = PACKS[deck].flatMap(([, who]) => who), below = [...new Set(PACKS.slice(deck + 1, deck + 4).flatMap(p => p.flatMap(([, who]) => who)))].filter(k => ENEMIES[k].dmg && !here.includes(k)); if (below.length) more.push(rng.pick(below)); }
	return [...more, ...pack, ...(rng.next() < (hard === 3 ? 0.8 : 0.6) ? [pack[pack.length - 1]] : [])];
}
/** How much more they bear: calm, Normal, Hard, Nightmare, the choir. */
export const TOUGH = [1, 1, 1, 1.25, 1.4];
/** One of a nightmare becomes one of the choir. (who is hurt already stays so) */
function toughen(a: Actor) { const b = makeActor(a.id, a.kind, a, a.dir, a.elite, 4); a.hp = Math.round(a.hp * b.max / makeActor(a.id, a.kind, a, a.dir, a.elite, 3).max); a.max = Math.round(a.max * b.max / makeActor(a.id, a.kind, a, a.dir, a.elite, 3).max); if (b.guard) a.guard = b.guard; }
export function makeActor(id: number, kind: ActorKind, at: Pos, dir: Dir, elite = false, /** 4 is the choir */ hard: number = 1): Actor {
	// (a crawler always falls to one shot. A camera takes more than one, where it matters)
	const tough = kind === "camera" ? hard > 1 ? 3 : 1 : kind === "overseer" ? MARR[hard] : kind !== "crawler" && kind !== "egg" && kind !== "bomb" ? TOUGH[hard] : 1, hp = Math.round(ENEMIES[kind].hp * (elite ? ELITE.hp : 1) * tough);
	return { id, kind, x: at.x, y: at.y, hp, max: hp, dir, home: dir, state: "idle", t: 0, goal: null, ...(elite ? { elite: true as const } : {}), ...(kind === "overseer" ? { guard: { n: MARR_GUARD[hard], most: MARR_GUARD[hard], hit: -99 } } : {}) };
}

/** A scene besides the deck's own, and which of its logs goes with it. */
type Extra = [id: SceneId, nth: number];
/** story: what happened on this deck, best first (a room may be missing for it). more: what else did. */
interface Tales { story: SceneId[]; more: Extra[] }
/** What is told in this station. Nothing twice, and what the player knows from other stations less often. */
function tales(rng: Rng, decks: number, known: ReadonlySet<string>): Tales[] {
	const ids = (Object.keys(SCENES) as SceneId[]).filter(id => id !== "hoard"), told = new Set<string>(), fresh = (key: string) => known.has(key) ? 0.25 : 1;
	const draw = <T>(all: T[], weight: (t: T) => number): T | undefined => { let roll = rng.next() * all.reduce((n, t) => n + weight(t), 0); return all.find(t => (roll -= weight(t)) < 0); };
	const out: Tales[] = Array.from({ length: decks }, () => ({ story: [], more: [] }));
	out.forEach((o, d) => {
		const own = SIGNATURE[d], others = ids.filter(id => SCENES[id].decks?.includes(d) && !told.has(id) && (d > 0 || SCENES[id].calm || id === "morgue"));
		const id = draw([own, ...others], q => (q === own ? 2.5 : SCENES[q].w ?? 1) * fresh(q))!;
		o.story = id === own ? [own] : [id, own]; told.add(id); told.add(own);
	});
	out.forEach((o, d) => {
		// (nothing jumps at you in quarantine)
		const roll = rng.next(); for (let n = d ? roll < 0.25 ? 0 : roll < 0.9 ? 1 : 2 : roll < 0.6 ? 1 : 0; n > 0; n--) {
			const id = draw(ids.filter(id => !told.has(id) && !SIGNATURE.includes(id) && (SCENES[id].decks?.includes(d) ?? true) && (d > 0 || SCENES[id].calm)), q => (SCENES[q].w ?? 1) * fresh(q));
			if (!id) continue;
			told.add(id); const nth = SCENES[id].logs.map((_, i) => i); o.more.push([id, draw(nth, i => fresh(id + i))!]);
		}
	});
	return out;
}
/** What lies on a deck, by the slot of its room (see planStation and stock). */
export interface Stock { slot: number; item: Record<string, unknown> }

/** What is special about one deck of this station, drawn anew for each. */
export interface Traits { /** rooms that do something themselves, by slot */ works?: Map<number, WorksKind>; /** the logs about generators that burn, if there is one */ surge?: readonly (readonly [string, string])[]; /** a queen and her eggs */ nest?: boolean; /** loose gratings in many rooms */ ducts?: boolean; /** rooms full of robots that are off */ store?: boolean; seal?: boolean; smoke?: boolean; hard?: Hardness; /** the logs about fuel and the robot that mops it up, if this deck tells any: none twice */ fuel?: (readonly [string, string] | undefined)[] }
function traits(rng: Rng, n: number, dark: number[], hard: Hardness): Traits[] {
	const out: Traits[] = Array.from({ length: n }, () => ({ hard })), taken = new Set<number>();
	const give = (what: "nest" | "ducts" | "store" | "seal" | "smoke", decks: number[]) => {
		const d = decks.filter(d => !taken.has(d));
		if (d.length) { const at = rng.pick(d); out[at][what] = true; taken.add(at); }
	};
	// (the labs lock their doors more often than others)
	give("seal", [4, 4, 2, 1]); give("nest", [2, 2, 4]); give("store", [3, 5, 6]); give("ducts", [1, 2, 5, 6]);
	// (smoke goes with anything but the dark)
	taken.clear(); for (const d of dark) taken.add(d);
	if (hard > 1 || (hard === 1 && rng.next() < 0.6)) give("smoke", [1, 2, 3, 5, 6]);
	if (hard > 1) give("smoke", [1, 2, 3, 4, 5, 6]);
	const spills = rng.shuffle([...FUEL_LOGS]), mops = rng.shuffle([...CLEANER_LOGS]);
	rng.shuffle([1, 3, 4, 5, 6]).forEach((d, i) => { if (out[d]) out[d].fuel = [spills[i], mops[i]]; });
	// (each of the four at most once: two in the reactor, one in the hold, one on some other deck)
	const wheels = rng.shuffle([...SURGE_LOGS]);
	for (const [d, all] of [[5, wheels.slice(0, 2)], [3, rng.next() < 0.7 ? [wheels[2]] : []], [rng.pick([2, 4, 6]), [wheels[3]]]] as const) if (out[d]) out[d].surge = all;
	return out;
}

/** The laboratories. */
const FUMES = 4;
/** The deck with a pit, and the rooms that could have it: not one where you arrive, leave, or fight for a card. */
const PIT_DECK = 3;
const pitSlots = (d: DeckPlan) => d.deck !== PIT_DECK ? [] : d.slots.filter(s => s !== d.root && s !== d.pod && s !== d.vault && !d.special.includes(s) && !d.cards.some(c => c.slot === s) && !d.lifts.some(x => x.slot === s));

/** The whole station at once: first the plan, then what lies where, then the walls of every deck. */
export function makeStation(rng: Rng, hard: Hardness = 1, known: ReadonlySet<string> = new Set(), choir = false): { station: Station; levels: Level[] } {
	const station = planStation(rng), names = station.decks.map((_, d) => rng.shuffle(ROOMS[d])), room = (deck: number, slot: number) => names[deck][station.decks[deck].slots.indexOf(slot)];
	const pits = pitSlots(station.decks[PIT_DECK]), called = names[PIT_DECK];
	if (pits.length) { const i = station.decks[PIT_DECK].slots.indexOf(rng.pick(pits)), j = called.indexOf(PIT_ROOM); [called[i], called[j]] = [called[j], called[i]]; }
	// you always wake in a ward, and there is always a canteen somewhere
	const swap = (deck: number, i: number, name: string) => { const all = names[deck], j = all.indexOf(name); [all[i], all[j]] = [all[j], all[i]]; };
	swap(0, station.decks[0].slots.indexOf(station.decks[0].root), rng.pick(["Ward A", "Ward B"]));
	{ const d = station.decks[2], some = d.slots.filter(s => !d.special.includes(s)); if (names[2].indexOf("Canteen") >= d.slots.length) swap(2, d.slots.indexOf(rng.pick(some)), "Canteen"); }
	// the lights are out on one deck (on two, if it is to be hard), never on the first or the last
	const inner = rng.shuffle(station.decks.slice(1, -1).map(d => d.deck)), dark = inner.slice(0, choir ? 4 : hard > 1 ? 2 : 1), special = traits(rng, station.decks.length, dark, hard);
	for (const kind of rng.shuffle([...COMMON]).sort((a, b) => Number(b === "purge") - Number(a === "purge"))) {
		// (a deck that locks its doors on what is alien needs no room that does the same)
		const deck = rng.pick(WORKS[kind].decks), d = station.decks[deck];
		if (rng.next() >= WORKS[kind].odds || (kind === "purge" && special[deck].seal)) continue;
		const some = d.slots.filter(s => !d.special.includes(s) && !d.cards.some(c => c.slot === s) && names[deck][d.slots.indexOf(s)] !== PIT_ROOM && !special[deck].works?.has(s)), full = (special[deck].works?.size ?? 0) > (special[deck].nest && rng.next() < 0.85 ? -1 : special[deck].nest || special[deck].store ? 0 : 1), ways = (s: number) => Math.min(2, d.edges.filter(e => e.a === s || e.b === s).length);
		if (some.length < 5 || full) continue;
		// (you are washed on the way to somewhere, best of all)
		const slot = kind === "wash" ? rng.shuffle(some).sort((a, b) => ways(b) - ways(a))[0] : rng.pick(some);
		names[deck][d.slots.indexOf(slot)] = WORKS[kind].name; (special[deck].works ??= new Map()).set(slot, kind);
	}
	// the vault of the laboratories guards its prize itself (unless somebody lives in it)
	{ const d = station.decks[FUMES], all = names[FUMES]; if (d.vault !== null && station.decks.find(o => o.vault !== null) !== d) { const i = d.slots.indexOf(d.vault), j = all.indexOf(WORKS.fumes.name); if (j >= 0) all[j] = all[i]; all[i] = WORKS.fumes.name; (special[FUMES].works ??= new Map()).set(d.vault, "fumes"); } }
	// the last room of all: three gates side by side, and one of them boards
	{ const d = station.decks[HUB]; names[HUB][d.slots.indexOf(d.pod!)] = "Departures"; }
	const stocks = stock(rng, station, room, hard, known);
	const told = tales(rng, station.decks.length, known), hoard = station.decks.find(d => d.vault !== null)!.deck;
	const levels = station.decks.map((d, i) => makeLevel(rng, d, names[i], stocks[i], told[i], i === hoard, special[i]));
	hide(rng, station, names, levels);
	for (const d of dark) darken(rng, levels[d]);
	party(levels);
	if (known.size) refresh(rng, levels, known);
	if (choir) levels.forEach((l, d) => { if (d) { infest(rng, l); l.actors.forEach(toughen); } });
	levels.forEach((l, d) => { const wet = wetOf(l, d); if (wet.length) l.wet = wet; });
	// a second way to the end, for those who have seen the first: the gate that boards in Departures is the one the liner lies at
	if (hard === 3) {
		const l = levels[CARGO], d = station.decks[CARGO], vault = d.vault === null ? null : names[CARGO][d.slots.indexOf(d.vault)];
		if (goDown(rng, l, vault)) {
			const bay = shipBay(3, Math.max(0, levels[HUB].gates!.findIndex(q => q.state === "BOARDING")));
			if (choir) bay.actors.forEach(toughen);
			levels.push(bay);
		}
	}
	return { station, levels };
}
/** One kitchen in twenty had a party, and nobody has turned the ball off: bottles, puddles (air.ts), and what they wrote about it. By numbers of the deck's own, so that nothing else of the station changes. */
const PARTY = 0.05;
export function party(levels: Level[], odds = PARTY) {
	for (const l of levels) if (!l.dark && !l.smoke) for (const r of l.rooms) {
		if (!PARTY_ROOMS.includes(r.name) || l.works?.some(w => w.room === r.id)) continue;
		const rng = makeRng(l.tiles.reduce((n, t, i) => (n * 31 + t * (i + 7)) >>> 0, r.id + l.start.x * 977));
		if (rng.next() >= odds) continue;
		const busy = new Set([...l.cover, ...l.items, ...l.actors, ...(l.chairs ?? []), ...(l.remains ?? []), ...(l.traps ?? []), ...l.lifts, l.terminal, l.start, ...(l.pipes ?? []).flatMap(q => q.cells)].map(q => idx(l, q.x, q.y)));
		const free = rng.shuffle(l.tiles.flatMap((t, i) => t === FLOOR && l.roomAt[i] === r.id && !busy.has(i) && !l.doors.some(d => Math.abs(d.x - i % l.w) + Math.abs(d.y - Math.floor(i / l.w)) < 2) ? [{ x: i % l.w, y: Math.floor(i / l.w) }] : []));
		if (free.length < 12) continue;
		l.disco = r.id;
		for (const [title, text] of rng.shuffle(PARTY_LOGS).slice(0, 2)) l.items.push({ ...free.pop()!, kind: "log", title, text: text.replaceAll("{room}", r.name), clue: null });
		for (let i = 0; i < 7 && free.length > 3; i++) (l.remains ??= []).push({ ...free.pop()!, kind: i < 6 ? "bottle" : "papers", dir: rng.int(8) as Dir });
		return;
	}
}
/** In the choir the passages are not safe either: a few loose gratings in their walls, and behind about one in six a crawler or two. */
const LOOSE = 4, LIVES = 0.17;
function infest(rng: Rng, l: Level) {
	const dead = (x: number, y: number) => l.doors.some(d => Math.abs(d.x - x) + Math.abs(d.y - y) < 3) || !!l.remains?.some(q => Math.abs(q.x - x) + Math.abs(q.y - y) < 2) || l.lifts.some(q => Math.abs(q.x - x) + Math.abs(q.y - y) < 4) || l.actors.some(a => Math.abs(a.x - x) <= 1 && Math.abs(a.y - y) <= 1) || !!l.pipes?.some(p => p.cells.some(q => q.x === x && q.y === y)), used: Pos[] = [];
	for (const i of rng.shuffle(l.tiles.flatMap((t, i) => t === FLOOR && l.roomAt[i] < 0 ? [i] : []))) {
		if (used.length === LOOSE) return;
		const v = { x: i % l.w, y: Math.floor(i / l.w) };
		if (tile(l, v.x, v.y - 1) !== WALL || dead(v.x, v.y) || same(v, l.terminal) || l.cover.some(c => same(c, v)) || used.some(q => Math.abs(q.x - v.x) + Math.abs(q.y - v.y) < 8)) continue;
		used.push(v); (l.remains ??= []).push({ ...v, kind: "vent", dir: 4 }); (l.traps ??= []).push({ ...v, room: -1, vents: [v], kind: "crawler", n: rng.next() < LIVES ? 1 + rng.int(2) : 0, duct: true, few: true });
	}
}

/** No lamps but the red ones for emergencies. Those who hid here left lights: lanterns by what they put down, flashlights by the dead. */
function darken(rng: Rng, l: Level) {
	l.dark = true;
	const free = (p: Pos) => tile(l, p.x, p.y) === FLOOR && l.roomAt[idx(l, p.x, p.y)] >= 0 && ![...l.cover, ...l.items, ...l.actors, ...(l.chairs ?? []), ...(l.remains ?? []), l.terminal, ...(l.traps ?? [])].some(q => same(q, p));
	const lit: Pos[] = [], by = (p: Pos) => rng.shuffle([...DIRS.keys()]).map(k => ({ p: { x: p.x + DIRS[k][0], y: p.y + DIRS[k][1] }, dir: ((k + 4) % 8) as Dir })).find(q => l.roomAt[idx(l, q.p.x, q.p.y)] === l.roomAt[idx(l, p.x, p.y)] && free(q.p));
	const add = (kind: "lantern" | "torch", to: Pos, apart: number) => {
		if (lit.some(q => Math.hypot(q.x - to.x, q.y - to.y) < apart)) return;
		const at = by(to);
		// (it lies beside the thing and shines on it)
		if (at) { (l.remains ??= []).push({ ...at.p, kind, dir: at.dir }); lit.push(at.p); }
	};
	for (const q of l.remains?.filter(q => q.kind === "body") ?? []) add("torch", q, 4);
	for (const i of rng.shuffle(l.items).sort((a, b) => Number(b.kind === "log" || b.kind === "card") - Number(a.kind === "log" || a.kind === "card"))) add(rng.next() < 0.75 ? "lantern" : "torch", i, 4);
}

/** Cards, hints, stories and equipment, over all decks. */
function stock(rng: Rng, st: Station, room: (deck: number, slot: number) => string, hard: Hardness, known: ReadonlySet<string>): Stock[][] {
	const out: Stock[][] = st.decks.map(() => []), put = (deck: number, slot: number, item: Record<string, unknown>) => { out[deck].push({ slot, item }); };
	const plain = st.decks.map(d => d.slots.filter(s => !d.special.includes(s) || (s === d.root && d.deck > 0)));
	const colors: Color[] = [...CHAIN, "orange"], logs = fresher(rng, CLUE_LOGS, "clue", known), card = new Map<Color, Place>(), doors = new Map<Color, Place[]>();
	for (const d of st.decks) {
		for (const c of d.cards) { put(d.deck, c.slot, { kind: "card", color: c.color }); card.set(c.color, { room: room(d.deck, c.slot), deck: d.deck }); }
		for (const e of d.edges) if (e.lock) doors.set(e.lock, [...doors.get(e.lock) ?? [], { room: room(d.deck, e.a), deck: d.deck }]);
	}
	const at = (p: Place) => `${p.room}, ${DECKS[p.deck]}`;
	colors.forEach((color, i) => {
		const door = doors.get(color)![0], where = card.get(color)!, [title, text] = color === "white" ? fresher(rng, WHITE_LOGS, "white", known)[0] : color === "orange" ? fresher(rng, ORANGE_LOGS, "orange", known)[0] : logs[i];
		// hints lie where you can be before you need them, best on the deck of the lock
		const all = st.before[color].filter(p => p.deck > 0 || color === "red"), here = all.filter(p => p.deck === door.deck), p = rng.pick(here.length && rng.next() < 0.7 ? here : all.length ? all : st.before[color]);
		put(p.deck, p.slot, { kind: "log", title, clue: { color, card: where, door }, text: text.replaceAll("{c}", color).replaceAll("{card}", at(where)).replaceAll("{door}", at(door)) });
	});
	for (const d of st.decks) for (const [title, text] of STORY_LOGS[d.deck]) put(d.deck, rng.pick(plain[d.deck]), { kind: "log", title, text, clue: null });

	// what does not hang on a place, on any deck; and perhaps a word about what to do with a grenade
	const words = (all: readonly (readonly [string, string, ...string[]])[], key: string, n: number) => { for (const i of [...rng.shuffle([...all.keys()])].sort((a, b) => Number(known.has(key + a)) - Number(known.has(key + b))).slice(0, n)) { const d = rng.pick(st.decks); put(d.deck, rng.pick(plain[d.deck]), { kind: "log", title: all[i][0], text: all[i][1], clue: null }); } };
	words(LORE, "lore", 3);
	{ const met = (i: number) => Number(known.has("marr" + i)), some = rng.shuffle([...MARR_LOGS.keys()]).sort((a, b) => met(a) - met(b)).slice(0, 3).sort(), where = rng.shuffle(st.decks.filter(d => d.deck > 0)).slice(0, 3).sort((a, b) => a.deck - b.deck);
		some.forEach((i, n) => put(where[n].deck, rng.pick(plain[where[n].deck]), { kind: "log", title: MARR_LOGS[i][0], text: MARR_LOGS[i][1], clue: null })); }
	words(TRAP_LOGS, "trap", rng.next() < 0.5 ? 1 : 0);
	words(HINTS, "hint", rng.next() < 0.3 ? 1 : 0);

	// one of the vaults has somebody in it (see "hoard" in scenes.ts), who told a page on another deck
	const vault = st.decks.find(d => d.vault !== null)!, by = vault.edges.find(e => e.b === vault.vault)!, others = st.decks.filter(d => d.deck !== vault.deck && d.deck > 0).flatMap(d => plain[d.deck].filter(s => d.order.get(s)! <= 3).map(slot => ({ deck: d.deck, slot })));
	if (others.length) { const p = rng.pick(others); put(p.deck, p.slot, { kind: "log", title: HOARD_PLAN[0], text: HOARD_PLAN[1].replace("{place}", at({ room: room(vault.deck, by.a), deck: vault.deck })), clue: null }); }

	// boxes for the sentries, and a word from those who left them
	// (one of them where the last card is: there is a sentry to use it on)
	const end = st.decks.find(d => d.cards.some(c => c.color === "white"))!;
	[...rng.shuffle(st.decks.filter(d => d.deck > 0 && d !== end)).slice(0, 2), end].forEach((d, i) => {
		const slot = rng.pick(plain[d.deck]);
		put(d.deck, slot, { kind: "override" });
		if (!i) put(d.deck, slot, { kind: "log", title: OVERRIDE_LOG[0], text: OVERRIDE_LOG[1], clue: null });
	});

	// equipment: something new for every lock you get past
	const early = (from: number, to: number) => { const all = st.decks.flatMap(d => plain[d.deck].filter(s => d.order.get(s)! >= from && d.order.get(s)! <= to).map(slot => ({ deck: d.deck, slot }))); return rng.pick(all.length ? all : plain[HUB].map(slot => ({ deck: HUB, slot }))); };
	const toys: [number, number, Record<string, unknown>][] = [
		[0, 0, { kind: "weapon", id: "shotgun", mk: 1 }], [0, 0, { kind: "ware", id: "aegis" }], [1, 1, { kind: "weapon", id: "laser", mk: 1 }], [1, 1, { kind: "weapon", id: "pistol", mk: 2 }],
		[1, 2, { kind: "ware", id: "surge" }], [1, 2, { kind: "plate" }], [2, 4, { kind: "plate" }],
	];
	for (const [from, to, item] of toys) { const p = early(from, to); put(p.deck, p.slot, item); }
	const prizes = rng.shuffle([{ kind: "weapon", id: "shotgun", mk: 2 }, { kind: "weapon", id: "laser", mk: 2 }, { kind: "weapon", id: "pistol", mk: 3 }, { kind: "plate" }]);
	st.decks.filter(d => d.vault !== null).forEach((d, i) => { for (const item of [prizes[i], { kind: "cell" }, { kind: "med" }, { kind: "grenade", id: "frag", n: 2 }]) put(d.deck, d.vault!, item); });
	for (const d of st.decks) for (const kind of ["med", ...(hard < 2 ? ["med"] : []), "shells", ...(d.deck % 2 ? ["cell"] : []), ...(d.danger > 1 ? ["med", "shells"] : [])]) put(d.deck, rng.pick(plain[d.deck]), { kind });
	// (the first ones are frags)
	const thrown = [["frag", 2], ...rng.shuffle([["frag", 2], ["napalm", 2], ["napalm", 2], ["emp", 2], ["smoke", 2], rng.next() < 0.5 ? ["emp", 1] : ["smoke", 2]])];
	for (const d of st.decks) put(d.deck, rng.pick(plain[d.deck]), { kind: "grenade", id: thrown[d.deck][0], n: thrown[d.deck][1] });
	return out;
}

export function makeLevel(rng: Rng, g: DeckPlan, names: string[], items: Stock[], told: Tales = { story: [SIGNATURE[g.deck]], more: [] }, hoard = false, special: Traits = {}): Level {
	const w = COLS * SW + 1, h = ROWS * SH + 1, deck = g.danger;
	const l: Level = {
		w, h, name: DECKS[g.deck], danger: g.danger, tiles: new Array(w * h).fill(WALL), rooms: [], roomAt: new Array(w * h).fill(-1),
		doors: [], cover: [], items: [], actors: [], stripes: [], start: { x: 0, y: 0 }, lifts: [], pod: null, terminal: { x: 0, y: 0, used: false },
		...(special.seal ? { seal: true } : {}), ...(special.smoke ? { smoke: true } : {}),
	};
	const { hard = 1 } = special;
	const bySlot = new Map<number, Room>(), wide = [g.root, ...g.lifts.map(x => x.slot), g.pod, ...g.cards.map(c => c.slot)];
	// a lift (and the lifeboat) stands behind a door in the upper wall, near a corner: its room leaves space for that
	const cabins = [...(g.deck > 0 ? [g.root] : []), ...g.lifts.map(x => x.slot), ...(g.pod === null ? [] : [g.pod])];
	const sunk = pitSlots(g).find(s => names[g.slots.indexOf(s)] === PIT_ROOM) ?? -1;
	// some neighbours are thrown into one: no corridor and no doors between them, only a wide opening
	const build = BUILD[g.deck], open = new Set<Edge>(), ties = new Map(g.slots.map(s => [s, { l: false, r: false, u: false, d: false }]));
	const tied = (s: number) => Object.values(ties.get(s)!).filter(Boolean).length;
	for (const e of g.edges) {
		const s = Math.min(e.a, e.b), t = Math.max(e.a, e.b);
		if (e.lock || [s, t].some(q => cabins.includes(q) || special.works?.has(q) || q === g.vault || q === g.root || q === sunk || tied(q) > 1) || rng.next() >= build.open) continue;
		open.add(e);
		if (t === s + 1) ties.get(s)!.r = ties.get(t)!.l = true; else ties.get(s)!.d = ties.get(t)!.u = true;
	}
	const outline = new Map<Room, (x: number, y: number) => boolean>();
	for (const s of g.slots) {
		// some are closets and narrow passages: never where you arrive, leave, or fight for a card
		const own = special.works?.get(s), small = !own && s !== sunk && !wide.includes(s) && rng.next() < 0.45, tall = rng.next() < 0.5;
		const tie = ties.get(s)!, joined = tied(s) > 0, X = (s % COLS) * SW, Y = Math.floor(s / COLS) * SH;
		let rw = small ? (tall ? 4 : 6) + rng.int(2) : 7 + rng.int(4), rh = cabins.includes(s) ? 6 : small ? (tall ? 6 : 4) + rng.int(2) : 6 + rng.int(3), shape: Shape = "full";
		if (s === sunk) { rw = 10; rh = 8; }
		else if (s === g.pod) { rw = 11; rh = 6; shape = "full"; }
		else if (own) [rw, rh] = rng.pick(WORKS[own].sizes);
		else if (joined) {
			rw = tie.l && tie.r ? 12 : 8 + rng.int(3); rh = tie.u && tie.d ? 10 : (tie.u || tie.d ? 7 : 6) + rng.int(2);
			if (rng.next() < 0.5) shape = "pillars";
		} else if (!cabins.includes(s) && rng.next() < build.odd) {
			// (a card is guarded: that takes room)
			shape = rng.pick(build.shapes.filter(q => !g.cards.some(c => c.slot === s) || q !== "long"));
			[rw, rh] = rng.pick(SHAPE_SIZE[shape]!);
		}
		const room: Room = {
			id: l.rooms.length, w: rw, h: rh, name: names[l.rooms.length], zone: g.order.get(s)!,
			// (the gates take all the width there is: the side with the passage needs its wall)
			x: X + (s === g.pod ? g.edges.some(e => (e.a === s && e.b === s - 1) || (e.b === s && e.a === s - 1)) ? 2 : 1 : tie.l ? 1 : tie.r ? SW - rw : 2 + rng.int(SW - 3 - rw + 1)), y: Y + (cabins.includes(s) ? 4 : tie.u ? 1 : tie.d ? SH - rh : 2 + rng.int(SH - 3 - rh + 1)),
		};
		l.rooms.push(room); bySlot.set(s, room);
		const turn = rng.int(4);
		// (the gate: a wall across the middle, with two gaps side by side)
		outline.set(room, s === g.pod ? (x, y) => x >= room.x && y >= room.y && x < room.x + rw && y < room.y + rh && ((x - room.x) % 4 !== 3 || y - room.y > 1) : own === "gate" ? (x, y) => x >= room.x && y >= room.y && x < room.x + rw && y < room.y + rh && (x !== room.x + (rw >> 1) || y === room.y + (rh >> 1) || y === room.y + (rh >> 1) - 1) : (x, y) => inShape(shape, rw, rh, x - room.x, y - room.y, turn));
		for (let y = room.y; y < room.y + rh; y++) for (let x = room.x; x < room.x + rw; x++) if (outline.get(room)!(x, y)) { l.tiles[idx(l, x, y)] = FLOOR; l.roomAt[idx(l, x, y)] = room.id; }
	}
	/** where a wall may have a door: not in a corner, and with floor behind it */
	const along = (r: Room, side: "x" | "y", at: number) => rng.pick([...Array((side === "x" ? r.w : r.h) - 2).keys()].map(i => i + 1).filter(i => side === "x" ? outline.get(r)!(r.x + i, at) : outline.get(r)!(at, r.y + i)));
	const dig = (x: number, y: number) => { if (tile(l, x, y) === WALL) l.tiles[idx(l, x, y)] = FLOOR; };
	const gaps: number[] = [];
	for (const e of g.edges) {
		const [s, t] = e.a < e.b ? [e.a, e.b] : [e.b, e.a], A = bySlot.get(s)!, B = bySlot.get(t)!;
		// corridors turn on the line between two slots, so two of them never meet
		const door = (x: number, y: number, first: boolean) => {
			l.tiles[idx(l, x, y)] = DOOR;
			l.doors.push({ x, y, open: 0, lock: first ? e.lock : null });
		};
		if (open.has(e)) {
			// three cells of the wall between them are missing, or five; nothing may stand in the way there
			const flat = t === s + 1, lo = flat ? Math.max(A.y, B.y) : Math.max(A.x, B.x), hi = flat ? Math.min(A.y + A.h, B.y + B.h) : Math.min(A.x + A.w, B.x + B.w), n = hi - lo > 6 && rng.next() < 0.5 ? 5 : 3, from = lo + rng.int(hi - lo - n + 1);
			for (let i = from; i < from + n; i++) for (const k of [-1, 0, 1]) {
				const [x, y] = flat ? [A.x + A.w + k, i] : [i, A.y + A.h + k];
				if (!k) dig(x, y);
				gaps.push(idx(l, x, y));
			}
		} else if (t === s + 1) {
			const y1 = A.y + along(A, "y", A.x + A.w - 1), y2 = B.y + along(B, "y", B.x), mid = (t % COLS) * SW;
			for (let x = A.x + A.w; x <= mid; x++) dig(x, y1);
			for (let y = Math.min(y1, y2); y <= Math.max(y1, y2); y++) dig(mid, y);
			for (let x = mid; x < B.x; x++) dig(x, y2);
			door(A.x + A.w, y1, e.a === s); door(B.x - 1, y2, e.a === t);
		} else {
			const x1 = A.x + along(A, "x", A.y + A.h - 1), x2 = B.x + along(B, "x", B.y), mid = Math.floor(t / COLS) * SH;
			for (let y = A.y + A.h; y <= mid; y++) dig(x1, y);
			for (let x = Math.min(x1, x2); x <= Math.max(x1, x2); x++) dig(x, mid);
			for (let y = mid; y < B.y; y++) dig(x2, y);
			door(x1, A.y + A.h, e.a === s); door(x2, B.y - 1, e.a === t);
		}
	}

	const start = bySlot.get(g.root)!, calm = new Set([...g.special, ...special.works?.keys() ?? []].map(s => bySlot.get(s)!)), keyRooms = g.cards.map(c => bySlot.get(c.slot)!);
	const center = (r: Room): Pos => ({ x: r.x + (r.w >> 1), y: r.y + (r.h >> 1) });
	const cabin = (slot: number): Pos => {
		const r = bySlot.get(slot)!, up = l.doors.filter(d => d.y === r.y - 1 && d.x >= r.x && d.x < r.x + r.w), room = (x: number) => Math.min(9, ...up.map(d => Math.abs(d.x - x)));
		const x = rng.shuffle([r.x + 1, r.x + r.w - 2]).sort((a, b) => room(b) - room(a))[0];
		l.tiles[idx(l, x, r.y - 1)] = DOOR; l.doors.push({ x, y: r.y - 1, open: 0, lock: null, lift: true });
		return { x, y: r.y - 2 };
	};
	l.start = g.deck > 0 ? cabin(g.root) : center(start);
	if (g.deck > 0) l.lifts.push({ ...l.start, to: g.up, name: DECKS[g.up] });
	for (const x of g.lifts) l.lifts.push({ ...cabin(x.slot), to: x.to, name: DECKS[x.to] });
	if (g.pod !== null) {
		const r = bySlot.get(g.pod)!, gates = rng.shuffle([0, 1, 2]), open = gates[0];
		l.pod = { x: r.x + 1 + open * 4, y: r.y - 2 }; l.tiles[idx(l, l.pod.x, r.y - 1)] = DOOR; l.doors.push({ x: l.pod.x, y: r.y - 1, open: 0, lock: null, lift: true });
		l.gates = [0, 1, 2].map(i => ({ x: r.x + 1 + i * 4, y: r.y - 1, letter: "ABC"[i], state: i === open ? "BOARDING" : rng.next() < 0.5 ? "DELAYED" : "CANCELLED" }));
	}
	const taken = new Set<number>([idx(l, l.start.x, l.start.y), ...gaps]);
	for (const p of [...l.lifts, ...(l.pod ? [l.pod] : [])]) { l.tiles[idx(l, p.x, p.y)] = LIFT; taken.add(idx(l, p.x, p.y)); }
	const nearDoor = (x: number, y: number) => l.doors.some(d => Math.abs(d.x - x) + Math.abs(d.y - y) <= 2);
	const cells = (r: Room, test: (x: number, y: number) => boolean = () => true) => {
		const out: Pos[] = [];
		for (let y = r.y; y < r.y + r.h; y++) for (let x = r.x; x < r.x + r.w; x++) if (l.roomAt[idx(l, x, y)] === r.id && !taken.has(idx(l, x, y)) && !nearDoor(x, y) && test(x, y)) out.push({ x, y });
		return rng.shuffle(out);
	};
	// (in a small room every cell may be near a door)
	const anyCell = (r: Room) => rng.shuffle([...Array(r.w * r.h).keys()].map(i => ({ x: r.x + i % r.w, y: r.y + Math.floor(i / r.w) }))).find(c => l.roomAt[idx(l, c.x, c.y)] === r.id && !taken.has(idx(l, c.x, c.y)));
	const size = (r: Room) => l.roomAt.filter(i => i === r.id).length, sizes = l.rooms.map(size), isSmall = (r: Room) => sizes[r.id] < 38;
	const claim = (r: Room, test?: (x: number, y: number) => boolean): Pos => {
		const c = cells(r, test)[0] ?? cells(r)[0] ?? anyCell(r) ?? center(r);
		taken.add(idx(l, c.x, c.y));
		return { x: c.x, y: c.y };
	};
	for (const [slot, kind] of special.works ?? []) {
		const r = bySlot.get(slot)!, w: Works = { kind, room: r.id, state: "idle", t: 0, levers: [] };
		if (kind === "gate") {
			const c = center(r), d = flood(l, l.start, () => true), side = (s: number) => cells(r, x => Math.sign(x - c.x) === s), deep = [-1, 1].sort((a, b) => Math.min(...side(b).map(q => d[idx(l, q.x, q.y)]), 999) - Math.min(...side(a).map(q => d[idx(l, q.x, q.y)]), 999))[0];
			w.gate = c; w.box = { x: c.x, y: c.y - 1 }; for (const q of [w.gate, w.box]) for (const k of [-1, 0, 1]) taken.add(idx(l, q.x + k, q.y));
			l.cover.push({ ...w.box, kind: "locker", hp: 1, max: 1, dir: 4, fixed: true });
			for (const item of [{ kind: "cell" }, { kind: rng.pick(["med", "shells"]) }, { kind: "grenade", id: rng.pick(["frag", "emp"]), n: 2 }]) { const at = side(deep)[0]; if (at) { taken.add(idx(l, at.x, at.y)); l.items.push({ ...item, ...at } as Item); } }
		}
		if (kind === "spores") w.caps = cells(r).slice(0, 7 + rng.int(3)).map(q => { taken.add(idx(l, q.x, q.y)); return q; });
		if (kind === "echo") { const c = center(r), far = l.rooms.filter(o => o !== r && size(o) > 14).map(o => ({ o, n: Math.hypot(center(o).x - c.x, center(o).y - c.y) })).sort((a, b) => b.n - a.n); w.other = rng.pick(far.slice(0, 3)).o.id; }
		if (kind === "burner" || kind === "rain" || kind === "crane") {
			// two switches, as far from each other as the upper wall lets them be
			const xs = [...Array(r.w).keys()].map(i => r.x + i).filter(x => tile(l, x, r.y - 1) === WALL && !l.doors.some(d => Math.abs(d.x - x) + Math.abs(d.y - r.y + 1) <= 1));
			for (const x of new Set([xs[0], xs.at(-1)])) if (x !== undefined) { w.levers.push({ x, y: r.y - 1 }); taken.add(idx(l, x, r.y)); }
			if (kind === "burner") { if (rng.next() < 0.5) { w.auto = true; w.t = 1 + rng.int(3); }
			for (const c of grating(l, w)) taken.add(idx(l, c.x, c.y));
			l.items.push({ kind: rng.pick(["cell", "med"]), ...center(r) }); }
		}
		(l.works ??= []).push(w);
	}
	const worked = (kind: WorksKind) => l.works?.find(w => w.kind === kind), purged = worked("purge") && l.rooms[worked("purge")!.room];
	const deep = bySlot.get(sunk);
	if (deep) {
		// two cells of floor all round it, one ladder in the upper wall and one in the side farther off
		const x = deep.x + 2, y = deep.y + 2, w = deep.w - 4, h = deep.h - 4, left = rng.next() < 0.5;
		l.pit = { x, y, w, h, ladders: [{ x: left ? x + 1 : x + w - 2, y, dir: 0 }, { x: left ? x + w - 1 : x, y: y + h - 2, dir: left ? 2 : 6 }] };
		for (const q of l.pit.ladders) for (const k of [0, 1]) taken.add(idx(l, q.x + DIRS[q.dir][0] * k, q.y + DIRS[q.dir][1] * k));
		const down = (x: number, y: number) => low(l, x, y);
		l.items.push({ kind: "med", ...claim(deep, down) }, { kind: "cell", ...claim(deep, down) }, { kind: "log", title: PIT_LOG[0], text: PIT_LOG[1], clue: null, ...claim(deep, down) });
	}
	const lived = l.rooms.filter(r => !calm.has(r));
	for (const { slot, item } of items) l.items.push({ ...item, ...claim(bySlot.get(slot)!) } as Item);

	const rule = (log: readonly [string, string]) => l.items.push({ kind: "log", title: log[0], text: log[1], clue: null, ...claim(rng.pick(lived)) });
	if (special.seal) rule(SEAL_LOG);

	const enemy = (kind: ActorKind, at: Pos, dir: Dir, elite = false): Actor => {
		const a = makeActor(l.actors.length + 1, kind, at, dir, elite, g.deck ? hard : Math.min(2, hard) as Hardness);
		l.actors.push(a);
		return a;
	};
	// a sentry over every card but the first, and on the deeper decks one more
	const guarded = new Set<Room>(), last = g.cards.find(c => c.color === "white"), throne = last && bySlot.get(last.slot);
	const big = rng.shuffle(lived.filter(r => !keyRooms.includes(r) && r !== deep)).sort((a, b) => Number(isSmall(a)) - Number(isSmall(b)));
	// (in quarantine it waits behind the lock: the first rooms teach the rest)
	if (g.deck === 0) big.sort((a, b) => b.zone - a.zone);
	for (const r of [...(g.deck > 0 && keyRooms.length ? keyRooms : big.slice(0, 1)), ...(deck > 1 && keyRooms.length ? big.slice(0, 1) : []), ...(throne ? [throne] : [])]) {
		guarded.add(r);
		// (two of them stand in the Overseer's room, well apart: one covers what the other does not)
		const twin = l.actors.find(a => a.kind === "turret" && l.roomAt[idx(l, a.x, a.y)] === r.id);
		// free on all sides, so you can get behind it, and not looking at the door you come in by
		const wide = (x: number, y: number) => DIRS.every(([dx, dy]) => l.roomAt[idx(l, x + dx, y + dy)] === r.id), apart = (n: number) => (x: number, y: number) => steps({ x, y }, twin!) >= n;
		const at = claim(r, !twin ? wide : [(x: number, y: number) => wide(x, y) && apart(3)(x, y), apart(3), apart(2)].find(t => cells(r, t).length)), far = flood(l, l.start, () => true);
		const entry = [...Array(r.w * r.h).keys()].map(i => ({ x: r.x + i % r.w, y: r.y + Math.floor(i / r.w) })).filter(c => l.roomAt[idx(l, c.x, c.y)] === r.id && !same(c, at)).sort((a, b) => far[idx(l, a.x, a.y)] - far[idx(l, b.x, b.y)])[0];
		const off = (d: number) => { const n = Math.abs(d - dirTo(at, entry)); return Math.min(n, 8 - n); }, all = ([0, 1, 2, 3, 4, 5, 6, 7] as Dir[]).filter(d => l.roomAt[idx(l, at.x - DIRS[d][0], at.y - DIRS[d][1])] === r.id);
		// (in a small room it may stand at a wall: a free back comes before all else)
		// (and it looks over as much of the room as it can, not at the nearest wall)
		const view = (d: Dir) => { let n = 0; for (let y = r.y; y < r.y + r.h; y++) for (let x = r.x; x < r.x + r.w; x++) if (l.roomAt[idx(l, x, y)] === r.id && !same(at, { x, y }) && inCone(at, d, { x, y }, Math.PI / 4)) n++; return n * (off(d) === 1 ? 0.75 : 1); };
		const dir = ([all.filter(d => off(d) > 0), all, [0 as Dir]].find(a => a.length)!).map(d => ({ d, n: view(d) * (twin?.dir === d ? 0.5 : 1) + rng.next() })).sort((a, b) => b.n - a.n)[0].d;
		enemy("turret", at, dir);
		taken.add(idx(l, at.x - DIRS[dir][0], at.y - DIRS[dir][1]));
	}

	// a console that cuts the cameras, near the start
	const console_ = rng.pick([lived.filter(r => !guarded.has(r)), lived].find(a => a.length)!);
	// (not in the mouth of a narrow corner: what lies there would be out of reach)
	const shuts = (at: Pos) => { const d = flood(l, l.start, (x, y) => !same(at, { x, y })); return [...l.items, ...l.rooms.map(center)].some(i => !same(i, at) && d[idx(l, i.x, i.y)] < 0); };
	// (and with free floor before it: you press it from there, and nothing hides it)
	const handyFor = (x: number, y: number) => tile(l, x, y + 1) === FLOOR && !shuts({ x, y });
	l.terminal = { ...claim(console_, (x, y) => y === console_.y && handyFor(x, y)), used: false };
	for (let n = 0; n < 60 && !handyFor(l.terminal.x, l.terminal.y); n++) l.terminal = { ...claim(n < 20 ? console_ : rng.pick(lived)), used: false };

	// cameras hang in the upper or lower wall of a room and sweep it
	let cameras = 2 + (deck > 1 ? 1 : 0) + Math.min(1, hard - 1) * (g.deck ? 1 : 0);
	for (const r of [...rng.shuffle(lived.filter(r => !guarded.has(r))), ...guarded, ...l.rooms.filter(r => calm.has(r) && r !== start)]) {
		if (!cameras) break;
		const first = rng.next() < 0.5;
		for (const top of [first, !first]) {
			const y = top ? r.y - 1 : r.y + r.h;
			const xs = rng.shuffle([...Array(r.w - 2).keys()].map(i => r.x + 1 + i)).filter(x => tile(l, x, y) === WALL && !l.works?.some(w => w.levers.some(q => same(q, { x, y }))) && !l.actors.some(a => same(a, { x, y })) && l.roomAt[idx(l, x, top ? r.y : r.y + r.h - 1)] === r.id && !l.doors.some(d => Math.abs(d.x - x) + Math.abs(d.y - y) <= 1));
			if (!xs.length) continue; // a small room may have no wall free: the other one, or the next room
			enemy("camera", { x: xs[0], y }, top ? 4 : 0);
			cameras--;
			break;
		}
	}

	// who lives here (see PACKS): what the deck is known for first, then as it comes; on the deeper decks some are stronger
	const staged = new Map<Room, Extra>(), who = new Map<Room, ActorKind[]>();
	const roomFor = (id: SceneId, must: boolean) => {
		const left = lived.filter(r => r !== deep && !guarded.has(r) && !staged.has(r)), scene = SCENES[id], fit = rng.shuffle(left.filter(r => sizes[r.id] >= scene.size)).sort((a, b) => Number(scene.rooms?.includes(b.name) ?? 0) - Number(scene.rooms?.includes(a.name) ?? 0));
		return left.length > 1 ? fit[0] ?? (must ? left.sort((a, b) => sizes[b.id] - sizes[a.id])[0] : undefined) : undefined;
	};
	for (const id of told.story) { const r = roomFor(id, id === told.story.at(-1)); if (r) { staged.set(r, [id, 0]); break; } }
	// (some rooms stay for those who live here)
	for (const e of told.more) if (lived.length - staged.size > 3) { const r = roomFor(e[0], false); if (r) staged.set(r, e); }
	if (hoard && g.vault !== null) staged.set(bySlot.get(g.vault)!, ["hoard", 0]);
	let homes = rng.shuffle(lived.filter(r => r !== deep && !guarded.has(r) && !staged.has(r))).sort((a, b) => (g.deck ? 0 : b.zone - a.zone) || Number(isSmall(a)) - Number(isSmall(b)));
	// a nest, or robots in store: rooms with floor enough, and never the last one that shows what the deck is known for
	const roomy = homes.slice(1).filter(r => sizes[r.id] >= 34).sort((a, b) => sizes[b.id] - sizes[a.id]), nest = special.nest ? roomy[0] ?? homes.slice(1).filter(r => sizes[r.id] >= 24).sort((a, b) => sizes[b.id] - sizes[a.id])[0] : undefined, stores = special.store ? roomy.slice(0, 1 + Math.min(2, hard)) : [];
	homes = homes.filter(r => r !== nest && !stores.includes(r));
	const packs = PACKS[g.deck];
	let elites = 0;
	const settle = (r: Room, pack: ActorKind[]) => {
		// (one more of them, or one less)
		pack = mix(rng, pack, g.deck, hard);
		if (hard === 0 && pack.length > 2 && r !== homes[0]) pack = pack.slice(0, -1);
		who.set(r, pack);
		const stronger = deck > 1 && pack.length && (!elites || rng.next() < 0.1 * deck + (hard > 1 ? 0.12 * (hard - 1) : 0)) ? (pack.length > 3 ? 2 : 1) : 0;
		elites += stronger;
		pack.slice(0, Math.min(isSmall(r) ? 3 + (hard > 1 ? hard - 1 : 0) : hard > 1 ? 13 : 5, Math.max(3, Math.floor(sizes[r.id] / 3)))).forEach((kind, i) => enemy(kind, claim(r, r === deep ? (x, y) => low(l, x, y) !== WHEELS.has(kind) : undefined), rng.int(8) as Dir, i < stronger));
	};
	if (deep) settle(deep, rng.pick(PIT_PACKS));
	if (nest) { enemy("queen", claim(nest), rng.int(8) as Dir); who.set(nest, ["queen"]); rule(NEST_LOG); l.items.push({ kind: "med", ...claim(nest) }, { kind: "cell", ...claim(nest) }); }
	if (purged) { settle(purged, rng.pick([["stalker"], ["skitter", "skitter"], many("crawler", 3), ["spitter", "skitter"]] as ActorKind[][])); l.items.push({ kind: rng.pick(["cell", "med"]), ...claim(purged) }); }
	// (somebody lives among the puffballs, and between the mirrors)
	for (const w of l.works ?? []) if (w.kind === "crane") settle(l.rooms[w.room], rng.pick<ActorKind[]>([["brute"], ["robot", "robot", "robot"], ["trooper", "rewired"]])); else if (w.kind === "spores" || w.kind === "mirror") settle(l.rooms[w.room], rng.pick<ActorKind[]>(w.kind === "spores" ? [["spitter"], many("crawler", 4), ["skitter", "skitter"]] : [["trooper", "trooper"], ["robot", "robot"], ["rewired", "rewired"]]));
	for (const w of l.works ?? []) rule([WORKS[w.kind].log[0], WORKS[w.kind].log[1].replaceAll("{room}", l.rooms[w.room].name)]);
	if (stores.length) rule(STORE_LOG);
	for (const r of stores) l.items.push({ kind: rng.pick(["med", "shells"]), ...claim(r) });
	homes.forEach((r, i) => {
		if (!i) return settle(r, packs[0][1]);
		// (the first rooms of all teach the game: nothing in numbers there)
		const some = packs.filter(([, who]) => g.deck > 0 || r.zone > 0 || who.length < 2);
		let roll = rng.next() * some.reduce((n, [w]) => n + w, 0);
		settle(r, some.find(([w]) => (roll -= w) < 0)?.[1] ?? []);
	});
	if (throne) { enemy("overseer", claim(throne), 4); if (hard > 1) enemy("mender", claim(throne), 4); }
	for (const r of guarded) if (deck > 1 && r !== throne) enemy(g.deck === 5 ? "mender" : "trooper", claim(r), rng.int(8) as Dir);

	// cover last: a piece that would close off anything is taken away again
	const solidOne = (a: Actor) => a.kind === "egg" || !!a.dormant;
	// (a sentry stands in the way as well; what has to be free is the cell at its back)
	const steel = (a: Actor) => solidOne(a) || a.kind === "turret", goals = () => [...l.doors, ...l.items, ...l.rooms.map(center).filter(c => !l.actors.some(a => a.kind === "turret" && same(a, c))), ...l.actors.filter(a => a.kind !== "camera" && !solidOne(a)).map(a => a.kind === "turret" ? { x: a.x - DIRS[a.dir][0], y: a.y - DIRS[a.dir][1] } : a)];
	/** where you can walk, with the furniture as it stands */
	const solids = () => { const full = new Uint8Array(l.w * l.h), fill = (c: Pos) => { full[idx(l, c.x, c.y)] = 1; }; l.cover.forEach(fill); for (const a of l.actors) if (steel(a)) fill(a); l.fires?.forEach(fill); fill(l.terminal); return full; };
	const walkable = (wide = false, full = solids()) => flood(l, l.start, (x, y) => !full[y * l.w + x], wide);
	/** How many cells of the rooms nobody can get to: a corner behind a desk looks as if something were hidden there. */
	const lost = (d: Int16Array, full = solids()) => { let n = 0; for (let i = 0; i < d.length; i++) if (d[i] < 0 && !full[i] && l.tiles[i] === FLOOR && l.roomAt[i] >= 0) n++; return n; };
	const cut = lost(walkable());
	// (nobody looks for a way slantwise between a crate and a railing: to whatever lies about, and to every door, there is a plain one)
	const hemmed = (full = solids()) => { const d = walkable(true, full); return [...l.doors, ...l.items].filter(p => d[idx(l, p.x, p.y)] < 0).length; }, tight = hemmed();
	const blocked = () => {
		const full = solids(), d = walkable(false, full);
		if (lost(d, full) > cut || hemmed(full) > tight) return true;
		return goals().some(p => d[idx(l, p.x, p.y)] < 0) || d[idx(l, l.terminal.x, l.terminal.y + 1)] < 0;
	};
	taken.add(idx(l, l.terminal.x, l.terminal.y)); taken.add(idx(l, l.terminal.x, l.terminal.y + 1));
	for (const r of l.rooms) taken.add(idx(l, center(r).x, center(r).y));
	// (a camera hangs over the cell before its wall)
	for (const a of l.actors) if (a.kind === "camera") taken.add(idx(l, a.x + DIRS[a.home][0], a.y + DIRS[a.home][1]));
	/** Puts something down, unless it is in the way. */
	const put = (p: Pos, r: Room, kind: CoverKind, dir?: Dir): boolean => {
		if (taken.has(idx(l, p.x, p.y)) || nearDoor(p.x, p.y) || l.remains?.some(q => (q.kind === "vent" && q.x === p.x && Math.abs(q.y - p.y) < 2) || same(q, p)) || l.roomAt[idx(l, p.x, p.y)] !== r.id || l.actors.some(a => a.kind === "turret" && Math.max(Math.abs(a.x - p.x), Math.abs(a.y - p.y)) < 2)) return false; // cover is for you, not for the turret
		const hp = COVER_HP[kind], c: Cover = { x: p.x, y: p.y, kind, hp: hp ?? 1, max: hp ?? 1, ...(dir === undefined ? {} : { dir }), ...(hp ? {} : { fixed: true }) };
		l.cover.push(c);
		if (blocked()) { l.cover.pop(); return false; }
		taken.add(idx(l, p.x, p.y));
		return true;
	};
	const spotIn = (r: Room) => (test: (p: Pos) => boolean = () => true, to?: Pos): Pos | null => {
		const d = walkable(), all = cells(r, (x, y) => d[idx(l, x, y)] >= 0 && test({ x, y })), at = to ? all.sort((a, b) => Math.hypot(a.x - to.x, a.y - to.y) - Math.hypot(b.x - to.x, b.y - to.y))[0] : all[0];
		if (at) taken.add(idx(l, at.x, at.y));
		return at ?? null;
	};
	/** Something that stands in the way as furniture does, unless it would close anything off. */
	const stand = (kind: ActorKind, at: Pos, dir: Dir) => {
		const a = enemy(kind, at, dir);
		if (kind !== "egg") { a.dormant = true; a.state = "off"; }
		if (blocked()) { l.actors.pop(); return false; }
		taken.add(idx(l, at.x, at.y));
		return true;
	};
	for (const [r, [id, nth]] of staged) {
		(l.tales ??= []).push(id, id + nth);
		const [title, text] = SCENES[id].logs[nth], before = l.actors.length;
		const stage: Stage = { rng, l, r, spot: spotIn(r), put: (p, kind, dir) => put(p, r, kind, dir), keep: p => { taken.add(idx(l, p.x, p.y)); }, enemy, elsewhere: () => { const o = rng.pick([...homes, ...guarded]); return o ? spotIn(o)() : null; }, stand };
		SCENES[id].play(stage, near => { const at = near ?? spotIn(r)(); if (at) l.items.push({ x: at.x, y: at.y, kind: "log", title, text: text.replaceAll("{room}", r.name), clue: null }); });
		who.set(r, l.actors.slice(before).map(a => a.kind));
	}
	if (nest) {
		const queen = l.actors.find(a => a.kind === "queen")!;
		let eggs = 4 + 2 * Math.min(2, hard);
		for (const c of cells(nest, (x, y) => { const n = Math.max(Math.abs(x - queen.x), Math.abs(y - queen.y)); return n > 0 && n <= 5; })) if (eggs && stand("egg", c, 4)) eggs--;
	}
	for (const r of stores) {
		// (in rows, with room to walk between them)
		let robots = 4 + Math.min(2, hard);
		for (const c of cells(r, (x, y) => (x - r.x) % 2 === 1 && (y - r.y) % 2 === 0).sort((a, b) => a.y - b.y)) if (robots && stand("robot", c, 4)) robots--;
	}
	// (at least one of them: a second round takes the first room that has a place for it)
	if (special.ducts) for (const [sure, r] of [...l.rooms.map(r => [false, r] as const), ...l.rooms.map(r => [true, r] as const)]) {
		if (calm.has(r) || (sure ? !!l.traps?.length : l.traps?.some(t => t.room === r.id) || rng.next() > (g.deck === 1 ? 0.24 + 0.08 * hard : 0.45 + 0.2 * hard))) continue;
		const v = cells(r, (x, y) => tile(l, x, y - 1) === WALL && !l.remains?.some(q => q.x === x && q.y === y) && !l.actors.some(a => a.kind === "camera" && Math.abs(a.x - x) <= 1 && a.y === y - 1))[0];
		if (!v) continue;
		taken.add(idx(l, v.x, v.y));
		(l.remains ??= []).push({ ...v, kind: "vent", dir: 4 });
		(l.traps ??= []).push({ ...v, room: r.id, vents: [v], kind: "crawler", n: rng.next() < 0.5 ? 0 : (g.deck === 1 ? 2 : 1) + rng.int(1 + hard), duct: true });
	}
	// floor that burns: never where you have to walk
	let fires = [0, 0, 0, 1, 0, 2, 0][g.deck] + (special.smoke ? 2 : 0) + (g.deck ? [-1, 0, 2, 3][hard] : 0);
	for (const r of rng.shuffle(l.rooms.filter(r => !calm.has(r)))) {
		if (fires <= 0) break;
		const c = cells(r)[0];
		if (!c) continue;
		(l.fires ??= []).push(c);
		if (blocked()) { l.fires.pop(); continue; }
		taken.add(idx(l, c.x, c.y)); fires--;
	}
	// pillars that hold the ceiling up: two or four, evenly round the middle, or none
	for (const r of l.rooms) {
		if (r.w < 7 || r.h < 5 || l.works?.some(w => w.room === r.id) || rng.next() >= PILLARS[g.deck].free) continue;
		const m = center(r), before = l.cover.length, dx = r.w >= 10 ? 3 : 2;
		if (cells(r).some(c => low(l, c.x, c.y)) || [...Array(r.w * r.h).keys()].some(i => { const x = r.x + i % r.w, y = r.y + Math.floor(i / r.w); return x > r.x && y > r.y && x < r.x + r.w - 1 && y < r.y + r.h - 1 && tile(l, x, y) === WALL; })) continue;
		const at = (r.h >= 8 ? [-2, 2] : [0]).flatMap(dy => [-dx, dx].map(x => ({ x: m.x + x, y: m.y + dy })));
		if (!at.every(p => put(p, r, "pillar"))) for (const c of l.cover.splice(before)) taken.delete(idx(l, c.x, c.y));
	}
	const sit = (p: Pos, r: Room, kind: NonNullable<typeof CHAIR[FurnitureKind]>, dir: Dir) => {
		const i = idx(l, p.x, p.y);
		if (l.roomAt[i] !== r.id || taken.has(i)) return;
		(l.chairs ??= []).push({ x: p.x, y: p.y, kind, dir }); taken.add(i);
	};
	// the bed you woke on: always right beside you
	if (!g.deck) for (const k of rng.shuffle([2, 6, 0, 4])) if (put({ x: l.start.x + DIRS[k][0], y: l.start.y + DIRS[k][1] }, start, "bed", 4)) break;
	let fuelled = 0;
	/** One group of furniture into a room, as near to its middle as it fits. */
	const stamp = (r: Room, plan: string[], pad: boolean): boolean => {
		const turned = [...plan[0]].map((_, x) => plan.map(row => row[x]).join("")), m = center(r);
		const fits = [plan, ...(plan.length === plan[0].length ? [] : [turned])].flatMap(q => [...Array(r.w * r.h).keys()].map(i => ({ q, x: r.x + i % r.w, y: r.y + Math.floor(i / r.w) })))
			.filter(({ q, x, y }) => q.every((row, j) => [...row].every((c, i) => c === " " || (l.roomAt[idx(l, x + i, y + j)] === r.id && tile(l, x + i, y + j) === FLOOR && !low(l, x + i, y + j) && !l.cover.some(o => same(o, { x: x + i, y: y + j })) && (c === "." || c === "s" || (!taken.has(idx(l, x + i, y + j)) && !nearDoor(x + i, y + j)))))))
			.sort((a, b) => { const off = (f: typeof a) => Math.hypot(f.x + (f.q[0].length - 1) / 2 - m.x, f.y + (f.q.length - 1) / 2 - m.y); return off(a) - off(b); });
		for (const { q, x, y } of fits.slice(0, 6)) {
			const before = l.cover.length, solid: Pos[] = [], seats: Pos[] = [];
			q.forEach((row, j) => [...row].forEach((c, i) => { const k = KEY[c]; if (!k || rng.next() >= k.odds) return; const at = { x: x + i, y: y + j }; if (k.what === "stool") seats.push(at); else if (put(at, r, k.what as CoverKind, 4)) solid.push(at); }));
			if (solid.length < q.join("").replace(/[. s]/g, "").length) { for (const c of l.cover.splice(before)) taken.delete(idx(l, c.x, c.y)); continue; }
			for (const at of seats) { const k = [0, 2, 4, 6].find(k => solid.some(o => o.x === at.x + DIRS[k][0] && o.y === at.y + DIRS[k][1])); if (k !== undefined) sit(at, r, "stool", k as Dir); }
			if (pad) (l.pads ??= []).push({ x, y, w: q[0].length, h: q.length });
			return true;
		}
		return false;
	};
	for (const o of LAYOUTS) {
		if (o.decks && !o.decks.includes(g.deck) || rng.next() >= o.odds) continue;
		const some = o.rooms ? l.rooms.filter(r => o.rooms!.includes(r.name)) : rng.shuffle(l.rooms.filter(r => !calm.has(r) && !isSmall(r) && !staged.has(r) && !guarded.has(r) && r !== deep));
		for (const r of some) {
			let n = 0;
			for (let i = 0; i < (o.times ?? 1); i++) if ((o.pick === "any" ? rng.shuffle([...o.plans]) : o.plans).some(p => stamp(r, p, !!o.pad))) n++;
			if (n && o.pad) { fuelled++; break; }
		}
	}
	furnish(rng, l, l.rooms, sizes, put, sit);
	// boxes full of current on the upper walls: several on the first decks, one or two farther down, where there are transformers
	{
		let boxes = g.deck < 3 ? 3 + rng.int(2) : 1 + rng.int(2);
		const glass = new Set(windows(l).flatMap(w => w.side === 0 ? w.cells.map(c => idx(l, c.x, c.y)) : []));
		for (const r of rng.shuffle(l.rooms.filter(r => !isSmall(r) && !l.works?.some(w => w.room === r.id) && !l.gates?.some(q => l.roomAt[idx(l, q.x, q.y + 1)] === r.id)))) {
			if (!boxes) break;
			const at = cells(r, (x, y) => y === r.y && x > r.x && x < r.x + r.w - 1 && tile(l, x, y - 1) === WALL && !glass.has(idx(l, x, y)) && !low(l, x, y) && ![1, 2].some(k => l.cover.some(c => c.x === x && c.y === y + k)) && !nearDoor(x, y) && !l.lifts.some(q => Math.abs(q.x - x) < 2 && Math.abs(q.y - y) < 4)
				&& !l.actors.some(a => (a.kind === "camera" || a.kind === "turret") && Math.max(Math.abs(a.x - x), Math.abs(a.y - y)) < 2) && !(Math.abs(l.terminal.x - x) < 2 && Math.abs(l.terminal.y - y) < 2) && !l.remains?.some(q => q.kind.startsWith("vent") && Math.abs(q.x - x) < 2 && q.y === y))[0];
			if (!at) continue;
			(l.fuses ??= []).push({ x: at.x, y: at.y - 1 }); taken.add(idx(l, at.x, at.y)); boxes--;
		}
	}
	for (const r of l.rooms) {
		if (calm.has(r) && r !== start) continue;
		const stands = l.cover.filter(c => l.roomAt[idx(l, c.x, c.y)] === r.id).length, groups = Math.max(guarded.has(r) ? 2 : 0, (guarded.has(r) ? 5 : r === start || isSmall(r) ? 1 : 2 + rng.int(3)) - (stands >> 1));
		for (let n = 0; n < groups; n++) {
			const c = cells(r, (x, y) => x > r.x && x < r.x + r.w - 1 && y > r.y && y < r.y + r.h - 1)[0];
			if (!c) break;
			const [dx, dy] = rng.pick([DIRS[2], DIRS[4]]), kind: CoverKind = guarded.has(r) ? rng.pick(["barrier", "crate"]) : rng.pick(["crate", "crate", "barrier", g.deck > 2 && rng.next() < 0.5 ? "barrels" : "barrel"]);
			for (const p of kind === "barrel" || kind === "barrels" ? [c] : [c, { x: c.x + dx, y: c.y + dy }]) put(p, r, kind);
		}
	}

	// what still stands empty is filled: nowhere five by five cells with nothing in them, unless the room is for something else
	{
		let power = [0, 0, 0, 1, 2, 2, 2][g.deck], fuel = [1, 1, 1, 3, 1, 3, 2][g.deck];
		for (const r of rng.shuffle(l.rooms)) {
			if (isSmall(r) || r === deep || r === nest || stores.includes(r) || l.works?.some(w => w.room === r.id) || l.gates?.some(q => l.roomAt[idx(l, q.x, q.y + 1)] === r.id)) continue;
			const quiet = calm.has(r), full = () => [...l.cover, ...(l.chairs ?? []), ...l.actors.filter(steel)].filter(c => l.roomAt[idx(l, c.x, c.y)] === r.id);
			let most = Math.ceil(sizes[r.id] * 0.24) - full().length;
			for (let n = 0; n < 12 && most > 0; n++) {
				const stuff = full(), gap = (x: number, y: number) => Math.min(9, ...stuff.map(c => Math.max(Math.abs(c.x - x), Math.abs(c.y - y)))), spots = cells(r, (x, y) => gap(x, y) > 2 && !l.items.some(i => i.x === x && i.y === y));
				if (!spots.length) break;
				// (the emptiest first, and not hard against the wall if it can be helped)
				const edge = (c: Pos) => Number(c.x === r.x || c.y === r.y || c.x === r.x + r.w - 1 || c.y === r.y + r.h - 1), c = spots.sort((a, b) => edge(a) - edge(b) || gap(b.x, b.y) - gap(a.x, a.y))[0], own = Object.keys(KITS[r.name] ?? {}) as FurnitureKind[];
				const flat = rng.next() < 0.6, [dx, dy] = flat ? [1, 0] : [0, 1], side = { x: c.x + dx, y: c.y + dy }, roll = rng.next();
				let kind: CoverKind, two = true;
				if (!quiet && power > 0 && roll < 0.45) { kind = "transformer"; two = false; }
				else if (!quiet && r !== start && fuel > 0 && roll < 0.7) { kind = g.deck > 2 && rng.next() < 0.6 ? "barrels" : "barrel"; two = false; }
				else kind = rng.pick([...own.filter(k => FILLS.has(k)), ...own.filter(k => FILLS.has(k)), ...FILL[g.deck]]);
				if (!put(c, r, kind, flat || !two ? 4 : 2)) { taken.add(idx(l, c.x, c.y)); continue; }
				most--; if (kind === "transformer") power--; if (kind === "barrel" || kind === "barrels") fuel--;
				if (two && kind !== "desk" && kind !== "table" && put(side, r, kind, flat ? 4 : 2)) most--;
				if (kind === "desk") sit({ x: c.x, y: c.y + 1 }, r, "swivel", 0);
			}
		}
	}

	// (somebody has stood in the wrong place)
	for (const w of l.works ?? []) if (w.kind === "burner" || w.kind === "purge") { const at = spotIn(l.rooms[w.room])(); if (at) (l.remains ??= []).push({ ...at, kind: "blood", dir: 4 }, { ...at, kind: "body", dir: rng.int(8) as Dir }); }
	// (the tubes broke from the inside)
	if (purged) for (const kind of ["glass", "glass"] as const) { const tubes = l.cover.filter(c => c.kind === "tank" && l.roomAt[idx(l, c.x, c.y)] === purged.id), at = spotIn(purged)(() => true, tubes.length ? rng.pick(tubes) : undefined); if (at) (l.remains ??= []).push({ ...at, kind, dir: rng.int(8) as Dir }); }
	for (const [r, kinds] of who) if (!staged.has(r)) litter(rng, l, kinds, () => spotIn(r)());

	// guide lines on the floor, from where you come in: yellow to the lifts, and to two locks at most in their colours
	const hot = new Set((l.works ?? []).filter(w => w.kind === "burner").flatMap(w => grating(l, w)).map(c => idx(l, c.x, c.y)));
	const clear = (x: number, y: number) => !hot.has(idx(l, x, y)) && !l.cover.some(c => c.x === x && c.y === y) && !same(l.terminal, { x, y }) && !l.fires?.some(q => q.x === x && q.y === y) && !l.actors.some(a => a.x === x && a.y === y && solidOne(a));
	// The lines were painted before the furniture came: only pillars, the console and the pit stand in their way, not a table or a plant.
	const paintable = (x: number, y: number) => tile(l, x, y) !== WALL && !hot.has(idx(l, x, y)) && !l.cover.some(c => c.kind === "pillar" && c.x === x && c.y === y) && !same(l.terminal, { x, y });
	const way = (from: Pos, goal: Pos) => { const round = path(l, from, goal, (x, y) => paintable(x, y) && !low(l, x, y)); return round.length ? round : path(l, from, goal, paintable); };
	const run = (to: string, color: string, from: Pos, goal: Pos, lane: number) => l.stripes.push({ to, color, lane, path: [from, ...way(from, goal)].map(c => idx(l, c.x, c.y)) });
	// Yellow from lift to lift, whichever you came by: the first line joins two of them, and each further one leaves it where that is nearest.
	// With only one lift on the deck it begins in the room that is farthest from it.
	const gateway = l.lifts[0];
	if (gateway) {
		const away = flood(l, gateway, paintable), most = l.rooms.map(center).filter(c => away[idx(l, c.x, c.y)] > 0).sort((a, b) => away[idx(l, b.x, b.y)] - away[idx(l, a.x, a.y)])[0];
		if (l.lifts.length === 1) { if (most) run(`Lift to ${gateway.name}`, LIFT_HEX, most, gateway, 0); }
		else for (const x of l.lifts.slice(1)) {
			const d = flood(l, x, paintable), on = l.stripes.flatMap(s => s.path.slice(2, -2)).filter(i => d[i] > 0).sort((a, b) => d[a] - d[b])[0], from = on === undefined ? gateway : { x: on % l.w, y: Math.floor(on / l.w) };
			run(`Lift to ${x.name}`, LIFT_HEX, from, x, 0);
		}
	}
	[...CHAIN, "orange" as const].filter(c => l.doors.some(d => d.lock === c)).slice(0, 2).forEach((c, i) => run(`${c} door`, COLOR_HEX[c], gateway ?? l.start, l.doors.find(d => d.lock === c)!, i + 1));

	// fuel on the floor: by a drum or a generator, if there is one
	let spills = [0, 1, 0, 3, 1, 3, 1][g.deck] + Number(g.deck > 0 && rng.next() < 0.4), first: Room | null = null;
	const tidy = (x: number, y: number) => tile(l, x, y) === FLOOR && !low(l, x, y) && clear(x, y) && !l.items.some(i => i.x === x && i.y === y) && !l.fires?.some(q => Math.max(Math.abs(q.x - x), Math.abs(q.y - y)) < 2) && !l.spills?.some(q => q.x === x && q.y === y);
	const drums = l.cover.filter(c => c.kind === "barrel" || c.kind === "generator"), drum = (r: Room) => drums.some(c => l.roomAt[idx(l, c.x, c.y)] === r.id);
	for (const r of rng.shuffle(l.rooms.filter(r => !calm.has(r) && !isSmall(r))).sort((a, b) => Number(drum(b)) - Number(drum(a)))) {
		if (spills <= 0) break;
		const near = (p: Pos) => Math.min(9, ...drums.map(c => Math.max(Math.abs(c.x - p.x), Math.abs(c.y - p.y)))), at = cells(r, tidy).sort((a, b) => near(a) - near(b))[0];
		if (!at) continue;
		const pool = [at], size = 4 + rng.int(5);
		for (let i = 0; i < 40 && pool.length < size; i++) {
			const from = rng.pick(pool), [dx, dy] = DIRS[rng.int(4) * 2], q = { x: from.x + dx, y: from.y + dy };
			if (tidy(q.x, q.y) && l.roomAt[idx(l, q.x, q.y)] === r.id && !pool.some(o => same(o, q))) pool.push(q);
		}
		if (pool.length < 4) continue;
		(l.spills ??= []).push(...pool); spills--; first ??= r;
	}
	// tanks and pipes with fuel still in them: two or three on the decks that run on it, one at most on some others
	let full = g.deck === 3 || g.deck === 5 ? 2 + rng.int(2) : [1, 4, 6].includes(g.deck) && rng.next() < 0.6 ? 1 : 0, tank = !fuelled && (full > 1 || rng.next() < 0.5);
	full = Math.max(0, full - fuelled);
	const ample = rng.shuffle(l.rooms.filter(r => !calm.has(r) && !isSmall(r)));
	const run3 = (r: Room, side: 0 | 2 | 6): Pos[] => {
		const [dx, dy] = DIRS[side], n = side ? r.h : r.w, busy = [...l.doors, ...l.lifts, l.terminal, ...(l.remains ?? []).filter(q => q.kind.startsWith("vent")), ...l.actors.filter(a => a.kind === "camera" || a.kind === "turret")];
		const ok = (q: Pos) => l.roomAt[idx(l, q.x, q.y)] === r.id && tile(l, q.x + dx, q.y + dy) === WALL && [0, 1, 2].every(k => tile(l, q.x - dx * k, q.y - dy * k) === FLOOR && clear(q.x - dx * k, q.y - dy * k) && !low(l, q.x - dx * k, q.y - dy * k)) && !busy.some(o => Math.max(Math.abs(o.x - q.x), Math.abs(o.y - q.y)) < 2);
		let best: Pos[] = [], now: Pos[] = [];
		for (let i = 0; i < n; i++) { const q = side ? { x: side === 2 ? r.x + r.w - 1 : r.x, y: r.y + i } : { x: r.x + i, y: r.y }; if (ok(q)) now.push(q); else now = []; if (now.length > best.length) best = now; if (now.length === 5) now = []; }
		return best;
	};
	for (const r of ample) {
		if (!full) break;
		if (tank) { if (!cells(r, (x, y) => tidy(x, y) && !l.pads?.some(q => x >= q.x && y >= q.y && x < q.x + q.w && y < q.y + q.h)).some(p => put(p, r, "fueltank", 4))) continue; }
		else {
			const [side, pipe] = ([0, ...rng.shuffle([2, 6])] as (0 | 2 | 6)[]).map(s => [s, run3(r, s)] as const).find(([, c]) => c.length >= 3) ?? [0, []];
			if (!pipe.length) continue;
			(l.pipes ??= []).push({ cells: pipe, side });
		}
		tank = !tank; full--;
	}
	if (first) {
		const d = walkable(), handy = (x: number, y: number) => d[idx(l, x, y)] >= 0 && tidy(x, y);
		const tell = ([title, text]: readonly [string, string]) => { const at = rng.shuffle(lived).flatMap(r => cells(r, handy).slice(0, 1))[0]; if (at) { taken.add(idx(l, at.x, at.y)); l.items.push({ ...at, kind: "log", title, text: text.replaceAll("{room}", first!.name), clue: null }); } };
		const [spill, mop] = special.fuel ?? [];
		if (spill && rng.next() < 0.7) tell(spill);
		// (on the lower deck all the floor is a grating)
		if (g.deck === 5) for (const log of rng.shuffle([...GRATE_LOGS]).slice(0, 1 + rng.int(2))) tell(log);
		if (rng.next() < 0.5) {
			const at = cells(first, handy)[0];
			if (at) { taken.add(idx(l, at.x, at.y)); enemy("cleaner", at, rng.int(8) as Dir); if (mop) tell(mop); }
		}
	}
	// beside a generator, or not far off: that they burn, and how to stop it
	const engines = rng.shuffle(l.rooms.filter(r => l.cover.some(c => c.kind === "generator" && l.roomAt[idx(l, c.x, c.y)] === r.id)));
	const page = ([title, text]: readonly [string, string], rooms: Room[], name = "") => { const d = walkable(), at = rooms.flatMap(r => cells(r, (x, y) => d[idx(l, x, y)] >= 0 && tidy(x, y)).slice(0, 1))[0]; if (at) { taken.add(idx(l, at.x, at.y)); l.items.push({ ...at, kind: "log", title, text: text.replaceAll("{room}", name), clue: null }); } };
	if (engines.length && g.deck) for (const log of special.surge ?? []) page(log, [engines[0], ...rng.shuffle(lived)], engines[0].name);
	if (g.deck > 4 && rng.next() < 0.6) page(GRID_LOGS[g.deck - 5], rng.shuffle(lived));
	faceChairs(l);
	for (const w of l.works ?? []) if (w.kind === "fumes") { const best = l.items.find(i => l.roomAt[idx(l, i.x, i.y)] === w.room && (i.kind === "weapon" || i.kind === "plate")); if (best) w.prize = { x: best.x, y: best.y }; }
	return l;
}

/** Whoever sits at a desk looks at its screen: a desk whose chair stands on another side is turned round to it. (Also for stations made before that was so.) */
export function faceChairs(l: Level) {
	for (const c of l.cover) {
		if (c.kind !== "desk") continue;
		const seats = (l.chairs ?? []).filter(s => s.kind === "swivel").flatMap(s => { const k = ([4, 2, 6, 0] as Dir[]).find(k => s.x === c.x + DIRS[k][0] && s.y === c.y + DIRS[k][1]); return k === undefined ? [] : [{ s, k }]; });
		if (!seats.length || seats.some(q => q.k === (c.dir ?? 4))) continue;
		// (one that looks at this desk, if there are several)
		const { s, k } = seats.find(q => q.s.dir === (q.k + 4) % 8 || q.s.dir === q.k) ?? seats[0]; c.dir = k; s.dir = ((k + 4) % 8) as Dir;
	}
}
/** What fills a room that is too empty: of its own furniture these, and else what a deck has standing about. */
const FILLS: ReadonlySet<FurnitureKind> = new Set(["seat", "plant", "pallet", "planter", "bench", "rack", "table"]);
const FILL: CoverKind[][] = [
	["plant", "crate", "wheelchair", "bed"], ["seat", "plant", "crate", "table"], ["planter", "planter", "plant", "crate"], ["pallet", "pallet", "crate", "barrier"],
	["bench", "bench", "plant", "crate"], ["pallet", "crate", "barrier", "rack"], ["rack", "rack", "crate", "plant"],
];
/** The furniture of every room, by its name (see KITS). `put` refuses what would be in the way. */
function furnish(rng: Rng, l: Level, rooms: Room[], sizes: number[], put: (p: Pos, r: Room, kind: CoverKind, dir?: Dir) => boolean, sit: (p: Pos, r: Room, kind: NonNullable<typeof CHAIR[FurnitureKind]>, dir: Dir) => void) {
	const step = (p: Pos, dir: number): Pos => ({ x: p.x + DIRS[dir][0], y: p.y + DIRS[dir][1] }), back = (dir: Dir) => ((dir + 4) % 8) as Dir;
	for (const r of rooms) {
		const all = [...Array(r.w * r.h).keys()].map(i => ({ x: r.x + i % r.w, y: r.y + Math.floor(i / r.w) })).filter(c => l.roomAt[idx(l, c.x, c.y)] === r.id), inside = (p: Pos) => l.roomAt[idx(l, p.x, p.y)] === r.id;
		// a third of the floor at most
		let left = Math.floor(sizes[r.id] / 3);
		for (const [kind, n] of Object.entries(KITS[r.name] ?? {}) as [FurnitureKind, number][]) {
			const place = PLACE[kind], chair = CHAIR[kind];
			let more = Math.min(n, left);
			const down = (p: Pos, dir: Dir) => { if (more <= 0 || !put(p, r, kind, dir)) return false; more--; left--; return true; };
			if (place === "wall") {
				// along one wall after the other, the upper one first (its front shows); beds with a gap between them
				const gap = kind === "bed" || kind === "bunk" ? 2 : 1, spots = [...rng.shuffle([4, 4, 2, 6] as Dir[]).filter((d, i, a) => a.indexOf(d) === i), 0 as Dir].flatMap(dir => {
					const w = all.filter(c => tile(l, step(c, back(dir)).x, step(c, back(dir)).y) === WALL && inside(step(c, dir))), off = rng.int(gap);
					return w.filter(c => (dir % 4 ? c.y - r.y : c.x - r.x) % gap === off).map(c => ({ c, dir }));
				});
				for (const { c, dir } of spots) down(c, dir);
			} else if (place === "row") {
				// every second line, with an aisle down the middle
				const flat = kind === "seat" || r.w >= r.h, mid = flat ? r.x + (r.w >> 1) : r.y + (r.h >> 1);
				for (const c of all) {
					const [u, v] = flat ? [c.x, c.y - r.y] : [c.y, c.x - r.x];
					if (v % 2 === 1 && u !== mid && u > (flat ? r.x : r.y) && u < (flat ? r.x + r.w : r.y + r.h) - 1 && down(c, flat ? 4 : 2) && chair && rng.next() < 0.4) sit(step(c, flat ? 4 : 2), r, chair, flat ? 0 : 6);
				}
			} else if (place === "line") {
				// a counter: three in a row that face the room, somebody's chair behind the middle one
				for (const c of rng.shuffle(all.filter(c => c.y > r.y && c.y < r.y + r.h - 1 && [-1, 0, 1].every(k => inside({ x: c.x + k, y: c.y - 1 }) && inside({ x: c.x + k, y: c.y }))))) {
					const row = [-1, 0, 1].map(k => ({ x: c.x + k, y: c.y }));
					if (more <= 0 || row.some(p => l.cover.some(q => same(q, p)) || l.items.some(q => same(q, p)))) continue;
					if (!put(c, r, kind, 4)) continue;
					more--; left -= 3;
					put(row[0], r, kind, 4); put(row[2], r, kind, 4);
					sit(step(c, 0), r, chair!, 4);
				}
			} else for (const c of rng.shuffle(all)) {
				if (place === "mid" && DIRS.some((_, k) => !inside(step(c, k)) || l.cover.some(q => same(q, step(c, k))))) continue;
				const dir = rng.pick(kind === "wheelchair" ? [1, 2, 3, 5, 6, 7] as Dir[] : [4, 4, 2, 6] as Dir[]);
				if (!down(c, dir)) { if (more <= 0) break; continue; }
				// (at a desk on the side of its screen; round a table)
				if (chair) for (const k of kind === "table" ? [2, 6] as Dir[] : [dir]) sit(step(c, k), r, chair, back(k));
			}
		}
		// here they do not only stand along the walls: rows of them, with a way between any two and an aisle down the middle
		if (r.name === "Sample Store") for (const c of all) if ((c.y - r.y) % 2 === 0 && c.y > r.y && c.y < r.y + r.h - 1 && c.x > r.x && c.x < r.x + r.w - 1 && c.x !== r.x + (r.w >> 1)) put(c, r, "tank", 4);
	}
}
