import { around as roundabout, HOLDS } from "./loot.ts";
import { BIG, BLASTS, BURNS, HARD, nameOfCover, SMOKY } from "./rooms.ts";
import { makeActor, mix, makeRng, makeStation, type Rng } from "./gen.ts";
import { CHAIN } from "./station.ts";
import { litAt } from "./lamps.ts";
import { BAY_COMES, GLASS, HELD, LAST, AFTER, ALARM, BACKUP, DEEDS, HUMS, MARR, MEETING, ORDERS, WORDS, type Deed, type Way } from "./marr.ts";
import { discover, knows } from "./secrets.ts";
import { AIRLESS, airless, DRIFT, grip, HEAVY, LOOSE, OPEN, pull as pullOut, REFILLS, shutter, sill, WARNS } from "./bay.ts";
import { cellsIn, BEAT, blown, BURSTS, CRUSH, dropZone, LIES, WINDS, doorsOf as roomDoors, coldRooms, GASSED, grating, isCold, LEAVE, reflected, REST, roomOf, worksIn, worksNext } from "./works.ts";
import { boils } from "./water.ts";
import { bodies, actorAt, canCut, clear, coverAt, coverFor, dirTo, doorAt, flood, idx, inCone, inside, line, low, opaque, overEdge, overlooks, paned, path, ray, same, sees, steps, tile } from "./grid.ts";
import { many, CALLS, DECKS, SHIP_BAY, ELITE, ENEMIES, GRENADES, HEEDLESS, PACKS, PATROL, FLANKERS, POUNDS, STILL, WARES, WEAPONS, WELD, WELD_RANGE, WHEELS, WILD } from "./text.ts";
import { type Mark, type Find, type CoverKind, DIRS, DOOR, FLOOR, LIFT, WALL, type Action, type Actor, type ActorKind, type Color, type Cover, type Cue, type Dir, type Door, type Fact, type Game, type GrenadeId, type Hardness, type Level, type Lift, type Mine, type Msg, type Pipe, type Place, type Player, type Pos, type Weapon , type Tally, type Trap, type Works } from "./types.ts";

export const SIGHT = 11, TURRET_RANGE = 9, CAMERA_RANGE = 7, TROOPER_RANGE = 9;
const TURRET_COOLS = 2, SPIT_RANGE = 7, LEAP_RANGE = 5, HUM_RANGE = 9, ACID = 5, BLAST = 1.5, DOWN = 6;
/** How far a controller leads, a queen calls and a jammer ("cantor" in the code and in saved games) wakes the fallen. */
export const LINK = 5;
/** How far anybody sees on this deck. */
export const sightOf = (l: Level) => l.smoke ? 5 : SIGHT;
export const rangeOf = (l: Level, a: Actor) => Math.min(a.kind === "camera" ? CAMERA_RANGE : TURRET_RANGE, sightOf(l));
/** Fire, a turn: to whom it burns, to machines, and to each of the two who only stands beside it. */
export const HEAT = { live: 15, machine: 5, besideLive: 5, besideMachine: 2 };
const SPILL_BURNS = 6, COVER_BURNS = 8, FIRE_LONGEST = 10, SPREAD = 0.12, SIDES = [DIRS[0], DIRS[2], DIRS[4], DIRS[6]];
const spilled = (l: Level, q: Pos) => !!l.spills?.some(s => same(s, q));
const burns = (l: Level, x: number, y: number) => !!l.fires?.some(q => q.x === x && q.y === y) || !!l.pools?.some(q => q.fire && q.x === x && q.y === y);
export const TURRET_ARC = Math.PI / 4, CAMERA_ARC = Math.PI / 5;
const SHOTGUN_ARC = Math.PI / 6, SHIELD_WAIT = 6, LASER_TURNS = 12;
/** The laser takes from your energy to charge four times as fast, as long as there is enough. */
const LASER_TAKES = 3;
/** What a weapon holds: a better pistol two rounds more, and a better laser two charges. */
export const holds = (w: Weapon) => WEAPONS[w.id].max + (w.id === "pistol" || w.id === "laser" ? 2 * (w.mk - 1) : 0);
/** How much of a charge a turn brings: by the energy it takes, and at least by the one that would have come back. */
const gulp = (energy: number) => 1 + Math.max(1, Math.min(LASER_TAKES, energy));
/** Turns until the next charge. */
export function laserIn(g: Game): number { const p = g.p; let n = 0; for (let left = p.calmLaser, e = p.energy; left > 0; n++, e -= LASER_TAKES) left -= feeds(g) ? gulp(e) : 1; return n; }
/** This turn some of the shield comes back, for one energy. It goes before the laser. */
export const mends = (g: Game) => g.p.shield < g.p.maxShield && g.p.calm + 1 >= shieldWait(g);
export const feeds = ({ p }: Game) => !p.on.length && p.weapons.some(w => w.id === "laser" && w.ammo < holds(w));
/** Turns without a hit until the shield comes back. */
export const shieldWait = (g: Game) => SHIELD_WAIT + [0, 0, 2, 3][g.hard ?? 1];

/** What the shield holds: less from Hard on. A power cell charges it past that, up to twice as much. */
export const SHIELD = (hard: Hardness = 1) => hard > 1 ? 20 : 30;
/** All that runs on it stops. */
const dead = (p: Game["p"]) => { p.shield = p.energy = p.calm = 0; p.on = []; };

export function newGame(seed: number, hard: Hardness = 1, known: ReadonlySet<string> = new Set(), choir = false): Game {
	const g: Game = {
		seed, rng: seed | 0, deck: 0, turn: 0, level: undefined as never, decks: [], left: DECKS.map(() => -1), facts: [CHAIN.map(fact), fact("orange")].flat(), logs: [], explored: [], vis: [], alarm: 0, suspicion: 0, half: false, nextId: 1000,
		msgs: [], events: [], over: "", killer: "", kills: 0, hard, fired: false,
		p: { x: 0, y: 0, hp: 50, maxHp: 50, shield: SHIELD(hard), maxShield: SHIELD(hard), energy: 20, maxEnergy: 20, weapons: [{ id: "pistol", mk: 1, ammo: WEAPONS.pistol.max }], hand: 0, wares: [], on: [], cards: [], moved: false, calm: 9, calmLaser: 0, dir: 4 },
	};
	if (choir) g.choir = true;
	const heard = [...known].filter(k => k.startsWith("say:")); if (heard.length) g.heard = heard;
	const met = [...known].filter(k => k.startsWith("found:")).map(k => k.slice(6)); if (met.length) g.found = met;
	if (!hard) g.p.hp = g.p.maxHp = 65;
	g.decks = withRng(g, r => makeStation(r, hard, known, choir).levels).map(level => ({ level, explored: new Array(level.w * level.h).fill(0) }));
	enterDeck(g, 0);
	say(g, "You wake beside a bed in a dark ward, and something hums behind your eyes.");
	return g;
}

function withRng<T>(g: Game, f: (r: Rng) => T): T { const r = makeRng(g.rng), out = f(r); g.rng = r.state(); return out; }
function say(g: Game, text: string, tone: Msg["tone"] = "info") { g.msgs.push({ turn: g.turn, text, tone }); if (g.msgs.length > 60) g.msgs.shift(); }
/** Something to hear, at a place. */
function cue(g: Game, what: Cue, at: Pos, kind?: ActorKind) { g.events.push({ type: "cue", what, at: { x: at.x, y: at.y }, ...(kind ? { kind } : {}) }); }
function float(g: Game, at: Pos, text: string, tone: "hurt" | "shield" | "block" | "hit" | "info", delay = 0) { g.events.push({ type: "float", at: { x: at.x, y: at.y }, text, tone, delay }); }

function fact(color: Color): Fact { return { color, card: null, doors: [], have: false, opened: false }; }

/** A deck as it is now, whether you are on it or not. */
export const levelOf = (g: Game, deck: number): Level => g.decks[deck]?.level ?? g.level;
export const liftAt = (l: Level, at: Pos): Lift | undefined => l.lifts.find(x => same(x, at));

/** Everything stays on the deck you leave as it is, but not for ever. */
export function enterDeck(g: Game, deck: number) {
	const next = g.decks[deck]!, from = g.deck, first = g.left[deck] < 0, away = g.turn - g.left[deck];
	if (g.level) { g.decks[from] = { level: g.level, explored: g.explored }; g.left[from] = g.turn; }
	g.decks[deck] = null; g.deck = deck; g.level = next.level; g.explored = next.explored;
	const l = g.level, p = g.p, at = l.lifts.find(x => x.to === from) ?? (l.pod && from === SHIP_BAY ? { x: l.pod.x, y: l.pod.y + 2 } : l.start); // (up from the liner: before its gate)
	Object.assign(p, { x: at.x, y: at.y, moved: false });
	g.alarm = g.suspicion = 0; g.half = false;
	openLift(l, at);
	// whoever stands in the lift steps aside
	const inLift = actorAt(l, p.x, p.y);
	if (inLift) {
		const d = flood(l, p, (x, y) => tile(l, x, y) !== WALL && !coverAt(l, x, y) && !doorAt(l, x, y)?.lock);
		let best = -1;
		d.forEach((n, i) => { const x = i % l.w, y = Math.floor(i / l.w); if (n > 0 && (best < 0 || n < d[best]) && free(g, x, y) && tile(l, x, y) !== DOOR) best = i; });
		if (best < 0) l.actors.splice(l.actors.indexOf(inLift), 1); else { inLift.x = best % l.w; inLift.y = Math.floor(best / l.w); }
	}
	for (const a of l.actors) if (a.kind !== "camera") { a.goal = null; a.t = 0; delete a.mark; if (a.state !== "off") a.state = "idle"; }
	g.events.push({ type: "deck" });
	if (!first && away > [220, 150, 70, 40][g.hard ?? 1]) patrol(g);
	look(g);
	return first;
}
/** The door in front of a lift. */
export const liftDoor = (at: Pos): Pos => ({ x: at.x, y: at.y + 1 });
function openLift(l: Level, at: Pos) { const d = doorAt(l, at.x, at.y + 1); if (d?.lift) for (const q of leaves(l, d)) q.open = 3; }
/** A freight lift has two doors, and they do everything together. */
const leaves = (l: Level, d: Door) => d.wide ? l.doors.filter(q => q.wide && q.y === d.y && Math.abs(q.x - d.x) <= 1) : [d];

/** Somebody dead whom you know of, out of your sight, and the free cells round him, the nearest first. mourn: a husk, if there is one. */
function wake(g: Game, n: number, mourn: boolean): { dead: Pos; round: Pos[] } | null {
	const l = g.level, husk = (k: string) => k === "trooper" || k === "rewired" || k === "husk" || k === "diver";
	const all = [...(l.fallen ?? []).filter(f => !ENEMIES[f.kind].machine && f.kind !== "mender" && (mourn ? husk(f.kind) : !SMALL.has(f.kind))), ...(l.remains ?? []).filter(r => r.kind === "husk" || (r.kind === "body" && !mourn))]
		.filter(d => g.explored[idx(l, d.x, d.y)] && tile(l, d.x, d.y) === FLOOR && steps(d, g.p) > SIGHT + 2 && !worksIn(l, l.roomAt[idx(l, d.x, d.y)]))
		.map(d => ({ dead: { x: d.x, y: d.y }, round: DIRS.map(([dx, dy]) => ({ x: d.x + dx, y: d.y + dy })).filter(c => free(g, c.x, c.y) && tile(l, c.x, c.y) === FLOOR && clear(l, d, c)).sort((a, b) => Math.hypot(a.x - d.x, a.y - d.y) - Math.hypot(b.x - d.x, b.y - d.y)) })).filter(o => o.round.length >= Math.min(3, n));
	return all.length ? withRng(g, r => r.pick(all)) : null;
}
/** Come back after a long time and somebody new walks the rooms you emptied: one or two, never near the lift. */
function patrol(g: Game) {
	const l = g.level, walkers = l.actors.filter(a => ENEMIES[a.kind].dmg && a.kind !== "turret").length;
	const hard = g.hard ?? 1;
	if (walkers > [2, 2, 4, 6][hard]) return;
	const kinds = hard > 1 && g.deck ? squad(g) : l.danger > 1 ? [...PATROL[g.deck]] : PACKS[g.deck][0][1].slice(0, 1), one = g.nextId;
	const husks = kinds.filter(k => k === "trooper" || k === "rewired"), beasts = kinds.filter(k => WILD.has(k) && k !== "queen");
	// they have found somebody dead: husks stand round one of theirs, and what is wild feeds
	for (const [who, mourn] of [[husks, true], [beasts, false]] as const) {
		if (!who.length) continue;
		const at = wake(g, who.length + 1, mourn); if (!at) continue;
		// (they do not come alone)
		const all = [...who, ...many(who[0], Math.max(0, (mourn && hard > 1 ? 3 : who[0] === "crawler" || mourn ? 2 : 1) - who.length))];
		for (const k of who) kinds.splice(kinds.indexOf(k), 1);
		all.slice(0, at.round.length).forEach((kind, i) => { add(g, kind, at.round[i], null); const a = l.actors.at(-1)!; a.busy = true; a.dir = a.home = dirTo(a, at.dead) as Dir; });
	}
	const spots = l.rooms.map(r => ({ x: r.x + (r.w >> 1), y: r.y + (r.h >> 1) })).filter(c => free(g, c.x, c.y) && tile(l, c.x, c.y) === FLOOR && steps(c, g.p) > SIGHT + 2);
	for (const kind of kinds) {
		if (!spots.length) break;
		const at = spots.splice(withRng(g, r => r.int(spots.length)), 1)[0];
		add(g, kind, at, null);
	}
	if (g.nextId > one) say(g, "Something has moved in here while you were away.", "warn");
}
/** Who comes, on hard and beyond: one of the packs of this deck, in better company. */
function squad(g: Game): ActorKind[] {
	return withRng(g, r => mix(r, r.pick(PACKS[g.deck].map(([, who]) => who).filter(who => who.length && who.some(k => ENEMIES[k].dmg))), g.deck, g.hard ?? 1)).slice(0, 8);
}
/** They come up in a lift (in quarantine, out of the ward), but not in one beside you, and look for you at a place. */
function arrive(g: Game, kinds: ActorKind[], goal: Pos): number {
	const l = g.level; let n = 0;
	// (who can open doors goes first, the others come through behind)
	for (const kind of [...kinds].sort((a, b) => +!!ENEMIES[b].opens - +!!ENEMIES[a].opens)) {
		// (the Ship Bay has no lift of theirs: they come out of the rooms round it)
		const at = paneOf(l) ? l.rooms.filter(r => r.name.startsWith("Observation")).map(r => ({ x: r.x + 6, y: r.y + 1 })).sort((a, b) => steps(a, goal) - steps(b, goal)).flatMap(q => [0, 1, 2, 3].map(k => ({ x: q.x + k, y: q.y }))).find(c => free(g, c.x, c.y) && steps(c, g.p) > 7 && !visible(g, c)) : [l.start, ...l.lifts.filter(x => !doorAt(l, x.x, x.y + 1)?.lock)].flatMap(s => liftAt(l, s) ? [{ x: s.x, y: s.y }, ...[2, 3].flatMap(k => [0, -1, 1].map(dx => ({ x: s.x + dx, y: s.y + k })))] : [[0, 0], ...DIRS].map(([dx, dy]) => ({ x: s.x + dx, y: s.y + dy }))).find(c => inside(l, c.x, c.y) && free(g, c.x, c.y) && steps(c, g.p) > 5 && !visible(g, c));
		if (at) { add(g, kind, at, { x: goal.x, y: goal.y }); openLift(l, at); n++; }
	}
	return n;
}
/** On hard and beyond a deck never stays empty: every so often more of them come and look for you. */
function visits(g: Game) {
	const l = g.level, hard = g.hard ?? 1;
	if (hard < 2 || !g.deck || (paneOf(l) && g.marr?.said.includes("dead"))) return;
	l.visit ??= hard === 3 ? 60 : 100;
	if (--l.visit > 0) return;
	l.visit = (g.choir ? 30 : hard === 3 ? 45 : 80) + withRng(g, r => r.int(40));
	if (l.actors.filter(a => ENEMIES[a.kind].dmg && !STILL.has(a.kind) && !a.dormant && !a.down).length > 12) return;
	// (a sentry of yours is louder than you)
	summon(g, squad(g), l.actors.find(a => a.ally && a.state !== "off") ?? g.p);
}
/** At most so many at once in the Ship Bay: there is little cover, and it is not over when he falls. */
const WAVE = 4;
/** How many who can hurt you are after you and near. */
const crowd = (g: Game) => g.level.actors.filter(o => ENEMIES[o.kind].dmg && !STILL.has(o.kind) && !o.dormant && !o.down && !o.still && !o.trance && o.state !== "idle" && o.state !== "off" && steps(o, g.p) <= 14).length;
/** They are called, and three turns later the lift is there: its bell tells. They look for you where you were when they were called. */
function summon(g: Game, who: ActorKind[], goal: Pos) {
	const l = g.level, p = g.p;
	// (in the Ship Bay the next ones wait until most of the last are gone)
	if (paneOf(l) && l.actors.some(a => a.kind === "overseer" && a.rang) && crowd(g) > 3) return;
	// (beasts and bombs alone would sit behind the first shut door: one who opens it comes with them)
	if (who.length && !who.some(k => ENEMIES[k].opens)) who = [g.deck ? "rewired" : "trooper", ...who.slice(who.length > 2 ? 1 : 0)];
	if (paneOf(l)) who = who.slice(0, WAVE);
	if (l.coming) { l.coming.who.push(...who); return; }
	// (this turn counts as well)
	l.coming = { t: 4, who: [...who], goal: { x: goal.x, y: goal.y } };
	// (he does not say it every time)
	const room = l.rooms.find(r => r.id === l.roomAt[idx(l, goal.x, goal.y)]);
	if (g.deck && room && goal === p && !reading(g) && !g.marr?.said.includes("dead") && !g.marr?.now && withRng(g, r => r.next()) < 0.25) speak(g, "speaker", lineOf(g, "order", ORDERS).replace("{deck}", l.name).replace("{room}", room.name));
}
function coming(g: Game) {
	const l = g.level, c = l.coming;
	if (!c || --c.t > 0) return;
	delete l.coming;
	if (arrive(g, c.who, c.goal)) { if (paneOf(l)) { say(g, BAY_COMES, "warn"); cue(g, "door", l.actors.at(-1)!); } else { say(g, "Far off, a lift bell rings. They are here.", "warn"); cue(g, "bell", l.actors.at(-1)!); } }
}

// ---------------------------------------------------------------- the Overseer, before you meet him

/** You have just picked up a page: he does not talk over it. */
const reading = (g: Game) => { const e = g.logs.findLast(e => !e.way); return e?.at !== undefined && g.turn - e.at <= 8; };
function speak(g: Game, way: Way, text: string) {
	g.logs.push({ title: MARR, text, deck: g.level.name, way });
	say(g, `${MARR}: "${text}"`, "bad"); if (way !== "face") cue(g, way === "head" ? "voice" : "tannoy", g.p);
}
/** One line of a set, best one that you have not heard in an earlier game. */
function lineOf(g: Game, set: string, all: readonly string[]): string {
	const key = (i: number) => `say:${set}${i}`, m = g.marr ??= { said: [], quiet: 0 }, left = [...all.keys()].filter(i => !m.lines?.includes(key(i))), fresh = left.filter(i => !g.heard?.includes(key(i)));
	const i = withRng(g, r => r.pick(fresh.length ? fresh : left.length ? left : [...all.keys()]));
	(m.lines ??= []).push(key(i)); return all[i];
}
/** How much of what he could say he does say in one game. */
const TALKS = 0.45;
/** What of the furniture he can turn against you: it burns when it blows up, and you are near, but not beside it. */
const fuse = (g: Game) => g.level.cover.filter(c => BLASTS[c.kind]?.fire && !c.lit && !c.over && !c.leak && steps(c, g.p) >= 2 && steps(c, g.p) <= 4 && visible(g, c)).sort((a, b) => steps(a, g.p) - steps(b, g.p))[0];
/** By what somebody could come into a room: its doors, and the gaps in its walls (of a wide one, one cell). */
function ways(l: Level, room: number): Pos[] {
	const beside = (x: number, y: number) => SIDES.some(([dx, dy]) => l.roomAt[idx(l, x + dx, y + dy)] === room), out: Pos[] = [];
	for (const d of l.doors) if (!d.lock && !d.lift && !d.sealed && beside(d.x, d.y)) out.push({ x: d.x, y: d.y });
	l.tiles.forEach((t, i) => { const q = { x: i % l.w, y: Math.floor(i / l.w) }; if (t === FLOOR && l.roomAt[i] !== room && inside(l, q.x - 1, q.y - 1) && inside(l, q.x + 1, q.y + 1) && beside(q.x, q.y) && !out.some(o => steps(o, q) < 3)) out.push(q); });
	return out;
}
function can(g: Game, deed: Deed): boolean {
	const l = g.level, p = g.p, room = l.roomAt[idx(l, p.x, p.y)] ?? -1;
	// (on the first deck after the ward he only talks, unless you asked for it)
	if (g.deck < 2 && (g.hard ?? 1) < 2) return false;
	if (g.deck > 5) return deed === "blast" && !!fuse(g);
	if (deed === "help") return !l.seal && room >= 0 && !l.actors.some(a => l.roomAt[idx(l, a.x, a.y)] === room) && ways(l, room).filter(d => steps(d, p) > 1 && vacant(g, d.x, d.y)).length >= 2;
	if (deed === "offer") return p.hp < p.maxHp * 0.75;
	if (deed === "blast") return !!fuse(g) && p.hp + p.shield > 45;
	return l.actors.some(a => a.dormant && steps(a, p) > 4 && steps(a, p) <= 18);
}
/** The antenna takes more than they can give: some generators burn when you first see them, and only a hand on the wheel stops it. The more decks you have seen, the more often. */
const OVERLOAD = 14, WHEEL = 3;
function overloads(g: Game) {
	const l = g.level, p = g.p;
	for (const c of l.cover.filter(c => c.over)) {
		if (--c.over! > 0) { if (c.over! <= 5 || c.over! % 3 === 0) float(g, c, String(c.over), "hurt"); if (c.over! <= 3) cue(g, "beep", c); continue; }
		delete c.over;
		if (g.over === "") damageCover(g, c, 999);
	}
	if (!g.deck || g.over || (l.surges ?? 0) >= (g.deck === 5 ? 2 : 1) || l.cover.some(c => c.over)) return;
	for (const c of l.cover) if (c.kind === "generator" && !c.tried && !c.lit && steps(c, p) <= 8 && visible(g, c)) {
		c.tried = true;
		if (withRng(g, r => r.next()) >= Math.min(0.7, 0.15 + 0.07 * g.left.filter(t => t >= 0).length)) continue;
		c.over = OVERLOAD; l.surges = (l.surges ?? 0) + 1;
		float(g, c, "OVERLOADING", "hurt"); cue(g, "beep", c); cue(g, "burn", c);
		say(g, `The generator howls and catches fire. It blows up in ${OVERLOAD} turns, unless somebody turns its wheel: walk into it ${WHEEL} times.`, "bad");
		return;
	}
}
/** Between the fights he talks to you, and now and then he does more than that. */
function overhead(g: Game) {
	const l = g.level, p = g.p, m = g.marr ??= { said: [], quiet: 12 };
	if (g.over || !g.deck || m.said.includes("dead")) return;
	if (m.now) return plot(g, m.now);
	// (in each game he keeps some of it to himself, another part each time; one of his four deeds as well)
	if (!m.drawn) { m.drawn = true; m.said.push(...withRng(g, r => [...WORDS.slice(1).filter(() => r.next() > TALKS).map(w => w.id), r.pick(Object.keys(DEEDS))])); }
	if ((m.quiet -= g.choir ? 2 : 1) > 0 || reading(g) || threats(g).length || g.alarm || l.coming || l.actors.some(a => a.kind === "overseer" && a.state !== "idle")) return;
	const word = WORDS.find(w => !m.said.includes(w.id) && w.when?.(g)) ?? WORDS.find(w => !m.said.includes(w.id) && !w.when) ?? WORDS[0];
	const deeds = (Object.keys(DEEDS) as Deed[]).filter(d => !m.said.includes(d) && can(g, d));
	// (first he introduces himself; and he does not do one thing after the other)
	if (!m.said.includes("hello")) { m.said.push("hello"); m.quiet = 35; return speak(g, WORDS[0].way, lineOf(g, "hello", WORDS[0].lines)); }
	if (deeds.length && (m.lines?.at(-1)?.match(/^say:(help|offer|blast|sleepers|deal|refused|arrived)/) ? withRng(g, r => r.next()) < 0.3 : true)) {
		const deed = withRng(g, r => r.pick(deeds)), d = DEEDS[deed], thing = deed === "blast" ? fuse(g)! : undefined;
		m.said.push(deed); m.quiet = 50 + withRng(g, r => r.int(30));
		speak(g, d.way, lineOf(g, deed, d.said).replace("{thing}", thing ? nameOfCover(thing.kind) : ""));
		if (thing) { if (thing.kind === "generator") { thing.over = 7; thing.tried = true; } else thing.lit = 4; float(g, thing, "OVERLOADING", "info"); cue(g, "beep", thing); }
		else if (deed === "sleepers") { const near = l.actors.filter(a => a.dormant && steps(a, p) > 4).sort((a, b) => steps(a, p) - steps(b, p)).slice(0, [1, 2, 3, 4][g.hard ?? 1]); start(g, a => near.includes(a)); }
		else m.now = { deed: deed as "help" | "offer", t: deed === "help" ? 4 : 12, room: l.roomAt[idx(l, p.x, p.y)], still: 0 };
	} else if (word.id !== "hello") {
		m.said.push(word.id); m.quiet = 40 + withRng(g, r => r.int(30));
		speak(g, word.way, lineOf(g, word.id, word.lines).replace("{kills}", String(g.kills)));
	} else m.quiet = 20;
}
function plot(g: Game, now: NonNullable<NonNullable<Game["marr"]>["now"]>) {
	const l = g.level, p = g.p, m = g.marr!;
	now.t--;
	if (now.deed === "offer") {
		if (now.still >= 3) {
			delete m.now;
			p.hp = Math.min(p.maxHp, p.hp + 25); p.shield = Math.max(p.shield, p.maxShield); float(g, p, "+25", "info");
			speak(g, "head", lineOf(g, "deal", DEEDS.offer.then));
			for (const a of l.actors) if (!STILL.has(a.kind) && a.state === "idle" && !a.dormant && !a.trance && !a.feign) { a.state = "hunt"; a.goal = { x: p.x, y: p.y }; }
		} else if (now.t <= 0) { delete m.now; if (!threats(g).length) speak(g, "head", lineOf(g, "refused", DEEDS.offer.no)); }
		return;
	}
	if (now.t > 0) return;
	delete m.now;
	const within = l.roomAt[idx(l, p.x, p.y)] === now.room || l.doors.some(d => same(d, p)), d = ways(l, now.room).sort((a, b) => steps(b, p) - steps(a, p));
	let n = 0, doors = 0;
	for (const q of d) {
		if (n >= [1, 2, 4, 5][g.hard ?? 1]) break;
		const door = doorAt(l, q.x, q.y); let at: Pos | undefined = q;
		// (nobody comes out of thin air: where there is no door, he is still round the corner)
		if (!door || !within) { const far = flood(l, q, (x, y) => tile(l, x, y) === FLOOR && l.roomAt[idx(l, x, y)] !== now.room && !coverAt(l, x, y)); let best = -1; far.forEach((f, k) => { const c = { x: k % l.w, y: Math.floor(k / l.w) }; if (f >= 0 && f <= 7 && (best < 0 || f < far[best]) && !visible(g, c) && vacant(g, c.x, c.y)) best = k; }); at = best < 0 ? undefined : { x: best % l.w, y: Math.floor(best / l.w) }; }
		if (!at || steps(at, p) < 2 || !vacant(g, at.x, at.y)) continue;
		if (door) { door.open = 3; doors++; cue(g, "door", door); }
		add(g, n % 3 === 2 && g.deck > 2 ? "rewired" : "trooper", at, { x: p.x, y: p.y }); n++;
	}
	if (!n) return;
	look(g);
	say(g, !within ? "Behind you they come into the room you have left, from every side." : doors > 1 ? "The doors open, all at once. Husks stand in them." : "Steps, from every side at once.", "bad"); speak(g, "speaker", lineOf(g, "arrived", DEEDS.help.then));
}
function add(g: Game, kind: ActorKind, at: Pos, goal: Pos | null) {
	const a = makeActor(g.nextId++, kind, at, 4, false, g.deck ? tierOf(g) : 1);
	if (goal) { a.state = "hunt"; a.goal = goal; }
	g.level.actors.push(a);
}
function ride(g: Game, lift: Lift) {
	const p = g.p, first = enterDeck(g, lift.to);
	if (first) {
		p.shield = Math.max(p.shield, p.maxShield); p.energy = p.maxEnergy; p.on = [];
		for (const w of p.weapons) if (w.id === "laser") w.ammo = holds(w);
	}
	say(g, first ? `The lift opens on ${g.level.name}. Your shield is charged again.` : `Back on ${g.level.name}.`, first ? "good" : "info");
	if (first && HUMS[g.deck]) say(g, HUMS[g.deck]);
	if (first && g.level.dark) say(g, `The lights are out here. You only see who is close to you, or in the light of something.${g.hard === 3 ? "" : " Nor do they see you any sooner, unless you stand in it."}`, "warn");
	if (first && g.level.smoke) say(g, "Thick smoke. You see five steps far, and so do they.", "warn");
}

/** How you come out of a lift on a deck you have never seen. 0: its door opens, and you stand there; 1: you walk out slowly; 2: and then look round. In turn, beginning with another in each game. */
export const entrance = (g: Game) => (g.seed + g.left.filter(t => t >= 0).length) % 3;
/** Out of the lift, into the room, before anything has happened: it costs nothing. Not if somebody would see you there, or something waits for you. True if you went. */
export function stepOut(g: Game): boolean {
	const l = g.level, p = g.p, d = doorAt(l, p.x, p.y + 1), to = { x: p.x, y: p.y + 2 }, room = l.roomAt[idx(l, to.x, to.y)];
	if (g.over || !liftAt(l, p) || !d?.lift || tile(l, to.x, to.y) !== FLOOR || room < 0 || !vacant(g, to.x, to.y) || burns(l, to.x, to.y) || spilled(l, to) || l.pools?.some(q => same(q, to)) || l.items.some(q => same(q, to)) || l.mines?.length || l.traps?.some(t => !t.sprung && t.room === room) || worksIn(l, room)) return false;
	if (l.actors.some(a => a.state !== "off" && !a.dormant && !a.down && steps(a, to) <= sightOf(l) + 1 && sees(l, a, to))) return false;
	p.x = to.x; p.y = to.y; p.dir = 4; d.open = 3; look(g);
	return true;
}

