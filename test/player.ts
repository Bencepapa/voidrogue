/**
 * A test player that plays as a careful person does. It knows only what the screen shows: the cells it has explored, those it sees,
 * and where it last saw somebody. Out of a fight it rests, loots, explores and follows the cards. In a fight it tries its moves on a
 * small copy of the game (with other dice, and without what it cannot know), looks some turns ahead, and takes the best one.
 */
import { act, aim, backOf, danger, DARK_SIGHT, holds, levelOf, threats, visible } from "../src/core/game.ts";
import { canCut, clear, coverAt, doorAt, flood, idx, inCone, paned, same, sees, smoked, steps, tile } from "../src/core/grid.ts";
import { SHIP_BAY } from "../src/core/text.ts";
import { DIRS, DOOR, LIFT, WALL, type Action, type Actor, type ActorKind, type Game, type GrenadeId, type Level, type Pos } from "../src/core/types.ts";

export interface Skill { /** first tries of every move */ wide: number; /** more tries of the best ones */ deep: number; /** turns it looks ahead */ ahead: number }
export const SKILL: Skill = { wide: 1, deep: 3, ahead: 9 };
type Policy = (g: Game) => Action;
interface Plan { first: Action[]; then: Policy; sum: number; n: number }
interface Seen { a: Actor; turn: number }

const R = 10, WAIT: Action = { type: "wait" }, THROW = 7;
const WORTH: Partial<Record<ActorKind, number>> = { trooper: 11, robot: 11, brute: 16, turret: 5, stalker: 13, bomb: 6, crawler: 4, skitter: 8, spitter: 11, rewired: 9, cantor: 11, controller: 9, mender: 6, queen: 16, egg: 1, diver: 12, overseer: 200, revenant: 0 };
const COST: Record<GrenadeId, number> = { frag: 9, emp: 9, smoke: 5, napalm: 8 };
const moveTo = (p: Pos, q: Pos): Action => ({ type: "move", dx: q.x - p.x, dy: q.y - p.y });
const at = (q: Pos) => ({ x: q.x, y: q.y });
const foesOf = (g: Game) => threats(g).filter(a => a.kind !== "camera" && !paned(g.level, g.p, a) && !a.down && !a.trance && !(a.kind === "egg"));
const locked = (g: Game, x: number, y: number) => { const d = doorAt(g.level, x, y); return !!d && (!!d.sealed || !!d.weld || (!!d.lock && !g.p.cards.includes(d.lock))); };

/** Those one knows of and need not see: in the dark, or behind a corner. */
const about = (g: Game) => g.level.actors.filter(a => a.state !== "off" && a.state !== "idle" && !a.ally && !a.still && !a.down && !a.trance && a.kind !== "camera" && a.kind !== "cleaner" && a.kind !== "egg");
/** Would one see somebody there? */
const shows = (g: Game, q: Pos) => !!g.vis[idx(g.level, q.x, q.y)] && (!g.level.dark || Math.hypot(q.x - g.p.x, q.y - g.p.y) <= DARK_SIGHT[g.hard ?? 1]);

/** Free to step on, as far as one sees. */
function open(g: Game, x: number, y: number): boolean {
	const l = g.level, t = tile(l, x, y);
	return t !== WALL && !coverAt(l, x, y) && !(t === DOOR && locked(g, x, y)) && !same(l.terminal, { x, y }) && !l.actors.some(a => a.x === x && a.y === y && !a.down && a.kind !== "cleaner" && !a.still && a.kind !== "camera" && (a.kind === "turret" || visible(g, a))) && !l.fires?.some(q => q.x === x && q.y === y) && !l.pools?.some(q => q.fire && q.x === x && q.y === y);
}
const ways = (g: Game) => DIRS.map(([dx, dy]) => ({ x: g.p.x + dx, y: g.p.y + dy })).filter(c => open(g, c.x, c.y) && tile(g.level, c.x, c.y) !== LIFT && canCut(g.level, g.p.x, g.p.y, c.x - g.p.x, c.y - g.p.y));

/** Fire beside you, or acid under you: no place for a rest. */
function warm(g: Game, q: Pos): boolean {
	const l = g.level, hot = (x: number, y: number) => !!l.fires?.some(o => o.x === x && o.y === y) || !!l.pools?.some(o => o.fire && o.x === x && o.y === y) || !!coverAt(l, x, y)?.lit;
	return hot(q.x, q.y) || hot(q.x + 1, q.y) || hot(q.x - 1, q.y) || hot(q.x, q.y + 1) || hot(q.x, q.y - 1) || !!l.pools?.some(o => same(o, q)) || danger(g).some(o => same(o, q));
}
/** The first step to the nearest cell that will do. */
function toward(g: Game, good: (q: Pos) => boolean, most = 120): Pos | undefined {
	const l = g.level, p = g.p, from = new Map<number, number>(), queue: Pos[] = [at(p)], home = idx(l, p.x, p.y); from.set(home, -1);
	for (let q = 0; q < queue.length && q < most; q++) {
		const c = queue[q];
		if (q && good(c)) { let k = idx(l, c.x, c.y); while (from.get(k) !== home) k = from.get(k)!; return { x: k % l.w, y: Math.floor(k / l.w) }; }
		for (const [dx, dy] of DIRS) { const n = { x: c.x + dx, y: c.y + dy }, k = idx(l, n.x, n.y); if (!from.has(k) && open(g, n.x, n.y) && tile(l, n.x, n.y) !== LIFT && canCut(l, c.x, c.y, dx, dy)) { from.set(k, idx(l, c.x, c.y)); queue.push(n); } }
	}
	return undefined;
}

