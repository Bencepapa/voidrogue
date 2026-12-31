import * as THREE from "three";
import { DIRS, type Game, type Level, type Pos, type Works } from "../core/types.ts";
import { blown, jets, type Jet } from "../core/works.ts";
import { outlets, type Outlet } from "./air.ts";
import { REFILLS, sill } from "../core/bay.ts";
import { pitAt } from "../core/grid.ts";
import { floorAt } from "./level.ts";

/** One place smoke comes from, as the engine wants it. It is read every frame, so it can be moved and stopped at any time. */
export interface Emitter { x: number; y: number; z: number; ceiling: number; floor: number; blow?: [number, number, number]; density: number; size: number; color: THREE.Color; cell: string; paused?: boolean; life?: number; spread?: number; opacity?: number; opacityDark?: number }
export type MakeSmoke = (emitters: Emitter[]) => () => void;

const CLOUDS = 36, BURNT = 14;
/**
 * The smoke of gratings and grenades: the engine's own puffs. They take their light from the deck's lamps where they are, show thick
 * in the light and thin in the dark, and do not go through walls.
 */
export class Fumes {
	private make: MakeSmoke;
	private stop: (() => void) | null = null;
	private rest: (() => void)[] = [];
	private jets: { e: Emitter; o: Outlet; gone?: boolean }[] = [];
	private clouds: Emitter[] = [];
	private burnt: Emitter[] = [];
	/** what blows out of the walls of the rooms that do something themselves, and the gas that hangs in them */
	private walls: { e: Emitter; w: number; j?: Jet; at?: Pos }[] = [];
	/** the air that comes back into a hangar once its door is shut: hard out of its walls, ever softer */
	private air: { e: Emitter; w: number; way: [number, number] }[] = [];
	private level: Level["tiles"] | null = null;
	constructor(make: MakeSmoke) { this.make = make; }
	private start(l: Level, deck: number) {
		this.clear(); this.level = l.tiles;
		this.jets = outlets(l, deck).map(o => { const up = floorAt(l, { x: o.x, y: Math.round(o.y) }); return { o, e: { x: o.x, y: up + o.up, z: o.y, floor: up, ceiling: up + 1.5, blow: o.blow, density: o.density, size: o.size, color: new THREE.Color(o.color), cell: `${o.x},${Math.round(o.y)}`, life: o.life, opacity: o.opacity, opacityDark: 0.45 } }; });
		// (made once and let go where a grenade falls: a new set would begin with all its puffs half way up)
		this.clouds = Array.from({ length: CLOUDS }, () => ({ x: 0, y: 0, z: 0, floor: 0, ceiling: 1.2, density: 0.8, size: 1.9, spread: 0.9, life: 0.8, color: new THREE.Color("#cfd3d8"), cell: "", paused: true, opacity: 1.25, opacityDark: 0.8 }));
		this.burnt = Array.from({ length: BURNT }, () => ({ x: 0, y: 0, z: 0, floor: 0, ceiling: 1.9, density: 0.6, size: 0.9, spread: 0.12, life: 1, blow: [0.05, 0.5, 0], color: new THREE.Color("#aeb2b8"), cell: "", paused: true, opacity: 1.1, opacityDark: 0.7 }));
		this.walls = (l.works ?? []).flatMap((w, i) => {
			const color = () => new THREE.Color(w.kind === "wash" ? "#cdb54c" : "#7fdc4a"), wash = w.kind === "wash", hang = w.kind !== "purge" && w.kind !== "fumes" ? [] : blown(l, w, 9).filter(c => (c.x + c.y) % 2 === 0);
			return [...jets(l, w).map(j => { const [dx, dy] = DIRS[j.side], hard = wash ? Math.min(l.rooms[w.room].w, l.rooms[w.room].h) * 0.8 : 1.4; return { w: i, j, e: { x: j.x + dx * 0.4, y: 0.5, z: j.y + dy * 0.4, floor: 0, ceiling: 1.3, blow: [-dx * hard, -0.1, -dy * hard] as [number, number, number], density: wash ? 1.5 : 1.6, size: wash ? 1.7 : 1.35, spread: wash ? 0.5 : undefined, color: color(), cell: `${j.x},${j.y}`, life: wash ? 1.15 : 0.9, opacity: wash ? 0.9 : 1.5, opacityDark: 1.1, paused: true } }; }),
				...hang.map(at => ({ w: i, at, e: { x: at.x, y: 0.15, z: at.y, floor: 0, ceiling: 1.1, density: 0.9, size: 2.1, spread: 1, life: 0.9, color: color(), cell: `${at.x},${at.y}`, opacity: 1.2, opacityDark: 1, paused: true } }))];
		});
		this.air = (l.works ?? []).flatMap((w, i) => {
			if (!w.mouth || w.gaping) return [];
			const at = sill(w)[0], p = pitAt(l, at.x, at.y) ?? l.rooms[w.room], deep = -floorAt(l, at), side = w.mouth.side ?? 0, out: { x: number; y: number; way: [number, number] }[] = [];
			// (out of all walls but the one with the door)
			for (let x = p.x + 1; x < p.x + p.w; x += 3) { if (side !== 4) out.push({ x, y: p.y + p.h - 1, way: [0, -1] }); if (side) out.push({ x, y: p.y, way: [0, 1] }); }
			for (let y = p.y + 1; y < p.y + p.h - 1; y += 3) { if (side !== 6) out.push({ x: p.x, y, way: [1, 0] }); if (side !== 2) out.push({ x: p.x + p.w - 1, y, way: [-1, 0] }); }
			// (the glass cabin keeps its air)
			return out.filter(o => l.roomAt[o.y * l.w + o.x] === w.room).map(o => ({ w: i, way: o.way, e: { x: o.x - o.way[0] * 0.42, y: 0.55 - deep, z: o.y - o.way[1] * 0.42, floor: -deep, ceiling: 1.5 - deep, blow: [o.way[0], 0, o.way[1]] as [number, number, number], density: 2.3, size: 0.95, spread: 0.03, life: 0.6, color: new THREE.Color("#eef4fa"), cell: `${o.x},${o.y}`, opacity: 1.25, opacityDark: 1, paused: true } }));
		});
		for (const [i] of (l.works ?? []).entries()) { const own = this.air.filter(q => q.w === i).map(q => q.e); if (own.length) this.rest.push(this.make(own)); }
		this.stop = this.make([...this.jets.map(j => j.e), ...this.clouds]); this.rest.push(this.make(this.burnt));
		// (the engine draws 600 puffs of one set at most: the walls and the hanging gas of each room are sets of their own)
		for (const [i] of (l.works ?? []).entries()) for (const jet of [true, false]) { const own = this.walls.filter(q => q.w === i && !!q.j === jet).map(q => q.e); if (own.length) this.rest.push(this.make(own)); }
	}
	sync(g: Game) {
		const l = g.level;
		if (l.tiles !== this.level) this.start(l, g.deck);
		const now = (l.clouds ?? []).slice(0, CLOUDS), key = (q: Pos) => `${q.x},${q.y}`, left = new Map(now.map(q => [key(q), q]));
		// (who smokes already goes on; it stops a turn early, as its last puffs hang on for a while)
		for (const e of this.clouds) { const q = left.get(e.cell); if (q) left.delete(e.cell); e.paused = !q || q.t < 2; }
		for (const q of left.values()) {
			const e = this.clouds.find(e => e.paused && !now.some(o => key(o) === e.cell));
			if (!e || q.t < 2) continue;
			const up = floorAt(l, q); e.x = q.x; e.z = q.y; e.y = up + 0.12; e.floor = up; e.ceiling = up + 1.2; e.cell = key(q); e.paused = false;
		}
		(l.smoulder ?? []).slice(0, BURNT).forEach((q, i) => { const e = this.burnt[i], up = floorAt(l, q); e.x = q.x; e.z = q.y + 0.12; e.y = up + q.up; e.floor = up; e.ceiling = up + 1.9; e.cell = `${Math.round(q.x)},${Math.round(q.y)}`; });
		this.burnt.forEach((e, i) => { e.paused = i >= (l.smoulder?.length ?? 0); });
		// (in the last burst before the doors open it blows on until you have done something)
		for (const q of this.walls) {
			const w: Works | undefined = l.works?.[q.w], n = w?.now;
			q.e.paused = !w || n === undefined || (!q.j && !blown(l, w, n).some(c => c.x === q.at!.x && c.y === q.at!.y));
		}
		for (const { e, w: i, way } of this.air) { const w = l.works?.[i], left = w?.state === "rest" ? w.t / REFILLS : 0, hard = 1.5 + 4.5 * left; e.paused = left <= 0.13; e.blow![0] = way[0] * hard; e.blow![2] = way[1] * hard; e.opacity = 0.5 + 0.9 * left; }
		const here = new Set(outlets(l, g.deck).map(o => `${o.x},${o.y}`));
		// (a generator that has blown up smokes no more, nor a grating somebody has torn off or shot shut)
		for (const j of this.jets) { j.gone = !here.has(`${j.o.x},${j.o.y}`); if (j.gone) j.e.paused = true; else if (!j.o.every) j.e.paused = false; }
	}
	/** Some gratings blow in bursts. */
	frame(now: number) { for (const { e, o, gone } of this.jets) if (o.every) e.paused = !!gone || (now / 1000 + o.x * 3.7 + o.y * 1.9) % o.every > o.on!; }
	private clear() { this.stop?.(); this.stop = null; for (const f of this.rest) f(); this.rest = []; }
	dispose() { this.clear(); this.level = null; }
}