/** What the player sees now; also notes locks for the crew log. */
export function look(g: Game) {
	const l = g.level, p = g.p, SIGHT = sightOf(l), { w, h } = l, vis: number[] = g.vis = new Array(w * h).fill(0), most = (SIGHT + 0.5) ** 2;
	const x0 = Math.max(0, p.x - SIGHT - 1), x1 = Math.min(w - 1, p.x + SIGHT + 1), y0 = Math.max(0, p.y - SIGHT - 1), y1 = Math.min(h - 1, p.y + SIGHT + 1), lit: number[] = [], q = { x: 0, y: 0 }, plain = !l.clouds?.length && !l.glass;
	for (let y = y0; y <= y1; y++) for (let x = x0; x <= x1; x++) {
		const dx = x - p.x, dy = y - p.y, n = y * w + x;
		if (l.tiles[n] === WALL || dx * dx + dy * dy > most || opaque(l, x, y)) continue;
		q.x = x; q.y = y; if (plain ? clear(l, p, q) : overlooks(l, p, q)) { vis[n] = 1; g.explored[n] = 1; lit.push(x, y); }
	}
	// walls and shut doors show when a floor cell beside them does
	for (let k = 0; k < lit.length; k += 2) for (let d = 0; d < 8; d++) {
		const x = lit[k] + DIRS[d][0], y = lit[k + 1] + DIRS[d][1], n = y * w + x;
		if (x >= 0 && y >= 0 && x < w && y < h && !vis[n] && opaque(l, x, y)) { vis[n] = 2; g.explored[n] = 1; }
	}
	// (the sign over the door tells what is behind it)
	for (const x of [...l.lifts, ...(l.pod ? [l.pod] : [])]) if (g.explored[idx(l, x.x, x.y + 1)]) { g.explored[idx(l, x.x, x.y)] = 1; if (tile(l, x.x, x.y - 1) === LIFT) g.explored[idx(l, x.x, x.y - 1)] = 1; }
	for (const d of l.doors) if (d.lock && g.vis[idx(l, d.x, d.y)])
		noteDoor(g, d.lock, { room: doorRoom(l, d), deck: g.deck });
}
const doorRoom = (l: Level, d: Pos) => l.rooms.find(r => d.x >= r.x - 1 && d.x <= r.x + r.w && d.y >= r.y - 1 && d.y <= r.y + r.h)?.name ?? "a corridor";
/** No deck has two locks of one colour (but the Cargo Hold, see goDown), so the deck tells whether we know this one. */
function noteDoor(g: Game, color: Color, at: Place) {
	const f = g.facts.find(f => f.color === color)!;
	if (!f.doors.some(d => d.deck === at.deck) && levelOf(g, at.deck).doors.some(d => d.lock === color)) f.doors.push(at);
}
/** Where a camera is drawn: it hangs out of its wall, over the cell before it. All others stand in their cell. */
export const drawnAt = (at: Pos | Actor): Pos => "kind" in at && at.kind === "camera" ? { x: at.x + DIRS[at.home][0] * 0.72, y: at.y + DIRS[at.home][1] * 0.72 } : at;
/** Where a thing is seen from: a camera sits in a wall, so only from the side it looks to, not from behind that wall. */
export const faceOf = (at: Pos | Actor): Pos => "kind" in at && at.kind === "camera" ? { x: at.x + DIRS[at.home][0], y: at.y + DIRS[at.home][1] } : at;
const seenAt = (g: Game, at: Pos | Actor) => { const q = faceOf(at); return q === at ? !!g.vis[idx(g.level, at.x, at.y)] : g.vis[idx(g.level, q.x, q.y)] === 1; };
export const visible = (g: Game, at: Pos | Actor) => seenAt(g, at) && !("state" in at && inTheDark(g, at));
/** Where the lamps are out the dark hides who is in it: you see them close by, in the light of something, when they take aim, or by the lamps they carry. How close, by difficulty. */
export const DARK_SIGHT = [6, 6, 5, 4];
const inTheDark = (g: Game, a: Actor) => !!g.level.dark && !a.ally && a.state !== "aim" && !ENEMIES[a.kind].machine && a.kind !== "mender" && a.kind !== "turret" && a.kind !== "camera" && Math.hypot(a.x - g.p.x, a.y - g.p.y) > DARK_SIGHT[g.hard ?? 1] + 0.5 && !litAt(g.level, a);
/** What a figure is called and how hard it hits. */
export const nameOf = (a: Actor) => a.elite ? ENEMIES[a.kind].elite : ENEMIES[a.kind].name;
export const damageOf = (a: Actor) => Math.round(ENEMIES[a.kind].dmg * (a.elite ? ELITE.dmg : 1));
const called = (a: Actor) => a.elite ? nameOf(a) : nameOf(a).toLowerCase();
/** The open back of a sentry: from here one strike ends it. Nothing marks it, you have to find out (secrets.ts). */
export const backOf = (a: Actor): Pos => ({ x: a.x - DIRS[a.dir][0], y: a.y - DIRS[a.dir][1] });
/** 0 calm, 1 normal, 2 hard, 3 nightmare, 4 the choir. */
export const tierOf = (g: Game) => g.choir ? 4 : g.hard ?? 1;
/** From Hard on a spitter spits at once and a stalker leaps after you, and nothing marks it. Whoever shoots takes aim first, in the choir too. */
const HARDER = 2;
/** Cells that hurt you if you are on them when the others have moved: marked by a spitter or a stalker, around a charge that beeps, acid. */
export function danger(g: Game): { x: number; y: number; acid: boolean; fire?: boolean }[] {
	const l = g.level, out: ReturnType<typeof danger> = (l.pools ?? []).filter(q => visible(g, q)).map(q => ({ x: q.x, y: q.y, acid: !q.fire, fire: !!q.fire }));
	for (const q of l.fires ?? []) if (g.explored[idx(l, q.x, q.y)]) out.push({ x: q.x, y: q.y, acid: false, fire: true });
	for (const a of threats(g)) if (a.state === "aim") {
		if ((a.kind === "overseer" || a.kind === "queen") && a.mark) out.push(...signal(l, a.mark).map(q => ({ ...q, acid: false })));
		else if (a.kind === "brute" && a.mark) out.push(...rush(l, a, a.mark).map(q => ({ x: q.x, y: q.y, acid: false })));
		else if (a.mark && !(a.kind === "stalker" && tierOf(g) >= HARDER)) out.push({ x: a.mark.x, y: a.mark.y, acid: false });
		else if (a.kind === "bomb") for (const [dx, dy] of [[0, 0], ...DIRS]) if (tile(l, a.x + dx, a.y + dy) !== WALL) out.push({ x: a.x + dx, y: a.y + dy, acid: false });
	}
	// (his mark burns on the floor, whether or not you see him)
	for (const a of l.actors) if (a.kind === "overseer" && a.state === "aim" && a.mark && !visible(g, a)) out.push(...signal(l, a.mark).map(q => ({ ...q, acid: false })));
	for (const q of worksNext(l)) if (g.explored[idx(l, q.x, q.y)]) out.push({ ...q, acid: false });
	for (const q of l.live ?? []) if (q.t === 1 && g.explored[idx(l, q.x, q.y)]) for (const c of around(l, q, 1)) if (clear(l, q, c)) out.push({ ...c, acid: false });
	// (what blows up on the next turn)
	for (const c of l.cover) if ((c.over === 1 || c.lit === 1) && BLASTS[c.kind] && c.leak?.length !== 0) for (const q of around(l, c, 2)) if (Math.hypot(q.x - c.x, q.y - c.y) <= 2.3 && clear(l, c, q)) out.push({ ...q, acid: false });
	return out;
}
/** Where the Overseer's signal burns, and where a queen spits: a cell and the four beside it. */
const signal = (l: Level, at: Pos): Pos[] => [[0, 0], [0, -1], [1, 0], [0, 1], [-1, 0]].map(([dx, dy]) => ({ x: at.x + dx, y: at.y + dy })).filter(c => tile(l, c.x, c.y) !== WALL);
export const threats = (g: Game) => g.level.actors.filter(a => a.state !== "off" && !a.ally && !a.still && a.kind !== "cleaner" && (a.kind !== "egg" || a.state === "aim") && visible(g, a));
/** Whether a controller thinks for this one. */
export const leaderOf = (g: Game, a: Actor) => a.ally || (a.kind !== "robot" && a.kind !== "turret") || (a.state === "off" && !a.dormant) ? undefined : g.level.actors.find(o => o.kind === "controller" && o.state !== "off" && !o.stun && steps(o, a) <= LINK);
export const label = (w: Weapon) => WEAPONS[w.id].name + (w.mk > 1 ? " Mk " + "I".repeat(w.mk) : "");
export const weaponDamage = (w: Weapon) => Math.round(WEAPONS[w.id].dmg * (1 + 0.5 * (w.mk - 1)));

// ---------------------------------------------------------------- damage

/** Half of every blocked hit goes into the cover, so its health tells how long it will hold. */
export const coverCost = (dmg: number) => Math.ceil(dmg / 2);
const EDGE = "edge of the pit -50%", CHOIR = 1.2;
/** A loader hits harder with a run-up. */
export const RAM = 1.2;
export interface Hit { dmg: number; cover: Cover | undefined; why: string[]; /** one of them who stands in the way, and gets the other half */ body?: Actor }
/** The whole damage rule for the player. The preview and the real hit both come from here. */
export function hitOnPlayer(g: Game, from: Pos, base: number, melee = false): Hit {
	const cover = melee ? undefined : coverFor(g.level, from, g.p), body = melee ? undefined : bodies(g.level, from, g.p)[0], why: string[] = [];
	// (in the choir all of them hit harder)
	let dmg = g.choir && "kind" in from && (from as Actor).kind in ENEMIES && !(from as Actor).ally ? base * CHOIR : base;
	if (cover) { dmg /= 2; why.push(`${nameOfCover(cover.kind)} -50%`); }
	else if (!melee && overEdge(g.level, from, g.p)) { dmg /= 2; why.push(EDGE); }
	if (body) { dmg /= 2; why.push(`${called(body)} in the way -50%`); }
	if (g.p.moved) { const surge = g.p.on.includes("surge"); dmg *= surge ? 0.5 : 0.75; why.push(surge ? "moving, with Surge -50%" : "moving -25%"); }
	return { dmg: Math.round(dmg), cover, why, ...(body ? { body } : {}) };
}
const an = (name: string) => `${/^[aeiou]/i.test(name) ? "An" : "A"} ${name[0].toLowerCase()}${name.slice(1)}`;
/** What you died of, in plain words. */
export function epitaph(g: Game): string {
	const d = g.last, by = `${d?.who ?? g.killer} killed you on ${g.level.name}.`;
	return d ? `${by} You had ${d.hp} health${d.shield ? ` and ${d.shield} shield` : ""} left${d.shield ? "" : " and no shield"}, and it did ${d.dmg} damage.` : by;
}
function hurtPlayer(g: Game, from: Pos, name: string, base: number, shots = 1, melee = false) {
	// (nobody thinks of it in time: it does so itself)
	if (g.p.wares.includes("aegis") && !g.p.on.includes("aegis") && !g.p.hold && g.p.shield > 0 && g.p.energy >= 4 && threats(g).length) { g.p.on.push("aegis"); g.p.auto = true; float(g, g.p, "AEGIS", "shield"); say(g, "Aegis switches itself on.", "good"); }
	const p = g.p;
	let shield = 0, hp = 0, held = false, last: Hit | undefined; const had = { hp: p.hp, shield: p.shield };
	const why = new Set<string>();
	for (let n = 0; n < shots && g.over === ""; n++) {
		const h = last = hitOnPlayer(g, from, base, melee), delay = n * 110 + (melee ? 0 : 90);
		h.why.forEach(w => why.add(w));
		if (h.cover) { chips(g, h.cover, from, delay); damageCover(g, h.cover, coverCost(base), delay, true); }
		if (h.body) { say(g, `The shot goes through the ${called(h.body)}.`, "good"); hurtActor(g, h.body, coverCost(base), delay); }
		p.calm = 0;
		if (p.shield > 0) {
			const loss = p.on.includes("aegis") ? Math.ceil(h.dmg / 2) : h.dmg, taken = Math.min(p.shield, loss);
			if (p.on.includes("aegis")) why.add("Aegis -50%");
			p.shield -= taken; shield += taken;
			float(g, p, `-${taken}`, "shield", delay);
			if (!p.shield) { held = true; float(g, p, "SHIELD DOWN", "hurt", delay + 120); }
			// (what it cannot hold goes on to you)
			if (loss > taken) { p.hp -= loss - taken; hp += loss - taken; float(g, p, `-${loss - taken}`, "hurt", delay + 240); }
		} else {
			p.hp -= h.dmg; hp += h.dmg;
			float(g, p, `-${h.dmg}`, "hurt", delay);
		}
		if (p.hp <= 0) { p.hp = 0; g.over = "dead"; g.killer = name; }
	}
	if (last?.cover) float(g, last.cover, "COVER -50%", "block", 0);
	{ const t = tally(g); t.lost += hp; t.shield += shield; if (hp + shield) t.by[name] = (t.by[name] ?? 0) + hp + shield; }
	const parts = [shield ? `${shield} shield` : "", hp ? `${hp} health` : ""].filter(Boolean).join(" and ");
	say(g, `${name} inflicted ${parts ? `${parts} loss` : "no loss"}${shots > 1 ? ` in ${shots} shots` : ""}${why.size ? ` (${[...why].join(", ")})` : ""}.${held ? " Your shield is down!" : ""}`, hp ? "bad" : "warn");
	if (p.moved && p.on.includes("surge") && !melee && hp + shield) discover(g, "surge.move");
	if (g.over) { g.last = { who: "kind" in from && (from as Actor).kind in ENEMIES && (from as Actor).kind !== "overseer" && nameOf(from as Actor) === name ? an(name) : /^Exploding /.test(name) ? an(name) : name, ...had, dmg: hp + shield }; say(g, `${name} killed you.`, "bad"); }
	// (shots strike sparks)
	if (!melee) {
		light(g, p, 90);
		// (what goes past you hits the wall behind)
		const tube = pipeAt(g.level, p);
		if (tube) breach(g, tube.pipe, tube.at, false, 90);
		const box = g.over === "" && fuseAt(g.level, { x: p.x, y: p.y - 1 }); if (box) spark(g, box, 90);
	}
}

/** What a hit knocks off a piece of cover: most from the big ones, and from any when it is a shotgun. */
function chips(g: Game, c: Cover, from: Pos, delay: number, shotgun = false) { g.events.push({ type: "dust", at: { x: c.x, y: c.y }, from: { x: from.x, y: from.y }, hard: HARD.has(c.kind), of: c.kind, ...(shotgun || BIG.has(c.kind) ? { heavy: true as const } : {}), delay }); }
function damageCover(g: Game, c: Cover, dmg: number, delay = 0, bullet = false) {
	const l = g.level;
	if (!l.cover.includes(c)) return;
	if (c.kind === "fueltank" && c.leak?.length !== 0) {
		if (!bullet) dmg = c.hp;
		else if (c.leak) { for (const [dx, dy] of DIRS) light(g, { x: c.x + dx, y: c.y + dy }, delay); return; }
		else {
			c.leak = flow(l, c); cue(g, "leak", c); float(g, c, "LEAKS", "info", delay);
			if (visible(g, c)) say(g, "The fuel tank has a hole. Fuel runs out over the floor.", "warn");
			return;
		}
	}
	if (c.fixed) return;
	c.hp -= dmg;
	if (c.hp > 0) return;
	l.cover.splice(l.cover.indexOf(c), 1);
	spill(g, c);
	const blast = c.leak?.length === 0 ? undefined : BLASTS[c.kind];
	if (c.kind === "rack") { mark(l, c, "crater", 1.2, c.kind); discharge(g, c, delay); }
	else if (c.kind === "transformer") { mark(l, c, "crater", 2.2, c.kind); overload(g, c, delay); }
	else if (blast) {
		explode(g, c, delay, nameOfCover(c.kind), c.kind === "barrels" ? 3.3 : 2.3, blast.foes, blast.you, blast.fire, c.kind === "generator" ? 3 : undefined);
		mark(l, c, "crater", 1, c.kind);
	}
	else if (c.kind === "tank") {
		mark(l, c, "chips", 1.2, "tank");
		// (where they stand in rows, a few of them at a time and not half the room)
		if (hatch(g, c, Math.min(HATCH, 3 / (1 + l.cover.filter(o => o.kind === "tank" && l.roomAt[idx(l, o.x, o.y)] === l.roomAt[idx(l, c.x, c.y)]).length)))) return;
		// what was in it is acid enough
		l.pools = [...(l.pools ?? []), { x: c.x, y: c.y, t: 6 }];
		say(g, "The tank bursts. What was in it eats into the floor.", "warn"); g.events.push({ type: "boom", at: { x: c.x, y: c.y }, r: 0, delay });
	} else { mark(l, c, "chips", BIG.has(c.kind) ? 1.45 : 1.15, c.kind); say(g, `The ${nameOfCover(c.kind)} falls apart.`, "warn"); g.events.push({ type: "boom", at: { x: c.x, y: c.y }, r: 0, delay }); }
}
/** What a specimen tank may hold, by deck. It is not always dead when the glass breaks: once in two times if you break it, and once in twenty when you come past, each time anew (but not in quarantine, and with a pause after each). */
const KEPT: ActorKind[][] = [["crawler"], ["crawler", "skitter"], ["crawler", "skitter", "spitter"], ["skitter", "spitter", "stalker"]], HATCH = 0.5, STIRS = 0.05, STIRS_REST = 25;
function hatch(g: Game, c: Cover, odds: number): boolean {
	const l = g.level; if (withRng(g, r => r.next()) >= odds || !vacant(g, c.x, c.y)) return false;
	add(g, withRng(g, r => r.pick(KEPT[Math.min(g.deck, KEPT.length - 1)])), { x: c.x, y: c.y }, { x: g.p.x, y: g.p.y });
	(l.remains ??= []).push({ x: c.x, y: c.y, kind: "glass", dir: withRng(g, r => r.int(8)) as Dir });
	g.events.push({ type: "boom", at: { x: c.x, y: c.y }, r: 0, delay: 0 }); cue(g, "shatter", c); noise(g, c, 6);
	if (visible(g, c)) say(g, "The tank bursts. What was in it is not dead!", "bad");
	return true;
}
function stir(g: Game) {
	const l = g.level, p = g.p; let came = false; const all: Cover[] = [];
	for (const c of l.cover) if (c.kind === "tank") { const far = steps(p, c); if (far > 3) delete c.near; else if (far <= 2 && !c.near && sees(l, p, c)) { c.near = true; came = true; all.push(c); } }
	if (!came || !g.deck || g.turn - (l.stirred ?? -STIRS_REST) < STIRS_REST) return;
	// (one throw for all that you came up to with this step: a row of them is not a sure thing)
	if (withRng(g, r => r.next()) >= STIRS) return;
	const c = withRng(g, r => r.pick(all)); l.cover.splice(l.cover.indexOf(c), 1); hatch(g, c, 1); l.stirred = g.turn;
}
/** What was in it lies on the floor now. */
function spill(g: Game, c: Cover) {
	const { loot } = c, l = g.level;
	if (!loot) return;
	delete c.loot; delete c.stash; discover(g, "furniture.search");
	const to = roundabout(l, c, q => !same(q, g.p) && !same(q, l.terminal) && !l.items.some(i => same(i, q)) && tile(l, q.x, q.y) === FLOOR, loot.length);
	loot.forEach((f, i) => { const q = to[i % Math.max(1, to.length)] ?? g.p; l.items.push({ ...f, x: q.x, y: q.y }); });
	if (visible(g, c)) say(g, loot.length > 3 ? `The ${nameOfCover(c.kind)} is full to the top. Somebody has kept all this for you.` : `Something falls out of the ${nameOfCover(c.kind)}.`, "good");
	cue(g, "pickup", c);
}
function explode(g: Game, at: Pos, delay: number, what: string, r: number, toFoes: number, toYou: number, fire = false, strength?: number) {
	const l = g.level, near = (o: Pos, r: number) => Math.hypot(o.x - at.x, o.y - at.y) <= r && clear(l, at, o);
	g.events.push({ type: "boom", at: { x: at.x, y: at.y }, r: r > 2 ? 2 : 1, delay, ...(strength === undefined ? {} : { strength }) });
	say(g, `The ${what} blows up.`, "warn"); mark(l, at, "crater", r > 2.5 ? 2.6 : what === nameOfCover("generator") || what === nameOfCover("fueltank") ? 2.3 : 1.7);
	noise(g, at, 12);
	// (four tanks that go up together are one great blast to you, not four)
	if (what === nameOfCover("fueltank")) { if (l.blown === g.turn) toYou = 6; l.blown = g.turn; }
	// (what was in it burns on for a while)
	if (fire) l.pools = [...(l.pools ?? []), ...[[0, 0], ...DIRS].map(([dx, dy]) => ({ x: at.x + dx, y: at.y + dy, t: 3 + withRng(g, r => r.int(4)), fire: true as const })).filter((q, i) => tile(l, q.x, q.y) === FLOOR && !coverAt(l, q.x, q.y) && (!i || withRng(g, r => r.next()) < 0.5) && !l.pools?.some(o => same(o, q)))];
	for (const q of (l.spills ?? []).filter(q => near(q, r))) light(g, q, delay + 60);
	for (const c of l.cover.filter(c => near(c, 1.5))) { damageCover(g, c, 40, delay + 120); if (fire && l.cover.includes(c) && withRng(g, r => r.next()) < 0.5) kindle(g, c); }
	burstPipes(g, q => near(q, r), delay + 80); blastDoors(g, at, q => near(q, r), 25, delay + 80);
	for (const a of l.actors.filter(a => near(a, r))) if (l.actors.includes(a)) hurtActor(g, a, toFoes, delay + 60);
	if (near(g.p, r) && g.over === "") hurtPlayer(g, at, `Exploding ${what}`, toYou, 1, true);
	chain(g, at, r, delay + 120);
}
/** A server rack lets off its charge: a small EMP. */
function discharge(g: Game, at: Pos, delay: number) {
	const l = g.level, { you } = BLASTS.rack!, near = (o: Pos) => steps(o, at) <= 1 && clear(l, at, o);
	g.events.push({ type: "boom", at: { x: at.x, y: at.y }, r: 1, delay, hue: "emp" }); noise(g, at, 8);
	say(g, "The server rack lets off its charge.", "warn");
	for (const a of l.actors) if (near(a) && stunOf(a) === STUN) stop(g, a, 3, delay + 60);
	if (near(g.p) && g.over === "") hurtPlayer(g, at, "The charge", you, 1, true);
}

/** A transformer bursts: what is near is hurt, and what runs on current stops. */
function overload(g: Game, at: Pos, delay: number) {
	const l = g.level, { foes, you } = BLASTS.transformer!, near = (o: Pos) => steps(o, at) <= 3 && clear(l, at, o);
	g.events.push({ type: "boom", at: { x: at.x, y: at.y }, r: 3, delay, hue: "emp", strength: 2 }); noise(g, at, 12); say(g, "The transformer bursts.", "warn");
	for (const a of l.actors.filter(near)) if (l.actors.includes(a)) hurtActor(g, a, foes, delay + 60);
	if (near(g.p) && g.over === "") hurtPlayer(g, at, "The transformer", you, 1, true);
	shortOut(g, at, delay + 60, "charge");
	for (const q of (l.spills ?? []).filter(near)) light(g, q, delay + 80);
	for (const c of l.cover.filter(c => steps(c, at) <= 1)) damageCover(g, c, 40, delay + 160);
	burstPipes(g, q => steps(q, at) <= 1 && clear(l, at, q), delay + 120); chain(g, at, 1.5, delay + 160);
}
/** A fuse box on a wall, if it still has its charge. */
export const fuseAt = (l: Level, at: Pos) => l.fuses?.find(q => !q.out && same(q, at));
const ZAP = { foes: 14, you: 10 };
/** What its sparks reach: three by three before it. */
export const zapped = (l: Level, f: Pos): Pos[] => around(l, { x: f.x, y: f.y + 2 }, 1).filter(c => clear(l, { x: f.x, y: f.y + 1 }, c));
function spark(g: Game, f: Pos & { out?: true }, delay: number) {
	const l = g.level, cells = zapped(l, f), near = (o: Pos) => cells.some(c => same(c, o)), p = g.p;
	if (f.out) return;
	f.out = true;
	g.events.push({ type: "boom", at: { x: f.x, y: f.y + 1 }, r: 1, delay, hue: "emp" }); noise(g, f, 8); say(g, "The fuse box spits its charge into the room.", "warn");
	for (const a of l.actors.filter(near)) if (l.actors.includes(a)) { const turns = Math.min(3, stunOf(a)); hurtActor(g, a, ZAP.foes, delay + 60); if (turns && l.actors.includes(a) && !a.down) stop(g, a, turns, delay + 120); }
	if (near(p) && g.over === "") { hurtPlayer(g, f, "The fuse box", ZAP.you, 1, true); dead(p); g.half = false; float(g, p, "SHIELD DOWN", "hurt", delay + 120); }
	for (const q of (l.spills ?? []).filter(near)) light(g, q, delay + 80);
	for (const c of l.cover.filter(c => near(c) && BLASTS[c.kind])) damageCover(g, c, 40, delay + 160);
}
/** Blasts set them off as well. */
const sparks = (g: Game, near: (q: Pos) => boolean, delay: number) => { for (const f of g.level.fuses ?? []) if (!f.out && near({ x: f.x, y: f.y + 1 })) spark(g, f, delay); };

// ---------------------------------------------------------------- fire