// ---------------------------------------------------------------- the small copy

/** What is round you, as you know it. */
function copy(g: Game, seen: Map<number, Seen>, dice: number): Game {
	const l = g.level, p = g.p, near = (q: Pos) => steps(q, p) <= R, tiles = new Array<number>(l.w * l.h).fill(WALL);
	for (let y = Math.max(0, p.y - R); y <= Math.min(l.h - 1, p.y + R); y++) for (let x = Math.max(0, p.x - R); x <= Math.min(l.w - 1, p.x + R); x++) { const i = y * l.w + x; if (g.explored[i]) tiles[i] = l.tiles[i]; }
	const on = (q: Pos) => near(q) && tiles[q.y * l.w + q.x] !== WALL, dup = <T extends object>(list: T[] | undefined, ok: (q: T) => boolean) => list?.filter(ok).map(q => ({ ...q }));
	const actors: Actor[] = [];
	for (const a of l.actors) {
		const sees = visible(g, a), last = seen.get(a.id), o = sees ? a : last && g.turn - last.turn <= 14 && near(last.a) && !shows(g, last.a) ? last.a : undefined;
		if (!o || !near(o) || o.feign || actors.some(q => same(q, o))) continue;
		const c = { ...o }; if (c.guard) c.guard = { ...c.guard }; if (c.rang) c.rang = { ...c.rang }; delete c.visit; actors.push(c);
	}
	const level = {
		...l, tiles, actors, doors: dup(l.doors, d => on(d))!, cover: l.cover.filter(near).map(c => ({ ...c, loot: undefined, ...(c.leak ? { leak: c.leak.map(at) } : {}) })), items: dup(l.items, i => on(i) && i.kind !== "log")!,
		traps: [], works: l.works ? structuredClone(l.works.filter(w => near({ x: l.rooms[w.room].x + (l.rooms[w.room].w >> 1), y: l.rooms[w.room].y + (l.rooms[w.room].h >> 1) }))) : undefined, clouds: dup(l.clouds, near), pools: dup(l.pools, near), spills: dup(l.spills, near), live: dup(l.live, near), mines: l.mines?.map(m => ({ ...m, ids: [...m.ids] })),
		fuses: undefined, pipes: undefined, remains: [], fallen: [], marks: [], chairs: [], stripes: [], wrecks: [], lifts: [], smoulder: undefined, coming: undefined, visit: undefined, broken: undefined, tales: undefined, terminal: { ...l.terminal },
	} as unknown as Level;
	return {
		...g, rng: dice, level, decks: [], logs: [], msgs: [], events: [], facts: g.facts.map(f => ({ ...f, doors: [...f.doors] })), explored: g.explored.slice(), tally: undefined, marr: undefined, found: undefined, noted: undefined,
		p: { ...p, weapons: p.weapons.map(w => ({ ...w })), on: [...p.on], wares: [...p.wares], cards: [...p.cards], grenades: { ...p.grenades } },
	};
}

// ---------------------------------------------------------------- how it goes on, in the copy

