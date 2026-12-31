import { litAt } from "../core/lamps.ts";
import { airless } from "../core/bay.ts";
import { strikes, visible } from "../core/game.ts";
import { gameClock } from "@engine/game/clock";
import { ACTOR_TYPES } from "@engine/game/actors";
import { dirTo, same } from "../core/grid.ts";
import { floorAt } from "./level.ts";
import { DIRS, type Actor, type Dir, type Game, type Level, type Pos, type WeaponId } from "../core/types.ts";

/** Keeps the engine's moving figures in step with the game. Turrets and cameras are drawn by scene.ts. */

/** The engine's picture for each kind, and how it is told from others that use the same: size, and a colour over its own. */
interface Look { size?: number; color?: string; floor?: boolean }
const SHEETS: Partial<Record<Actor["kind"], [sheet: string, look: Look]>> = {
	crawler: ["crawler1", {}], skitter: ["skitter1", {}], stalker: ["stalker1", {}], spitter: ["spitter1", {}],
	trooper: ["trooper1", {}], cantor: ["jammer1", {}], rewired: ["rewired1", {}], queen: ["queen1", {}], overseer: ["overseer1", {}], controller: ["controller1", {}],
	brute: ["brute1", {}], robot: ["guard1", {}], bomb: ["charge1", {}], mender: ["mender1", {}], cleaner: ["cleaner1", {}], diver: ["husk_suit1", {}], revenant: ["overseer_husk1", {}],
};
const lookOf = (a: Actor, look: Look): Look => a.elite ? { ...look, size: (look.size ?? 1) * 1.25, color: look.color ?? "#ff9c80" } : look;
// the enemies drawn for this game (art/gen/actors, put together by tools/actors.py): ten rows each. The second type of each stands there
// taking aim, or about to strike
const OWN = { idleRow: 0, walkRows: [1, 2, 3, 4], shootRow: 6, hitRow: 7, dieRows: [8], wreckRow: 9, rows: 10, cols: 5, cellAspect: 1 };
// (how high a cell of its sheet stands; the small ones were cut out larger, see ZOOM there)
const LEGS4 = [1, 0, 2, 0], ROLLS = [1, 2];
for (const [name, height, walkRows, base] of [
	["trooper1", 1.02], ["rewired1", 1.02], ["husk_suit1", 1.12], ["overseer1", 1.2], ["overseer_husk1", 1.2], ["brute1", 1.3, undefined, "robot1"], ["stalker1", 1, LEGS4], ["spitter1", 0.95, LEGS4], ["queen1", 1.35, LEGS4], ["skitter1", 0.92, LEGS4],
	["guard1", 1.16, undefined, "robot1"], ["crawler1", 0.48, LEGS4], ["charge1", 0.64, ROLLS, "robot1"], ["jammer1", 1.12, ROLLS, "robot1"],
	["controller1", 1.08, ROLLS, "robot1"], ["mender1", 0.74, ROLLS, "robot1"], ["cleaner1", 0.7, ROLLS, "robot1"],
] as [string, number, number[]?, string?][]) {
	const lit = !["rewired1", "skitter1", "crawler1"].includes(name);
	ACTOR_TYPES[name] ??= { ...ACTOR_TYPES[base ?? "zombie1"], ...OWN, ...(walkRows ? { walkRows } : {}), sheet: name, height, glow: lit ? { intensity: name === "spitter1" ? 0.45 : 1.4 } : undefined };
	// (where no lamp reaches it: a figure takes more of the little light there is than the plates it stands on)
	if (name === "cleaner1") ACTOR_TYPES[name + "_dark"] ??= { ...ACTOR_TYPES[name] };
	ACTOR_TYPES[name + "_aim"] ??= { ...ACTOR_TYPES[name], idleRow: 5 };
}
// the hero (art/gen/hero), once for each weapon. One step is half of his walk: which half, he changes himself (see `set`)
const HERO: WeaponId[] = ["pistol", "shotgun", "laser", "hands"], HALVES = [[1, 2], [3, 4]];
for (const w of HERO) {
	ACTOR_TYPES[`hero_${w}`] ??= { ...ACTOR_TYPES.survivor1, ...OWN, walkRows: HALVES[0], sheet: `hero_${w}1`, height: 1.08, glow: { intensity: 1.1 } };
	ACTOR_TYPES[`hero_${w}_aim`] ??= { ...ACTOR_TYPES[`hero_${w}`], idleRow: 5 };
}
// (the same two as they lie, without blood, for those who switch it off: tools/fallen.py)
const LYING = { rows: 1, cols: 5, idleRow: 0, walkRows: [0], shootRow: 0, hitRow: 0, dieRows: [0], wreckRow: 0, glow: undefined };
ACTOR_TYPES.hero_fallen ??= { ...ACTOR_TYPES.hero_pistol, ...LYING, sheet: "hero_fallen1" }; ACTOR_TYPES.crew_fallen ??= { ...ACTOR_TYPES.survivor1, ...LYING, sheet: "crew_fallen1" };
/** The sheet of a kind. */
export const sheetFor = (kind: Actor["kind"]) => SHEETS[kind]?.[0];
/** The pictures of all who are on a deck, and of the hero: fetched before anybody is seen. */
export const sheetsOf = (l: Level): string[] => [...HERO.map(w => `hero_${w}1`), "hero_fallen1", "crew_fallen1", ...new Set([...l.actors.flatMap(a => SHEETS[a.kind]?.[0] ?? []), ...l.works?.some(w => w.mouth) ? ["overseer1"] : [], ...l.works?.some(w => w.kind === "pane") ? ["overseer_husk1"] : []])];
// (in the air, as long as the leap lasts)
ACTOR_TYPES.stalker1_leap ??= { ...ACTOR_TYPES.stalker1, walkRows: [4] };
/** The sheet of a figure, whatever it is doing. */
const plain = (type: string) => type.startsWith("hero_") ? "hero" : type.replace(/_(aim|leap|dark)$/, "");
const FACING = ["N", "E", "E", "E", "S", "W", "W", "W"] as const, MOVE_MS = 150, CLIMB_MS = 340, NEVER = -1e9;
/** What else shows as an attack. */
const BLOWS: ReadonlySet<string> = new Set(["bite", "hum", "shriek", "mend", "call"]);
export const PLAYER = 0;
const SLOWER = 1.65;
/** Bodies have numbers of their own, far above the living. */
const BODIES = 1e6;