/** All the fuel that hangs together with a place, as far as the flames get in one turn. */
export function fuelAt(l: Level, at: Pos, far = 3): Pos[] {
	const all = new Set((l.spills ?? []).map(q => idx(l, q.x, q.y)));
	if (!all.has(idx(l, at.x, at.y))) return [];
	const d = flood(l, at, (x, y) => all.has(idx(l, x, y)));
	return l.spills!.filter(q => { const n = d[idx(l, q.x, q.y)]; return n >= 0 && n <= far; });
}
function setFire(l: Level, q: Pos, t: number) {
	const was = l.pools?.find(o => o.fire && same(o, q));
	if (was) was.t = Math.max(was.t, t); else l.pools = [...(l.pools ?? []).filter(o => !same(o, q)), { x: q.x, y: q.y, t, fire: true }];
}
/** A spark falls on a place: if there is fuel, it burns. */
function light(g: Game, at: Pos, delay = 0): boolean {
	const l = g.level, wet = fuelAt(l, at);
	if (!wet.length) return false;
	l.spills = l.spills!.filter(q => !wet.includes(q));
	for (const q of wet) setFire(l, q, SPILL_BURNS);
	g.events.push({ type: "boom", at: { x: at.x, y: at.y }, r: 0, delay }); cue(g, "burn", at);
	if (wet.some(q => visible(g, q))) say(g, "The fuel on the floor catches fire!", "warn");
	return true;
}
const TANK_CELLS = 8, TANK_RUNS = 2, PIPE_TURNS = 6;
/** Where a tank will run out: round it, a little more to the front. Always the same, so that you can be shown it before. */
/** Out of the pit nothing runs: it only falls in. */
const uphill = (l: Level, from: Pos, to: Pos) => low(l, from.x, from.y) && !low(l, to.x, to.y);
export function flow(l: Level, c: Pos): Pos[] {
	const out: Pos[] = [], dry = (q: Pos) => tile(l, q.x, q.y) === FLOOR && !coverAt(l, q.x, q.y) && !spilled(l, q) && !out.some(o => same(o, q)), far = (q: Pos) => Math.hypot(q.x - c.x, q.y - c.y - 0.8);
	while (out.length < TANK_CELLS) {
		const next = [c, ...out, ...(l.spills ?? []).filter(q => steps(q, c) < 4 && clear(l, c, q))].flatMap(q => SIDES.map(([dx, dy]) => ({ x: q.x + dx, y: q.y + dy })).filter(o => !uphill(l, q, o))).filter(dry).sort((a, b) => far(a) - far(b) || a.x - b.x)[0];
		if (!next) break;
		out.push(next);
	}
	return out;
}
/** A loader runs on what it carries. It is all pipes and pistons and gives no spark of its own, so the fuel lies there until something else lights it. */
const LOADER_CELLS = 5;
/** What a spitter had in it. */
function leakAcid(g: Game, a: Actor) {
	const l = g.level, wet = [{ x: a.x, y: a.y }, ...withRng(g, r => r.shuffle(DIRS.map(([dx, dy]) => ({ x: a.x + dx, y: a.y + dy })))).slice(0, a.elite ? 5 : 3)].filter(q => tile(l, q.x, q.y) === FLOOR && !uphill(l, a, q) && !coverAt(l, q.x, q.y) && !l.pools?.some(o => same(o, q)));
	l.pools = [...(l.pools ?? []), ...wet.map((q, i) => ({ ...q, t: i ? 4 : 6 }))]; if (wet.length && visible(g, a)) say(g, "Acid runs out of the dead spitter.", "warn");
}
function drain(g: Game, a: Pos) {
	const l = g.level, floor = (q: Pos) => tile(l, q.x, q.y) === FLOOR && !coverAt(l, q.x, q.y), wet = [{ x: a.x, y: a.y }, ...flow(l, a)].filter((q, i, all) => floor(q) && !spilled(l, q) && all.findIndex(o => same(o, q)) === i).slice(0, LOADER_CELLS);
	// (where it burns already, that burns as well)
	const hot = [a, ...wet].some(q => burns(l, q.x, q.y) || SIDES.some(([dx, dy]) => burns(l, q.x + dx, q.y + dy)));
	for (const q of wet) if (!burns(l, q.x, q.y)) (l.spills ??= []).push({ x: q.x, y: q.y });
	if (wet.length && visible(g, a)) say(g, "Fuel runs out of the broken loader.", "warn");
	if (hot) for (const q of wet) light(g, q, 80);
}
/** The pipe on the wall beside a cell; the piece of wall itself will do as well. */
export function pipeAt(l: Level, q: Pos): { pipe: Pipe; at: Pos } | undefined {
	for (const pipe of l.pipes ?? []) { const [dx, dy] = DIRS[pipe.side], at = pipe.cells.find(c => same(c, q) || (c.x + dx === q.x && c.y + dy === q.y)); if (at) return { pipe, at }; }
	return undefined;
}
/** A loose grating that is still shut, by the cell before it or the wall it is in. */
export function grateAt(l: Level, q: Pos): { trap: Trap; at: Pos } | undefined {
	for (const trap of l.traps ?? []) { const at = trap.vents.find(v => (same(v, q) || (v.x === q.x && v.y - 1 === q.y && tile(l, q.x, q.y) === WALL)) && l.remains?.some(r => r.kind === "vent" && same(r, v))); if (at) return { trap, at }; }
	return undefined;
}
/** How far it sprays: straight away from the wall. */
export function spray(l: Level, pipe: Pipe, at: Pos): Pos[] {
	const [dx, dy] = DIRS[pipe.side], out: Pos[] = [];
	for (let k = 0; k < 4; k++) { const q = { x: at.x - dx * k, y: at.y - dy * k }; if (tile(l, q.x, q.y) !== FLOOR || coverAt(l, q.x, q.y)) break; out.push(q); }
	return out;
}
function breach(g: Game, pipe: Pipe, at: Pos, hot: boolean, delay = 0) {
	if (pipe.hole) return;
	pipe.hole = { x: at.x, y: at.y }; pipe.t = PIPE_TURNS; if (hot) pipe.lit = true;
	cue(g, hot ? "burn" : "leak", at); float(g, at, hot ? "BURNS" : "LEAKS", "info", delay);
	if (visible(g, at)) say(g, hot ? "The fuel pipe bursts, and what comes out of it burns." : "The fuel pipe has a hole. It sprays right across the floor.", "warn");
}
function burstPipes(g: Game, near: (q: Pos) => boolean, delay: number) { sparks(g, near, delay + 60); for (const pipe of g.level.pipes ?? []) { const at = pipe.cells.find(near); if (at) breach(g, pipe, at, true, delay); } }
/** What has a hole runs on. */
function runOut(g: Game) {
	const l = g.level, p = g.p, was = spilled(l, p), wet = (q: Pos) => { if (tile(l, q.x, q.y) === FLOOR && !coverAt(l, q.x, q.y) && !spilled(l, q) && !burns(l, q.x, q.y)) (l.spills ??= []).push({ x: q.x, y: q.y }); };
	for (const c of l.cover) if (c.leak?.length) { c.leak.splice(0, TANK_RUNS).forEach(wet); if (!c.leak.length && visible(g, c)) say(g, "The fuel tank is empty."); }
	for (const pipe of l.pipes ?? []) if (pipe.hole && pipe.t) {
		const cells = spray(l, pipe, pipe.hole).slice(0, (PIPE_TURNS + 1 - pipe.t) * 2);
		if (!pipe.lit && cells.some(q => burns(l, q.x, q.y))) { pipe.lit = true; if (visible(g, pipe.hole)) say(g, "The jet from the pipe catches fire!", "warn"); cue(g, "burn", pipe.hole); }
		if (pipe.lit) { l.spills = l.spills?.filter(q => !cells.some(c => same(c, q))); for (const q of cells) setFire(l, q, 2); } else cells.forEach(wet);
		if (!--pipe.t && visible(g, pipe.hole)) say(g, "The fuel pipe runs dry.");
	}
	if (!was && spilled(l, p)) say(g, "Fuel runs round your feet. One shot at you, and it burns.", "warn");
}
/** A piece of furniture catches fire, if it can. */
function kindle(g: Game, c: Cover) {
	if (c.lit || c.burnt || c.leak?.length === 0) return;
	delete c.over;
	if (BLASTS[c.kind]?.fire) {
		// (a turn's warning)
		c.lit = 2; float(g, c, "ABOUT TO BLOW", "info");
		if (visible(g, c)) say(g, `The ${nameOfCover(c.kind)} is on fire. It is going to blow up!`, "bad");
	} else if (BURNS.has(c.kind)) c.lit = COVER_BURNS;
	else return;
	cue(g, "burn", c);
}
/** Beside something that burns itself out. (The fires that were there before you keep to their place.) */
const warm = (l: Level, q: Pos) => SIDES.some(([dx, dy]) => { const c = { x: q.x + dx, y: q.y + dy }; return !!l.pools?.some(o => o.fire && same(o, c)) || !!coverAt(l, c.x, c.y)?.lit; });
/** (The Overseer's implant has been burning him for months. He hardly notices.) */
const tough = (a: Actor) => !!ENEMIES[a.kind].machine || a.kind === "mender" || a.kind === "overseer";
/** What a turn in a place costs him. */
const heatOn = (l: Level, a: Actor, q: Pos) => a.state === "off" && !a.down || a.dormant || a.kind === "turret" || a.kind === "camera" ? 0 : burns(l, q.x, q.y) ? a.kind === "bomb" ? a.hp : tough(a) ? HEAT.machine : HEAT.live : a.down || !warm(l, q) ? 0 : tough(a) ? HEAT.besideMachine : HEAT.besideLive;
function scorch(g: Game, a: Actor) { const dmg = heatOn(g.level, a, a); if (dmg) hurtActor(g, a, dmg, 0); }
/** Steam: nobody sees through it, like smoke. */
function steam(g: Game, at: Pos, r: number) {
	const l = g.level, cells = around(l, at, r).filter(c => clear(l, at, c));
	l.clouds = [...(l.clouds ?? []).filter(o => o.t > 6 || !cells.some(c => same(c, o))), ...cells.filter(c => !l.clouds?.some(o => o.t > 6 && same(o, c))).map(c => ({ ...c, t: 6 }))]; cue(g, "gas", at);
}
/** A puddle beside a fire is gone at once. */
function boil(g: Game) {
	const l = g.level, gone = (l.wet ?? []).filter(q => boils(l, q)); if (!gone.length) return;
	l.wet = l.wet!.filter(q => !gone.includes(q));
	for (const q of gone) { steam(g, q, q.size > 1.7 ? 2 : 1); if (visible(g, q)) say(g, "The puddle boils away. Nobody sees through the steam.", "warn"); }
}
/** What burns hurts, spreads and burns down. */
function blaze(g: Game) {
	const l = g.level, p = g.p;
	if (!l.fires && !l.pools?.some(q => q.fire) && !l.cover.some(c => c.lit)) return;
	if (burns(l, p.x, p.y)) hurtPlayer(g, p, "Fire", HEAT.live, 1, true); else if (warm(l, p)) hurtPlayer(g, p, "The heat of the fire", HEAT.besideLive, 1, true);
	for (const a of [...l.actors]) if (l.actors.includes(a) && g.over === "") scorch(g, a);
	for (const m of [...l.mines ?? []]) if (burns(l, m.x, m.y)) blow(g, m);
	const hot = [...(l.pools ?? []).filter(q => q.fire), ...l.cover.filter(c => c.lit)];
	for (const q of hot) {
		const lit = (q as Cover).lit;
		if (lit && SMOKY.has((q as Cover).kind)) { const cells = around(l, q, 1).filter(c => clear(l, q, c)); l.clouds = [...(l.clouds ?? []).filter(o => o.t > 3 || !cells.some(c => same(c, o))), ...cells.filter(c => !l.clouds?.some(o => o.t > 3 && same(o, c))).map(c => ({ ...c, t: 3 }))]; }
		for (const [dx, dy] of SIDES) {
			const at = { x: q.x + dx, y: q.y + dy }, c = coverAt(l, at.x, at.y);
			light(g, at);
			// (up the leak and into the tank)
			if (c && !c.lit && (c.leak?.length || withRng(g, r => r.next()) < SPREAD)) kindle(g, c);
		}
	}
	for (const c of [...l.cover]) if (c.lit && l.cover.includes(c) && hot.includes(c) && !--c.lit) {
		delete c.lit;
		if (BLASTS[c.kind]) { damageCover(g, c, 999); continue; }
		if (c.fixed) { c.burnt = true; continue; }
		l.cover.splice(l.cover.indexOf(c), 1); mark(l, c, "burn", BIG.has(c.kind) ? 2.1 : 1.7, c.kind);
		if (!l.remains?.some(q => same(q, c))) (l.remains ??= []).push({ x: c.x, y: c.y, kind: "scorch", dir: 4 });
		if (visible(g, c)) say(g, `The ${nameOfCover(c.kind)} has burnt down.`);
	}
}

// ---------------------------------------------------------------- grenades

/** How long what burnt out goes on smoking. */
const SMOULDERS = 10;
export const THROW = 7;
const STING = 2, FRAG = [75, 55, 35], STUN = 6, STAGGER = 2, SMOKES = 8, HUSKS: ReadonlySet<ActorKind> = new Set(["trooper", "rewired", "diver", "overseer"]);
const around = (l: Level, at: Pos, r: number): Pos[] => { const out: Pos[] = []; for (let y = at.y - r; y <= at.y + r; y++) for (let x = at.x - r; x <= at.x + r; x++) if (tile(l, x, y) !== WALL) out.push({ x, y }); return out; };
/** The cells a grenade reaches. */
const reach = (l: Level, id: GrenadeId, at: Pos) => id === "emp" ? around(l, at, 3) : around(l, at, id === "frag" ? 2 : 1).filter(c => Math.hypot(c.x - at.x, c.y - at.y) <= 2.3 && clear(l, at, c));
/** What `n` frags in one cell do to somebody. */
function fragHit(l: Level, at: Pos, to: Pos | Actor, n: number): { dmg: number; cover: Cover | undefined } {
	const base = (FRAG[Math.round(Math.hypot(to.x - at.x, to.y - at.y))] ?? 0) * n * ("kind" in to && to.kind === "overseer" ? 0.5 : 1), cover = coverFor(l, at, to); // (his signal takes half of a blast)
	return { dmg: Math.round(cover ? base / 2 : base), cover };
}
const stunOf = (a: Actor) => a.dormant || a.kind === "egg" || a.state === "off" ? 0 : ENEMIES[a.kind].machine || a.kind === "mender" || a.kind === "turret" || a.kind === "camera" ? STUN : HUSKS.has(a.kind) ? STAGGER : 0;
function stop(g: Game, a: Actor, turns: number, delay: number) {
	a.stun = Math.max(a.stun ?? 0, turns + 1); delete a.mark;
	if (a.guard) { a.guard.n = 0; a.guard.hit = g.turn; }
	if (a.state === "aim") { a.state = a.kind === "turret" ? "idle" : "hunt"; a.t = 0; }
	float(g, a, "STOPPED", "info", delay);
}
/** Where burning fuel lands: on floor, and on what stands there. */
const splash = (l: Level, at: Pos) => reach(l, "napalm", at).filter(q => tile(l, q.x, q.y) === FLOOR);
/** The doors an EMP opens for good: those the deck has sealed, and vaults. The locks of the coloured cards have wires of their own. */
const shorts = (l: Level, at: Pos) => l.doors.filter(d => steps(d, at) <= 3 && (d.sealed || d.lock === "orange"));
/** What throwing it there would do; at your own feet, what the trap there will do to whoever steps beside it. */
export function toss(g: Game, id: GrenadeId, at: Pos): Shot {
	const l = g.level, out: Shot = { ok: false, why: "", cells: [], hits: [], covers: [] }, set = same(at, g.p);
	if (!g.p.grenades?.[id]) return { ...out, why: "None left" };
	if (!visible(g, at)) return { ...out, why: "Out of sight" };
	if (paned(l, g.p, at)) return { ...out, why: "Behind the glass" };
	if (steps(g.p, at) > THROW) return { ...out, why: "Too far" };
	if (opaque(l, at.x, at.y)) return { ...out, why: "Not there" };
	out.ok = true; out.cells = set ? around(l, at, 1) : reach(l, id, at).filter(c => visible(g, c));
	if (set) return out;
	const inIt = (o: Pos) => reach(l, id, at).some(c => same(c, o)) || (id === "emp" && steps(o, at) <= 3);
	if (id === "emp") out.opens = shorts(l, at).filter(d => g.explored[idx(l, d.x, d.y)]).length;
	for (const a of l.actors) if (visible(g, a) && inIt(a) && !a.down) {
		if (id === "frag") { const h = fragHit(l, at, a, 1); if (h.dmg) out.hits.push({ a, ...h, why: [] }); }
		else if (id === "emp" && stunOf(a) && (!HUSKS.has(a.kind) || knows(g, "emp.husks"))) out.hits.push({ a, dmg: 0, why: [], cover: undefined, note: `stops ${stunOf(a)}` });
	}
	if (id === "napalm") {
		for (const a of l.actors) if (visible(g, a) && inIt(a)) { const dmg = heatOn({ ...l, fires: [a] }, a, a); if (dmg) out.hits.push({ a, dmg, why: [], cover: undefined }); }
		out.cells.push(...splash(l, at).flatMap(q => fuelAt(l, q)).filter((q, i, all) => visible(g, q) && all.findIndex(o => same(o, q)) === i && !out.cells.some(o => same(o, q))));
		if (out.cells.some(c => same(c, g.p))) out.self = `-${HEAT.live} you, each turn`;
	}
	else if (inIt(g.p) && id !== "smoke") out.self = id === "emp" ? "no shield, no energy" : `-${hitOnPlayer(g, at, FRAG[Math.round(Math.hypot(g.p.x - at.x, g.p.y - at.y))] ?? 0).dmg} you`;
	return out;
}
/** What an EMP does to all within three cells, through walls: an EMP grenade, or a transformer that bursts. (The charge of a jammer reaches one cell.) */
function shortOut(g: Game, at: Pos, delay: number, what: string, r = 3) {
	const l = g.level, p = g.p;
	let n = 0;
	for (const a of [...l.actors]) if (steps(a, at) <= r) {
		if (a.down) { if (visible(g, a)) discover(g, "emp.down"); hurtActor(g, a, 1, delay + 60); continue; }
		const turns = stunOf(a);
		if (!turns) continue;
		if (HUSKS.has(a.kind) && visible(g, a)) discover(g, "emp.husks");
		n++; stop(g, a, turns, delay + 60);
	}
	const doors = shorts(l, at).filter(d => steps(d, at) <= r);
	for (const w of l.works ?? []) if (w.gate && steps(w.gate, at) <= r) { if (!w.done && visible(g, w.gate)) discover(g, "emp.gate"); w.done = true; }
	for (const d of doors) {
		if (d.lock) { const f = g.facts.find(f => f.color === d.lock)!; f.doors = f.doors.filter(q => q.deck !== g.deck); }
		delete d.sealed; delete d.works; d.lock = null; d.dead = true; d.open = 3; cue(g, "unlock", d); g.events.push({ type: "float", at: { x: d.x, y: d.y }, text: "OPEN", tone: "info", delay: delay + 60, hold: 1600 });
	}
	if (doors.some(d => g.explored[idx(l, d.x, d.y)])) discover(g, "emp.locks");
	if (doors.length) say(g, `The ${what} burns out ${doors.length > 1 ? `${doors.length} locks. The doors slide` : "a lock. The door slides"} open.`, "good");
	if (n || !doors.length && r > 1) say(g, n ? `The ${what} stops ${n === 1 ? "one of them" : `${n} of them`}.` : `The ${what} goes off. Nothing here cares.`, n ? "good" : "info");
	if (steps(p, at) <= r) { dead(p); g.half = false; float(g, p, "SHIELD DOWN", "hurt", delay + 120); say(g, "It goes through your flight implant too: no shield, no energy.", "bad"); }
}
/** All that lies in one place goes off at once; what it sets off nearby follows. */
function burst(g: Game, at: Pos, ids: GrenadeId[], delay: number) {
	const l = g.level, p = g.p, count = (id: GrenadeId) => ids.filter(q => q === id).length, frags = count("frag");
	at = { x: at.x, y: at.y };
	if (frags) {
		g.events.push({ type: "boom", at, r: 2, delay }); mark(l, at, "crater", 1.2 + 0.15 * Math.min(4, frags));
		if (!visible(g, at)) say(g, "Somewhere a grenade goes off.");
		else say(g, frags > 1 ? `${frags} frags go off at once: ${FRAG[0] * frags} in the middle.` : "The frag goes off.", "warn");
		noise(g, at, GRENADES.frag.noise);
		const near = (o: Pos) => Math.hypot(o.x - at.x, o.y - at.y) <= 2.3 && clear(l, at, o);
		// (who is hit how hard is settled before any cover falls)
		const hits = l.actors.filter(near).map(a => ({ a, dmg: fragHit(l, at, a, frags).dmg }));
		if (near(p) && g.over === "") hurtPlayer(g, at, "Your grenade", (FRAG[Math.round(Math.hypot(p.x - at.x, p.y - at.y))] ?? 0) * frags);
		for (const h of hits) if (h.dmg && l.actors.includes(h.a)) hurtActor(g, h.a, h.dmg, delay + 60);
		for (const c of l.cover.filter(near)) damageCover(g, c, 40 * frags, delay + 120);
		if (frags > 1) discover(g, "frag.adds");
		if (l.pipes?.some(q => !q.hole && q.cells.some(near))) discover(g, "frag.pipe"); if (l.doors.some(d => d.weld && near(d))) discover(g, "frag.door");
		burstPipes(g, near, delay + 100); blastDoors(g, at, near, 30 * frags, delay + 100);
		for (const t of l.traps ?? []) { const v = t.vents.find(v => near(v) && grateAt(l, v)); if (v) knock(g, t, v); }
	}
	if (count("emp")) {
		g.events.push({ type: "boom", at, r: 3, delay, hue: "emp" }); noise(g, at, GRENADES.emp.noise);
		shortOut(g, at, delay, "EMP");
	}
	if (count("smoke")) {
		const cells = reach(l, "smoke", at);
		g.events.push({ type: "boom", at, r: 1, delay, hue: "smoke" }); noise(g, at, GRENADES.smoke.noise);
		l.clouds = [...(l.clouds ?? []).filter(q => !cells.some(c => same(c, q))), ...cells.map(c => ({ ...c, t: SMOKES + 4 * (count("smoke") - 1) }))];
		say(g, "Smoke. Nobody sees through it.");
	}
	if (count("napalm")) {
		const cells = splash(l, at), t = Math.min(FIRE_LONGEST, SPILL_BURNS + 2 * (count("napalm") - 1));
		g.events.push({ type: "boom", at, r: 1, delay }); noise(g, at, GRENADES.napalm.noise); cue(g, "burn", at);
		if (visible(g, at) && cells.some(q => spilled(l, q) || BURNS.has(coverAt(l, q.x, q.y)?.kind ?? "pillar"))) discover(g, "napalm.fuel");
		for (const q of cells) { light(g, q, delay); const c = coverAt(l, q.x, q.y); if (c) kindle(g, c); else setFire(l, q, t); }
		say(g, visible(g, at) ? "Burning fuel splashes over the floor." : "Somewhere something begins to burn.", "warn");
	}
	if (frags) { for (const q of (l.spills ?? []).filter(q => Math.hypot(q.x - at.x, q.y - at.y) <= 2.3 && clear(l, at, q))) light(g, q, delay + 60); chain(g, at, 2.3, delay + 140); }
}
/** What was set within reach of a blast goes off with it. */
function chain(g: Game, at: Pos, r: number, delay: number) {
	const l = g.level;
	for (const m of (l.mines ?? []).filter(m => Math.hypot(m.x - at.x, m.y - at.y) <= r && clear(l, at, m))) { discover(g, "trap.chain"); blow(g, m, delay); }
}
function blow(g: Game, m: Mine, delay = 0) {
	const l = g.level;
	if (!l.mines?.includes(m)) return;
	l.mines.splice(l.mines.indexOf(m), 1);
	if (m.ids.filter(q => q === "frag").length > 1) discover(g, "trap.adds");
	burst(g, m, m.ids, delay);
}
function throwIt(g: Game, id: GrenadeId, at: Pos): boolean {
	const l = g.level, p = g.p, s = toss(g, id, at);
	if (!s.ok) { if (s.why) say(g, s.why + ".", "warn"); return false; }
	p.grenades![id]!--; tally(g).thrown++;
	if (same(at, p)) {
		const here = l.mines?.find(m => same(m, p));
		if (here) here.ids.push(id); else (l.mines ??= []).push({ x: p.x, y: p.y, ids: [id] });
		const frags = (here?.ids ?? [id]).filter(q => q === "frag").length;
		say(g, `${GRENADES[id].name} set at your feet.${frags > 1 ? ` ${frags} frags here: ${FRAG[0] * frags} in the middle.` : ""} It sleeps while you are beside it.`, "good"); cue(g, "set", p);
		return true;
	}
	p.dir = dirTo(p, at) as Dir;
	g.events.push({ type: "toss", id, from: { x: p.x, y: p.y }, to: { x: at.x, y: at.y }, delay: 0 });
	burst(g, at, [id], 260);
	return true;
}
/** A trap sleeps while you stand beside it: that is how you can set several, and get away. */
export const armed = (g: Game, m: Mine) => steps(g.p, m) > 1;
/** A security gate screams at everybody who comes through with something to shoot, and at machines. Not at beasts, and not at those who have only their hands. */
const UNARMED: ReadonlySet<ActorKind> = new Set([...WILD, "egg", "rewired", "diver", "cleaner"]);
function metal(g: Game, a: Actor) {
	const l = g.level, w = l.works?.find(w => w.gate && same(w.gate, a));
	if (!w || w.through === a.id) return;
	w.through = a.id;
	// (once it screams it does not begin anew with everyone who comes running)
	if (w.done || l.terminal.used || g.alarm || a.down || UNARMED.has(a.kind)) return;
	say(g, visible(g, a) ? `The gate finds metal on the ${called(a)}, and screams.` : "Somewhere a security gate screams.", "bad"); alarm(g, w.gate);
}
/** Somebody is there: is there a trap beside him? */
function tread(g: Game, a: Actor) {
	const l = g.level;
	metal(g, a);
	if (STILL.has(a.kind) && a.kind !== "overseer" || a.state === "off" || a.dormant) return;
	for (const m of [...l.mines ?? []]) if (armed(g, m) && l.actors.includes(a) && steps(a, m) <= 1 && clear(l, m, a)) { if (visible(g, m)) say(g, `The ${called(a)} walks into your trap.`, "good"); blow(g, m); }
}

/** Damage the player's shot does to an enemy, with the reasons. */
export function hitOnActor(g: Game, a: Actor, base: number, pierce = false): { dmg: number; why: string[]; cover: Cover | undefined } {
	if (a.kind === "revenant") return { dmg: 0, why: ["he does not feel it"], cover: undefined };
	const why: string[] = [], cover = pierce ? undefined : coverFor(g.level, g.p, a);
	let dmg = base;
	if (cover) { dmg /= 2; why.push(`${nameOfCover(cover.kind)} -50%`); }
	else if (!pierce && overEdge(g.level, g.p, a)) { dmg /= 2; why.push(EDGE); }
	if (a.kind === "turret" && a.state !== "off" && !a.ally) {
		if (inCone(a, a.dir, g.p, Math.PI / 4)) { dmg /= 2; why.push("front armour -50%"); }
		else if (behind(a, g.p)) { dmg *= 2; why.push("open back x2"); }
	}
	if (a.frozen) { dmg *= 1.5; why.push("frozen +50%"); }
	return { dmg: Math.round(dmg), why, cover };
}
/** Behind a turret: in the quarter around its open back. */
export const behind = (a: Actor, at: Pos) => inCone(a, (a.dir + 4) % 8, at, Math.PI * 0.38);
/** The counts for the end; an old game begins to count when it is loaded. */
export const tally = (g: Game): Tally => g.tally ??= { steps: 0, shots: {}, thrown: 0, dealt: 0, lost: 0, shield: 0, by: {}, fell: {}, alarms: 0, welds: 0, picked: 0, decks: DECKS.map(() => 0), time: 0 };
const fell = (g: Game, kind: ActorKind) => { const t = tally(g).fell; t[kind] = (t[kind] ?? 0) + 1; };
/** He stays where he fell. */
const NO_BODY: ReadonlySet<ActorKind> = new Set(["egg", "turret", "camera"]), SMALL: ReadonlySet<ActorKind> = new Set(["crawler", "skitter", "bomb", "cleaner"]);
function lie(l: Level, a: Actor) { if (!NO_BODY.has(a.kind)) l.fallen = [...(l.fallen ?? []).filter(f => f.id !== a.id), { id: a.id, kind: a.kind, x: a.x, y: a.y, dir: a.dir, ...(a.elite ? { elite: true as const } : {}) }].slice(-80); }
/** A body in a doorway: the door does not shut on it. */
export const bodyIn = (l: Level, d: Pos) => l.fallen?.find(f => same(f, d) && !SMALL.has(f.kind));
/** What the deck shuts itself pushes a body out of its way, and so do you. */
function clearWay(l: Level, d: Pos) {
	for (const f of (l.fallen ?? []).filter(f => same(f, d))) { const to = DIRS.map(([dx, dy]) => ({ x: d.x + dx, y: d.y + dy })).find(c => tile(l, c.x, c.y) === FLOOR && !coverAt(l, c.x, c.y) && !l.fallen!.some(o => same(o, c))) ?? DIRS.map(([dx, dy]) => ({ x: d.x + dx, y: d.y + dy })).find(c => tile(l, c.x, c.y) === FLOOR); if (to) { f.x = to.x; f.y = to.y; } }
}
/** What stays on the floor. */
function mark(l: Level, at: Pos, kind: Mark["kind"], size: number, of?: CoverKind) {
	const was = l.marks?.find(m => m.kind === kind && same(m, at));
	if (was) { was.size = Math.max(was.size, size); if (of) was.of = of; } else if (tile(l, at.x, at.y) !== WALL) l.marks = [...l.marks ?? [], { x: at.x, y: at.y, kind, size, ...(of ? { of } : {}) }].slice(-120);
}
/** Smoke round somebody, as from a grenade. */
function fog(g: Game, at: Pos, r: number, t: number) {
	const l = g.level, cells = around(l, at, r).filter(c => Math.hypot(c.x - at.x, c.y - at.y) <= r + 0.3 && clear(l, at, c));
	l.clouds = [...(l.clouds ?? []).filter(o => o.t > t || !cells.some(c => same(c, o))), ...cells.filter(c => !l.clouds?.some(o => o.t > t && same(o, c))).map(c => ({ ...c, t }))]; cue(g, "gas", at);
}
/** At half his health the Overseer lets smoke out, sends for more, and backs away in it with a full shield. He himself sees through it. */
const BACKS = 5;
function fallBack(g: Game, a: Actor) {
	a.broke = BACKS; a.guard!.n = a.guard!.most; a.state = "hunt"; a.t = 0; a.goal = { x: g.p.x, y: g.p.y }; delete a.mark; fog(g, a, 2, 8);
	say(g, "Smoke pours out of the floor round Marr, and his shield is back.", "warn"); say(g, "Marr: \"You cannot see me. But they see you. So I see you.\"", "bad");
	summon(g, company(g), g.p);
}
/** Through his husks he knows where you are: smoke does not hide you from him any more, nor do walls, as long as one of them has you in sight. */
const feels = (g: Game, a: Actor) => a.broke !== undefined && (clear(g.level, a, g.p) || g.level.actors.some(o => (o.kind === "trooper" || o.kind === "rewired") && !o.down && !o.ally && !o.trance && o.state !== "idle" && o.state !== "off" && steps(o, g.p) < sightOf(g.level) && sees(g.level, o, g.p)));
/** Would it end somebody? */
export const fells = (a: Actor, dmg: number) => dmg >= a.hp + (a.guard?.n ?? 0) && !(a.guard && a.broke === undefined);
function hurtActor(g: Game, a: Actor, dmg: number, delay: number) {
	if (a.kind === "revenant") return;
	const w = a.guard; let breaks = false;
	if (w) {
		const took = Math.min(w.n, dmg), half = Math.floor(a.max / 2); w.hit = g.turn;
		if (took) { w.n -= took; dmg -= took; float(g, a, `-${took}`, "shield", delay); if (!w.n && visible(g, a)) say(g, "Marr's shield is down.", "good"); }
		// (whatever it was that hit him: at half he gets away once)
		if (a.broke === undefined && a.hp - dmg <= half) { dmg = Math.max(0, a.hp - half); breaks = true; }
	}
	tally(g).dealt += Math.max(0, Math.min(a.hp, dmg)); a.hp -= dmg;
	if (dmg || !w) float(g, a, `-${dmg}`, "hit", delay);
	if (breaks) fallBack(g, a);
	if (a.dormant && a.hp > 0) start(g, o => o === a || steps(o, a) <= 2);
	if (a.hp > 0) {
		if (dmg) a.stung = g.turn;
		// a turret that was hit turns to where it came from, unless it cools
		if (a.kind === "turret" ? a.state === "idle" : a.kind !== "camera" && a.state === "idle") { if (a.kind === "turret") a.t = 6; else a.state = "hunt"; a.goal = { x: g.p.x, y: g.p.y }; }
		return;
	}
	if ((a.kind === "rewired" || (g.choir && a.kind === "trooper")) && !a.again) {
		// (it looks as dead as the others, but for a small light at its neck: necks.ts)
		Object.assign(a, { again: true, down: DOWN + withRng(g, r => r.int(4)), state: "off", hp: 1, goal: null });
		delete a.mark; g.kills++; fell(g, a.kind);
		g.events.push({ type: "boom", at: { x: a.x, y: a.y }, r: 0, delay, hue: "flesh" }); say(g, `${nameOf(a)} falls.`, "good");
		return;
	}
	g.level.actors.splice(g.level.actors.indexOf(a), 1); lie(g.level, a);
	// (the stronger ones leave something: a sergeant his grenade, if he still has it)
	if (a.elite && !a.robbed && a.kind !== "egg" && a.kind !== "overseer" && (a.kind !== "trooper" || a.threw)) { const it: Find = withRng(g, r => r.next() < 0.5 ? { kind: "cell" } : { kind: "grenade", id: r.pick<GrenadeId>(["frag", "frag", "emp", "smoke"]), n: 1 }); g.level.items.push({ x: a.x, y: a.y, ...it }); if (visible(g, a)) say(g, `The ${called(a)} leaves something behind.`, "good"); }
	if (a.elite) a.robbed = true;
	if (a.kind === "trooper" && a.elite && !a.threw) { a.threw = true; g.level.items.push({ x: a.x, y: a.y, kind: "grenade", id: "frag", n: 1 }); if (visible(g, a)) say(g, "He never threw his grenade. It rolls out of his hand.", "good"); }
	if (a.kind === "brute") { drain(g, a); fog(g, a, 1, 4); } else if (a.kind === "spitter") leakAcid(g, a);
	// (what it jammed you with goes off with it: a small EMP, for those right beside it)
	else if (a.kind === "cantor") { g.events.push({ type: "boom", at: { x: a.x, y: a.y }, r: 1, delay: delay + 60, hue: "emp" }); shortOut(g, a, delay + 60, "jammer's charge", 1); }
	else if ((ENEMIES[a.kind].machine || a.kind === "mender" || a.kind === "turret") && light(g, a, delay + 80) && visible(g, a)) say(g, `Sparks fly from the broken ${called(a)}.`, "warn");
	if (a.kind !== "egg" && !a.again) { g.kills++; fell(g, a.kind); }
	if (REBUILT.has(a.kind) && !a.again && (g.hard ?? 1) > 1) (g.level.wrecks ??= []).push({ a, t: 0 });
	if (a.down) { say(g, "The light at its neck goes out. This one stays down.", "good"); return; }
	g.events.push({ type: "boom", at: { x: a.x, y: a.y }, r: a.kind === "turret" ? 1 : 0, delay, ...(ENEMIES[a.kind].machine || STILL.has(a.kind) && a.kind !== "egg" && a.kind !== "overseer" || a.kind === "mender" ? {} : { hue: "flesh" as const }) });
	say(g, `${nameOf(a)} destroyed.`, "good");
	if (a.kind === "camera" && a.state !== "off" && (g.hard ?? 1) > 1) { say(g, "Its picture went dead. Somebody is coming up to look.", "warn"); summon(g, PATROL[g.deck], g.p); }
	if (a.kind === "overseer") {
		elsewhere(g);
		// what kept them on their feet is gone
		if (paneOf(g.level)) { downed(g, a); return; }
		const husks = g.level.actors.filter(o => o.kind === "trooper" || o.kind === "rewired" || o.kind === "diver");
		g.level.actors = g.level.actors.filter(o => !husks.includes(o)); for (const o of husks) lie(g.level, o); g.kills += husks.length; g.alarm = 0;
		for (const o of husks) g.events.push({ type: "boom", at: { x: o.x, y: o.y }, r: 0, delay: delay + 200, hue: "flesh" });
		say(g, `The hum stops.${husks.length ? " All over the deck the husks lie down." : ""} The white card is free.`, "good"); cue(g, "shield", a);
		(g.marr ??= { said: [], quiet: 0 }).said.push("dead"); delete g.marr.now; delete g.level.coming; say(g, AFTER);
	}
	if (a.kind === "bomb") explode(g, a, delay + 60, called(a), BLAST, 28, damageOf(a));
}