const offHot = (g: Game): Action | undefined => {
	const bad = danger(g); if (!bad.some(q => same(q, g.p))) return;
	const foes = foesOf(g), c = ways(g).filter(c => !bad.some(q => same(q, c))).sort((a, b) => Math.min(9, ...foes.map(f => steps(f, b))) - Math.min(9, ...foes.map(f => steps(f, a))))[0];
	return c && moveTo(g.p, c);
};
const RANK: Partial<Record<ActorKind, number>> = { cantor: -4, controller: -4, bomb: -3, mender: -2, spitter: -2, turret: 5, overseer: -1 };
/** Shoot at the one that matters most. */
const fight: Policy = g => {
	const off = offHot(g); if (off) return off;
	const p = g.p, foes = foesOf(g).sort((a, b) => steps(a, p) + (RANK[a.kind] ?? 0) + a.hp / 30 - steps(b, p) - (RANK[b.kind] ?? 0) - b.hp / 30);
	if (!foes.length) return WAIT;
	const gun = (id: string) => p.weapons.findIndex(w => w.id === id && w.ammo > 0), dist = Math.min(...foes.map(f => steps(f, p))), sg = gun("shotgun"), ls = gun("laser"), pi = gun("pistol");
	const want = sg >= 0 && dist <= 2 ? sg : ls >= 0 && foes[0].hp > 14 ? ls : pi >= 0 ? pi : sg >= 0 && dist <= 4 ? sg : ls;
	if (want >= 0 && want !== p.hand) return { type: "weapon", i: want };
	if (want >= 0) for (const f of foes) { const s = aim(g, f); if (s.ok && s.hits.some(h => h.dmg && !h.a.ally) && !s.self) return { type: "fire", ...at(f) }; }
	const by = foes.find(a => steps(a, p) === 1 && a.kind !== "turret" && canCut(g.level, p.x, p.y, a.x - p.x, a.y - p.y));
	return by ? moveTo(p, by) : WAIT;
};
/** Out of everybody's sight, by the shortest way; there, wait for whoever comes round the corner. */
const hide: Policy = g => {
	const l = g.level, p = g.p, foes = about(g).filter(f => sees(l, f, p) || steps(f, p) < 9), off = offHot(g); if (off) return off;
	if (!foes.some(f => sees(l, f, p))) return WAIT;
	if (foes.every(f => steps(f, p) <= 2)) return fight(g);
	const to = toward(g, c => tile(l, c.x, c.y) !== DOOR && !foes.some(f => sees(l, f, c)), 70); if (to) return moveTo(p, to);
	return fight(g);
};
/** Up to the nearest one whom one cannot see or hit from here. */
const charge: Policy = g => {
	const off = offHot(g); if (off) return off;
	const l = g.level, p = g.p, foes = about(g).filter(f => f.kind !== "turret").sort((a, b) => steps(a, p) - steps(b, p));
	if (!foes.length || (visible(g, foes[0]) && steps(foes[0], p) <= 2)) return fight(g);
	const d = flood(l, foes[0], (x, y) => same(p, { x, y }) || open(g, x, y)), c = ways(g).filter(c => d[idx(l, c.x, c.y)] >= 0).sort((a, b) => d[idx(l, a.x, a.y)] - d[idx(l, b.x, b.y)])[0];
	return c ? moveTo(p, c) : fight(g);
};
/** Behind the nearest sentry, and its cable out. */
const cable: Policy = g => {
	const l = g.level, p = g.p, t = l.actors.filter(a => a.kind === "turret" && a.state !== "off" && !a.ally).sort((a, b) => steps(a, p) - steps(b, p))[0];
	if (!t) return fight(g);
	const b = backOf(t); if (same(b, p)) return moveTo(p, t);
	const to = tile(l, b.x, b.y) === WALL || coverAt(l, b.x, b.y) ? DIRS.map(([dx, dy]) => ({ x: t.x + dx, y: t.y + dy })).filter(c => inCone(t, (t.dir + 4) % 8, c, Math.PI * 0.38)).find(c => open(g, c.x, c.y)) : b;
	if (!to) return fight(g);
	if (same(to, p)) return moveTo(p, t);
	const d = flood(l, to, (x, y) => same(p, { x, y }) || open(g, x, y)), c = ways(g).filter(c => d[idx(l, c.x, c.y)] >= 0).sort((a, b) => d[idx(l, a.x, a.y)] - d[idx(l, b.x, b.y)])[0];
	return c ? moveTo(p, c) : fight(g);
};
/** On toward where it wants to go, whoever is about. */
const onward = (far: Float64Array): Policy => g => {
	const off = offHot(g); if (off) return off;
	const l = g.level, c = ways(g).sort((a, b) => far[idx(l, a.x, a.y)] - far[idx(l, b.x, b.y)])[0];
	return c && far[idx(l, c.x, c.y)] < far[idx(l, g.p.x, g.p.y)] ? moveTo(g.p, c) : fight(g);
};

/** What a situation is worth. */
function worth(g: Game, was: Game, far: Float64Array | undefined, haste: number, nerve: number): number {
	const p = g.p, l = g.level;
	if (g.over === "dead") return -500 + (g.turn - was.turn) * 8;
	if (g.over === "won") return 1000;
	let v = 170 * Math.sqrt(p.hp / p.maxHp) + Math.min(p.shield, p.maxShield) + 0.6 * Math.max(0, p.shield - p.maxShield) + 0.35 * p.energy;
	// (what he calls comes sooner or later: if nothing else moves, no reason to spare him any longer)
	const his = l.actors.find(a => a.kind === "overseer"); const rash = his ? Math.min(1, (nerve - 1) / 1.2) : 0; if (his) v += rash * (40 * (his.calls ?? 0) + (his.broke !== undefined ? 30 : 0));
	for (const a of l.actors) {
		if (a.state === "off" || a.ally || a.still || a.kind === "camera" || a.kind === "cleaner") continue;
		const w = WORTH[a.kind] ?? 6, hp = (a.hp + (a.guard?.n ?? 0) * 0.5) / a.max;
		v -= a.down ? w * 0.35 : (his ? a === his ? nerve : 1 - 0.4 * rash : nerve) * (a.state === "idle" && a !== his ? 0.5 : 1) * w * (0.4 + 0.6 * hp) * (a.stun ? 0.8 : 1);
	}
	for (const id of Object.keys(COST) as GrenadeId[]) v += COST[id] / nerve * (p.grenades?.[id] ?? 0);
	for (const w of p.weapons) v += w.ammo * (w.id === "shotgun" ? 1 : w.id === "laser" ? 1.5 : 0.4);
	if (g.alarm > was.alarm && !his) v -= 22;
	if (g.suspicion) v -= 4;
	if (warm(g, p)) v -= 8;
	if (far) { const a = far[idx(l, was.p.x, was.p.y)], b = far[idx(l, p.x, p.y)]; if (a < 1e6 && b < 1e6) v += haste * Math.max(-10, Math.min(10, a - b)); }
	return v;
}

// ---------------------------------------------------------------- the player