export interface Figure {
	id: number; type: string; cell: Pos; from: Pos; moveStart: number; facing: typeof FACING[number]; lookAt: Pos;
	y: number; fromY: number; moveMs: number; hitAt: number; lastAttack: number; diedAt: number | null; [rest: string]: unknown;
}
export class Figures {
	private known = new Map<number, Figure>();
	private seenEvents: unknown = null;
	private level: unknown = null;
	/** how long a step takes, in ms: the hero's. The others take longer (SLOWER), so that you can follow them; where they are not there yet when they move on, they go on from where they are */
	pace = MOVE_MS;
	/** the player is choosing a target: the hero raises his weapon */
	aiming = false;
	/** what at: he turns to it */
	mark: Pos | null = null;
	private half = 0;
	private lost = false;
	/** the fallen that an open hangar has just taken along: which sheet, and where from */
	swept: { sheet: string; at: Pos }[] = [];
	/** without it the hero does not bleed when he is hit, nor lie in it, and the dead of the crew neither */
	get blood() { return this.bloody; }
	set blood(on: boolean) { this.bloody = on; for (const w of HERO) ACTOR_TYPES[`hero_${w}`].hitRow = ACTOR_TYPES[`hero_${w}_aim`].hitRow = on ? OWN.hitRow : OWN.idleRow; for (const id of [...this.known.keys()]) if (id >= BODIES) this.known.delete(id); }
	private bloody = true;