/** Robots in store wake up. */
function start(g: Game, which: (a: Actor) => boolean) {
	const all = g.level.actors.filter(a => a.dormant && which(a));
	for (const a of all) { delete a.dormant; a.state = "hunt"; a.goal = { x: g.p.x, y: g.p.y }; float(g, a, "ON", "info"); }
	if (all.length) { say(g, all.length > 1 ? `${all.length} robots start up.` : "A robot starts up.", "bad"); cue(g, "wake", all[0]); }
}
/** Everything within reach of the sound comes to look. */
function noise(g: Game, at: Pos, r: number) {
	const l = g.level, w = worksIn(l, l.roomAt[idx(l, at.x, at.y)] ?? -1);
	// (under the sprinklers nobody hears you)
	if (w?.kind === "rain" && w.state === "on") r = Math.min(r, 3);
	if (w?.kind === "echo" && r > 3) {
		// it comes out in another room: all who do not see you go there
		const o = l.rooms[w.other!], to = { x: o.x + (o.w >> 1), y: o.y + (o.h >> 1) }; cue(g, "echo", to);
		for (const a of l.actors) if (!STILL.has(a.kind) && !a.dormant && !a.down && !a.trance && a.state !== "off" && a.state !== "aim" && a.kind !== "cleaner" && a.kind !== "mender" && !(steps(a, g.p) <= sightOf(l) && sees(l, a, g.p))) { a.state = "hunt"; a.goal = { ...to }; a.t = 0; delete a.via; delete a.went; }
		say(g, `The sound comes out again in ${o.name}, much louder. Everybody on the deck hears it there.`, "good"); return;
	}
	for (const a of g.level.actors) if (!STILL.has(a.kind) && steps(a, at) <= (a.trance ? Math.min(r, 3) : r) && a.state === "idle") { a.state = "hunt"; a.goal = { x: at.x, y: at.y }; }
}

// ---------------------------------------------------------------- the player's shots

export interface Shot { ok: boolean; why: string; cells: Pos[]; hits: { a: Actor; dmg: number; why: string[]; cover: Cover | undefined; /** instead of a number */ note?: string }[]; covers: { c: Cover; dmg: number }[]; /** locks an EMP burns out */ opens?: number; /** traps it sets off */ mines?: Mine[]; /** fuel it sets fire to */ fuel?: Pos[]; /** where fuel will run */ wet?: Pos[]; /** a pipe it makes a hole in */ pipe?: { pipe: Pipe; at: Pos }; /** the big window, where it strikes it */ pane?: Pos; /** a loose grating it strikes */ grate?: { trap: Trap; at: Pos }; /** what it does to you */ self?: string; /** the laser at a door */ weld?: "weld" | "cut"; /** a switch of a burner */ lever?: Pos; /** a fuse box */ fuse?: Pos; /** between mirrors: all the corners of its way, and what it does to you if it comes back */ path?: [number, number][]; back?: number; /** puffballs it bursts */ caps?: Pos[]; /** who stops the shot, though you aim at somebody behind him */ blocked?: Actor; /** a welded door it hits, and how hard */ door?: { d: Door; dmg: number } }
/** What a shot at this cell would do. Firing uses the same answer, so the preview never lies. */
export function aim(g: Game, at: Pos): Shot {
	const l = g.level, w = g.p.weapons[g.p.hand], def = WEAPONS[w.id], base = weaponDamage(w), out: Shot = { ok: false, why: "", cells: [], hits: [], covers: [] }, tube = pipeAt(l, at);
	// (no camera is hit from behind its wall)
	const who = (x: number, y: number) => { const a = actorAt(l, x, y); return a?.kind === "camera" && !visible(g, a) ? undefined : a; };
	// (the pipe hangs over the cell before it)
	if (tube) at = tube.at;
	const grate = grateAt(l, at); if (grate) at = grate.at;
	if (same(at, g.p)) return { ...out, why: "" };
	if (!visible(g, at)) return { ...out, why: "Out of sight" };
	{ const w = paneOf(l); if (w && !w.done && w.state === "idle" && shutter(w, at) && l.roomAt[idx(l, g.p.x, g.p.y)] === w.room && steps(g.p, at) <= def.range && w0(l, g.p, at)) return { ...out, ok: true, cells: line(g.p, at).slice(1), pane: at, self: warns(w) }; }
	if (paned(l, g.p, at)) return { ...out, why: "Behind the glass" };
	if (def.max && !w.ammo) return { ...out, why: w.id === "laser" ? "Laser recharging" : w.id === "pistol" ? "The pistol is empty" : "No shells" };
	const door = doorAt(l, at.x, at.y);
	const box = fuseAt(l, at);
	if (box) return steps(g.p, at) > def.range ? { ...out, why: "Too far" } : { ...out, ok: true, cells: [...line(g.p, at).slice(1), ...zapped(l, box)], fuse: box, ...(zapped(l, box).some(c => same(c, g.p)) ? { self: `-${ZAP.you} you, no shield` } : {}) };
	if (leverAt(l, at) && leverAt(l, at)!.kind !== "crane" && steps(g.p, at) <= def.range) return { ...out, ok: true, cells: line(g.p, at).slice(1), lever: at };
	if (door && w.id === "laser" && !who(at.x, at.y) && !door.lift && !door.lock && !door.sealed && !ray(l, g.p, at, def.range).some(c => who(c.x, c.y) && steps(c, g.p) < steps(at, g.p))) {
		if (steps(g.p, at) > WELD_RANGE) return { ...out, why: door.weld ? "Too far to cut it" : "Too far to weld it" };
		if (actorAt(l, at.x, at.y) || l.items.some(i => same(i, at))) return { ...out, why: "Something lies in the door" };
		if (bodyIn(l, at) && steps(g.p, at) > 1) return { ...out, why: "A body lies in the door. Go up to it" };
		return { ...out, ok: true, cells: line(g.p, at).slice(1), weld: door.weld ? "cut" : "weld" };
	}
	// (what is bolted down takes no harm: no shot is wasted on it)
	const onCover = (c: Cover | undefined, dmg: number) => { if (c && !c.fixed && !out.covers.some(o => o.c === c)) out.covers.push({ c, dmg }); };
	// (a camera hangs out of its wall: a shot at it is not stopped by the wall beside it)
	const hung = who(at.x, at.y)?.kind === "camera";
	if (w.id === "laser") {
		out.cells = hung ? line(g.p, at).slice(1).filter(c => same(c, at) || !opaque(l, c.x, c.y)) : ray(l, g.p, at, def.range);
		if (l.works?.some(w => w.kind === "mirror" && [g.p, ...out.cells].some(c => l.roomAt[idx(l, c.x, c.y)] === w.room))) {
			const r = reflected(l, g.p, at, def.range); out.cells = r.cells; out.path = r.path;
			if (r.cells.some(c => same(c, g.p))) { out.back = Math.round(base * 0.6); out.self = `it comes back to you: -${out.back}`; out.cells = out.cells.filter(c => !same(c, g.p)); }
		}
		for (const c of out.cells) {
			const a = who(c.x, c.y);
			// (between mirrors it may cross somebody more than once)
			const twice = a && out.hits.find(h => h.a === a);
			if (twice && !twice.why.includes("again")) { const more = hitOnActor(g, twice.a, base, true).dmg; twice.dmg += more; twice.why.push("again"); }
			else if (a && !twice) out.hits.push({ a, ...hitOnActor(g, a, base, true) });
			onCover(coverAt(l, c.x, c.y), base);
		}
		out.cells = out.cells.filter((c, i) => out.cells.findIndex(o => same(o, c)) === i);
	} else if (w.id === "shotgun") {
		const dir = Math.atan2(at.y - g.p.y, at.x - g.p.x);
		for (let y = g.p.y - def.range; y <= g.p.y + def.range; y++) for (let x = g.p.x - def.range; x <= g.p.x + def.range; x++) {
			const c = { x, y }, dist = Math.hypot(x - g.p.x, y - g.p.y);
			if (!dist || dist > def.range + 0.4 || !inside(l, x, y) || !sees(l, g.p, faceOf(who(x, y) ?? c))) continue;
			let d = Math.abs(Math.atan2(y - g.p.y, x - g.p.x) - dir);
			if (d > Math.PI) d = 2 * Math.PI - d;
			const a = who(x, y);
			if (d > SHOTGUN_ARC + 1e-6 || (opaque(l, x, y) && !a)) continue;
			out.cells.push(c);
			const dmg = Math.round(base * (dist < 2.3 ? 1 : dist < 4 ? 0.65 : 0.35));
			if (a) { const n = bodies(l, g.p, a).length, h = hitOnActor(g, a, dmg / 2 ** Math.min(2, n)); if (n) h.why.push("behind another"); out.hits.push({ a, ...h }); }
			onCover(coverAt(l, x, y), dmg * 2);
		}
		if (steps(g.p, at) > def.range) return { ...out, why: "Too far" };
		out.mines = l.mines?.filter(m => out.cells.some(c => same(c, m)));
	} else {
		if (steps(g.p, at) > def.range) return { ...out, why: "Too far" };
		out.cells = line(g.p, at).slice(1);
		const a = who(at.x, at.y);
		// (the first one in the way takes all of it)
		const way = w.id !== "pistol" ? [at] : a?.kind === "camera" ? line(g.p, at).slice(1) : ray(l, g.p, at, def.range).filter(c => visible(g, c)), deep = low(l, at.x, at.y); let passed = false;
		if (w.id === "pistol" && (a || bodies(l, g.p, at).length)) for (const c of way) {
			const b = who(c.x, c.y), it = same(c, at); if (it) passed = true;
			if (!b || (!it && (b.down || b.kind === "cleaner" || b.kind === "egg" || b.kind === "camera" || b.ally || (b.kind === "turret" && b.state === "off") || (low(l, c.x, c.y) && !deep)))) continue;
			const h = hitOnActor(g, b, base); out.hits.push({ a: b, ...h }); onCover(h.cover, coverCost(base));
			{ if (!passed && a) out.blocked = b; out.cells = out.cells.slice(0, Math.max(1, out.cells.findIndex(q => same(q, c)) + 1 || out.cells.length)); break; }
		}
		else if (a) { const h = hitOnActor(g, a, base); out.hits.push({ a, ...h }); onCover(h.cover, coverCost(base)); }
		else { onCover(coverAt(l, at.x, at.y), base); out.mines = l.mines?.filter(m => same(m, at)); }
	}
	if (w.id === "laser") out.mines = l.mines?.filter(m => out.cells.some(c => same(c, m)));
	if (door?.weld && w.id !== "laser") out.door = { d: door, dmg: w.id === "shotgun" ? Math.round(base * (steps(g.p, at) < 2.3 ? 1 : steps(g.p, at) < 4 ? 0.65 : 0.35)) : base };
	const caps = (l.works ?? []).flatMap(o => o.caps ?? []).filter(q => w.id === "pistol" || w.id === "hands" ? same(q, at) : out.cells.some(c => same(c, q)));
	if (caps.length) out.caps = caps;
	const plain = w.id !== "laser", holed = out.covers.filter(o => o.c.kind === "fueltank" && !o.c.leak);
	if (grate && !who(at.x, at.y) && !coverAt(l, at.x, at.y) && (w.id === "laser" ? steps(g.p, at) <= def.range : !bodies(l, g.p, at).length)) out.grate = grate;
	if (tube && !tube.pipe.hole && !who(at.x, at.y)) { out.pipe = tube; out.wet = spray(l, tube.pipe, at); }
	if (plain && holed.length) out.wet = [...(out.wet ?? []), ...holed.flatMap(o => flow(l, o.c))];
	if (l.spills?.length) {
		const struck = w.id === "pistol" ? [at] : out.cells, wet = struck.flatMap(c => fuelAt(l, c));
		out.fuel = wet.filter((q, i) => wet.indexOf(q) === i);
		if (out.fuel.length) { out.cells = [...out.cells, ...out.fuel.filter(q => visible(g, q) && !out.cells.some(c => same(c, q)))]; if (out.fuel.some(q => same(q, g.p))) out.self = "you stand in the fuel"; }
	}
	return { ...out, ok: true };
}
/** Too big for it, or fixed where they are. */
const FIRM: ReadonlySet<ActorKind> = new Set(["brute", "queen", "overseer", "egg", "turret", "camera"]);
/** The shotgun throws whoever stands right beside you back a step, and he needs his next turn to find his feet. */
function shove(g: Game, a: Actor) {
	const l = g.level, p = g.p; if (!l.actors.includes(a) || a.hp <= 0 || a.down || a.dormant || a.ally || a.state === "off" || FIRM.has(a.kind) || steps(p, a) !== 1) return;
	const dx = Math.sign(a.x - p.x), dy = Math.sign(a.y - p.y), way = [[dx, dy], ...(dx && dy ? [[dx, 0], [0, dy]] : [])].map(([x, y]) => ({ x: a.x + x, y: a.y + y })).find(c => vacant(g, c.x, c.y) && tile(l, c.x, c.y) === FLOOR && clear(l, a, c));
	if (!way) return;
	a.x = way.x; a.y = way.y; a.reels = true; discover(g, "shotgun.push"); tread(g, a);
}
function fire(g: Game, at: Pos): boolean {
	const s = aim(g, at), w = g.p.weapons[g.p.hand], def = WEAPONS[w.id], l0 = g.level;
	at = pipeAt(l0, at)?.at ?? grateAt(l0, at)?.at ?? at;
	if (!s.ok) { if (s.why) say(g, s.why + ".", "warn"); return false; }
	if (!s.hits.length && !s.covers.length && !s.mines?.length && !s.fuel?.length && !s.pipe && !s.weld && !s.door && !s.lever && !s.fuse && !s.caps && !s.grate && !s.pane) { const c = coverAt(l0, at.x, at.y); say(g, c?.fixed ? `The ${nameOfCover(c.kind)} takes no harm.` : "Nothing there to shoot."); return false; }
	if (def.max) { w.ammo--; g.fired = true; }
	{ const t = tally(g).shots; t[w.id] = (t[w.id] ?? 0) + 1; }
	if (w.id === "laser" && !g.p.calmLaser) g.p.calmLaser = LASER_TURNS;
	g.p.dir = dirTo(g.p, at) as Dir;
	if (w.id === "hands") cue(g, "strike", at);
	else g.events.push({ type: "shot", from: { x: g.p.x, y: g.p.y }, to: w.id === "laser" ? s.hits.some(h => h.a.kind === "camera" && same(h.a, at)) ? { x: at.x, y: at.y } : ray(l0, g.p, at, def.range).at(-1)! : w.id === "pistol" && s.hits.length ? { x: s.hits.at(-1)!.a.x, y: s.hits.at(-1)!.a.y } : { x: at.x, y: at.y }, ...(s.path ? { path: s.path } : {}), by: w.id, mk: w.mk, delay: 0 });
	for (const h of s.hits) {
		say(g, `You hit the ${called(h.a)}: ${h.dmg}${h.why.length ? " (" + h.why.join(", ") + ")" : ""}`, "good");
		if (h.cover) { chips(g, h.cover, g.p, 90, w.id === "shotgun"); float(g, h.cover, "COVER -50%", "block", 60); }
		hurtActor(g, h.a, h.dmg, 90);
	}
	if (w.id === "shotgun") for (const { a } of s.hits) shove(g, a);
	for (const c of s.covers) { if (!s.hits.some(h => h.cover === c.c)) chips(g, c.c, g.p, 90, w.id === "shotgun"); damageCover(g, c.c, c.dmg, 90, w.id !== "laser"); }
	if (w.id === "shotgun" && s.covers.some(c => !l0.cover.includes(c.c))) discover(g, "shotgun.cover");
	if (w.id === "laser") { if (s.weld) discover(g, "laser.weld"); if ((s.path?.length ?? 0) > 2) discover(g, "laser.mirror"); if (s.covers.some(c => c.c.kind === "fueltank" && !l0.cover.includes(c.c))) discover(g, "laser.tank"); }
	if (s.mines?.length) discover(g, "trap.shot");
	if (s.lever) pull(g, s.lever);
	if (s.pane) crack(g, paneOf(l0)!, s.pane);
	if (s.fuse) spark(g, s.fuse, 90);
	if (s.grate) knock(g, s.grate.trap, s.grate.at);
	for (const q of s.caps ?? []) pop(g, q);
	if (s.back) hurtPlayer(g, g.p, "Your own laser", s.back, 1, true);
	if (s.weld) weld(g, doorAt(l0, at.x, at.y)!, s.weld);
	if (s.door) pound(g, s.door.d, s.door.dmg, g.p, 90);
	if (s.pipe) breach(g, s.pipe.pipe, s.pipe.at, w.id === "laser", 90);
	for (const m of s.mines ?? []) blow(g, m, 90);
	for (const q of s.fuel ?? []) light(g, q, 90);
	noise(g, g.p, def.noise);
	return true;
}

// ---------------------------------------------------------------- welded doors

function weld(g: Game, d: Door, how: "weld" | "cut") {
	cue(g, "weld", d); tally(g).welds++;
	if (how === "weld") { const body = !!bodyIn(g.level, d); clearWay(g.level, d); d.weld = WELD; d.since = g.turn; d.open = 0; delete d.held; say(g, `${body ? "You pull the body out of the way. " : ""}You weld the door shut. It will hold them for a while.`, "good"); }
	else { delete d.weld; delete d.since; d.open = 3; say(g, "You cut the seam. The door is free again.", "good"); }
}
// ---------------------------------------------------------------- rooms that do something themselves