export interface TestPlayer { (g: Game): Action; /** what went wrong in the copies, by message */ slips: Record<string, number>; searches: number; /** what it is after, for looking into it */ after?: string }
export function makePlayer(skill: Skill = SKILL): TestPlayer {
	const seen = new Map<number, Seen>(), slips: Record<string, number> = {}, tried = new Map<string, number>(), done = new Map<number, string>();
	let deck = -1, rested = 0, still = 0, spot = "", lastFoe = -99, flipped = -1, r = 7, wish = "", since = 0, near = Infinity, nerve = 1, lost = false, drift = 0;
	const dice = () => (r = (Math.imul(r, 1103515245) + 12345) & 0x7fffffff);

	/** How a plan turns out, once. */
	function run(g: Game, plan: Plan, seed: number, far: Float64Array | undefined, haste: number, ahead = skill.ahead) {
		const c = copy(g, seen, seed), end = c.turn + ahead;
		try {
			for (const a of plan.first) act(c, a);
			for (let i = 0; c.turn < end && !c.over && i < 40; i++) {
				const foes = foesOf(c);
				if (c.p.wares.includes("surge") && !c.half) { const want = foes.some(f => f.state !== "idle") && (c.p.energy >= 8 || c.p.on.includes("surge")); if (want !== c.p.on.includes("surge") && !(i === 0 && plan.first.length > 1)) act(c, { type: "ware", id: "surge" }); }
				if (!act(c, plan.then(c))) act(c, WAIT);
			}
			plan.sum += worth(c, g, far, haste, nerve);
		} catch (e) { const m = String((e as Error).message).slice(0, 80); slips[m] = (slips[m] ?? 0) + 1; plan.sum -= 20; }
		plan.n++;
	}
	function search(g: Game, far: Float64Array | undefined, haste: number): Action {
		bot.searches++;
		const p = g.p, l = g.level, foes = foesOf(g), plans: Plan[] = [], add = (then: Policy, ...first: Action[]) => plans.push({ first, then, sum: 0, n: 0 });
		const surge: Action[] = p.wares.includes("surge") && (p.on.includes("surge") || p.energy >= 4) && !g.half && flipped !== g.turn ? [{ type: "ware", id: "surge" }] : [], go = far && onward(far);
		const sentry = l.actors.some(a => a.kind === "turret" && a.state !== "off" && !a.ally && visible(g, a));
		const firsts: Action[] = [...ways(g).map(c => moveTo(p, c)), WAIT];
		for (const t of l.actors) if (!t.ally && !t.still && t.state !== "off" && steps(t, p) === 1 && (t.kind !== "turret" || inCone(t, (t.dir + 4) % 8, p, Math.PI * 0.38)) && visible(g, t) && canCut(l, p.x, p.y, t.x - p.x, t.y - p.y)) firsts.push(moveTo(p, t));
		const marks = [...foes, ...l.actors.filter(a => visible(g, a) && (a.kind === "camera" && a.state !== "off" && g.suspicion || a.down && !a.feign))].sort((a, b) => steps(a, p) - steps(b, p)).slice(0, 5);
		for (const f of marks) if (aim(g, f).ok) firsts.push({ type: "fire", ...at(f) });
		p.weapons.forEach((w, i) => { if (i !== p.hand && w.ammo) firsts.push({ type: "weapon", i }); });
		// (a grenade is for more than one, for him, or for when it gets tight)
		const tight = p.hp + p.shield < 0.75 * (p.maxHp + p.maxShield) || foes.length > 2 || foes.some(f => f.kind === "overseer" || f.kind === "brute" || f.kind === "turret" || f.kind === "queen");
		if (tight) for (const id of Object.keys(COST) as GrenadeId[]) if (p.grenades?.[id]) {
			const spots: Pos[] = foes.slice(0, 4).map(at);
			if (id === "smoke") spots.push(...foes.slice(0, 2).map(f => ({ x: Math.round((f.x + p.x) / 2), y: Math.round((f.y + p.y) / 2) })));
			if (id === "emp") for (const f of foes.slice(0, 3)) { const dx = Math.sign(f.x - p.x), dy = Math.sign(f.y - p.y); spots.push({ x: f.x + dx, y: f.y + dy }, { x: f.x + 2 * dx, y: f.y + 2 * dy }); }
			for (const q of spots.filter((q, i) => spots.findIndex(o => same(o, q)) === i)) if (!same(q, p) && steps(q, p) <= THROW && tile(l, q.x, q.y) !== WALL && g.vis[idx(l, q.x, q.y)]) firsts.push({ type: "throw", id, ...q });
		}
		for (const a of firsts) { add(fight, a); add(hide, a); }
		for (const then of [fight, hide, charge, ...(sentry ? [cable] : []), ...(go ? [go] : [])]) { const c = copy(g, seen, 1), a = then(c); add(then, a); if (surge.length) add(then, ...surge, a); }
		const one = dice(); for (let s = 0; s < skill.wide; s++) for (const q of plans) run(g, q, one + s, far, haste, 5);
		const mean = (q: Plan) => q.sum / q.n; plans.sort((a, b) => mean(b) - mean(a));
		let best = plans.slice(0, 8).map(q => ({ ...q, sum: 0, n: 0 }));
		// (with Surge on or off: the best ones once more the other way)
		if (surge.length) best.push(...best.slice(0, 3).filter(q => q.first[0]?.type !== "ware").map(q => ({ first: [...surge, ...q.first], then: q.then, sum: 0, n: 0 })));
		const more = p.hp + Math.min(p.shield, p.maxShield) < 0.6 * (p.maxHp + p.maxShield) ? 3 : 0; for (let s = 0; s < skill.deep + more; s++) { const d = dice(); for (const q of best) run(g, q, d, far, haste); if (s === 0) best = best.sort((a, b) => mean(b) - mean(a)).slice(0, 5); }
		const out = best.sort((a, b) => mean(b) - mean(a))[0].first[0] ?? WAIT; if (out.type === "ware") flipped = g.turn; // (it takes no time: once a turn is enough)
		return out;
	}

	/** How far every cell is from the places it wants to go to, by ways that are safe as far as it knows. */
	function field(g: Game, to: Pos[], known: Actor[]): Float64Array {
		const l = g.level, n = l.w * l.h, cost = new Float64Array(n).fill(1), d = new Float64Array(n).fill(Infinity), ok = new Uint8Array(n);
		for (let i = 0; i < n; i++) { const x = i % l.w, y = (i / l.w) | 0; if (g.explored[i] && l.tiles[i] !== WALL) ok[i] = 1; if (l.tiles[i] === LIFT) ok[i] = 0; if (ok[i] && l.tiles[i] === DOOR && locked(g, x, y)) ok[i] = 0; }
		for (const c of l.cover) ok[idx(l, c.x, c.y)] = 0;
		ok[idx(l, l.terminal.x, l.terminal.y)] = 0; if (l.pod) ok[idx(l, l.pod.x, l.pod.y)] = 0;
		for (const q of [...(l.fires ?? []), ...(l.pools ?? [])]) { cost[idx(l, q.x, q.y)] = 40; if (!("fire" in q) && l.fires?.includes(q)) ok[idx(l, q.x, q.y)] = 0; }
		for (const q of danger(g)) cost[idx(l, q.x, q.y)] += 25;
		for (const q of l.spills ?? []) cost[idx(l, q.x, q.y)] += 2;
		for (const w of l.works ?? []) if (w.gate && !w.done && !l.terminal.used) cost[idx(l, w.gate.x, w.gate.y)] += 25;
		for (const v of l.remains ?? []) if (v.kind === "vent" && g.explored[idx(l, v.x, v.y)]) for (const [dx, dy] of DIRS) cost[idx(l, v.x + dx, v.y + dy)] += 4;
		for (const a of l.actors) if (a.kind !== "camera" && a.kind !== "cleaner" && !a.down && !a.still && (a.kind === "turret" ? g.explored[idx(l, a.x, a.y)] : visible(g, a))) { if (a.kind === "turret" || a.dormant || a.trance || a.state === "off" || a.kind === "egg") ok[idx(l, a.x, a.y)] = 0; else cost[idx(l, a.x, a.y)] += 6; }
		for (const a of known) {
			if ((a.dormant || a.trance) && !a.down) { ok[idx(l, a.x, a.y)] = 0; if (a.trance) for (const [dx, dy] of DIRS) cost[idx(l, a.x + dx, a.y + dy)] += 12; } // (remembered, also when out of sight)
			if (a.state === "off" || a.ally) continue;
			if (a.kind !== "turret" && a.kind !== "camera") continue;
			const far = a.kind === "turret" ? 9 : 7, arc = Math.PI / 4 + (a.kind === "turret" ? Math.PI / 4 : Math.PI / 5);
			for (let y = Math.max(0, a.y - far); y <= Math.min(l.h - 1, a.y + far); y++) for (let x = Math.max(0, a.x - far); x <= Math.min(l.w - 1, a.x + far); x++) if (ok[y * l.w + x] && Math.hypot(x - a.x, y - a.y) <= far && inCone(a, a.home, { x, y }, arc) && clear(l, a, { x, y }) && !smoked(l, { x, y })) cost[y * l.w + x] += a.kind === "turret" ? 9 : 3;
		}
		const buckets: number[][] = [], put = (i: number, c: number) => { d[i] = c; (buckets[c | 0] ??= []).push(i); };
		for (const q of to) { const i = idx(l, q.x, q.y); ok[i] = 1; put(i, 0); }
		for (let b = 0; b < buckets.length; b++) for (const i of buckets[b] ?? []) {
			if ((d[i] | 0) !== b) continue;
			const x = i % l.w, y = (i / l.w) | 0;
			for (const [dx, dy] of DIRS) { const nx = x + dx, ny = y + dy; if (nx < 0 || ny < 0 || nx >= l.w || ny >= l.h) continue; const k = ny * l.w + nx; if ((ok[k] || (nx === g.p.x && ny === g.p.y)) && d[i] + cost[i] < d[k] && canCut(l, nx, ny, -dx, -dy)) put(k, d[i] + cost[i]); }
		}
		return d;
	}

	/** Furniture, or a sleeping bomb, with something behind it that one has not seen or cannot get at. */
	const inWay = (g: Game): Pos[] => {
		const l = g.level, hides = (q: Pos) => (tried.get(`${g.deck}:!${q.x},${q.y}`) ?? 0) < 30 && DIRS.some(([dx, dy]) => { const c = { x: q.x + dx, y: q.y + dy }; return c.x > 0 && c.y > 0 && c.x < l.w - 1 && c.y < l.h - 1 && (!g.explored[idx(l, c.x, c.y)] || l.items.some(i => same(i, c) && (i.kind !== "card" || i.color !== "white"))); });
		return [...l.cover.filter(c => !c.fixed), ...[...seen.values()].map(s => s.a).filter(a => a.kind === "bomb" && a.dormant)].filter(q => g.explored[idx(l, q.x, q.y)] && hides(q));
	};
	const shootable = (g: Game, from: Pos, q: Pos) => steps(from, q) >= 3 && steps(from, q) <= 6 && clear(g.level, from, q);

	/** Where to go next: the places, and what to do there (a cell to walk into, or the lift). */
	function aims(g: Game): { to: Pos[]; into?: Pos; why: string }[] {
		const l = g.level, p = g.p, known = (q: Pos) => !!g.explored[idx(l, q.x, q.y)], skip = (q: Pos) => (tried.get(`${g.deck}:${q.x},${q.y}`) ?? 0) > 40, out: ReturnType<typeof aims> = [];
		const beside = (q: Pos, straight = false) => DIRS.filter(([dx, dy]) => !straight || !dx || !dy).map(([dx, dy]) => ({ x: q.x + dx, y: q.y + dy })).filter(c => known(c) && (same(c, p) || open(g, c.x, c.y)) && canCut(l, c.x, c.y, q.x - c.x, q.y - c.y));
		const hurt = p.maxHp - p.hp, sg = p.weapons.find(w => w.id === "shotgun"), his = l.actors.some(a => a.kind === "overseer");
		const wants = (i: Level["items"][number], last: boolean) => known(i) && !skip(i) && (i.kind === "med" ? hurt >= (last ? 6 : 18) : i.kind === "shells" ? !!sg && sg.ammo <= (last ? 11 : 6) : i.kind === "cell" ? p.shield <= p.maxShield * (last ? 1.5 : 1) : i.kind === "card" && i.color === "white" ? !his : true);
		if (l.pod && known(l.pod) && l.doors.every(d => d.lock !== "white")) out.push({ to: [l.pod], why: "pod" });
		if (!l.terminal.used && known(l.terminal)) out.push({ to: beside(l.terminal), into: l.terminal, why: "console" });
		const items = l.items.filter(i => wants(i, false)); if (items.length) out.push({ to: items, why: "item" });
		const boxes = l.cover.filter(c => c.loot && !c.stash && known(c) && !skip(c)); if (boxes.length) out.push({ to: boxes.flatMap(c => beside(c)), why: "box" });
		const doors = l.doors.filter(d => d.lock && !d.wide && p.cards.includes(d.lock) && known(d)); if (doors.length) out.push({ to: doors.map(at), why: "lock" });
		const edge: Pos[] = [];
		for (let y = 1; y < l.h - 1; y++) for (let x = 1; x < l.w - 1; x++) { const i = y * l.w + x; if (g.explored[i] && l.tiles[i] !== WALL && l.tiles[i] !== LIFT && open(g, x, y) && !skip({ x, y }) && (!g.explored[i - 1] || !g.explored[i + 1] || !g.explored[i - l.w] || !g.explored[i + l.w])) edge.push({ x, y }); }
		if (edge.length) out.push({ to: edge, why: "explore" });
		const rest = l.items.filter(i => wants(i, true)); if (rest.length) out.push({ to: rest, why: "rest" });
		if (his && p.cards.includes("violet")) { const a = l.actors.find(a => a.kind === "overseer")!, s = seen.get(a.id); if (s) out.push({ to: beside(s.a), why: "marr" }); }
		// (the whole station is searched, and a card is still missing: what stands in the way is shot to pieces)
		if (lost) { const w = inWay(g), to: Pos[] = []; for (const q of w) for (let y = q.y - 6; y <= q.y + 6; y++) for (let x = q.x - 6; x <= q.x + 6; x++) if (x > 0 && y > 0 && x < l.w - 1 && y < l.h - 1 && known({ x, y }) && (same(p, { x, y }) || open(g, x, y)) && shootable(g, { x, y }, q)) to.push({ x, y }); if (to.length) out.push({ to, why: "break" }); }
		// the lift that leads soonest to a deck with something left to do
		const todo = (k: number) => { if (k === SHIP_BAY) return 0; if (g.left[k] < 0) return 1; const o = levelOf(g, k), e = k === g.deck ? g.explored : g.decks[k]!.explored, kn = (q: Pos) => !!e[idx(o, q.x, q.y)]; if (p.hp < 0.55 * p.maxHp && o.items.some(i => i.kind === "med" && kn(i))) return 4; if (o.pod && kn(o.pod) && o.doors.every(d => d.lock !== "white")) return 5; if (done.get(k) === p.cards.join()) return 0; return o.doors.some(d => d.lock && p.cards.includes(d.lock) && !d.wide && kn(d)) ? 3 : o.items.some(i => kn(i) && i.kind === "card" && !(i.color === "white" && o.actors.some(a => a.kind === "overseer"))) ? 2 : lost ? 1 : 0; };
		const dist = new Map<number, [number, number]>([[g.deck, [0, -1]]]), queue = [g.deck];
		for (let q = 0; q < queue.length; q++) { const k = queue[q]; if (g.left[k] < 0 && k !== g.deck) continue; const o = levelOf(g, k), e = k === g.deck ? g.explored : g.decks[k]!.explored; for (const x of o.lifts) if (e[idx(o, x.x, x.y)] && !dist.has(x.to) && x.to !== SHIP_BAY) { dist.set(x.to, [dist.get(k)![0] + 1, k === g.deck ? x.to : dist.get(k)![1]]); queue.push(x.to); } }
		const next = queue.slice(1).map(k => ({ k, t: todo(k) })).filter(o => o.t).sort((a, b) => b.t - a.t || dist.get(a.k)![0] + 0.7 * a.k - dist.get(b.k)![0] - 0.7 * b.k); // (the lower decks are the worse ones)
		for (const o of next) { const x = l.lifts.find(x => x.to === dist.get(o.k)![1])!; out.push({ to: [x], why: "lift" }); }
		// (nothing left anywhere: what it has let be gets another chance)
		if (!out.length || (!next.length && out.every(o => o.why === "marr"))) { tried.clear(); done.clear(); lost = true; }
		return out;
	}

	const think = (g: Game): Action => {
		if (deck >= 0 && deck !== g.deck) done.set(deck, g.p.cards.join());
		const l = g.level, p = g.p;
		if (deck !== g.deck) { deck = g.deck; seen.clear(); rested = 0; }
		for (const a of l.actors) if (!a.feign && (visible(g, a) || ((a.kind === "turret" || a.kind === "camera") && seen.has(a.id) && a.state === "off"))) seen.set(a.id, { a: { ...a }, turn: g.turn });
		// (a shot out of the dark shows where he stands)
		for (const e of g.events) if (e.type === "shot" && (e.by === "enemy" || e.by === "bullet" || e.by === "acid")) { const a = l.actors.find(a => same(a, e.from) && a.kind !== "turret"); if (a) { seen.set(a.id, { a: { ...a }, turn: g.turn }); lastFoe = g.turn; } }
		for (const id of seen.keys()) if (!l.actors.some(a => a.id === id)) seen.delete(id);
		const known = [...seen.values()].map(s => s.a), foes = foesOf(g), here = `${p.x},${p.y}`;
		still = here === spot ? still + 1 : 0; spot = here;

		// the way on
		let goal: { to: Pos[]; into?: Pos; why: string } | undefined, far: Float64Array | undefined;
		for (const o of aims(g)) { if (!o.to.length) continue; const f = field(g, o.to, known); if (f[idx(l, p.x, p.y)] < 1e6) { goal = o; far = f; break; } }
		bot.after = goal && `${goal.why} ${goal.to.slice(0, 3).map(q => `${q.x},${q.y}`).join(" ")}`;
		const step = far && ways2(g).filter(c => far![idx(l, c.x, c.y)] < far![idx(l, p.x, p.y)] || far![idx(l, c.x, c.y)] === 0).sort((a, b) => far![idx(l, a.x, a.y)] - far![idx(l, b.x, b.y)])[0];

		// (it does not stand before the same thing for ever: first it makes up its mind and goes, then it lets it be)
		const key = goal ? `${g.deck} ${goal.why} ${goal.into ?? goal.to.length > 3 ? "" : goal.to.map(q => `${q.x},${q.y}`).join()}` : "", best = far ? far[idx(l, p.x, p.y)] : 0;
		if (key !== wish || best < near - 0.5) { wish = key; near = best; since = g.turn; }
		const late = g.turn - since, letBe = () => { const q = [...goal!.to].sort((a, b) => steps(a, p) - steps(b, p))[0]; tried.set(`${g.deck}:${q.x},${q.y}`, 99); since = g.turn; near = Infinity; };
		nerve = 1 + Math.min(2.5, Math.max(0, late - 60) / 100); // (the longer it takes, the bolder)
		if (goal && late > 260 && goal.why !== "marr" && goal.why !== "lift" && goal.why !== "pod") letBe();
		const hot0 = danger(g).some(q => same(q, p));
		const bold = goal?.why !== "marr" && (late > 130 && late % 130 < 40 && !foes.some(f => f.state !== "idle" && f.kind !== "mender" && f.kind !== "turret") || late > 50 && p.calm > 50 && !hot0);
		// (a lift, or the shuttle, one step away: nobody follows)
		if (step && goal && (goal.why === "lift" || goal.why === "pod") && far![idx(l, step.x, step.y)] === 0 && (goal.why === "pod" || p.hp > 0.5 * p.maxHp || foes.length)) return moveTo(p, step);
		const awake = foes.filter(f => f.state !== "idle" && !(f.kind === "turret" && !eyes(g, f, p) && !(step && eyes(g, f, step)) && f.state !== "aim")), hot = danger(g).some(q => same(q, p)), lurk = known.some(a => a.state !== "idle" && a.state !== "off" && a.kind !== "turret" && a.kind !== "camera" && !a.down && g.turn - seen.get(a.id)!.turn <= 8 && steps(a, p) <= 9);
		const watched = foes.some(f => f.kind === "turret" && f.state !== "off" && !f.stun && (eyes(g, f, p) || (step && eyes(g, f, step))));
		if (awake.length || foes.some(f => f.kind !== "turret" && steps(f, p) <= 9)) lastFoe = g.turn;
		const weak = p.shield < p.maxShield || p.energy < 14 || p.weapons.some(w => w.id === "pistol" && w.ammo < holds(w) - 1);
		if (!bold && (awake.length || hot || watched || g.suspicion || foes.some(f => f.kind !== "turret") || (lurk && g.turn - lastFoe < 9))) { rested = 0; return search(g, far, weak ? 0.2 : Math.min(3, 0.8 + late * 0.015)); }

		// (somebody who only gets in the way, for ever)
		if (bold && late > 80) for (const f of foes) if (f.state !== "idle" && f.kind !== "turret" && steps(f, p) <= 6) { const s = aim(g, f); if (s.ok && !s.self && s.hits.some(h => h.a === f)) return { type: "fire", ...at(f) }; if (p.hand !== 0 && p.weapons[0].ammo) return { type: "weapon", i: 0 }; }

		// nobody about: the light at a fallen husk's neck, and a rest
		const husk = l.actors.find(a => a.down && !a.feign && a.kind !== "robot" && visible(g, a) && p.weapons[0].ammo);
		if (husk) { if (p.hand !== 0) return { type: "weapon", i: 0 }; const s = aim(g, husk); if (s.ok && s.hits.some(h => h.a === husk)) return { type: "fire", ...at(husk) }; }
		if (p.on.includes("surge")) return { type: "ware", id: "surge" };
		if (weak && rested < 60 && !bold) { rested++; const to = warm(g, p) && toward(g, c => !warm(g, c)); return to ? moveTo(p, to) : WAIT; }
		// (nowhere to go, though the station is not done: everything again, the other decks too)
		if (!goal && still > 12) { tried.clear(); done.clear(); done.set(g.deck, p.cards.join()); lost = true; still = 0; }
		if (!goal || !far) { rested = 0; return ways(g).length && still > 20 ? moveTo(p, ways(g)[dice() % ways(g).length]) : WAIT; }
		if (far[idx(l, p.x, p.y)] === 0) {
			const k = `${g.deck}:${p.x},${p.y}`; tried.set(k, (tried.get(k) ?? 0) + 1); rested = 0;
			if (goal.into) return moveTo(p, goal.into);
			if (goal.why === "break") {
				tried.set(k, 0); if (p.hand !== 0) return { type: "weapon", i: 0 }; if (!p.weapons[0].ammo) return WAIT;
				const q = inWay(g).find(q => shootable(g, p, q)); if (!q) { tried.set(k, 99); return WAIT; }
				const w = `${g.deck}:!${q.x},${q.y}`, ok = aim(g, q).ok; tried.set(w, (tried.get(w) ?? 0) + (ok ? 2 : 50)); return ok ? { type: "fire", ...at(q) } : WAIT;
			}
			if (goal.why === "lift") return { type: "lift" };
			if (goal.why === "box") { const c = l.cover.find(c => c.loot && !c.stash && steps(c, p) === 1 && canCut(l, p.x, p.y, c.x - p.x, c.y - p.y)); if (c) { const q = `${g.deck}:${c.x},${c.y}`; tried.set(q, (tried.get(q) ?? 0) + 14); return moveTo(p, c); } }
			tried.set(k, 99); return WAIT;
		}
		const giveUp = () => { letBe(); still = 0; rested = 0; };
		if (!step) { if (still > 12) giveUp(); return WAIT; }
		const k = `${g.deck}:${step.x},${step.y}`; tried.set(k, (tried.get(k) ?? 0) + 1); if (still > 90) giveUp();
		// (to and fro between two wishes: neither of them, for now)
		if (tried.get(k)! > 30 && goal.why !== "lift" && goal.why !== "pod" && goal.why !== "marr" && goal.why !== "break") { for (const q of goal.to) tried.set(`${g.deck}:${q.x},${q.y}`, 99); tried.set(k, 0); drift = 8; }
		if (tried.get(k)! > 45) { tried.set(k, 0); drift = 8; }
		if (drift > 0) { drift--; const c = ways2(g); if (c.length) return moveTo(p, c[dice() % c.length]); }
		if (g.turn % 12 === 0) rested = 0;
		return moveTo(p, step);
	};
	let turn = -1, idle = 0;
	const bot = ((g: Game): Action => {
		if (g.turn !== turn) { turn = g.turn; idle = 0; }
		const a = think(g);
		// (something that takes no time, over and over: a wait ends it)
		if (++idle <= 8) return a;
		const m = `again and again: ${JSON.stringify(a)} (${bot.after?.split(" ")[0]})`; slips[m] = (slips[m] ?? 0) + 1;
		return WAIT;
	}) as TestPlayer;
	bot.slips = slips; bot.searches = 0;
	return bot;
}
/** As `ways`, with lifts and the shuttle. */
const ways2 = (g: Game) => DIRS.map(([dx, dy]) => ({ x: g.p.x + dx, y: g.p.y + dy })).filter(c => open(g, c.x, c.y) && canCut(g.level, g.p.x, g.p.y, c.x - g.p.x, c.y - g.p.y));
/** Could this sentry look there, as it swings? */
const eyes = (g: Game, t: Actor, q: Pos) => Math.hypot(t.x - q.x, t.y - q.y) <= 9.5 && inCone(t, t.home, q, Math.PI / 2) && clear(g.level, t, q) && sees(g.level, t, q);