	/** Somebody whom the vacuum pulls at, and who has got hold of something: close to it, and his feet off the floor toward the middle of the room. */
	private holdOn(id: number, at: Pos, grip: Pos | undefined, l: Level) {
		const f = this.known.get(id); if (!f || !grip === !f.tipped) return;
		const r = l.rooms[l.roomAt[at.y * l.w + at.x]], side = r && r.x + (r.w - 1) / 2 < at.x ? -1 : 1;
		this.known.set(id, { ...f, tipped: grip ? { roll: side * Math.PI / 3, x: (grip.x - at.x) * 0.3, z: (grip.y - at.y) * 0.3 } : undefined });
	}
	private set(id: number, type: string, at: Pos, dir: Dir, hostile: boolean, look?: Look) {
		const now = gameClock.now(), y = floorAt(this.level as Level, at);
		let f = this.known.get(id);
		if (f && f.type !== type && plain(f.type) === plain(type) && f.diedAt === null) f = { ...f, type, look };
		if (!f || f.type !== type || f.diedAt !== null || f.hostile !== hostile) this.known.set(id, f = {
			id, type, cell: { x: at.x, y: at.y }, y, from: { x: at.x, y: at.y }, fromY: y, moveStart: NEVER, moveMs: MOVE_MS, facing: "S", lookAt: at, patrol: [], target: 0, forward: true, waitUntil: 1e12,
			hp: 1, hostile, lastSeenAt: NEVER, lastSeenCell: null, retreatSteps: 0, advanced: false, volleyLeft: 0, lastAttack: NEVER, stunnedUntil: 0, disarmedUntil: 0, slowedUntil: 0, hitAt: NEVER, diedAt: null, dormant: false, fooled: false, look,
		});
		else if (f.cell.x !== at.x || f.cell.y !== at.y) {
			if (id === PLAYER) { this.half = 1 - this.half; for (const w of HERO) ACTOR_TYPES[`hero_${w}`].walkRows = ACTOR_TYPES[`hero_${w}_aim`].walkRows = HALVES[this.half]; }
			const near = Math.max(Math.abs(f.cell.x - at.x), Math.abs(f.cell.y - at.y)) <= 11, far = Math.hypot(f.cell.x - at.x, f.cell.y - at.y);
			f = { ...f, from: near ? this.place(id, f.cell) : { x: at.x, y: at.y }, cell: { x: at.x, y: at.y }, fromY: near ? f.y : y, y, moveMs: (id === PLAYER ? 1 : SLOWER) * ( near && y !== f.y ? Math.max(CLIMB_MS, this.pace) : near && far > 3 ? Math.max(this.pace, far * 45) : this.pace), moveStart: now };
		}
		// (the engine's own headings are the four sides; what it looks at may be anywhere)
		f = { ...f, facing: FACING[dir], lookAt: { x: at.x + DIRS[dir][0], y: at.y + DIRS[dir][1] } };
		this.known.set(id, f);
	}