export const leverAt = (l: Level, at: Pos) => l.works?.find(w => w.levers.some(q => same(q, at)));
/** A puffball bursts: spores all round, and nobody sees through them. */
function pop(g: Game, at: Pos) {
	const l = g.level, w = l.works?.find(w => w.caps?.some(q => same(q, at)));
	if (!w) return;
	const first = !w.done; w.done = true; w.caps = w.caps!.filter(q => !same(q, at)); (w.torn ??= []).push({ x: at.x, y: at.y }); cue(g, "pop", at);
	const cells = around(l, at, 1).filter(c => clear(l, at, c));
	l.clouds = [...(l.clouds ?? []).filter(o => o.t > 5 || !cells.some(c => same(c, o))), ...cells.filter(c => !l.clouds?.some(o => o.t > 5 && same(o, c))).map(c => ({ ...c, t: 5 }))];
	if (first && visible(g, at)) say(g, "A puffball bursts. Nobody sees through the spores, neither you nor they.", "warn");
}
/** What you put into the box beside the gate, and take out again on whichever side of it you are. */
function box(g: Game, w: Works) {
	const p = g.p, own = p.weapons.filter(q => q.id !== "hands");
	cue(g, "switch", w.box!);
	if (!w.kept) {
		if (!own.length && !armedWith(p)) { say(g, "The box beside the gate is empty, and so are your hands."); return; }
		w.kept = { weapons: own, grenades: p.grenades ?? {} }; p.grenades = {}; p.weapons = [{ id: "hands", mk: 1, ammo: 0 }]; p.hand = 0;
		say(g, "You put your weapons and grenades into the box. It opens to the other side as well.", "good"); return;
	}
	const { weapons, grenades } = w.kept; delete w.kept;
	for (const q of own) { const old = weapons.find(o => o.id === q.id); if (old) { old.mk = Math.max(old.mk, q.mk); old.ammo = Math.max(old.ammo, q.ammo); } else weapons.push(q); }
	p.weapons = weapons; p.hand = 0; for (const [id, n] of Object.entries(grenades) as [GrenadeId, number][]) if (n) gain(p, id, n);
	say(g, "You take your weapons out of the box again.", "good"); cue(g, "pickup", p);
}
/** What the gate would find on you. */
export const armedWith = (p: Player) => p.weapons.some(q => q.id !== "hands") || Object.values(p.grenades ?? {}).some(n => n);
/** A switch of the burner: it stops a timer that is stuck, and otherwise calls for one flame. */
function pull(g: Game, at: Pos) {
	const w = leverAt(g.level, at)!; cue(g, "switch", at);
	if (w.kind === "bay") {
		if (w.card && !g.p.cards.includes(w.card)) { say(g, `The panel wants the ${w.card} card.`, "warn"); cue(g, "locked", at); }
		else if (w.gaping) say(g, "Nothing. The panel is burnt out, and the door behind the glass stands open.");
		else if (w.state === "idle") { w.state = "warn"; w.t = WARNS + 1; cue(g, "klaxon", at); say(g, `The door of the hangar opens in ${WARNS} turns. Whoever is in there should hold on to something.`, "warn"); }
		else if (w.state === "warn") { w.state = "idle"; w.t = 0; say(g, "You call it off. The door stays shut."); }
		else say(g, w.state === "on" ? "It shuts by itself." : "The air is still coming back.");
		return;
	}
	if (w.kind === "rain") {
		if (w.state === "idle") { w.state = "on"; w.t = 8; say(g, "Water falls from the ceiling, for eight turns. It puts out fires, washes away fuel and acid, and outside nobody hears a thing.", "good"); }
		else say(g, "It is raining already, or the tanks are filling up again.");
		return;
	}
	if (w.auto) { delete w.auto; w.state = "idle"; w.t = 0; float(g, at, "OFF", "info"); say(g, "The timer stops. The switch will give you one flame at a time now.", "good"); }
	else if (w.state === "idle") { w.state = "warn"; w.t = 1; float(g, at, "ON", "info"); cue(g, "klaxon", at); say(g, "Under the grating something begins to roar. Next turn it burns.", "warn"); }
	else say(g, "The burner is not ready yet.");
}
/** The crane whose panel you stand at. */
export const craneAt = (g: Game) => { const w = leverAt(g.level, { x: g.p.x, y: g.p.y - 1 }); return w?.kind === "crane" ? w : undefined; };
/** What the container would do there, to those who are still there when it comes. */
export function hoist(g: Game, at: Pos): Shot {
	const l = g.level, w = craneAt(g), out: Shot = { ok: false, why: "", cells: [], hits: [], covers: [] }, c = coverAt(l, at.x, at.y);
	if (!w) return { ...out, why: "Stand at the panel" };
	if (w.state !== "idle") return { ...out, why: "Not ready yet" };
	if (tile(l, at.x, at.y) !== FLOOR || l.roomAt[idx(l, at.x, at.y)] !== w.room) return { ...out, why: "Out of its reach" };
	if (c?.fixed) return { ...out, why: "Something is bolted down there" };
	out.ok = true; out.cells = dropZone(l, { ...w, mark: at });
	for (const a of l.actors) if (a.kind !== "camera" && visible(g, a) && out.cells.some(q => same(q, a))) out.hits.push({ a, dmg: same(a, at) ? CRUSH.foe : CRUSH.near, why: [], cover: undefined });
	if (c) out.covers.push({ c, dmg: c.hp });
	if (out.cells.some(q => same(q, g.p))) out.self = `-${same(at, g.p) ? CRUSH.you : CRUSH.nearYou} if you stay`;
	return out;
}
function send(g: Game, at: Pos): boolean {
	const s = hoist(g, at), w = craneAt(g);
	if (!s.ok || !w) { say(g, s.why + ".", "warn"); return false; }
	w.state = "warn"; w.t = 2; w.mark = { x: at.x, y: at.y }; g.p.dir = dirTo(g.p, at) as Dir; cue(g, "switch", { x: g.p.x, y: g.p.y - 1 });
	say(g, "The crane swings out. Next turn the container falls on the marked cells.", "warn");
	return true;
}
/** The container falls: whoever is under it, whoever is beside it, and what stands there. */
function drop(g: Game, w: Works) {
	const l = g.level, p = g.p, at = { ...w.mark! }, cells = dropZone(l, w), in_ = (q: Pos) => cells.some(c => same(c, q)), n = g.kills;
	w.now = 1; cue(g, "bang", at); noise(g, at, 12);
	g.events.push({ type: "boom", at, r: 0, delay: 330 }); for (const [dx, dy] of DIRS) g.events.push({ type: "dust", at: { x: at.x + dx * 0.5, y: at.y + dy * 0.5 }, from: at, hard: true, heavy: true, delay: 330 });
	const under = coverAt(l, at.x, at.y); if (under) damageCover(g, under, 999, 340);
	for (const m of [...l.mines ?? []]) if (in_(m)) blow(g, m, 360);
	for (const a of [...l.actors]) if (a.kind !== "camera" && in_(a) && l.actors.includes(a)) {
		const mid = same(a, at); hurtActor(g, a, mid ? CRUSH.foe : CRUSH.near, 340);
		// (what lies under eleven tons does not get up again)
		if (mid && a.down && l.actors.includes(a)) hurtActor(g, a, 1, 340);
	}
	if (in_(p) && g.over === "") hurtPlayer(g, at, "A freight container", same(p, at) ? CRUSH.you : CRUSH.nearYou, 1, true);
	say(g, g.kills > n ? "Eleven tons come down. Nobody gets up from under that." : "Eleven tons come down, and the floor jumps.", g.kills > n ? "good" : "warn");
	// (somebody still stands there, or lies too big under it: up it goes again at once)
	if (!actorAt(l, at.x, at.y) && !same(p, at) && !coverAt(l, at.x, at.y)) { l.cover.push({ ...at, kind: "container", hp: 1, max: 1, fixed: true }); w.load = at; w.state = "on"; w.t = LIES; }
	else { w.state = "rest"; w.t = WINDS + 1; }
}
/** Shuts the doors of a room for as long as its works need, or lets them go. */
function bolt(g: Game, room: number, on: boolean, but?: Pos) {
	const l = g.level; let any: Door | null = null;
	for (const d of roomDoors(l, room)) {
		if (but && same(d, but)) continue;
		if (on && !d.works && !d.sealed && !d.lock && !d.dead && !d.weld && !same(d, g.p) && !actorAt(l, d.x, d.y)) { clearWay(l, d); d.works = d.sealed = true; d.open = 0; any = d; }
		else if (!on && d.works) { delete d.works; delete d.sealed; any = d; }
	}
	if (any) cue(g, on ? "seal" : "unlock", any);
}
/** What it does to all in these cells: to you, to what is not human, to all other flesh. Machines do not mind. */
function douse(g: Game, cells: Pos[], what: string, you: number, wild: number, flesh: number) {
	const l = g.level, in_ = (q: Pos) => cells.some(c => same(c, q));
	for (const a of [...l.actors]) if (l.actors.includes(a) && !a.down && in_(a) && a.kind !== "camera" && !ENEMIES[a.kind].machine && a.kind !== "turret" && a.kind !== "mender") hurtActor(g, a, WILD.has(a.kind) || a.kind === "egg" ? wild : flesh, 60);
	if (in_(g.p) && g.over === "") hurtPlayer(g, g.p, what, you, 1, true);
}
/** You have cleared a hangar with your own hands, and take your time in there: then he may come to its panel himself. Only where there is something to hold on to. */
const COMES = 0.2;
function stalks(g: Game, w: Works) {
	const l = g.level, p = g.p, panel = w.levers[0], at = { x: panel.x, y: panel.y + 1 }, room = l.roomAt[idx(l, at.x, at.y)];
	if (w.his || g.marr?.said.includes("dead") || l.roomAt[idx(l, p.x, p.y)] !== w.room || g.alarm || g.kills < 3 || l.actors.some(a => a.kind === "overseer" && (a.state !== "idle" || !paneOf(l)))) return;
	// (sooner once you are alone in there)
	const others = l.actors.some(a => a.kind !== "brute" && !a.down && a.state !== "off" && !a.ally && l.roomAt[idx(l, a.x, a.y)] === w.room);
	const from = roomDoors(l, room).find(d => !roomDoors(l, w.room).includes(d) && !d.lock && !actorAt(l, d.x, d.y) && !visible(g, d)) ?? roomDoors(l, room).find(d => !roomDoors(l, w.room).includes(d) && !d.lock && !actorAt(l, d.x, d.y));
	if (!from || actorAt(l, at.x, at.y) || coverAt(l, at.x, at.y) || !path(l, from, at, (x, y) => !coverAt(l, x, y)).length) return;
	if (!cellsIn(l, l.rooms[w.room]).some(c => !coverAt(l, c.x, c.y) && pullOut(l, w, c, () => false) === null) || withRng(g, r => r.next()) >= (others ? COMES / 4 : COMES)) return;
	const a = makeActor(g.nextId++, "overseer", from, 0, false, tierOf(g)); a.visit = { from: { x: from.x, y: from.y } }; delete a.guard; from.open = 3; const own = l.actors.find(o => o.kind === "overseer"); if (own) { l.actors.splice(l.actors.indexOf(own), 1); a.visit.own = own; } l.actors.push(a); a.visit.to = w.room; w.his = "done"; cue(g, "door", from);
}
/** His way to the panel and back, two cells a turn. Whoever comes up to him finds nobody. */
function visit(g: Game, a: Actor) {
	const l = g.level, p = g.p, w = l.works!.find(w => w.mouth && w.room === (a.visit!.to ?? w.room))!, panel = w.levers[0], at = { x: panel.x, y: panel.y + 1 }, goal = a.visit!.back ? a.visit!.from : at, leave = () => { l.actors.splice(l.actors.indexOf(a), 1); if (a.visit!.own) l.actors.push(a.visit!.own); g.events.push({ type: "gone", at: { x: a.x, y: a.y }, to: { x: a.x, y: a.y }, id: a.id, of: "bottle", delay: -1 }); };
	if (l.roomAt[idx(l, p.x, p.y)] !== w.room && w.his !== "on") { leave(); say(g, "Somebody was here just now. Farther off in the passage he whistles.", "warn"); return; }
	const way = path(l, a, goal, (x, y) => !coverAt(l, x, y) && !actorAt(l, x, y)); if (!way.length && !same(a, goal)) { leave(); return; }
	const was = visible(g, a); for (const q of way.slice(0, 2)) { a.dir = dirTo(a, q) as Dir; a.x = q.x; a.y = q.y; const d = doorAt(l, q.x, q.y); if (d) d.open = 3; }
	if (!was && !a.visit!.back && l.glass) say(g, "Somebody walks along behind the glass.", "warn");
	if (!same(a, goal)) return;
	if (a.visit!.back) { leave(); return; }
	a.dir = 0; a.visit!.back = true; w.his = "on"; w.state = "warn"; w.t = WARNS + 1; cue(g, "switch", panel); bolt(g, w.room, true); speak(g, "speaker", lineOf(g, "glass", GLASS));
}
/** A turn without air. */
function hold(g: Game, first: boolean, more = true) {
	const p = g.p; p.breath = true;
	if (p.energy < AIRLESS.energy) { p.energy = 0; hurtPlayer(g, p, "The vacuum", AIRLESS.you, 1, true); return; }
	p.energy -= AIRLESS.energy; if (first) say(g, "Your flight implant holds a breath of air round you. It costs energy, and none comes back in here.", "warn"); if (p.energy < AIRLESS.energy && more) say(g, "No energy for another breath!", "bad");
}
/** The hangar's turn: it warns, opens, empties the room, and shuts again. */
function bay(g: Game, w: Works) {
	const l = g.level, p = g.p, mid = sill(w)[w.mouth!.w >> 1], seen = visible(g, mid) || airless(l, w, p), inside_ = airless(l, w, p);
	// (jammed open: nobody gets in there any more)
	// (whoever breaks in finds no wind, only that there is nothing to breathe)
	if (w.gaping) {
		bolt(g, w.room, true); const in_ = (q: Pos) => airless(l, w, q);
		for (const a of [...l.actors]) if (in_(a) && !HEAVY.has(a.kind) && !ENEMIES[a.kind].machine && a.kind !== "mender") hurtActor(g, a, AIRLESS.flesh, 60);
		if (l.pools) l.pools = l.pools.filter(q => !in_(q)); if (l.clouds) l.clouds = l.clouds.filter(q => !in_(q));
		if (in_(p) && g.over === "") hold(g, !w.held); if (in_(p)) w.held = true; else delete w.held;
		return;
	}
	if (w.state === "idle") { stalks(g, w); return; }
	if (w.state === "rest") { if (--w.t > 1) cue(g, "gas", mid); if (w.t <= 0) { w.state = "idle"; bolt(g, w.room, false); if (seen) say(g, "The air is back in the hangar. The doors unlock.", "good"); } return; }
	if (w.state === "warn") {
		if (w.his === "on") bolt(g, w.room, true);
		if (--w.t > 0) { cue(g, "klaxon", mid); if (g.explored[idx(l, mid.x, mid.y)]) float(g, mid, `OPENS IN ${w.t}`, "info"); if (inside_) say(g, `The door to space opens in ${w.t}. ${w.his === "on" ? "He has locked the inner door: stand behind something heavy!" : "Get out, or stand behind something heavy!"}${pullOut(l, w, p, () => false) === null ? " Here you can hold on." : ""}`, "bad"); return; }
		w.state = "on"; w.t = OPEN; delete w.held; cue(g, "gas", mid); if (seen) say(g, inside_ ? "The door opens, and the air goes out, and you with it!" : "The door opens, and the air goes out.", inside_ ? "bad" : "warn");
	}
	bolt(g, w.room, true); w.now = OPEN - w.t; cue(g, "gas", mid);
	const here = (q: Pos) => airless(l, w, q), full = (c: Pos) => !!actorAt(l, c.x, c.y) || same(c, p), order = <T extends Pos>(all: T[]) => all.filter(here).sort((a, b) => Math.min(...sill(w).map(c => steps(c, a))) - Math.min(...sill(w).map(c => steps(c, b))));
	const gone = (from: Pos, to: Pos, more: object) => g.events.push({ type: "gone", at: { x: from.x, y: from.y }, to: { x: to.x, y: to.y }, delay: 0, ...more });
	// nothing burns out there, and nothing stays wet
	for (const key of ["pools", "clouds", "spills", "mines", "live"] as const) if (l[key]) (l[key] as Pos[]) = (l[key] as Pos[]).filter(q => !here(q));
	for (const c of l.cover) if (here(c)) delete c.lit;
	for (const c of l.cover.filter(c => LOOSE.has(c.kind) && here(c))) { l.cover.splice(l.cover.indexOf(c), 1); gone(c, mid, { of: c.kind }); }
	if (l.fallen) l.fallen = l.fallen.filter(f => !here(f));
	for (const c of (l.chairs ?? []).filter(here)) { l.chairs!.splice(l.chairs!.indexOf(c), 1); gone(c, mid, { of: c.kind }); }
	for (const c of (l.remains ?? []).filter(r => LIGHT.has(r.kind) && here(r))) { l.remains!.splice(l.remains!.indexOf(c), 1); gone(c, mid, { of: c.kind }); }
	// what lies about slides as they do
	for (const it of order(l.items)) if (it.kind !== "card") for (let n = 0; n < DRIFT.foe; n++) { const to = pullOut(l, w, it, () => false); if (to === "out") { l.items.splice(l.items.indexOf(it), 1); gone(it, it, { of: "debris" }); break; } if (!to) break; it.x = to.x; it.y = to.y; }
	let out = 0;
	for (const a of order(l.actors)) if (!HEAVY.has(a.kind)) {
		const from = { x: a.x, y: a.y }; let slid = false;
		for (let n = 0; n < DRIFT.foe; n++) {
			const to = pullOut(l, w, a, full);
			if (to === "out") { l.actors.splice(l.actors.indexOf(a), 1); gone(from, a, { id: a.id, of: a.kind }); if (!a.ally && a.kind !== "cleaner" && a.kind !== "egg") { g.kills++; fell(g, a.kind); out++; } break; }
			if (!to) break;
			a.x = to.x; a.y = to.y; slid = true;
		}
		if (!l.actors.includes(a)) continue;
		if (slid) { delete a.mark; if (a.state === "aim") a.state = "hunt"; }
		else { const at = grip(l, w, a); if (at) a.grip = { x: at.x, y: at.y }; if (!ENEMIES[a.kind].machine && a.kind !== "mender") hurtActor(g, a, AIRLESS.flesh, 60); }
	}
	if (out && seen) say(g, out === 1 ? "One of them goes out into space." : `${out} of them go out into space.`, "good");
	if (here(p) && g.over === "") {
		for (let n = 0; n < DRIFT.you; n++) {
			const to = pullOut(l, w, p, full);
			if (to === "out") { g.over = "dead"; g.killer = "The open door of the hangar"; g.last = { who: g.killer, hp: p.hp, shield: p.shield, dmg: p.hp + p.shield }; gone(p, p, { id: 0 }); say(g, "You go out into space. It is very quiet.", "bad"); return; }
			if (!to) break;
			p.x = to.x; p.y = to.y;
		}
		const at = grip(l, w, p); if (at) { p.grip = { x: at.x, y: at.y }; if (!w.held) { w.held = true; say(g, `You hold on to the ${nameOfCover(at.kind).toLowerCase()}.`, "good"); } }
		hold(g, w.t === OPEN, w.t > 1);
	}
	if (--w.t <= 0) { w.state = "rest"; w.t = REFILLS; delete p.grip; for (const a of l.actors) delete a.grip; cue(g, "bang", mid); if (seen) say(g, "The door shuts. The air comes back slowly."); if (w.his === "on") { w.his = "done"; if (here(p)) speak(g, "head", lineOf(g, "held", HELD)); } }
}
/** What lies on the floor and goes with the air. */
const LIGHT = new Set<string>(["papers", "case", "bottle"]);
/** The big window of the control room, if this deck has one. */
const paneOf = (l: Level) => l.works?.find(w => w.kind === "pane");
const panes = (w: Works): Pos[] => sill(w).map(q => ({ x: q.x, y: q.y + 1 }));
/** Nothing in the way but the window itself. */
const w0 = (l: Level, a: Pos, b: Pos) => line(a, b).slice(1, -1).every(c => !opaque(l, c.x, c.y));
const warns = (w: Works) => (w.cracks ?? 0) > 1 ? "the window breaks!" : (w.cracks ?? 0) ? "another crack: it hardly holds" : "it cracks the window";
/** Seconds that he gives you: what the way to the cabin takes, and these on top. */
const SPARE = [8, 7, 6, 5], SHUTS = 5;
/** Something has hit the big window. The third time it goes. */
function crack(g: Game, w: Works, at: Pos) {
	if (w.done || w.state !== "idle" || w.cracked === g.turn) return;
	const q = panes(w).sort((a, b) => steps(a, at) - steps(b, at))[0];
	w.cracked = g.turn; w.cracks = (w.cracks ?? 0) + 1; cue(g, "bang", q);
	if (w.cracks > 2) { w.state = "warn"; w.t = 1; return; }
	float(g, q, w.cracks > 1 ? "NEARLY THROUGH" : "CRACKS", "hurt");
	say(g, w.cracks > 1 ? "The cracks run from one end of the window to the other. It sings." : "A crack runs across the big window. Behind it there is nothing.", "bad");
}
/** He is where you meet him, on the Signal Deck or in the Ship Bay: once he has fallen in one place he is not in the other either, nor is his card. */
function elsewhere(g: Game) {
	for (const d of g.decks) if (d) { d.level.actors = d.level.actors.filter(a => a.kind !== "overseer"); d.level.items = d.level.items.filter(i => i.kind !== "card" || i.color !== "white"); }
}
/** Marr falls at his desks. It is not over: the implant is not dead. */
function downed(g: Game, a: Actor) {
	const l = g.level, w = paneOf(l)!;
	for (const o of l.actors) if (HUSKS.has(o.kind) && !o.down) { o.still = o.trance = true; o.state = "idle"; o.goal = null; delete o.mark; }
	l.actors = l.actors.filter(o => !(HUSKS.has(o.kind) && o.down)); g.alarm = 0; delete l.coming;
	speak(g, "face", lineOf(g, "last", LAST)); (g.marr ??= { said: [], quiet: 0 }).said.push("dead"); delete g.marr.now;
	const body = l.fallen?.find(f => f.id === a.id), at = [{ x: a.x, y: a.y }, ...DIRS.map(([dx, dy]) => ({ x: a.x + dx, y: a.y + dy }))].find(c => tile(l, c.x, c.y) === FLOOR && !coverAt(l, c.x, c.y) && l.roomAt[idx(l, c.x, c.y)] === w.room) ?? sill(w)[4];
	w.body = { id: a.id, ...at }; if (body) Object.assign(body, at);
	l.items.push({ ...at, kind: "card", color: "white" });
	say(g, "The hum stops. All over the deck the husks stand still. The white card slides out of his hand.", "good"); cue(g, "shield", a);
}
/** He walks, because it wants to. He goes for you, slowly, through no door, and holds out a hand. */
function revenant(g: Game, a: Actor) {
	const l = g.level, p = g.p, room = l.roomAt[idx(l, a.x, a.y)]; if (a.stun) { a.stun--; return; }
	a.state = "hunt"; a.dir = dirTo(a, p) as Dir; if (g.turn % 2) return;
	if (steps(a, p) === 1 && canCut(l, a.x, a.y, p.x - a.x, p.y - a.y) && !doorAt(l, p.x, p.y)) { cue(g, "strike", a, a.kind); hurtPlayer(g, a, "Marr", ENEMIES.revenant.dmg, 1, true); return; }
	const to = path(l, a, p, (x, y) => same(p, { x, y }) || (l.roomAt[idx(l, x, y)] === room || !!doorAt(l, x, y)) && !coverAt(l, x, y) && !actorAt(l, x, y))[0];
	if (to && l.roomAt[idx(l, to.x, to.y)] === room && !same(to, p)) { a.dir = dirTo(a, to) as Dir; a.x = to.x; a.y = to.y; }
}
/** The window's turn: he gets up, it breaks, and what is in the room goes out. */
function pane(g: Game, w: Works) {
	const l = g.level, p = g.p, mid = panes(w)[w.mouth!.w >> 1], here = (q: Pos) => airless(l, w, q), cabin = doorAt(l, w.cabin!.x, w.cabin!.y), gone = (from: Pos, to: Pos, more: object) => g.events.push({ type: "gone", at: { x: from.x, y: from.y }, to: { x: to.x, y: to.y }, delay: 0, ...more });
	if (w.done) return;
	if (w.state === "idle") {
		if (!w.body || !p.cards.includes("white")) return;
		bolt(g, w.room, true, w.cabin);
		if (w.t > 0) w.t--;
		if (w.t || l.roomAt[idx(l, p.x, p.y)] !== w.room || steps(p, w.body) < 2 || actorAt(l, w.body.x, w.body.y) || coverAt(l, w.body.x, w.body.y)) return;
		const a = makeActor(w.body.id, "revenant", w.body, dirTo(w.body, p) as Dir, false, g.hard); a.state = "hunt"; l.actors.push(a); l.fallen = l.fallen?.filter(f => f.id !== w.body!.id);
		const way = path(l, p, { x: w.cabin!.x + 2, y: w.cabin!.y }, (x, y) => tile(l, x, y) !== WALL && !coverAt(l, x, y)).length || 12;
		w.state = "warn"; w.t = way + SPARE[g.hard ?? 1] + 1; w.cracks = Math.max(1, w.cracks ?? 0);
		float(g, a, "RISES", "info"); cue(g, "wake", a); cue(g, "bang", mid); cue(g, "shriek", a);
		say(g, "Behind you Marr gets up. His head lies on his shoulder. He opens his mouth, and what comes out of it is not a voice. The window answers with a crack. The doors of the room lock.", "bad");
		return;
	}
	if (w.state === "warn") {
		bolt(g, w.room, true, w.cabin);
		if (--w.t > 0) {
			cue(g, "klaxon", mid); float(g, mid, `BREAKS IN ${w.t}`, w.t < 4 ? "hurt" : "info");
			if (w.t === 6 || w.t === 3) { w.cracks = w.t > 3 ? 2 : 3; cue(g, "bang", mid); }
			return;
		}
		w.state = "on"; w.t = OPEN; w.cracks = 3; cue(g, "bang", mid); cue(g, "gas", mid);
		// (whoever stands in the door of the cabin is on the wrong side of it)
		{ const a = cabin && actorAt(l, cabin.x, cabin.y); if (a) { l.actors.splice(l.actors.indexOf(a), 1); gone(a, mid, { id: a.id, of: a.kind }); g.kills++; fell(g, a.kind); } if (cabin && !same(p, cabin)) clearWay(l, cabin); }
		bolt(g, w.room, true);
		const marr = l.actors.find(a => a.kind === "overseer" && here(a)), out = here(p) || (l.roomAt[idx(l, p.x, p.y)] === l.roomAt[idx(l, w.cabin!.x + 1, w.cabin!.y)] && !(cabin?.sealed || cabin?.weld));
		if (out && g.over === "") {
			g.over = "dead"; if (marr) g.both = true; g.killer = "The broken window of Flight Control"; g.last = { who: "The broken window of Flight Control", hp: p.hp, shield: p.shield, dmg: p.hp + p.shield };
			gone(p, mid, { id: 0 }); say(g, marr ? "The window goes, and takes both of you." : "The window goes, and you with it. It is very quiet.", "bad");
		} else say(g, "The window is gone. Everything in the room gets up and leaves.", "warn");
	}
	if (w.state === "on") {
		w.now = OPEN - w.t; cue(g, "gas", mid);
		for (const key of ["pools", "clouds", "spills", "mines", "live"] as const) if (l[key]) (l[key] as Pos[]) = (l[key] as Pos[]).filter(q => !here(q));
		if (l.fallen) l.fallen = l.fallen.filter(f => !here(f));
		for (const c of l.cover) if (here(c)) delete c.lit;
		for (const c of l.cover.filter(c => LOOSE.has(c.kind) && here(c))) { l.cover.splice(l.cover.indexOf(c), 1); gone(c, mid, { of: c.kind }); }
		for (const c of (l.chairs ?? []).filter(here)) { l.chairs!.splice(l.chairs!.indexOf(c), 1); gone(c, mid, { of: c.kind }); }
		for (const c of (l.remains ?? []).filter(r => LIGHT.has(r.kind) && here(r))) { l.remains!.splice(l.remains!.indexOf(c), 1); gone(c, mid, { of: c.kind }); }
		const far = (q: Pos) => Math.min(...sill(w).map(c => steps(c, q))), full = (c: Pos) => !!actorAt(l, c.x, c.y);
		for (const it of l.items.filter(here).sort((a, b) => far(a) - far(b))) if (it.kind !== "card") for (let n = 0; n < DRIFT.foe; n++) { const to = pullOut(l, w, it, () => false, true); if (to === "out") { l.items.splice(l.items.indexOf(it), 1); gone(it, mid, { of: "debris" }); break; } if (!to) break; it.x = to.x; it.y = to.y; }
		for (const a of l.actors.filter(here).sort((a, b) => far(a) - far(b))) if (!HEAVY.has(a.kind)) {
			const from = { x: a.x, y: a.y }; delete a.mark;
			for (let n = 0; n < DRIFT.foe; n++) {
				const to = pullOut(l, w, a, full, true);
				if (to === "out") {
					l.actors.splice(l.actors.indexOf(a), 1); gone(from, mid, { id: a.id, of: a.kind });
					// (the card is all that stays of him)
					if (a.kind === "overseer") { g.kills++; fell(g, a.kind); elsewhere(g); downed(g, a); w.body = undefined; say(g, "Marr goes out through his own window.", "good"); }
					else if (a.kind === "revenant") say(g, "Marr does not reach for anything. He only turns his head to you, as far as it still goes, and is gone.", "info");
					else if (!a.ally && a.kind !== "cleaner" && a.kind !== "egg") { g.kills++; fell(g, a.kind); }
					break;
				}
				if (!to) break;
				a.x = to.x; a.y = to.y;
			}
		}
		if (--w.t <= 0) { w.state = "rest"; w.t = SHUTS; cue(g, "bang", mid); say(g, "Steel shutters fall before the hole. The air comes back slowly."); }
		return;
	}
	if (--w.t > 1) cue(g, "gas", mid);
	if (w.t <= 0) { w.state = "idle"; w.done = true; bolt(g, w.room, false); say(g, "The doors of Flight Control unlock.", "good"); if (!g.over && g.marr?.said.includes("dead")) say(g, AFTER); }
}
/** The vault with a spring under its best piece: once that is taken there is just the time to walk out, or four turns behind a shut door in what the tanks hold. */
function fumes(g: Game, w: Works) {
	const l = g.level, p = g.p, r = roomOf(l, w), mid = { x: r.x + (r.w >> 1), y: r.y + (r.h >> 1) }, near = l.roomAt[idx(l, p.x, p.y)] === w.room, seen = near || visible(g, mid), doors = roomDoors(l, w.room);
	const count = () => { cue(g, "klaxon", mid); for (const d of doors) if (g.explored[idx(l, d.x, d.y)]) float(g, d, `SHUTS IN ${w.t}`, "info"); };
	if (w.state === "idle") {
		if (w.done || !w.prize || l.items.some(i => same(i, w.prize!))) return;
		w.done = true; w.state = "warn"; w.t = Math.max(LEAVE, ...doors.map(d => path(l, p, d, (x, y) => !coverAt(l, x, y)).length + 1)); count();
		say(g, "Something clicks where it lay. Behind the walls a pump starts, and the door begins to shut. Get out!", "bad");
	} else if (w.state === "warn") {
		if (--w.t > 0) return count();
		w.state = "on"; w.t = 0; bolt(g, w.room, true); if (seen) say(g, near ? "The door locks, with you inside. Green fumes come out of the walls!" : "The door locks. Behind it the fumes come in.", near ? "bad" : "good");
	} else if (w.state === "on") {
		bolt(g, w.room, true); w.now = w.t; cue(g, "gas", mid); douse(g, blown(l, w, w.t), "The fumes", 8, 15, 8);
		if (++w.t >= GASSED) { w.state = "rest"; bolt(g, w.room, false); if (seen) say(g, "The tanks are empty. The door unlocks.", "good"); }
	}
}
function works(g: Game) {
	const l = g.level, p = g.p, here = l.roomAt[idx(l, p.x, p.y)];
	delete p.grip; for (const a of l.actors) if (a.grip) delete a.grip;
	for (const w of l.works ?? []) {
		const r = roomOf(l, w), mid = { x: r.x + (r.w >> 1), y: r.y + (r.h >> 1) }, near = here === w.room, seen = near || visible(g, mid); delete w.now;
		if (w.kind === "spores") {
			const near = (q: Pos) => steps(p, q) <= 1 || burns(l, q.x, q.y) || l.actors.some(a => a.kind !== "camera" && a.kind !== "turret" && !a.down && !a.dormant && a.state !== "idle" && steps(a, q) <= 1);
			for (const q of (w.caps ?? []).filter(near)) pop(g, q);
		} else if (w.kind === "rain") {
			if (w.state === "rest") { if (--w.t <= 0) w.state = "idle"; continue; }
			if (w.state !== "on") continue;
			w.now = 1; cue(g, "rain", mid); const wet = (q: Pos) => l.roomAt[idx(l, q.x, q.y)] === w.room;
			// (what it puts out hisses)
			for (const q of [...(l.pools ?? []).filter(q => q.fire), ...l.cover.filter(c => c.lit)]) if (wet(q)) steam(g, q, 1);
			if (l.pools) l.pools = l.pools.filter(q => !wet(q)); if (l.spills) l.spills = l.spills.filter(q => !wet(q));
			for (const c of l.cover) if (c.lit && wet(c)) delete c.lit;
			if (--w.t <= 0) { w.state = "rest"; w.t = 10; delete w.now; if (seen) say(g, "The rain stops."); }
		} else if (w.kind === "bay") bay(g, w);
		else if (w.kind === "pane") pane(g, w);
		else if (w.kind === "fumes") fumes(g, w);
		else if (w.kind === "echo" || w.kind === "mirror" || w.kind === "gate") continue;
		else if (w.kind === "crane") {
			if (w.state === "idle" || --w.t > 0) { if (w.state === "warn") cue(g, "klaxon", w.mark!); continue; }
			if (w.state === "warn") drop(g, w);
			else if (w.state === "on") { l.cover = l.cover.filter(c => c.kind !== "container"); delete w.load; delete w.mark; w.state = "rest"; w.t = WINDS; if (seen) { cue(g, "roll", mid); say(g, "The crane takes the container up again."); } }
			else { w.state = "idle"; w.t = 0; delete w.mark; }
		}
		else
		if (w.kind === "burner") {
			if (w.state === "warn") {
				const cells = grating(l, w); w.state = w.auto ? "idle" : "rest"; w.t = w.auto ? BEAT - 1 : 2; cue(g, "burn", mid);
				for (const q of cells) if (!coverAt(l, q.x, q.y)) { light(g, q); setFire(l, q, 1); }
				for (const a of [...l.actors]) if (l.actors.includes(a) && cells.some(c => same(c, a)) && a.kind !== "camera") hurtActor(g, a, tough(a) ? HEAT.machine : HEAT.live * 2, 60);
				for (const m of [...l.mines ?? []]) if (cells.some(c => same(c, m))) blow(g, m);
				if (cells.some(c => same(c, p)) && g.over === "") hurtPlayer(g, p, "The burner", HEAT.live, 1, true);
			} else if ((w.auto || w.state === "rest") && --w.t <= 0) { if (w.auto) { w.state = "warn"; w.t = 1; } else w.state = "idle"; }
		} else if (w.kind === "wash") {
			if (w.state === "idle" && !w.done && near && roomDoors(l, w.room).every(d => steps(d, p) > 1)) {
				w.state = "on"; w.t = 0; bolt(g, w.room, true); cue(g, "klaxon", mid);
				say(g, "A calm voice: \"Please stand still. You will be clean in a moment.\" The doors lock.", "info");
			} else if (w.state === "on") {
				bolt(g, w.room, true); w.now = w.t; cue(g, "gas", mid);
				// (it only stings: nobody dies of it but what is alien)
				douse(g, blown(l, w, 1), "The wash", p.hp + p.shield > STING ? STING : 0, 25, STING);
				if (++w.t >= BURSTS) { w.state = "idle"; w.done = true; bolt(g, w.room, false); if (near) say(g, "\"Thank you. You are clean.\" The doors unlock.", "good"); }
			}
		} else {
			const alien = l.actors.some(a => WILD.has(a.kind) && l.roomAt[idx(l, a.x, a.y)] === w.room);
			if (w.state === "rest") { if (--w.t <= 0) { w.state = "idle"; w.t = 0; } }
			else if (w.state === "idle") {
				if (!alien || !(near || l.actors.some(a => WILD.has(a.kind) && hunting(a) && l.roomAt[idx(l, a.x, a.y)] === w.room))) continue;
				w.state = "warn"; w.t = LEAVE; cue(g, "klaxon", mid); for (const d of roomDoors(l, w.room)) if (g.explored[idx(l, d.x, d.y)]) float(g, d, `GAS IN ${LEAVE}`, "info");
				if (seen) say(g, `A calm voice: "Unknown life in ${r.name}. All staff, please leave the room. The doors lock in three."`, "bad");
			} else if (w.state === "warn") {
				if (!alien) { w.state = "rest"; w.t = 4; if (seen) say(g, "\"Nothing found. Thank you for your patience.\"", "good"); continue; }
				if (--w.t > 0) { cue(g, "klaxon", mid); for (const d of roomDoors(l, w.room)) if (g.explored[idx(l, d.x, d.y)]) float(g, d, `GAS IN ${w.t}`, "info"); if (seen) say(g, `"${w.t === 2 ? "Two" : "One"}."`, "warn"); }
				else { w.state = "on"; w.t = 0; bolt(g, w.room, true); if (seen) say(g, near ? "The doors lock, with you inside. Green gas comes out of the walls!" : "The doors lock. Behind them the gas comes in.", near ? "bad" : "good"); }
			} else {
				bolt(g, w.room, true); w.now = w.t; cue(g, "gas", mid); douse(g, blown(l, w, w.t), "The gas", 8, 15, 8);
				if (++w.t >= GASSED) { w.state = "rest"; w.t = REST; bolt(g, w.room, false); if (seen) say(g, "\"The room is safe again.\" The doors unlock.", "good"); }
			}
		}
	}
}

/** Something strikes a welded door, from the side of `from`. At last it falls out of its frame. */
function pound(g: Game, d: Door, dmg: number, from: Pos, delay = 0) {
	const l = g.level;
	if (!d.weld || !l.doors.includes(d)) return;
	// (the doors of Flight Control are thicker)
	{ const w = paneOf(l); if (w && dmg < d.weld && roomDoors(l, w.room).includes(d)) dmg = Math.ceil(dmg / 2); }
	d.weld -= dmg;
	// (you hear it from anywhere near, and see it on every door you know)
	cue(g, "bang", d); g.events.push({ type: "dust", at: { x: d.x, y: d.y }, from: { x: from.x, y: from.y }, hard: true, heavy: true, delay });
	if (d.weld > 0) { if (g.explored[idx(l, d.x, d.y)]) g.events.push({ type: "float", at: { x: d.x, y: d.y }, text: `DOOR ${d.weld}/${WELD}`, tone: "block", delay, hold: 1500 }); return; }
	unhinge(g, d, dirTo(from, d) as Dir, delay);
	if (g.explored[idx(l, d.x, d.y)]) say(g, "The welded door gives way.", "bad");
}
function unhinge(g: Game, door: Door, dir: Dir, delay: number) {
	const l = g.level, at = { x: door.x, y: door.y };
	l.doors.splice(l.doors.indexOf(door), 1); l.tiles[idx(l, door.x, door.y)] = FLOOR;
	(l.broken ??= []).push({ ...at, dir });
	g.events.push({ type: "boom", at, r: 0, delay }, { type: "impact", at, delay, kind: "door" });
}
const blastDoors = (g: Game, at: Pos, near: (q: Pos) => boolean, dmg: number, delay: number) => { for (const d of g.level.doors.filter(d => d.weld && near(d))) pound(g, d, dmg, at, delay); };

// ---------------------------------------------------------------- the player's turn

/** Does one action. Returns whether it took time. */
export function act(g: Game, a: Action): boolean {
	g.events = [];
	if (g.over) return false;
	const p = g.p;
	if (a.type === "lift") {
		const hatch = g.level.hatches?.find(q => same(q, p)); if (hatch) { g.over = "won"; g.ship = hatch.ship; say(g, hatch.ship === "marr" ? "The hatch shuts behind you without a sound." : "The hatch shuts. Somewhere under you the clamps let go.", "good"); return true; }
		const x = liftAt(g.level, p); if (x) ride(g, x); return false; }
	let used = false, moved = false;
	if (a.type === "move") { const r = move(g, a.dx, a.dy); used = r !== "no"; moved = r === "moved"; }
	else if (a.type === "wait") used = true;
	else if (a.type === "fire") used = fire(g, a);
	else if (a.type === "throw") used = throwIt(g, a.id, a);
	else if (a.type === "crane") used = send(g, a);
	else if (a.type === "weapon") {
		if (a.i === p.hand || !p.weapons[a.i]) return false;
		p.hand = a.i; used = true;
		say(g, `${label(p.weapons[a.i])} in hand. Switching took a turn.`);
	} else {
		if (!p.wares.includes(a.id)) return false;
		if (a.id === "aegis") p.auto = false; else g.half = false;
		if (p.on.includes(a.id)) { p.on = p.on.filter(id => id !== a.id); if (a.id === "aegis") p.hold = true; say(g, `${WARES[a.id].name} off.`); }
		else if (p.energy < WARES[a.id].drain) say(g, "Not enough energy.", "warn");
		else { p.on.push(a.id); say(g, `${WARES[a.id].name} on. ${WARES[a.id].help}`, "good"); }
		return false;
	}
	if (!used) return false;
	p.moved = moved; if (moved) tally(g).steps++;
	// (the cold gets into your joints: every second step takes twice as long)
	const slow = moved && isCold(g.level, p) && !g.over; if (slow && g.chill === undefined) say(g, "It is freezing in here. Every second step takes you twice as long, and them as well. Machines stop altogether.", "warn");
	if (slow) g.chill = !g.chill;
	if (g.marr?.now) g.marr.now.still = a.type === "wait" ? g.marr.now.still + 1 : 0;
	if (g.over) return true;
	look(g);
	// Surge: the others only move after every second action
	if (p.on.includes("surge") && !g.half) { g.half = true; return true; }
	g.half = false;
	endTurn(g);
	if (slow && !g.chill && !g.over) endTurn(g);
	return true;
}

function move(g: Game, dx: number, dy: number): "no" | "used" | "moved" {
	const l = g.level, p = g.p, to = { x: p.x + dx, y: p.y + dy };
	if ((!dx && !dy) || !inside(l, to.x, to.y)) return "no";
	p.dir = dirTo(p, to) as Dir;
	// (you step over a body, and nothing tells you that it is not quite one)
	const lying = actorAt(l, to.x, to.y), foe = lying?.down || lying?.still || lying?.kind === "cleaner" ? undefined : lying;
	if (foe && canCut(l, p.x, p.y, dx, dy)) {
		if (foe.ally) { say(g, "This sentry works for you."); return "no"; }
		// (first it is only switched off. Who wants it for himself walks into it once more: so the box is never spent by mistake)
		if (foe.kind === "turret" && p.overrides && foe.state === "off") {
			p.overrides--; Object.assign(foe, { ally: true, state: "idle", t: 0, goal: null }); float(g, foe, "YOURS", "info"); cue(g, "ally", foe);
			// (its siren calls all who can walk: a sentry is of use only where they come)
			for (const o of l.actors) if (!STILL.has(o.kind) && o.state !== "off" && !o.dormant && !o.down && !o.trance && o.state !== "aim") { o.goal = { x: foe.x, y: foe.y }; o.state = "hunt"; o.t = 0; }
			discover(g, "override.siren"); g.events.push({ type: "alarm" }); say(g, "You push the box into the sentry's back. It works for you now, and its siren calls everything on this deck.", "good");
			return "used";
		}
		if (foe.dormant) {
			l.actors.splice(l.actors.indexOf(foe), 1); cue(g, "off", foe); float(g, foe, "OFF", "info");
			say(g, "You pull the robot's cell. This one stays off.", "good"); discover(g, "robot.cell");
			if (!charge(g)) { l.items.push({ x: foe.x, y: foe.y, kind: "cell" }); say(g, "Your shield holds no more. You put the cell on the floor.", "info"); }
			return "used";
		}
		if (foe.kind === "turret" && foe.state !== "off" && behind(foe, p)) {
			foe.state = "off"; foe.goal = null; g.kills++; fell(g, foe.kind); float(g, foe, "OFF", "info"); cue(g, "off", foe);
			const his = l.actors.some(a => a.kind === "overseer"); say(g, p.overrides && !his ? "You tear the cable out of the sentry's back. It is off. Once more, and your override box makes it yours." : `You tear the cable out of the sentry's back. It is ${p.overrides ? "off" : "dead"}.`, "good"); discover(g, "turret.back");
			return "used";
		}
		const dmg = foe.kind === "turret" ? hitOnActor(g, foe, 8).dmg : 8;
		say(g, `You strike the ${called(foe)}: ${dmg}`, "good"); cue(g, "strike", foe);
		hurtActor(g, foe, dmg, 0);
		return "used";
	}
	if (leverAt(l, to)?.kind === "crane") { if (!dx) say(g, "The panel of the crane. Choose where the container is to fall."); return "no"; }
	if (leverAt(l, to) && !dx) { pull(g, to); return "used"; }
	if (tile(l, to.x, to.y) === WALL) return "no";
	if (!canCut(l, p.x, p.y, dx, dy)) { if (low(l, p.x, p.y) !== low(l, to.x, to.y)) say(g, low(l, p.x, p.y) ? "Too high to climb. Take a ladder." : "Too deep to jump. Take a ladder."); else if (tile(l, p.x, p.y) === DOOR || tile(l, to.x, to.y) === DOOR) say(g, "Through a door you can only go straight."); else say(g, "The corner is in the way."); return "no"; }
	const door = doorAt(l, to.x, to.y);
	if (door?.weld) { say(g, `You strike the welded door: 8. ${door.weld > 8 ? "The laser would cut it open." : ""}`.trim()); pound(g, door, 8, p); return "used"; }
	if (door?.sealed) {
		say(g, door.works ? "The doors stay shut until the room is done." : "Sealed, as long as something alien is in here with you.", "warn"); cue(g, "locked", to);
		g.events.push({ type: "float", at: { x: to.x, y: to.y }, text: "SEALED", tone: "info", delay: 0, hold: 1600 });
		return "no";
	}
	if (door?.lock) {
		const f = g.facts.find(f => f.color === door.lock)!;
		if (!p.cards.includes(door.lock)) {
			say(g, `Locked. You need the ${door.lock} card${f.card ? `: it should be in ${where(g, f.card)}` : ""}.`, "warn"); cue(g, "locked", to);
			g.events.push({ type: "float", at: { x: to.x, y: to.y }, text: `Needs the ${door.lock} card`, tone: "info", delay: 0, hold: 2600 });
			return "no";
		}
		say(g, `The ${door.lock} card opens the lock.`, "good"); cue(g, "unlock", to);
		// the orange card opens every vault, the others one lock each
		// (and that of the freight lift is one too many: the other violet one is still there)
		if (!door.wide) f.opened = door.lock !== "orange";
		f.doors = f.doors.filter(d => d.deck !== g.deck); for (const q of leaves(l, door)) q.lock = null;
		if (door.wide) { const other = l.doors.find(d => d.lock === f.color && g.explored[idx(l, d.x, d.y)]); if (other) noteDoor(g, f.color, { room: doorRoom(l, other), deck: g.deck }); }
	}
	if (same(l.terminal, to)) {
		if (l.terminal.used) { say(g, "The console is burnt out."); return "no"; }
		l.terminal.used = true;
		// (burnt out, they smoke for a while. A sentry that is yours has its own box, and hears nothing of it)
		const n = { camera: 0, turret: 0 }, hisRoom = l.actors.filter(a => a.kind === "overseer" && !a.visit).map(a => l.roomAt[idx(l, a.x, a.y)]), his = (a: Actor) => a.kind === "turret" && hisRoom.includes(l.roomAt[idx(l, a.x, a.y)]), held = l.actors.filter(a => his(a) && a.state !== "off" && !a.ally).length;
		for (const a of l.actors) if ((a.kind === "camera" || a.kind === "turret") && a.state !== "off" && !a.ally && !his(a)) {
			a.state = "off"; a.t = 0; a.goal = null; delete a.stun; n[a.kind]++; const q = drawnAt(a); (l.smoulder ??= []).push({ x: q.x, y: q.y, up: a.kind === "camera" ? 0.85 : 0.5, t: SMOULDERS + a.id % 4 });
			if (visible(g, a)) { float(g, a, "OFF", "info"); g.events.push({ type: "boom", at: q, r: 0, delay: 60, hue: "emp" }); }
		}
		g.suspicion = 0; cue(g, "console", to);
		const some = [n.camera ? `${n.camera} camera${n.camera > 1 ? "s" : ""}` : "", n.turret ? `${n.turret} sentr${n.turret > 1 ? "ies" : "y"}` : ""].filter(Boolean).join(" and ");
		say(g, `You overload the lines of this deck. ${some ? `${some[0].toUpperCase()}${some.slice(1)} burn${n.camera + n.turret > 1 ? "" : "s"} out.` : "Nothing was left on them."}${held ? ` ${held > 1 ? `${held} sentries do` : "One sentry does"} not answer: somebody else holds ${held > 1 ? "them" : "it"}.` : ""}`, "good");
		return "used";
	}
	const cover = coverAt(l, to.x, to.y);
	const locker = cover && l.works?.find(w => w.box && same(w.box, to));
	if (locker) { box(g, locker); return "used"; }
	// (what has wheels, and a single drum, goes ahead of you)
	if (cover?.kind === "wheelchair" || cover?.kind === "barrel") {
		// it rolls: cover you can take along
		const on = { x: cover.x + dx, y: cover.y + dy };
		if (!free(g, on.x, on.y) || tile(l, on.x, on.y) !== FLOOR || l.items.some(i => same(i, on)) || !canCut(l, cover.x, cover.y, dx, dy)) { say(g, `The ${nameOfCover(cover.kind)} is stuck. Shoot it, or push it from another side.`); return "no"; }
		Object.assign(cover, on);
		cover.dir = dirTo(p, on) as Dir; cue(g, "roll", on);
	} else if (cover?.over) {
		cover.hand = (cover.hand ?? 0) + 1; cue(g, "roll", cover); float(g, cover, `${cover.hand}/${WHEEL}`, "info");
		if (cover.hand < WHEEL) say(g, `You turn the wheel of the generator. ${WHEEL - cover.hand} more.`, "good");
		else {
			delete cover.over; delete cover.hand; g.saved = (g.saved ?? 0) + 1; p.energy = p.maxEnergy;
			say(g, "The howling dies down, and the flames with it. What was too much for the generator is just right for your flight implant: energy full.", "good"); cue(g, "off", cover);
		}
		return "used";
	} else if (cover?.loot) { spill(g, cover); return "used"; }
	else if (cover && HOLDS.has(cover.kind)) { say(g, `You look into the ${nameOfCover(cover.kind)}: nothing that would help you. It is good cover.`); return "no"; }
	else if (cover) { say(g, `A ${nameOfCover(cover.kind)} is in the way. ${cover.kind === "pillar" ? "It holds the ceiling up: good cover." : cover.fixed ? "It is bolted down: good cover." : "Shoot it, or use it as cover."}`); return "no"; }
	if (door) { if (!door.open) cue(g, "door", to); for (const q of leaves(l, door)) q.open = 3; delete door.held; }
	if (wades(l, to)) cue(g, "splash", to);
	if (spilled(l, to) && !spilled(l, p)) say(g, "You stand in fuel. One shot at you, and it burns.", "warn");
	// (the cleaning robot makes room: you change places)
	if (lying?.kind === "cleaner") { lying.x = p.x; lying.y = p.y; cue(g, "roll", lying); }
	// (so do the husks that stand still since Marr fell: they worked here)
	if (lying?.still) { lying.dir = dirTo(p, lying) as Dir; lying.x = p.x; lying.y = p.y; if (!g.polite) { g.polite = true; say(g, "He makes room for you, the way one does in a narrow corridor. There is still a name on his badge."); } }
	p.x = to.x; p.y = to.y;
	// (your own trap: you take it up again)
	const mine = l.mines?.find(m => same(m, p));
	if (mine) { l.mines!.splice(l.mines!.indexOf(mine), 1); for (const id of mine.ids) gain(p, id, 1); say(g, mine.ids.length > 1 ? "You take your grenades up again." : "You take your grenade up again."); cue(g, "pickup", p); }
	pickUp(g);
	trap(g); stir(g);
	{ const w = l.works?.find(w => w.gate && same(w.gate, p)); if (w && !w.done && !l.terminal.used && armedWith(p)) { say(g, "The gate finds metal on you, and screams.", "bad"); alarm(g); } }
	if (l.pod && same(p, l.pod)) { g.over = "won"; say(g, "The shuttle drops away from the station. Behind your eyes somebody whistles.", "good"); }
	const lift = liftAt(l, p);
	if (lift) { ride(g, lift); return "no"; } // the other deck starts with your turn
	return "moved";
}

/** One comes out of a duct: into the nearest free cell, burning or not, but not right beside you. */
function emerge(g: Game, t: Trap, v: Pos, hunting: boolean): boolean {
	const l = g.level, d = flood(l, v, (x, y) => tile(l, x, y) !== DOOR && !coverAt(l, x, y));
	let best = -1;
	d.forEach((n, k) => { if (n >= 0 && n < 5 && (best < 0 || n < d[best]) && vacant(g, k % l.w, Math.floor(k / l.w)) && steps({ x: k % l.w, y: Math.floor(k / l.w) }, g.p) > 1) best = k; });
	if (best < 0) return false;
	if (l.pools?.some(q => q.fire && q.x === best % l.w && q.y === Math.floor(best / l.w)) && visible(g, { x: best % l.w, y: Math.floor(best / l.w) })) discover(g, "napalm.vent");
	add(g, t.kind, { x: best % l.w, y: Math.floor(best / l.w) }, hunting ? { x: g.p.x, y: g.p.y } : null);
	return true;
}
/** What still comes out of a burst duct. */
function pour(g: Game) {
	for (const t of g.level.traps ?? []) {
		// from hard on the nest behind the wall is a big one: for ten turns more of them may come, and only then is it empty
		if (!t.more) continue;
		t.more--;
		const nightmare = g.hard === 3, n = withRng(g, r => r.next() < (nightmare ? 0.75 : 0.45) ? 1 + Number(nightmare && r.next() < 0.5) : 0);
		let out = 0;
		for (let i = 0; i < n; i++) out += Number(emerge(g, t, withRng(g, r => r.pick(t.vents)), true));
		if (out) { cue(g, "scratch", t.vents[0]); if (t.vents.some(v => visible(g, v))) say(g, out > 1 ? "Two more squeeze out of the open duct!" : "Another one squeezes out of the open duct!", "bad"); }
	}
}
const openDuct = (l: Level, t: Trap) => { for (const r of l.remains ?? []) if (r.kind === "vent" && t.vents.some(v => same(v, r))) r.kind = "vent_open"; };
/** A shot or a blast at a loose grating: who lives behind it comes out now, while you are far away. If nobody does, it is bent, and shut for good (in the choir only for a while). */
function knock(g: Game, t: Trap, v: Pos) {
	const l = g.level;
	cue(g, "bang", v);
	if (t.n && !t.sprung) {
		t.sprung = true; openDuct(l, t);
		for (let i = 0; i < t.n; i++) emerge(g, t, t.vents[i % t.vents.length], true);
		if ((g.hard ?? 1) > 1 && !t.few) t.more = 10;
		say(g, "That woke what lives in the duct. It comes out!", "bad"); cue(g, "vent", v);
		return;
	}
	t.sprung = true; t.shut = g.turn;
	for (const r of l.remains ?? []) if (r.kind === "vent" && same(r, v)) r.kind = "vent_shut";
	say(g, g.choir ? "It rings hollow. The grating is bent shut, for now." : "It rings hollow. The grating is bent shut: nothing gets out of it any more.", "good");
}
/** Whenever you come past a grating that nobody has bent shut, there may be somebody in it this time. */
const LURKS = [0.03, 0.05, 0.08, 0.12, 0.12], LURKS_MOST = 2, LURKS_REST = 40, BENT = 100;
function lurk(g: Game, t: Trap) {
	const l = g.level, p = g.p, far = steps(p, t), came = far <= 2 && !t.near && l.roomAt[idx(l, p.x, p.y)] === t.room;
	if (t.shut !== undefined && g.choir && g.turn - t.shut >= BENT && far > 4) { delete t.shut; for (const r of l.remains ?? []) if (r.kind === "vent_shut" && t.vents.some(v => same(v, r))) r.kind = "vent"; }
	if (far <= 2) t.near = true; else if (far > 3) delete t.near;
	if (!came || !t.sprung || !grateAt(l, t.vents[0]) || g.turn - (t.last ?? 0) < LURKS_REST || (l.lurks ?? 0) >= LURKS_MOST) return;
	if (withRng(g, r => r.next()) >= LURKS[tierOf(g)]) return;
	l.lurks = (l.lurks ?? 0) + 1; openDuct(l, t);
	const n = 1 + withRng(g, r => r.int([1, 1, 2, 3, 3][tierOf(g)])); for (let i = 0; i < n; i++) emerge(g, t, t.vents[0], false);
	say(g, "The grating bursts out of the wall. This time there was somebody in it!", "bad"); cue(g, "vent", t.vents[0]);
}
/** Gratings: first you hear them, then you see what it was. */
function trap(g: Game) {
	const l = g.level, p = g.p;
	for (const t of l.traps ?? []) {
		if (t.duct) lurk(g, t);
		if (t.sprung || l.roomAt[idx(l, p.x, p.y)] !== t.room) continue;
		if (!t.heard && !t.duct) { t.heard = true; say(g, "Something scratches behind the gratings.", "warn"); cue(g, "scratch", t.vents[0]); }
		if (steps(p, t) > 2) continue;
		t.sprung = true;
		if (!t.n) { t.last = g.turn; say(g, "Something scratches along the duct, and moves on."); cue(g, "rustle", t); continue; }
		openDuct(l, t);
		for (let i = 0; i < t.n; i++) emerge(g, t, t.vents[i % t.vents.length], false);
		if ((g.hard ?? 1) > 1 && !t.few) t.more = 10;
		// (they land, and see you: that takes them this turn)
		say(g, t.duct ? "A grating bursts out of the wall!" : "The gratings burst out of the wall!", "bad"); cue(g, "vent", t.vents[0]);
	}
}
const gain = (p: Game["p"], id: GrenadeId, n: number) => { (p.grenades ??= {})[id] = (p.grenades[id] ?? 0) + n; };
/** Shells in a whole packet. */
export const SHELLS = 6;
/** A power cell, used up. No: your shield holds no more. */
function charge(g: Game): boolean {
	const p = g.p, full = 2 * p.maxShield; if (p.shield >= full) return false;
	p.shield = Math.min(full, Math.max(p.shield, p.maxShield) + p.maxShield / 2); p.energy = p.maxEnergy; float(g, p, "OVERCHARGED", "info");
	say(g, `Power cell: energy full, and the shield charged to ${p.shield}. What is over ${p.maxShield} does not come back once it is shot away.`, "good"); return true;
}
function pickUp(g: Game) {
	const l = g.level, p = g.p;
	for (const it of l.items.filter(i => same(i, p))) {
		let left = "";
		if (it.kind === "card") {
			if (it.color === "white" && l.actors.some(a => a.kind === "overseer")) { say(g, "The white card is bound to the Overseer. It stays here as long as he stands.", "warn"); for (const a of l.actors) if (a.kind === "overseer" && a.state === "idle") { a.state = "hunt"; a.goal = { x: p.x, y: p.y }; } continue; }
			p.cards.push(it.color);
			if (it.color === "white" && l.hatches) { const f = g.facts.find(f => f.color === "white"); if (f) f.have = true; say(g, "You take the white card out of his hand.", "good"); const w = paneOf(l); if (w?.body && !w.done) w.t = 2; }
			else {
			const f = g.facts.find(f => f.color === it.color)!, door = f.doors[0];
			f.have = true;
			say(g, `${COLOR_NAME[it.color]} card. ${it.color === "orange" ? "It opens the vaults" : "Its lock"}${door ? `${it.color === "orange" ? ", one of them" : " is"} at ${where(g, door)}` : it.color === "orange" ? "" : " is somewhere you have not been"}.`, "good");
			}
		} else if (it.kind === "weapon") {
			const old = p.weapons.find(w => w.id === it.id), def = WEAPONS[it.id];
			if (old) {
				const before = weaponDamage(old);
				old.mk = Math.max(old.mk, it.mk); old.ammo = holds(old);
				say(g, weaponDamage(old) > before ? `${label(old)}: damage ${before} -> ${weaponDamage(old)}.` : `${def.name}: no better than yours, but full.`, "good");
			} else {
				p.weapons.push({ id: it.id, mk: it.mk, ammo: 0 }); p.weapons.at(-1)!.ammo = holds(p.weapons.at(-1)!);
				say(g, `${label(p.weapons[p.weapons.length - 1])}. ${def.pick} Key ${p.weapons.length}.`, "good");
			}
		} else if (it.kind === "ware") {
			p.wares.push(it.id);
			say(g, `Wetware: ${WARES[it.id].name}. ${WARES[it.id].pick} Key ${it.id === "aegis" ? "Q" : "E"}.`, "good");
		} else if (it.kind === "plate") {
			p.maxHp += 10; p.hp += 10; float(g, p, "+10", "info"); say(g, "Bone plating: 10 more health, for good.", "good");
		} else if (it.kind === "grenade") {
			gain(p, it.id, it.n); say(g, `${GRENADES[it.id].name} grenade${it.n > 1 ? ` x${it.n}` : ""}. ${GRENADES[it.id].pick}`, "good");
		} else if (it.kind === "override") {
			p.overrides = (p.overrides ?? 0) + 1; say(g, "Override box. Switch a sentry off, walk into it once more, and it is yours.", "good");
		} else if (it.kind === "med") {
			if (p.hp === p.maxHp) left = "You are in full health. The medkit stays here.";
			else { const n = Math.min(20, p.maxHp - p.hp); p.hp += n; float(g, p, `+${n}`, "info"); say(g, `Medkit: health +${n}.`, "good"); }
		} else if (it.kind === "shells") {
			const w = p.weapons.find(w => w.id === "shotgun");
			if (!w || w.ammo === WEAPONS.shotgun.max) left = w ? "The shotgun is full. The shells stay here." : "Shells, but no shotgun yet. They stay here.";
			else { const has = it.n ?? SHELLS, n = Math.min(has, WEAPONS.shotgun.max - w.ammo); w.ammo += n; if (n < has) { it.n = has - n; left = `Shells +${n}. The shotgun is full, ${has - n} stay here.`; } else say(g, `Shells +${n}.`, "good"); }
		} else if (it.kind === "cell") {
			if (!charge(g)) left = "Your shield holds no more. The power cell stays here.";
		} else {
			g.logs.push({ title: it.title, text: it.text, deck: l.name, at: g.turn });
			if (it.clue) { const f = g.facts.find(f => f.color === it.clue!.color)!; f.card = it.clue.card; noteDoor(g, it.clue.color, it.clue.door); }
			say(g, `${it.title}: "${it.text}"`);
		}
		if (left) say(g, left); else { l.items.splice(l.items.indexOf(it), 1); tally(g).picked++; cue(g, it.kind === "card" ? "card" : it.kind === "log" ? it.clue ? "log" : "page" : "pickup", p); }
	}
}

// ---------------------------------------------------------------- the others

function endTurn(g: Game) {
	const l = g.level, p = g.p;
	g.turn++; tally(g).decks[g.deck]++;
	if (g.over === "") blaze(g);
	fuses(g);
	boil(g);
	runOut(g);
	if (l.pools) {
		if (l.pools.some(q => !q.fire && same(q, p)) && g.over === "") hurtPlayer(g, p, "Acid", ACID, 1, true);
		for (const q of l.pools) if (q.fire && q.t <= 1) mark(l, q, "burn", 1.25);
		l.pools = l.pools.filter(q => --q.t > 0);
	}
	if (l.clouds) l.clouds = l.clouds.filter(q => --q.t > 0);
	if (l.smoulder) l.smoulder = l.smoulder.filter(q => --q.t > 0);
	if (l.clouds?.length && !knows(g, "smoke.eyes") && l.actors.some(a => (a.kind === "camera" || a.kind === "turret") && !a.ally && a.state !== "off" && !a.stun && visible(g, a) && Math.hypot(a.x - p.x, a.y - p.y) <= rangeOf(l, a) && inCone(a, a.dir, p, a.kind === "camera" ? CAMERA_ARC : TURRET_ARC) && clear(l, a, p) && !sees(l, a, p))) discover(g, "smoke.eyes");
	// (you may have stepped away from a trap with one of them beside it)
	if (l.mines?.length) for (const a of [...l.actors]) if (l.actors.includes(a) && g.over === "") tread(g, a);
	const cold = new Set(coldRooms(l).map(r => r.id));
	for (const a of [...l.actors]) if (l.actors.includes(a) && g.over === "") {
		if (a.visit) { visit(g, a); continue; }
		if (a.stun) { if (!--a.stun) delete a.frozen; continue; }
		if (a.reels) { delete a.reels; delete a.mark; if (a.state === "aim") a.state = "hunt"; continue; }
		if (cold.size && a.kind !== "camera" && a.kind !== "turret" && a.kind !== "egg") {
			const machine = !!ENEMIES[a.kind].machine || a.kind === "mender";
			if (!cold.has(l.roomAt[idx(l, a.x, a.y)])) { if (a.chill) a.chill = 0; }
			// (thawed, it has a few turns to get out)
			else if (machine) { if (!a.dormant && (a.chill = (a.chill ?? 0) + 1) >= 2) { a.stun = 4; a.frozen = true; a.chill = -3; delete a.mark; if (a.state === "aim") a.state = "hunt"; float(g, a, "FROZEN", "info"); cue(g, "freeze", a); continue; } }
			else if ((g.turn + a.id) % 2 && a.state !== "aim") continue;
		}
		if (a.kind === "camera") camera(g, a);
		else if (a.kind === "turret") (a.ally ? ally : turret)(g, a);
		else if (a.kind === "egg") egg(g, a);
		else {
			// (a crawler is quick: it goes two cells, but does not bite at the end of them. From Hard on it goes one and bites)
			const quick = a.kind === "crawler" && a.state === "hunt" && (g.hard ?? 1) > 0 && steps(a, p) > 1;
			// (a skitter steps and bites: nobody walks away from it. On Calm it does one or the other)
			const snaps = a.kind === "skitter" && a.state === "hunt" && tierOf(g) > 0 && steps(a, p) === 2;
			walker(g, a);
			if (snaps && l.actors.includes(a) && g.over === "" && strikes(g, a) && steps(a, p) === 1) { tread(g, a); if (l.actors.includes(a) && burns(l, a.x, a.y)) scorch(g, a); if (l.actors.includes(a)) walker(g, a); }
			if (quick && l.actors.includes(a) && g.over === "" && (steps(a, p) > 1 || tierOf(g) >= HARDER)) { tread(g, a); if (l.actors.includes(a) && burns(l, a.x, a.y)) scorch(g, a); if (l.actors.includes(a)) walker(g, a); }
		}
		tread(g, a);
	}
	for (const w of l.works ?? []) if (w.through !== undefined && !l.actors.some(a => a.id === w.through && same(a, w.gate!))) delete w.through;
	if (!l.actors.some(a => a.kind === "camera" && a.state !== "off" && !a.stun && cameraSees(g, a))) g.suspicion = 0;
	for (const d of l.doors) if (d.open && !same(d, p) && !actorAt(l, d.x, d.y) && !bodyIn(l, d)) {
		// (one of them went through: it stays open for those right behind him)
		if (d.held && l.actors.some(a => hunting(a) && !ENEMIES[a.kind].opens && steps(a, d) <= 2 && a.goal && !l.actors.some(o => o !== a && steps(o, d) < steps(a, d) && hunting(o)))) continue;
		if (!--d.open) delete d.held;
	}
	seal(g); if (g.over === "") works(g); coming(g); visits(g); pour(g);
	if (g.alarm && !--g.alarm) say(g, "The alarm dies down.");

	const calm = !threats(g).length;
	if (calm) p.hold = false;
	if (p.auto && p.on.includes("aegis") && calm && p.calm > 1) { p.on = p.on.filter(id => id !== "aegis"); p.auto = false; say(g, "Aegis switches itself off."); }
	const due = mends(g), fed = !due && !p.breath && feeds(g), energy = p.energy; let pays = due && energy > 0;
	// (in a vacuum the implant has no more than what is in it: nothing comes back until there is air)
	const air = !p.breath; delete p.breath; if (!air) pays = false;
	if (p.on.length) {
		for (const id of p.on) p.energy = Math.max(0, p.energy - WARES[id].drain); pays &&= p.energy > 0;
		// (what takes the most goes first)
		for (const id of [...p.on].sort((a, b) => WARES[b].drain - WARES[a].drain)) if (p.energy < p.on.reduce((n, id) => n + WARES[id].drain, 0)) { say(g, `Out of energy: ${WARES[id].name} switches off.`, "warn"); p.on = p.on.filter(o => o !== id); }
	} else if (!pays && air) p.energy = fed ? Math.max(0, p.energy - LASER_TAKES) : Math.min(p.maxEnergy, p.energy + 1);
	if (pays) { if (p.calm + 1 === shieldWait(g)) cue(g, "shield", p); p.energy--; p.shield = Math.min(p.maxShield, p.shield + 4); }
	p.calm++;
	// (a turn without a shot puts a round back into the pistol, whichever weapon it was)
	const gun = p.weapons.find(w => w.id === "pistol"); if (gun && !g.fired) gun.ammo = Math.min(holds(gun), gun.ammo + 1); g.fired = false;
	const laser = p.weapons.find(w => w.id === "laser");
	if (laser && laser.ammo < holds(laser)) { p.calmLaser = Math.max(0, (p.calmLaser || LASER_TURNS) - (fed ? gulp(energy) : 1)); if (!p.calmLaser) laser.ammo++; } else p.calmLaser = 0;
	look(g);
	overloads(g);
	overhead(g);
}

export const cameraSees = (g: Game, a: Actor) => Math.hypot(a.x - g.p.x, a.y - g.p.y) <= rangeOf(g.level, a) && inCone(a, a.dir, g.p, CAMERA_ARC) && sees(g.level, a, g.p);
function camera(g: Game, a: Actor) {
	if (a.state === "off") return;
	if (cameraSees(g, a)) {
		if (++g.suspicion === 1) { float(g, a, "?", "info"); cue(g, "seen", a); say(g, "A camera has you in its light. Move!", "warn"); }
		else if (!g.alarm) alarm(g);
		else g.alarm = Math.max(g.alarm, 15);
		return; // it stays on you
	}
	// sweep: left, middle, right, middle, two turns each
	a.t = (a.t + 1) % 8;
	a.dir = ((a.home + [-1, 0, 1, 0][a.t >> 1] + 8) % 8) as Dir;
}
/** They all come to where it was raised, and nobody tells them where you go from there: you can get away from it. */
function alarm(g: Game, at: Pos = g.p) {
	const l = g.level, room = l.rooms.find(r => r.id === l.roomAt[idx(l, at.x, at.y)]);
	g.alarm = 20; tally(g).alarms++;
	g.events.push({ type: "alarm" });
	// (the Ship Bay is too big for that: only who is near hears it, and nobody climbs out of a hangar for it)
	const hears = (a: Actor) => !paneOf(l) || (steps(a, at) <= 14 && !a.trance && !l.rooms[l.roomAt[idx(l, a.x, a.y)]]?.name.startsWith("Hangar"));
	say(g, `ALARM! ${paneOf(l) ? "Everything near" : "Everything on this deck"} is on its way to ${room ? room.name : "this place"}.`, "bad");
	const near = l.actors.filter(a => a.dormant && steps(a, at) <= 12).sort((a, b) => steps(a, at) - steps(b, at)).slice(0, 2);
	start(g, a => near.includes(a));
	for (const a of l.actors) if (!STILL.has(a.kind) && a.state !== "off" && hears(a)) { a.goal = { x: at.x, y: at.y }; if (a.state === "idle") a.state = "hunt"; }
	if ((l.alarms = (l.alarms ?? 0) + 1) <= [1, 2, 4, 6][g.hard ?? 1]) summon(g, (g.hard ?? 1) > 1 && g.deck ? squad(g) : PATROL[g.deck], at);
}