	/** Where somebody is on the way from one cell to the next. */
	place(id: number, or: Pos): Pos {
		const f = this.known.get(id), t = f ? (gameClock.now() - f.moveStart) / f.moveMs : 1;
		return !f || f.diedAt !== null || t >= 1 ? or : { x: f.from.x + (f.cell.x - f.from.x) * t, y: f.from.y + (f.cell.y - f.from.y) * t };
	}
	/** The figures to draw: the player, the enemies in sight, and those that fell. */
	sync(g: Game): Figure[] {
		const now = gameClock.now(), fresh = g.events !== this.seenEvents, seen = (p: Pos) => g.vis[p.y * g.level.w + p.x] > 0;
		this.seenEvents = g.events;
		if (g.level !== this.level) { this.level = g.level; this.lost = false; this.known.clear(); }
		const at = (p: Pos) => [...this.known.values()].find(f => f.diedAt === null && f.cell.x === p.x && f.cell.y === p.y);
		// (who was hit is told by the cell the number floats over, before anybody moves on)
		// (who went out into space lies nowhere: bay.ts has him)
		if (fresh) for (const e of g.events) if (e.type === "gone" && e.id) this.known.delete(e.id);
		this.swept = []; const bays = g.level.works?.filter(w => w.mouth && w.state === "on") ?? [];
		if (bays.length) for (const f of [...this.known.values()]) if (f.diedAt !== null && f.id !== PLAYER && f.id < BODIES && bays.some(w => airless(g.level, w, f.cell)) && !g.level.actors.some(a => a.id === f.id)) { this.known.delete(f.id); this.swept.push({ sheet: plain(f.type), at: f.cell }); }
		if (fresh) for (const e of g.events) if (e.type === "float" && (e.tone === "hit" || e.tone === "hurt")) { const f = at(e.at); if (f) this.known.set(f.id, { ...f, hitAt: now + e.delay }); }
		this.set(PLAYER, g.over === "dead" && !this.bloody ? "hero_fallen" : // (who holds on does it with both hands)
			`hero_${g.p.grip ? "hands" : g.p.weapons[g.p.hand].id}${this.aiming && !g.p.grip ? "_aim" : ""}`, g.p, this.aiming && this.mark && !same(this.mark, g.p) ? dirTo(g.p, this.mark) as Dir : g.p.dir, false);
		this.holdOn(PLAYER, g.p, g.p.grip, g.level);
		const alive = new Set([PLAYER]), dark = new Set<number>();
		for (const a of g.level.actors) {
			const sheet = SHEETS[a.kind];
			if (!sheet) continue;
			// (a rewired husk that fell lies there until it gets up)
			if (a.down) { const f = this.known.get(a.id); if (!f) { this.set(a.id, sheet[0], a, a.dir, true, lookOf(a, sheet[1])); this.known.set(a.id, { ...this.known.get(a.id)!, diedAt: now - 60000 }); } continue; }
			alive.add(a.id); if (!visible(g, a)) dark.add(a.id);
			const was = this.known.get(a.id), leapt = a.kind === "stalker" && was && Math.max(Math.abs(was.cell.x - a.x), Math.abs(was.cell.y - a.y)) > 1;
			const dim = a.kind === "cleaner" && !!g.level.dark && !litAt(g.level, a) && Math.hypot(a.x - g.p.x, a.y - g.p.y) > 1.5;
			// (who has you within reach raises its claws, and turns to you)
			const strike = strikes(g, a);
			this.set(a.id, dim ? "cleaner1_dark" : leapt ? "stalker1_leap" : (strike || a.state === "aim" || (a.busy && a.kind !== "trooper" && a.kind !== "rewired")) && `${sheet[0]}_aim` in ACTOR_TYPES ? `${sheet[0]}_aim` : sheet[0], a, strike ? dirTo(a, g.p) as Dir : a.dir, !a.dormant && a.kind !== "cleaner", dim ? { ...sheet[1], color: "#6a707e" } : a.dormant ? { ...sheet[1], color: "#6d7684" } : a.frozen ? { ...lookOf(a, sheet[1]), color: "#74baff" } : lookOf(a, sheet[1])); this.holdOn(a.id, a, a.grip, g.level);
		}
		// (robots that were shot, and that somebody may still repair: they lie there when you come back)
		for (const { a } of g.level.wrecks ?? []) { const sheet = SHEETS[a.kind]; if (sheet && !this.known.has(a.id)) { this.set(a.id, sheet[0], a, a.dir, true, lookOf(a, sheet[1])); this.known.set(a.id, { ...this.known.get(a.id)!, diedAt: now - 60000 }); } }
		// (and all the others: the deck remembers them, see lie() in game.ts)
		for (const d of g.level.fallen ?? []) { const sheet = SHEETS[d.kind], f = this.known.get(d.id); if (!sheet || (f && (f.diedAt === null || (f.cell.x === d.x && f.cell.y === d.y)))) continue; this.known.delete(d.id); const as = { ...d } as unknown as Actor; this.set(d.id, sheet[0], d, d.dir, d.kind !== "cleaner", lookOf(as, sheet[1])); this.known.set(d.id, { ...this.known.get(d.id)!, diedAt: now - 60000 }); }
		// those who were dead before you came
		(g.level.remains ?? []).forEach((r, i) => {
			if ((r.kind !== "body" && r.kind !== "husk") || this.known.has(BODIES + i)) return;
			if (r.kind === "husk") this.set(BODIES + i, SHEETS.rewired![0], r, r.dir, true, SHEETS.rewired![1]); else this.set(BODIES + i, this.bloody ? "survivor1" : "crew_fallen", r, r.dir, false);
			this.known.set(BODIES + i, { ...this.known.get(BODIES + i)!, diedAt: now - 60000 });
		});
		if (fresh) for (const e of g.events) if (e.type === "shot" || (e.type === "cue" && BLOWS.has(e.what))) { const f = at(e.type === "shot" ? e.from : e.at); if (f && (e.type === "shot" || f.id !== PLAYER)) this.known.set(f.id, { ...f, lastAttack: now + (e.type === "shot" ? e.delay : 0) }); }
		for (const f of this.known.values()) if (f.diedAt === null && (!alive.has(f.id) || (f.id === PLAYER && g.over === "dead"))) this.known.set(f.id, { ...f, diedAt: now + 90 });
		const lost = g.events.some(e => e.type === "gone" && e.id === PLAYER) && g.over === "dead"; if (lost) this.lost = true;
		return [...this.known.values()].filter(f => f.id === PLAYER ? !this.lost : (f.diedAt !== null ? g.explored[f.cell.y * g.level.w + f.cell.x] : seen(f.cell) && !dark.has(f.id)));
	}
}