/**
 * Sees only its cone, which it swings to and fro. Aims for a turn, fires three shots at where you are, then cools
 * and cannot turn: the time to get behind it.
 */
function turret(g: Game, a: Actor) {
	if (a.state === "off") return;
	const near = Math.hypot(a.x - g.p.x, a.y - g.p.y) <= rangeOf(g.level, a) + 0.5 && sees(g.level, a, g.p), { name, dmg } = ENEMIES.turret;
	// (while it aims it turns after you: one step to the side is not enough)
	if (a.state === "aim" && near && g.hard !== 0) turn(a, dirTo(a, g.p));
	const spots = near && inCone(a, a.dir, g.p, TURRET_ARC), aims = () => { a.state = "aim"; a.goal = { x: g.p.x, y: g.p.y }; float(g, a, "AIMING", "info"); cue(g, "aim", a); };
	if (a.state === "aim") fires(spots);
	else if (a.state === "cool") { if (--a.t <= 0) { if (spots && (g.hard ?? 1) > 1) aims(); else { a.state = "idle"; a.t = 4; } } }
	else if (spots) aims();
	else if (a.goal && a.t-- > 0) turn(a, dirTo(a, a.goal)); // where it last knew you
	else {
		// (it does not look at a wall: where there is nothing to see that way, it stays on the middle)
		const l = g.level, to = (a.home + [-1, 0, 1, 0][Math.floor((g.turn + a.id) / 3) % 4] + 8) % 8, [dx, dy] = DIRS[to];
		a.goal = null; a.t = 0; turn(a, opaque(l, a.x + dx, a.y + dy) || opaque(l, a.x + 2 * dx, a.y + 2 * dy) ? a.home : to);
	}
	function fires(spots: boolean) {
		a.state = "cool"; a.t = TURRET_COOLS + Number(g.hard === 0) - (leaderOf(g, a) ? 1 : 0);
		const at = spots ? g.p : a.goal!;
		for (let n = 0; n < 3; n++) g.events.push({ type: "shot", from: { x: a.x, y: a.y }, to: { x: at.x, y: at.y }, by: "bullet", delay: n * 110 });
		if (spots) { hurtPlayer(g, a, name, dmg, 3); a.goal = { x: g.p.x, y: g.p.y }; }
		else {
			say(g, "The sentry turret fires at where you were.", "good");
			for (const c of line(a, at).slice(1, -1).map(c => coverAt(g.level, c.x, c.y)).filter(c => !!c).slice(-1)) damageCover(g, c, coverCost(dmg) * 3, 90);
		}
	}
}
/** A sentry that was turned: fires at whatever is nearest and against you, all round. */
/** One of his own stands before the muzzle: a step to the side, if that helps. Now and then he does not care. */
function aside(g: Game, a: Actor): boolean {
	const l = g.level, p = g.p;
	if (!bodies(l, a, p).length || withRng(g, r => r.next()) < 0.35) return false;
	const c = DIRS.map(([dx, dy]) => ({ x: a.x + dx, y: a.y + dy, dx, dy })).find(c => free(g, c.x, c.y) && tile(l, c.x, c.y) === FLOOR && canCut(l, a.x, a.y, c.dx, c.dy) && sees(l, c, p) && !bodies(l, c, p).length);
	if (!c) return false;
	a.x = c.x; a.y = c.y; a.dir = dirTo(a, p) as Dir;
	return true;
}
function ally(g: Game, a: Actor) {
	const l = g.level;
	if (a.state === "cool") { if (--a.t <= 0) a.state = "idle"; return; }
	const foe = l.actors.filter(o => o !== a && !o.ally && o.kind !== "camera" && o.kind !== "egg" && o.kind !== "cleaner" && o.state !== "off" && Math.hypot(o.x - a.x, o.y - a.y) <= rangeOf(l, a) && sees(l, a, o)).sort((b, c) => steps(b, a) - steps(c, a))[0];
	if (!foe) return turn(a, (a.home + [-1, 0, 1, 0][Math.floor((g.turn + a.id) / 3) % 4] + 8) % 8);
	const to = dirTo(a, foe);
	turn(a, to); turn(a, to);
	if (!inCone(a, a.dir, foe, TURRET_ARC)) return;
	const { shots, dmg } = ENEMIES.turret;
	for (let n = 0; n < shots; n++) g.events.push({ type: "shot", from: { x: a.x, y: a.y }, to: { x: foe.x, y: foe.y }, by: "ally", delay: n * 110 });
	a.state = "cool"; a.t = 2;
	hurtActor(g, foe, shots * dmg, 90);
}
/** Waits for a queen. */
function egg(g: Game, a: Actor) {
	if (a.state !== "aim" || --a.t > 0) return;
	const l = g.level;
	l.actors.splice(l.actors.indexOf(a), 1);
	add(g, "crawler", a, { x: g.p.x, y: g.p.y }); g.events.push({ type: "boom", at: { x: a.x, y: a.y }, r: 0, delay: 0 }); cue(g, "bite", a, "crawler");
}
/** On some decks the doors of a room lock while you are in it with something alien. */
function seal(g: Game) {
	const l = g.level, p = g.p, at = l.roomAt[idx(l, p.x, p.y)];
	if (!l.seal) return;
	const held = at >= 0 && !l.terminal.used && l.actors.some(a => WILD.has(a.kind) && l.roomAt[idx(l, a.x, a.y)] === at);
	let shut: Pos | null = null, freed: Pos | null = null;
	for (const d of l.doors) {
		const on = held && !d.lift && !d.lock && !d.dead && !d.weld && !actorAt(l, d.x, d.y) && [[0, 1], [0, -1], [1, 0], [-1, 0]].some(([dx, dy]) => inside(l, d.x + dx, d.y + dy) && l.roomAt[idx(l, d.x + dx, d.y + dy)] === at);
		if (on && !d.sealed) { clearWay(l, d); d.sealed = true; d.open = 0; shut = d; } else if (!on && d.sealed && !d.works) { delete d.sealed; freed = d; }
	}
	if (shut) { say(g, "A calm voice: \"Biological hazard contained. Human casualties are within the plan.\" The doors lock.", "bad"); cue(g, "seal", shut); }
	else if (freed && !held) { say(g, "\"Containment lifted.\" The doors unlock.", "good"); cue(g, "unlock", freed); }
}
function turn(a: Actor, to: number) { const d = (to - a.dir + 8) % 8; if (d) a.dir = ((a.dir + (d <= 4 ? 1 : 7)) % 8) as Dir; }

const vacant = (g: Game, x: number, y: number) => tile(g.level, x, y) !== WALL && !coverAt(g.level, x, y) && !actorAt(g.level, x, y) && !(g.p.x === x && g.p.y === y) && !same(g.level.terminal, { x, y }) && !doorAt(g.level, x, y)?.lock && !doorAt(g.level, x, y)?.sealed && !doorAt(g.level, x, y)?.weld;
const free = (g: Game, x: number, y: number) => vacant(g, x, y) && !burns(g.level, x, y);
/** Who gets through what: beasts and charges need an open door, the crew and the robots open doors, brutes break doors and cover. */
/** (the door of a lift opens by itself, for whatever stands in front of it) */
function canPass(g: Game, a: Actor, x: number, y: number, breaks = false): boolean {
	const l = g.level, d = doorAt(l, x, y);
	if (d?.lock || (d && !d.open && !d.lift && !ENEMIES[a.kind].opens) || same(l.terminal, { x, y })) return false;
	if (d?.weld && !breaks) return false;
	if (d?.sealed && a.kind !== "brute") return false;
	if (WHEELS.has(a.kind) && low(l, x, y) !== low(l, a.x, a.y)) return false; // (a brute goes over the edge: see walker)
	const c = coverAt(l, x, y);
	return !c || (a.kind === "brute" && !c.fixed);
}
/** After you, on its feet and in its senses. */
const hunting = (a: Actor) => !STILL.has(a.kind) && a.kind !== "cleaner" && a.kind !== "mender" && !a.ally && !a.down && !a.dormant && !a.trance && !a.stun && (a.state === "hunt" || a.state === "move" || a.state === "aim");
/** Fuel or acid underfoot. */
const wades = (l: Level, q: Pos) => spilled(l, q) || !!l.pools?.some(o => !o.fire && same(o, q));
/** Where one alone stops all the others: in a door, right before one, and in a passage. */
const narrow = (l: Level, q: Pos) => tile(l, q.x, q.y) !== FLOOR || l.roomAt[idx(l, q.x, q.y)] < 0 || SIDES.some(([dx, dy]) => tile(l, q.x + dx, q.y + dy) === DOOR);
/** Who leads and is shot at stops leading and fights, until nothing has hit him for so many turns. Those behind him wait for it: they do not go round. */
const FIGHTS = 3, fights = (g: Game, a: Actor) => a.stung !== undefined && g.turn - a.stung <= FIGHTS;
/** He knows that he is followed: so he does not stop in the door to shoot or bite, but goes in and a step aside. Returns whether he did. */
function makeWay(g: Game, a: Actor, later = false): boolean {
	const l = g.level, p = g.p, room = l.roomAt[idx(l, p.x, p.y)];
	if (fights(g, a) || room < 0 || !narrow(l, a) || low(l, p.x, p.y) !== low(l, a.x, a.y)) return false;
	if (!l.actors.some(o => o !== a && hunting(o) && steps(o, a) <= 2 && !(sees(l, o, p) && !narrow(l, o)))) return false;
	const d = flood(l, p, (x, y) => (a.x === x && a.y === y) || canPass(g, a, x, y)), here = d[idx(l, a.x, a.y)];
	if (here < 0 || here > 8) return false;
	const to = DIRS.map(([dx, dy]) => ({ x: a.x + dx, y: a.y + dy, dx, dy })).filter(c => free(g, c.x, c.y) && canCut(l, a.x, a.y, c.dx, c.dy) && canPass(g, a, c.x, c.y) && (narrow(l, c) ? d[idx(l, c.x, c.y)] < here && tile(l, a.x, a.y) !== FLOOR || (l.roomAt[idx(l, a.x, a.y)] < 0 && d[idx(l, c.x, c.y)] < here) : l.roomAt[idx(l, c.x, c.y)] === room))
		.sort((b, c) => Number(narrow(l, b)) - Number(narrow(l, c)) || d[idx(l, b.x, b.y)] - d[idx(l, c.x, c.y)])[0];
	if (!to) return false;
	if (later) return true; // (a slow one: next turn)
	const door = doorAt(l, to.x, to.y);
	if (door) { if (!door.open) cue(g, "door", door); door.open = 3; door.held = true; }
	a.dir = dirTo(a, to) as Dir; go(g, a, to);
	return true;
}
function go(g: Game, a: Actor, to: Pos) {
	a.was = { x: a.x, y: a.y }; a.x = to.x; a.y = to.y;
	if (wades(g.level, to) && steps(a, g.p) <= 12) cue(g, "splash", to);
}
/** The way is full of his own: is there another door to come through? Where to, or nothing. */
function flank(g: Game, a: Actor, goal: Pos, here: number, can: (x: number, y: number) => boolean): Pos | null {
	const l = g.level, crowd = new Set(l.actors.filter(o => o !== a && hunting(o)).map(o => idx(l, o.x, o.y))), door = (q: Pos) => tile(l, q.x, q.y) === DOOR;
	const round = path(l, a, goal, (x, y) => can(x, y) && !burns(l, x, y) && !crowd.has(idx(l, x, y)));
	if (!round.length || round.length > here + 16) return null;
	return round.findLast(door) ?? null;
}
/** You stand in the dark: who has not noticed you yet does so only from close by. (Not in a nightmare: there they are at home in it.) */
const unlit = (g: Game) => !!g.level.dark && g.hard !== 3 && !litAt(g.level, g.p);
/** From how far somebody who is busy with the dead notices you. */
const BUSY = 4;
/** You have sat in one place for three turns: a sergeant throws his grenade there. He need not see you, he can bounce it round a corner; but not through a shut door. */
const SAT = 3, LOB = { from: 3, way: 9, fuse: 2, dmg: 30 };
function lob(g: Game, a: Actor, seesYou: boolean): boolean {
	const l = g.level, p = g.p, to = seesYou || !a.goal ? { x: p.x, y: p.y } : { x: a.goal.x, y: a.goal.y };
	if ((g.sat?.n ?? 0) < SAT || steps(to, p) > 1 || steps(a, to) < LOB.from || tile(l, to.x, to.y) === WALL || coverAt(l, to.x, to.y)) return false;
	if (l.actors.some(o => o !== a && !o.ally && !o.down && o.state !== "off" && steps(o, to) <= 1)) return false;
	const way = path(l, a, to, (x, y) => tile(l, x, y) !== WALL && !(doorAt(l, x, y) && !doorAt(l, x, y)!.open)); if (!way.length || way.length > LOB.way) return false;
	a.threw = true; a.state = "hunt"; a.t = 0; a.dir = dirTo(a, way[0]) as Dir; (l.live ??= []).push({ ...to, t: LOB.fuse });
	const turn = clear(l, a, to) ? undefined : way.find(q => clear(l, q, to)), from = { x: a.x, y: a.y };
	if (turn) g.events.push({ type: "toss", id: "frag", from, to: { x: turn.x, y: turn.y }, delay: 0 }, { type: "toss", id: "frag", from: { x: turn.x, y: turn.y }, to, delay: 260 }); else g.events.push({ type: "toss", id: "frag", from, to, delay: 0 });
	cue(g, "beep", to); say(g, turn ? "A grenade bounces round the corner! Two turns." : "The sergeant throws a grenade! Two turns.", "bad"); return true;
}
/** The grenades of theirs that lie about. */
function fuses(g: Game) {
	const l = g.level, p = g.p;
	for (const q of [...l.live ?? []]) {
		if (--q.t > 0) { cue(g, "beep", q); continue; }
		l.live = l.live!.filter(o => o !== q); const near = (o: Pos) => steps(o, q) <= 1 && clear(l, q, o);
		g.events.push({ type: "boom", at: { x: q.x, y: q.y }, r: 1, delay: 0 }); mark(l, q, "crater", 1.3); noise(g, q, GRENADES.frag.noise);
		if (near(p) && g.over === "") hurtPlayer(g, q, "The sergeant's grenade", LOB.dmg, 1, true); else say(g, "The grenade goes off where you sat.", "good");
		for (const a of l.actors.filter(near)) if (l.actors.includes(a)) hurtActor(g, a, LOB.dmg, 60);
		for (const c of l.cover.filter(near)) damageCover(g, c, 40, 120);
		burstPipes(g, near, 100); blastDoors(g, q, near, 25, 100);
	}
	if (!l.live?.length) delete l.live;
	const s = g.sat, known = l.actors.some(a => hunting(a) && steps(a, p) <= 12);
	g.sat = { ...(s && steps(s, p) <= 1 ? { x: s.x, y: s.y, n: known ? s.n + 1 : 0 } : { x: p.x, y: p.y, n: 0 }) };
}
function walker(g: Game, a: Actor) {
	if (a.kind === "revenant") return revenant(g, a);
	if (a.busy && a.state !== "idle") delete a.busy;
	const l = g.level, p = g.p, dist = Math.hypot(a.x - p.x, a.y - p.y), seesYou = dist <= sightOf(l) - 1 && sees(l, a, p) && !(a.state === "idle" && unlit(g) && dist > DARK_SIGHT[g.hard ?? 1] + 0.5) && !(a.busy && dist > BUSY + 0.5), def = ENEMIES[a.kind];
	if (a.down) {
		// (one that only looks dead lets you come close first)
		if (a.feign) { if (steps(a, p) <= 2 && clear(l, a, p)) { delete a.feign; a.down = 3 + withRng(g, r => r.int(3)); } return; }
		a.down -= l.actors.some(o => o.kind === "cantor" && steps(o, a) <= LINK) ? 2 : 1;
		// (not under your feet, and not under somebody else's)
		if (a.down > 0 || same(a, p) || l.actors.some(o => o !== a && same(o, a))) { a.down = Math.max(1, a.down); return; }
		delete a.down; a.hp = Math.max(1, Math.round(a.max / 5)); a.state = "hunt"; a.goal = { x: p.x, y: p.y }; float(g, a, "RISES", "info"); cue(g, "wake", a);
		if (visible(g, a)) say(g, "The dead husk gets up again.", "bad");
		return;
	}
	if (a.state === "off") return;
	if (a.still) { a.state = "idle"; return; }
	if (a.trance) {
		if (a.state === "idle" && steps(a, p) > 1) return;
		// one wakes, all turn round
		const all = l.actors.filter(o => o.trance && steps(o, a) <= 8);
		for (const o of all) { delete o.trance; o.state = "hunt"; o.goal = { x: p.x, y: p.y }; o.dir = dirTo(o, p) as Dir; }
		say(g, all.length > 1 ? "They all turn round, at the same moment." : "He turns round.", "bad"); cue(g, "wake", a);
		return;
	}
	const heeds = !HEEDLESS.has(a.kind);
	if (heeds && burns(l, a.x, a.y) && escape(g, a)) return;
	if (a.kind === "cleaner") return cleaner(g, a);
	if (seesYou) {
		a.goal = { x: p.x, y: p.y }; delete a.via;
		// (those behind him learn from him where you are)
		if (a.state !== "idle") for (const o of l.actors) if (o !== a && hunting(o) && steps(o, a) <= 4 && !o.via) { o.goal = { x: p.x, y: p.y }; o.t = o.kind === "trooper" || o.kind === "rewired" ? 0 : o.t; }
		if (a.state === "idle") { a.state = "hunt"; float(g, a, "!", "info"); a.dir = dirTo(a, p) as Dir; cue(g, "notice", a, a.kind);
			// one of a swarm wakes the others
			if (a.kind === "crawler") for (const o of l.actors) if (o.kind === "crawler" && o.state === "idle" && steps(o, a) <= 5) { o.state = "hunt"; o.goal = { x: p.x, y: p.y }; }
			if (a.kind === "overseer") { (g.marr ??= { said: [], quiet: 0 }).said.push("hello"); delete g.marr.now; speak(g, "face", lineOf(g, "face", MEETING)); rouse(g, a); }
			if (a.kind === "cantor") say(g, `A ${called(a)} turns its antenna toward you. Your shield stops recharging.`, "warn");
			return; // noticing takes its turn
		}
	}
	if (a.kind === "mender" && mender(g, a, seesYou)) return;
	if (a.kind === "overseer" && (a.state === "idle" || overseer(g, a, seesYou))) return;
	if (a.state === "idle") {
		// nobody stays in a lift: out, and a few steps into the deck
		if (liftAt(l, a) && !a.dormant) {
			const d = flood(l, a, (x, y) => canPass(g, a, x, y)); let to = -1;
			d.forEach((n, k) => { if (n > 2 && n <= 6 && tile(l, k % l.w, Math.floor(k / l.w)) === FLOOR && free(g, k % l.w, Math.floor(k / l.w)) && (to < 0 || n > d[to])) to = k; });
			if (to >= 0) { a.state = "hunt"; a.t = 0; a.goal = { x: to % l.w, y: Math.floor(to / l.w) }; }
			return;
		}
		if (withRng(g, r => r.next()) < 0.25) { const [dx, dy] = withRng(g, r => r.pick(DIRS)); if (free(g, a.x + dx, a.y + dy) && canCut(l, a.x, a.y, dx, dy) && tile(l, a.x + dx, a.y + dy) !== DOOR) { a.x += dx; a.y += dy; } }
		return;
	}
	if (seesYou && (a.state === "hunt" || a.state === "move") && a.kind !== "bomb" && a.kind !== "brute" && makeWay(g, a, !!def.slow && g.turn % 2 > 0)) { a.state = "hunt"; return; }
	if (a.kind === "controller" && seesYou) {
		for (const o of l.actors) if (o.kind === "robot" && steps(o, a) <= LINK && o.state !== "off") { o.goal = { x: p.x, y: p.y }; if (o.state === "idle") o.state = "hunt"; }
		const next = l.actors.filter(o => o.dormant && steps(o, a) <= LINK).sort((b, c) => steps(b, a) - steps(c, a))[0];
		if (next) start(g, o => o === next);
		a.dir = dirTo(a, p) as Dir;
		if (dist < 5) flee(g, a);
		return;
	}
	if (a.kind === "queen" && seesYou) {
		const near = l.actors.filter(o => o.kind === "egg" && o.state !== "aim" && steps(o, a) <= LINK);
		// (not all at once: there is time to break some)
		near.forEach((o, i) => { o.state = "aim"; o.t = 2 + i % 3; });
		if (near.length) { say(g, "The queen shrieks. The eggs answer.", "bad"); float(g, a, "CALLS", "info"); cue(g, "shriek", a); return; }
	}
	if (a.kind === "queen" && spew(g, a, seesYou)) return;
	if (a.kind === "cantor" && seesYou && dist <= HUM_RANGE) {
		p.energy = Math.max(0, p.energy - 2); p.calm = 0; cue(g, "hum", a);
		for (const o of l.actors) if (o !== a && !STILL.has(o.kind) && o.kind !== "mender" && o.state !== "off" && steps(o, a) <= 12) { o.goal = { x: p.x, y: p.y }; if (o.state === "idle") o.state = "hunt"; }
		a.dir = dirTo(a, p) as Dir;
		if (dist < 4) flee(g, a);
		return;
	}
	if (a.kind === "bomb") {
		if (a.state === "aim") { l.actors.splice(l.actors.indexOf(a), 1); explode(g, a, 0, called(a), BLAST, 28, damageOf(a)); return; }
		if (seesYou && steps(a, p) <= 1) { a.state = "aim"; float(g, a, "BEEP", "info"); cue(g, "beep", a); return; }
	}
	if ((a.kind === "spitter" || a.kind === "stalker") && (a.state === "aim" || a.t > 0 || seesYou) && (a.kind === "spitter" ? spitter : stalker)(g, a, seesYou, dist)) return;
	if (a.kind === "robot") {
		if (a.state === "aim") {
			a.state = "cool"; a.t = 1;
			if (!seesYou) { a.state = "hunt"; return; }
			for (let n = 0; n < def.shots; n++) g.events.push({ type: "shot", from: { x: a.x, y: a.y }, to: { x: p.x, y: p.y }, by: "enemy", delay: n * 110 });
			return hurtPlayer(g, a, nameOf(a), damageOf(a), def.shots);
		}
		if (a.state === "cool") { if (leaderOf(g, a)) a.state = "hunt"; else { if (--a.t < 0) a.state = "hunt"; return; } }
		if (seesYou && dist <= TROOPER_RANGE) { if (aside(g, a)) return; a.state = "aim"; a.dir = dirTo(a, p) as Dir; return; }
	}
	if (a.kind === "brute" && bull(g, a, seesYou)) return;
	if (def.slow && g.turn % 2 && steps(a, p) > 1) return;
	if (def.reach === "melee" && steps(a, p) === 1 && canCut(l, a.x, a.y, p.x - a.x, p.y - a.y)) {
		a.dir = dirTo(a, p) as Dir;
		cue(g, "bite", a, a.kind);
		hurtPlayer(g, a, nameOf(a), damageOf(a), 1, true);
		return;
	}
	if (a.kind === "trooper" && a.elite && !a.threw && tierOf(g) >= HARDER && lob(g, a, seesYou)) return;
	if (a.kind === "trooper") {
		const fires = () => { g.events.push({ type: "shot", from: { x: a.x, y: a.y }, to: { x: p.x, y: p.y }, by: "bullet", delay: 0 }); hurtPlayer(g, a, nameOf(a), damageOf(a)); a.state = "move"; };
		if (a.state === "aim") {
			if (seesYou) return fires();
			a.state = "hunt";
		} else if (seesYou && dist <= TROOPER_RANGE && (a.state === "hunt" || g.turn % 2 === 0)) {
			if (aside(g, a)) return;
			a.dir = dirTo(a, p) as Dir;
			a.state = "aim";
			return;
		}
		if (a.state === "move") {
			a.state = "hunt";
			// one step to a place with cover, if there is one near and this one has none
			if (seesYou && !coverFor(l, p, a)) {
				const spot = DIRS.map(([dx, dy]) => ({ x: a.x + dx, y: a.y + dy, dx, dy })).find(c => free(g, c.x, c.y) && canCut(l, a.x, a.y, c.dx, c.dy) && sees(l, c, p) && coverFor(l, p, c));
				if (spot) { a.x = spot.x; a.y = spot.y; return; }
			}
			if (seesYou && dist < 4) return;
		}
	}
	if (!a.goal || same(a, a.goal)) { a.state = "idle"; a.goal = null; delete a.via; return; }
	if (a.via && steps(a, a.via) <= 1) delete a.via;
	let goal = a.via ?? a.goal;
	if (a.kind === "brute" && low(l, goal.x, goal.y) && !low(l, a.x, a.y)) {
		// no hands for a ladder: it makes for the edge and goes over it
		const over = (q: Pos) => [DIRS[0], DIRS[2], DIRS[4], DIRS[6]].map(([dx, dy]) => ({ x: q.x + dx, y: q.y + dy })).find(c => low(l, c.x, c.y) && free(g, c.x, c.y));
		const drop = over(a);
		if (drop) {
			a.dir = dirTo(a, drop) as Dir; a.x = drop.x; a.y = drop.y; a.state = "cool"; a.t = 0;
			g.events.push({ type: "boom", at: drop, r: 0, delay: 120 }); noise(g, drop, 10); if (visible(g, a)) say(g, `The ${called(a)} goes over the edge after you. It will not get out again.`, "warn");
			return;
		}
		const from = flood(l, a, (x, y) => canPass(g, a, x, y)); let best = -1;
		from.forEach((n, k) => { if (n > 0 && (best < 0 || n < from[best]) && over({ x: k % l.w, y: Math.floor(k / l.w) })) best = k; });
		if (best >= 0) goal = { x: best % l.w, y: Math.floor(best / l.w) };
	}
	const can = (x: number, y: number) => (a.x === x && a.y === y) || canPass(g, a, x, y);
	// (with room to spare, if there is any)
	const hot = heeds ? [...(l.pools ?? []).filter(q => q.fire), ...l.cover.filter(c => c.lit)] : [], close = new Set(hot.flatMap(q => SIDES.map(([dx, dy]) => idx(l, q.x + dx, q.y + dy)))), cool = (x: number, y: number) => can(x, y) && !burns(l, x, y);
	let d = flood(l, goal, close.size ? (x, y) => cool(x, y) && !close.has(idx(l, x, y)) : heeds ? cool : can), here = d[idx(l, a.x, a.y)], through = false;
	if (close.size && here < 0) { d = flood(l, goal, cool); here = d[idx(l, a.x, a.y)]; }
	// (no way round the fire: up to its edge, and through it only if he will live to see the other side)
	if (heeds && here < 0) { d = flood(l, goal, can); here = d[idx(l, a.x, a.y)]; through = true; }
	// (a door you welded: round it if that is not much farther, and else he breaks it down)
	if (POUNDS[a.kind] && l.doors.some(d => d.weld)) {
		const f = flood(l, goal, (x, y) => (can(x, y) || canPass(g, a, x, y, true)) && !burns(l, x, y)), n = f[idx(l, a.x, a.y)];
		if (n >= 0 && (here < 0 || here > n + 12)) { d = f; here = n; through = false; }
	}
	// (you move, and the shorter way is the other one: nobody turns round for a few steps)
	const back = a.was, on = back && !seesYou && here > 0 && steps(a, back) === 1 && d[idx(l, back.x, back.y)] >= 0 && d[idx(l, back.x, back.y)] < here;
	if (on) { const f = flood(l, goal, (x, y) => (can(x, y) || !!doorAt(l, x, y)?.weld && canPass(g, a, x, y, true) && !!POUNDS[a.kind]) && !same(back, { x, y }) && !burns(l, x, y)), n = f[idx(l, a.x, a.y)]; if (n >= 0 && n <= here + 6) { d = f; here = n; } }
	if (here < 0 && a.via) { delete a.via; return; }
	if (here < 0) { if (!seesYou && ++a.t > 12) { a.state = "idle"; a.goal = null; a.t = 0; } return; }
	let best: Pos | null = null, score = here;
	for (const [dx, dy] of DIRS) {
		const c = { x: a.x + dx, y: a.y + dy }, n = inside(l, c.x, c.y) ? d[idx(l, c.x, c.y)] : -1;
		if (n >= 0 && n < score && canCut(l, a.x, a.y, dx, dy) && !actorAt(l, c.x, c.y) && !same(c, p)) { best = c; score = n; }
	}
	if (!best) { // someone stands in the way: go around, or give up on a place that is taken
		// (as long as somebody before him is on your heels, he stays behind him)
		const ahead = l.actors.find(o => o !== a && hunting(o) && steps(o, a) <= 2 && o.goal && d[idx(l, o.x, o.y)] >= 0 && d[idx(l, o.x, o.y)] < here);
		if (ahead) {
			if (!seesYou && !a.via) a.goal = { ...ahead.goal! };
			// (some would rather come from another side; each decides it once for the place where you are)
			if (!seesYou && !a.via && here > 2 && !l.actors.some(o => o !== a && hunting(o) && fights(g, o) && steps(o, a) <= 8 && d[idx(l, o.x, o.y)] >= 0 && d[idx(l, o.x, o.y)] < here) && FLANKERS.has(a.kind) && (a.kind !== "trooper" || a.id % 2) && !(a.went && steps(a.went, a.goal) <= 4)) { a.went = { ...a.goal }; const to = flank(g, a, a.goal, here, can); if (to) a.via = { x: to.x, y: to.y }; }
			return;
		}
		if (!seesYou && steps(a, a.goal) <= 1) { a.state = "idle"; a.goal = null; }
		return;
	}
	a.dir = dirTo(a, best) as Dir;
	if (through && burns(l, best.x, best.y)) {
		let cost = 0;
		for (let at: Pos | undefined = best; at && burns(l, at.x, at.y); at = DIRS.map(([dx, dy]) => ({ x: at!.x + dx, y: at!.y + dy })).find(c => inside(l, c.x, c.y) && d[idx(l, c.x, c.y)] === d[idx(l, at!.x, at!.y)] - 1)) cost += tough(a) ? HEAT.machine : HEAT.live;
		if (cost >= a.hp) return;
	}
	const cover = coverAt(l, best.x, best.y), door = doorAt(l, best.x, best.y);
	if (cover) { damageCover(g, cover, 30); return; }
	if (door) {
		if (door.weld) { pound(g, door, Math.round(POUNDS[a.kind]! * (a.elite ? 1.5 : 1)), a); return; }
		if (a.kind === "brute" && !door.open && !door.lift) {
			tear(g, a, door, 0); return;
		}
		if (!door.open) cue(g, "door", door);
		door.open = 3; door.held = true;
	}
	go(g, a, best);
}

function tear(g: Game, a: Actor, door: Level["doors"][number], delay: number) {
	unhinge(g, door, a.dir, delay);
	if (visible(g, door)) say(g, `The ${called(a)} tears the door out of its frame.`, "warn");
}
/** Out of the fire, by the shortest way. Returns whether there is one. */
function escape(g: Game, a: Actor): boolean {
	const l = g.level, room = (x: number, y: number) => vacant(g, x, y) && tile(l, x, y) === FLOOR && canPass(g, a, x, y), from = flood(l, a, room);
	let to = -1;
	from.forEach((n, k) => { if (n > 0 && (to < 0 || n < from[to]) && !burns(l, k % l.w, Math.floor(k / l.w))) to = k; });
	if (to < 0) return false;
	const back = flood(l, { x: to % l.w, y: Math.floor(to / l.w) }, (x, y) => (a.x === x && a.y === y) || room(x, y)), here = back[idx(l, a.x, a.y)];
	const step = DIRS.map(([dx, dy]) => ({ x: a.x + dx, y: a.y + dy, dx, dy })).find(c => inside(l, c.x, c.y) && back[idx(l, c.x, c.y)] === here - 1 && room(c.x, c.y) && canCut(l, a.x, a.y, c.dx, c.dy));
	if (!step) return false;
	a.dir = dirTo(a, step) as Dir; a.x = step.x; a.y = step.y; delete a.mark; if (a.state === "aim") a.state = "hunt";
	return true;
}
/** Minds nobody: goes from puddle to puddle and mops up, a cell every few turns. */
function cleaner(g: Game, a: Actor) {
	const l = g.level, dirt = [...(l.spills ?? []), ...(l.pools ?? []).filter(q => !q.fire)];
	a.state = "idle"; a.goal = null;
	if (g.turn % 2 || !dirt.length) return;
	const at = dirt.find(q => same(q, a));
	if (at) {
		if (++a.t < 3) return;
		a.t = 0; l.spills = l.spills?.filter(q => q !== at); l.pools = l.pools?.filter(q => q !== at); if (visible(g, a)) cue(g, "mend", a);
		return;
	}
	const d = flood(l, a, (x, y) => vacant(g, x, y) && !burns(l, x, y) && canPass(g, a, x, y)), n = (q: Pos) => d[idx(l, q.x, q.y)], to = dirt.filter(q => n(q) > 0).sort((b, c) => n(b) - n(c))[0];
	if (!to) return;
	const back = path(l, a, to, (x, y) => d[idx(l, x, y)] >= 0)[0], door = back && doorAt(l, back.x, back.y);
	if (!back) return;
	if (door) { if (!door.open) cue(g, "door", door); door.open = 3; }
	a.dir = dirTo(a, back) as Dir; a.x = back.x; a.y = back.y;
}
/** How far a loader charges. */
export const RUSH = 10;
/** The cells it will run over: straight through the marked one, and on until something holds. */
export function rush(l: Level, a: Pos, to: Pos): Pos[] {
	const dx = to.x - a.x, dy = to.y - a.y, k = RUSH / Math.max(1, Math.abs(dx), Math.abs(dy)), on = { x: to.x + Math.round(dx * k), y: to.y + Math.round(dy * k) }, out: Pos[] = [];
	let was: Pos = a;
	for (const c of [...line(a, to).slice(1), ...line(to, on).slice(1)].slice(0, RUSH)) {
		const here = tile(l, c.x, c.y), door = doorAt(l, c.x, c.y), cross = c.x !== was.x && c.y !== was.y;
		if ((here !== FLOOR && here !== DOOR) || same(c, l.terminal) || door?.lock || door?.lift || door?.weld || coverAt(l, c.x, c.y)?.fixed || (low(l, was.x, was.y) && !low(l, c.x, c.y))) break;
		if (cross && (here === DOOR || tile(l, was.x, was.y) === DOOR || tile(l, c.x, was.y) === WALL || tile(l, was.x, c.y) === WALL)) break;
		out.push(was = { x: c.x, y: c.y });
	}
	return out;
}
/** Like a bull: it shows the line for a turn, runs it down with all that stands there, and then has to gather itself. Returns whether its turn is over. */
function bull(g: Game, a: Actor, seesYou: boolean): boolean {
	const l = g.level, p = g.p, name = called(a);
	if (a.state === "cool") { a.state = "hunt"; a.t = a.elite ? 1 : 2; return true; }
	if (a.state === "aim" && a.mark) {
		const way = rush(l, a, a.mark), dmg = Math.round(damageOf(a) * RAM); let hit = false, done = 0;
		delete a.mark; a.state = "cool"; a.t = 0; noise(g, a, 12);
		for (const c of way) {
			const delay = done * 45, door = doorAt(l, c.x, c.y), cover = coverAt(l, c.x, c.y);
			if (done % 3 === 0) g.events.push({ type: "impact", at: { x: c.x, y: c.y }, delay, kind: "charge" });
			if (door && !door.open) tear(g, a, door, delay);
			if (cover) damageCover(g, cover, 999, delay);
			if (!l.actors.includes(a) || g.over) return true;
			const o = l.actors.find(o => o !== a && same(o, c) && !o.down);
			if (o) { hurtActor(g, o, dmg, delay); if (l.actors.includes(o)) break; }
			if (same(c, p)) {
				hit = true; hurtPlayer(g, a, nameOf(a), dmg, 1, true);
				if (g.over) return true;
				// (it throws you out of its way, if there is room)
				const side = DIRS.map(([dx, dy]) => ({ x: p.x + dx, y: p.y + dy, dx, dy })).filter(q => free(g, q.x, q.y) && tile(l, q.x, q.y) === FLOOR && canCut(l, p.x, p.y, q.dx, q.dy) && !way.some(w => same(w, q)) && !same(q, a))[0];
				if (!side) break;
				p.x = side.x; p.y = side.y; float(g, side, "THROWN ASIDE", "info", delay + 120);
			}
			a.x = c.x; a.y = c.y; done++; tread(g, a);
			if (!l.actors.includes(a) || g.over) return true;
		}
		if (done < RUSH) {
			const at = { x: a.x, y: a.y }, delay = done * 45;
			g.events.push({ type: "boom", at, r: 0, delay });
			if (done === way.length) g.events.push({ type: "impact", at, delay, kind: "ram" });
		}
		if (!hit && visible(g, a)) say(g, `The ${name} thunders past you and has to gather itself.`, "good");
		return true;
	}
	if (a.t > 0) { if (seesYou) a.t--; return false; }
	if (!seesYou || steps(a, p) < 2 || steps(a, p) > RUSH) return false;
	const hits = (q: Pos) => rush(l, q, p).some(c => same(c, p));
	if (!hits(a)) {
		// (a corner in the way, or a pillar: a step to where it has a run at you, if there is one beside it. It is in no hurry for anything else)
		const to = DIRS.map(([dx, dy]) => ({ x: a.x + dx, y: a.y + dy, dx, dy })).filter(c => free(g, c.x, c.y) && canCut(l, a.x, a.y, c.dx, c.dy) && canPass(g, a, c.x, c.y) && steps(c, p) >= 2 && steps(c, p) <= RUSH && sees(l, c, p) && !burns(l, c.x, c.y) && hits(c)).sort((b, c) => Math.hypot(b.x - p.x, b.y - p.y) - Math.hypot(c.x - p.x, c.y - p.y))[0];
		if (!to) return false;
		a.dir = dirTo(a, to) as Dir; go(g, a, to); return true;
	}
	a.state = "aim"; a.mark = { x: p.x, y: p.y }; a.dir = dirTo(a, p) as Dir; float(g, a, "REVS UP", "info"); cue(g, "notice", a, a.kind);
	return true;
}
/** Will it strike you with its hands in its next turn, if you stay where you are? (Its figure shows it: actors.ts.) */
export function strikes(g: Game, a: Actor): boolean {
	const l = g.level, p = g.p;
	if (ENEMIES[a.kind].reach !== "melee" || a.ally || a.down || a.dormant || a.trance || a.stun || a.reels || a.busy || a.state !== "hunt" || g.over) return false;
	const reach = (q: Pos) => steps(q, p) === 1 && canCut(l, q.x, q.y, p.x - q.x, p.y - q.y);
	// (a skitter takes a step first, and from Hard on a crawler too)
	return reach(a) || (a.kind === "crawler" && tierOf(g) >= HARDER || a.kind === "skitter" && tierOf(g) > 0) && steps(a, p) === 2 && DIRS.some(([dx, dy]) => { const q = { x: a.x + dx, y: a.y + dy }; return free(g, q.x, q.y) && canCut(l, a.x, a.y, dx, dy) && reach(q); });
}
/** One step away from you, if there is one. */
function flee(g: Game, a: Actor, room?: number) {
	const l = g.level, far = (c: Pos) => Math.hypot(c.x - g.p.x, c.y - g.p.y);
	const to = DIRS.map(([dx, dy]) => ({ x: a.x + dx, y: a.y + dy, dx, dy })).filter(c => free(g, c.x, c.y) && tile(l, c.x, c.y) === FLOOR && canCut(l, a.x, a.y, c.dx, c.dy) && (room === undefined || l.roomAt[idx(l, c.x, c.y)] === room)).sort((b, c) => far(c) - far(b))[0];
	if (to && far(to) > far(a)) { a.x = to.x; a.y = to.y; }
}
/** The last one between you and the way out. Returns whether his turn is over. */
function overseer(g: Game, a: Actor, seesYou: boolean): boolean {
	const l = g.level, p = g.p, level = g.choir ? 4 : g.hard ?? 1, called = a.calls ?? 0, calls = CALLS[level];
	rouse(g, a); const cabin = sheltered(g); seesYou = !cabin && (seesYou || feels(g, a));
	const guard = a.guard, bell = a.rang!;
	if (guard && guard.n < guard.most && g.turn - guard.hit >= 4) { if (!guard.n) cue(g, "shield", a); guard.n = Math.min(guard.most, guard.n + Math.ceil(guard.most / 4)); }
	// (he goes and fights at the same time)
	if (a.broke) { a.broke--; flee(g, a, l.roomAt[idx(l, a.x, a.y)]); fog(g, a, 1, 6); }
	if (bell.n < RINGS.most[level] && g.turn - bell.at >= RINGS.every[level] && !l.coming && (paneOf(l) ? crowd(g) <= 3 : l.actors.filter(o => ENEMIES[o.kind].dmg && !STILL.has(o.kind) && !o.dormant && !o.down).length <= 10)) {
		a.rang = { at: g.turn, n: bell.n + 1 }; speak(g, "face", lineOf(g, "backup", BACKUP)); summon(g, company(g), p);
	}
	// (in the Ship Bay he comes up to you, and does not shoot from the other end of the room)
	if (paneOf(l) && !a.broke && !(a.state === "aim" && a.mark)) { if (cabin) return knocks(g, a); a.knocks = 0; if (seesYou && steps(a, p) > 4) nearer(g, a, p); }
	if (a.state === "aim" && a.mark) {
		const cells = cabin ? [] : signal(l, a.mark), at = a.mark;
		// (he gathers himself for a turn, on Calm for two, and from Nightmare on not at all, but in the Ship Bay he is tired)
		if (level > 2 && !paneOf(l)) a.state = "hunt"; else { a.state = "cool"; a.t = level ? 0 : 1; }
		delete a.mark;
		g.events.push({ type: "boom", at, r: 1, delay: 0, hue: "signal" }); cue(g, "hum", a);
		if (cells.some(c => same(c, p))) hurtPlayer(g, a, nameOf(a), damageOf(a), 1, true); else say(g, "The signal burns where you stood.", "good");
		return true;
	}
	if (a.hp <= a.max * (1 - (called + 1) / 3) && called < calls.length) {
		a.calls = called + 1; a.state = "hunt"; float(g, a, "CALLS", "info"); cue(g, "call", a);
		say(g, called ? "Marr: \"All of you, now.\" Machines answer." : "Marr: \"Get up. We have a guest.\" The dead answer.", "bad");
		const d = flood(l, a, (x, y) => tile(l, x, y) !== WALL && !coverAt(l, x, y) && !doorAt(l, x, y)?.lock);
		for (const kind of calls[called]) {
			// (from around him, but not beside you)
			let best = -1;
			d.forEach((n, k) => { const c = { x: k % l.w, y: Math.floor(k / l.w) }; if (n > 1 && (best < 0 || n < d[best]) && tile(l, c.x, c.y) === FLOOR && steps(c, p) > 3 && free(g, c.x, c.y)) best = k; });
			if (best >= 0) add(g, kind, { x: best % l.w, y: Math.floor(best / l.w) }, { x: p.x, y: p.y });
		}
		return true;
	}
	if (a.state === "cool") { if (--a.t < 0) a.state = "hunt"; return true; }
	if (seesYou) { a.state = "aim"; a.mark = { x: p.x, y: p.y }; a.dir = dirTo(a, p) as Dir; cue(g, "aim", a); return true; }
	// (on the Ship Bay he does not leave his desks)
	return g.turn % 2 === 0 || (!!paneOf(l) && l.roomAt[idx(l, p.x, p.y)] !== paneOf(l)!.room);
}
/** You are in the glass cabin, and its door is shut: his signal does not go through that glass. */
function sheltered(g: Game): boolean {
	const l = g.level, w = paneOf(l); if (!w?.cabin) return false;
	const d = doorAt(l, w.cabin.x, w.cabin.y); return !!d && !d.open && l.roomAt[idx(l, g.p.x, g.p.y)] === l.roomAt[idx(l, w.cabin.x + 1, w.cabin.y)];
}
/** One step toward a place, inside his room. */
function nearer(g: Game, a: Actor, to: Pos) {
	const l = g.level, room = l.roomAt[idx(l, a.x, a.y)], q = path(l, a, to, (x, y) => same(to, { x, y }) || (l.roomAt[idx(l, x, y)] === room && !coverAt(l, x, y) && !actorAt(l, x, y)))[0];
	if (q && !same(q, g.p) && free(g, q.x, q.y) && l.roomAt[idx(l, q.x, q.y)] === room) { a.dir = dirTo(a, q) as Dir; a.x = q.x; a.y = q.y; }
}
/** You have locked yourself in: he comes to the door, knocks, and after a while he opens it. */
const PATIENT = 5;
function knocks(g: Game, a: Actor): boolean {
	const l = g.level, c = paneOf(l)!.cabin!, d = doorAt(l, c.x, c.y)!, at = { x: c.x - 1, y: c.y }; a.state = "hunt";
	if (steps(a, at) > 1) { nearer(g, a, at); return true; }
	a.dir = dirTo(a, c) as Dir;
	if (!a.knocks) say(g, "Marr: \"You need not lock the door. I only want to talk.\" He knocks on the glass.", "warn");
	a.knocks = (a.knocks ?? 0) + 1; cue(g, "bang", d); float(g, d, `OPENS IN ${PATIENT - a.knocks}`, "info");
	if (a.knocks < PATIENT) return true;
	a.knocks = 0; if (d.weld) pound(g, d, d.weld, a); else d.open = 3; cue(g, "door", d); say(g, "The door of the cabin slides open.", "bad"); return true;
}
/** He has noticed you, or felt it: the alarm of the whole deck, as if a camera had you. */
function rouse(g: Game, a: Actor) {
	if (a.rang) return;
	a.rang = { at: g.turn, n: 0 };
	speak(g, "face", lineOf(g, "alarm", ALARM)); alarm(g);
	if (!g.level.coming) summon(g, company(g), g.p);
}
const company = (g: Game) => (g.hard ?? 1) > 1 ? squad(g) : PATROL[g.deck];
/** As long as he stands he sends the lift for more of them: how many turns between, and how often. (Calm, Normal, Hard, Nightmare, the choir) */
const RINGS = { every: [24, 18, 14, 12, 10], most: [1, 2, 3, 4, 6] };
/** Marks your cell; a turn later acid lands there and stays. Returns whether its turn is over. */
function spitter(g: Game, a: Actor, seesYou: boolean, dist: number): boolean {
	const l = g.level, p = g.p;
	const quick = tierOf(g) >= HARDER;
	if ((a.state === "aim" && a.mark) || (quick && !a.t && seesYou && dist <= SPIT_RANGE)) {
		const at = quick && seesYou ? { x: p.x, y: p.y } : a.mark!;
		a.state = "hunt"; a.t = quick ? 2 : 1; a.dir = dirTo(a, at) as Dir; delete a.mark;
		g.events.push({ type: "shot", from: { x: a.x, y: a.y }, to: at, by: "acid", delay: 0 });
		if (same(at, p)) hurtPlayer(g, a, nameOf(a), damageOf(a), 1, true); else say(g, `The ${called(a)} misses. Acid spreads on the floor.`, "good");
		l.pools = [...(l.pools ?? []).filter(q => !same(q, at)), { ...at, t: 5 }];
		return true;
	}
	if (a.t > 0 && seesYou) { a.t--; if (dist < 4) flee(g, a); return true; }
	if (!seesYou || dist > SPIT_RANGE) return false;
	a.state = "aim"; a.mark = { x: p.x, y: p.y }; a.dir = dirTo(a, p) as Dir;
	return true;
}
/** A queen does not run after you: she marks your cell and the four beside it, and a turn later there is acid on all of them. Beside you she bites. Returns whether her turn is over. */
function spew(g: Game, a: Actor, seesYou: boolean): boolean {
	const l = g.level, p = g.p;
	if (a.state === "aim" && a.mark) {
		const at = a.mark, cells = signal(l, at); delete a.mark; a.state = "hunt"; a.t = SPEW_REST;
		g.events.push({ type: "shot", from: { x: a.x, y: a.y }, to: at, by: "acid", delay: 0 });
		if (cells.some(c => same(c, p))) hurtPlayer(g, a, nameOf(a), damageOf(a), 1, true); else say(g, `The ${called(a)} spits where you stood.`, "good");
		l.pools = [...(l.pools ?? []).filter(q => !cells.some(c => same(c, q))), ...cells.filter(c => tile(l, c.x, c.y) === FLOOR).map(c => ({ ...c, t: 4 }))];
		return true;
	}
	if (a.t > 0) { if (seesYou) a.t--; return false; }
	if (!seesYou || steps(a, p) < 2 || Math.hypot(a.x - p.x, a.y - p.y) > SPIT_RANGE) return false;
	a.state = "aim"; a.mark = { x: p.x, y: p.y }; a.dir = dirTo(a, p) as Dir; cue(g, "aim", a);
	return true;
}
const SPEW_REST = 3;
/** Crouches, then leaps at the marked cell, over whatever lies between. */
function stalker(g: Game, a: Actor, seesYou: boolean, dist: number): boolean {
	const l = g.level, p = g.p;
	if (a.state === "aim" && a.mark) {
		// (from Hard on one step aside is not enough: it turns after you in its leap)
		const at = tierOf(g) >= HARDER && seesYou && steps(a.mark, p) <= 1 ? { x: p.x, y: p.y } : a.mark, hit = same(at, p), way = line(a, at).slice(1), land = (hit ? way.slice(0, -1) : way).reverse().find(c => free(g, c.x, c.y) && tile(l, c.x, c.y) === FLOOR);
		a.state = "hunt"; a.t = 2; delete a.mark;
		if (land) { a.x = land.x; a.y = land.y; }
		if (hit && steps(a, p) === 1) hurtPlayer(g, a, nameOf(a), damageOf(a), 1, true); else say(g, `The ${called(a)} leaps past you.`, "good");
		return true;
	}
	if (a.t > 0 && seesYou) { a.t--; return false; }
	if (!seesYou || steps(a, p) < 2 || dist > LEAP_RANGE) return false;
	a.state = "aim"; a.mark = { x: p.x, y: p.y }; a.dir = dirTo(a, p) as Dir; float(g, a, "CROUCHES", "info");
	return true;
}
/** Repairs machines, a dead turret first of all; keeps away from you. */
/** What a repair drone puts together again after it was shot (from Hard on), and how many turns that takes. */
const REBUILT: ReadonlySet<ActorKind> = new Set(["robot", "controller", "cantor"]), REBUILD = 3;
/** It works on a wreck beside it. Nothing may stand there, or it waits. */
function rebuild(g: Game, a: Actor, w: NonNullable<Level["wrecks"]>[number]) {
	const l = g.level, o = w.a;
	// (it hovers right over it: a step aside first)
	if (same(a, o)) { const to = DIRS.map(([dx, dy]) => ({ x: a.x + dx, y: a.y + dy, dx, dy })).find(c => free(g, c.x, c.y) && tile(l, c.x, c.y) === FLOOR && canCut(l, a.x, a.y, c.dx, c.dy)); if (to) { a.x = to.x; a.y = to.y; } return; }
	a.dir = dirTo(a, o) as Dir;
	if (w.t + 1 >= REBUILD && !free(g, o.x, o.y)) return;
	if (visible(g, a)) { cue(g, "mend", a); if (!w.begun) say(g, `The ${called(a)} is putting the ${called(o)} together again. That takes it ${REBUILD} turns.`, "warn"); }
	if (!w.begun) { w.begun = true; float(g, o, "REPAIRS", "info"); return; }
	if (++w.t < REBUILD) { float(g, o, `${w.t}/${REBUILD}`, "info"); return; }
	l.wrecks!.splice(l.wrecks!.indexOf(w), 1); l.fallen = l.fallen?.filter(f => f.id !== w.a.id);
	for (const k of ["mark", "stun", "frozen", "chill", "via", "dormant"] as const) delete o[k];
	Object.assign(o, { hp: Math.ceil(o.max / 2), state: "hunt", t: 0, again: true, goal: { x: g.p.x, y: g.p.y } }); l.actors.push(o);
	float(g, o, "REBUILT", "info"); if (visible(g, o)) { cue(g, "wake", o); say(g, `The ${called(o)} stands up again.`, "bad"); }
}
function mender(g: Game, a: Actor, seesYou: boolean): boolean {
	const l = g.level, worn = l.actors.filter(o => o !== a && (o.dormant || (ENEMIES[o.kind].machine && o.kind !== "bomb" && o.hp < o.max))).concat(l.actors.filter(o => o.kind === "turret" && !o.ally && (o.state === "off" || o.hp < o.max)));
	const job = worn.filter(o => steps(o, a) <= 10).sort((b, c) => steps(b, a) - steps(c, a))[0], wreck = (l.wrecks ?? []).filter(w => steps(w.a, a) <= 10).sort((b, c) => steps(b.a, a) - steps(c.a, a))[0];
	// (what still runs comes first, unless a wreck is nearer or it has begun with one)
	if (wreck && (!job || wreck.begun || a.hp < 2 || steps(wreck.a, a) < steps(job, a))) {
		if (steps(wreck.a, a) > 1 || !sees(l, a, wreck.a)) { a.state = "hunt"; a.goal = { x: wreck.a.x, y: wreck.a.y }; return false; }
		rebuild(g, a, wreck); return true;
	}
	if (!job || a.hp < 2) { if (seesYou) flee(g, a); else { a.state = "idle"; a.goal = null; } return true; }
	if (steps(job, a) > 1 || !sees(l, a, job)) { a.state = "hunt"; a.goal = { x: job.x, y: job.y }; return false; }
	a.dir = dirTo(a, job) as Dir;
	if (job.dormant) start(g, o => o === job);
	else if (job.state === "off") { job.state = "idle"; job.t = 0; float(g, job, "ON", "info"); if (visible(g, job)) say(g, `The ${called(a)} switches the turret on again.`, "warn"); }
	else { const n = Math.min(a.elite ? 12 : 6, job.max - job.hp); a.hp--; job.hp += n; float(g, job, `+${n}`, "info"); }
	return true;
}

export const COLOR_NAME: Record<Color, string> = { red: "Red", blue: "Blue", green: "Green", violet: "Violet", white: "White", orange: "Orange" };
/** A place in words: the deck only when it is another one. */
export const where = (g: Game, at: Place) => at.deck === g.deck ? at.room : `${at.room}, ${DECKS[at.deck]}`;

/** The lift to take first on the way to another deck. (The decks form a tree: there is one way.) */
export function liftTo(g: Game, deck: number): Lift | undefined {
	const leads = (to: number, from: number): boolean => to === deck || levelOf(g, to).lifts.some(x => x.to !== from && !x.oneway && leads(x.to, to));
	return deck === g.deck ? undefined : g.level.lifts.find(x => !x.oneway && leads(x.to, g.deck));
}

/** Whether you have seen the whole way to a deck, and can walk it with the cards you have. */
export function knowsWay(g: Game, deck: number): boolean {
	for (let at = g.deck, from: Pos = g.p, n = 0; at !== deck; n++) {
		const l = levelOf(g, at), seen = at === g.deck ? g.explored : g.decks[at]!.explored, leads = (to: number, back: number): boolean => to === deck || levelOf(g, to).lifts.some(x => x.to !== back && !x.oneway && leads(x.to, to));
		const x = l.lifts.find(x => !x.oneway && leads(x.to, at)); if (!x || !seen[idx(l, x.x, x.y)] || n > DECKS.length) return false;
		const d = flood(l, from, (x, y) => tile(l, x, y) !== WALL && !!seen[idx(l, x, y)] && !(doorAt(l, x, y)?.lock && !g.p.cards.includes(doorAt(l, x, y)!.lock!)));
		if (d[idx(l, x.x, x.y)] < 0) return false;
		const next = x.to; if (next !== deck && g.left[next] < 0) return false;
		from = levelOf(g, next).lifts.find(q => q.to === at) ?? levelOf(g, next).start; at = next;
	}
	return true;
}
/** What a deck you have been on still has to show: rooms you could walk to with your cards and have not, and new lifts. */
export function unseen(g: Game, deck: number): { rooms: number; lifts: Lift[] } {
	const here = deck === g.deck, l = levelOf(g, deck), explored = here ? g.explored : g.decks[deck]!.explored;
	if (!here && g.left[deck] < 0) return { rooms: 0, lifts: [] };
	// (nothing changes on a deck while you are away: only what your cards would open there, and which decks you have been on)
	const key = `${g.left.join()}|${g.p.cards.join()}|${g.deck}`, was = here ? undefined : seenOnce.get(l); if (was?.key === key) return was.is;
	const is = count(); if (!here) seenOnce.set(l, { key, is }); return is;
	function count() {
	const d = flood(l, l.start, (x, y) => tile(l, x, y) !== WALL && !(doorAt(l, x, y)?.lock && !g.p.cards.includes(doorAt(l, x, y)!.lock!)));
	return {
		rooms: l.rooms.filter(r => d[idx(l, r.x + (r.w >> 1), r.y + (r.h >> 1))] >= 0 && !explored[idx(l, r.x + (r.w >> 1), r.y + (r.h >> 1))]).length,
		lifts: l.lifts.filter(x => d[idx(l, x.x, x.y)] >= 0 && x.to !== g.deck && g.left[x.to] < 0),
	};
	}
}
const seenOnce = new WeakMap<Level, { key: string; is: { rooms: number; lifts: Lift[] } }>();

/** The one thing to do next, for the top of the screen, and the deck to do it on. */
/** When Surge would help most: they are many, your cell is about to be hit, or you had better get out of here. */
export function surgeHelps(g: Game): boolean {
	const p = g.p, foes = threats(g).filter(a => a.kind !== "camera" && a.state !== "idle");
	return p.wares.includes("surge") && !p.on.includes("surge") && p.energy >= 8 && foes.length > 0 && (foes.length > 2 || p.shield < p.maxShield / 3 || danger(g).some(q => same(q, p)));
}
export function objective(g: Game): { text: string; color: Color | null; deck: number; /** if it is on this deck and you know where */ at?: Pos } {
	const chain = g.facts.filter(f => !f.opened && f.color !== "orange"), go = (text: string, color: Color | null, deck: number) => {
		const x = liftTo(g, deck);
		// (a lift you have not found is no advice)
		if (x && !knowsWay(g, deck) && !text.includes("explore ")) return { text: `${text}. You do not know the way there yet`, color, deck };
		return { text: text + (x && !text.endsWith(`explore ${x.name}`) ? `. Take the lift to ${x.name}` : ""), color, deck };
	};
	if (g.level.hatches) {
		const w = paneOf(g.level);
		if (w?.state === "warn") return { text: "The window is breaking", color: null, deck: g.deck };
		if (g.level.actors.some(a => a.kind === "overseer")) return { text: "Find the white card", color: "white", deck: g.deck };
		if (g.p.cards.includes("white")) return { text: "Find a way out", color: "white", deck: g.deck };
	}
	const use = chain.find(f => f.have && f.doors.length), get = chain.find(f => !f.have && f.card);
	if (!chain.length) return { ...go("The gate of the shuttle is open. Get in", "white", 1), ...(g.deck === 1 && g.level.pod ? { at: g.level.pod } : {}) };
	const lock = use && use.doors[0].deck === g.deck ? g.level.doors.find(d => d.lock === use.color) : undefined;
	if (use) return { ...go(`${use.color === "white" ? "To the shuttle! " : ""}Take the ${use.color} card to ${where(g, use.doors[0])}`, use.color, use.doors[0].deck), ...(lock ? { at: { x: lock.x, y: lock.y } } : {}) };
	if (get) return go(`Find the ${get.color} card in ${where(g, get.card!)}`, get.color, get.card!.deck);
	// nothing certain: look where you have not been, here first
	const mine = { d: g.deck, ...unseen(g, g.deck) }, been = mine.rooms ? [mine] : [mine, ...DECKS.map((_, d) => d).filter(d => d !== g.deck && g.left[d] >= 0).map(d => ({ d, ...unseen(g, d) }))];
	const door = chain.find(f => f.doors.length && !f.have), why = door ? `Find the ${door.color} card for ${where(g, door.doors[0])}` : "Find a way off this station", color = door?.color ?? null;
	// (this deck first, then new ones, then what was left behind)
	const more = [been.find(b => b.rooms && b.d === g.deck), been.find(b => b.lifts.length), been.find(b => b.rooms)].find(b => b);
	if (more?.rooms && (more.d === g.deck || !more.lifts.length)) return go(`${why}: explore ${more.d === g.deck ? "this deck" : DECKS[more.d]}`, color, more.d);
	if (more) return go(`${why}: explore ${more.lifts[0].name}`, color, more.lifts[0].to);
	return go(why, color, g.deck);
}
