import { low, sees, tile } from "../core/grid.ts";
import { DIRS, FLOOR, WALL, type Level, type Pos } from "../core/types.ts";
import { grates } from "./decals.ts";
import type { Outlet } from "./fire.ts";
import { deckOf, lamps, windows, type Window } from "./level.ts";

/** What hangs in the air of a deck and lies wet on its floor, and the lights of the dark one. Only to look at: no rule knows of it. The same for a deck every time. */

/** Numbers from 0 to 1 that belong to this deck. */
export function chances(l: Level): () => number {
	let s = l.rooms.reduce((n, r) => Math.imul(n ^ (r.x * 31 + r.y * 7 + r.w * 131 + r.h), 0x5bd1e995), l.start.x * 97 + l.start.y + 1) >>> 0;
	return () => { s = (s + 0x6d2b79f5) >>> 0; let t = Math.imul(s ^ (s >>> 15), 1 | s); t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t; return ((t ^ (t >>> 14)) >>> 0) / 4294967296; };
}

export interface Mood { /** light falls in through the windows as shafts */ shafts: boolean; /** 0 to 1: how the dust in them drifts in clouds */ swirl: number; dust: number; /** the colour of the painted stripes on walls and doors, in degrees; null: as painted */ hue: number | null }
/** Drawn for each deck of each station anew. */
export function mood(l: Level, deck: number): Mood {
	const next = chances(l), hues = [[null, 190, 150], [null, 28, 200], [null, 95, 160], [null, 30, 190, 275], [218, 160, 285], [null, 25, 45], [218, 275, 330]][deck];
	return { shafts: next() < 0.7 || !!l.dark, swirl: Math.round(next() * 10) / 10, dust: 0.2 + Math.round(next() * 12) / 10, hue: hues[Math.floor(next() * hues.length)] };
}

/** How steeply the shafts come down, in degrees: another angle on each side of each deck, as the light comes from one place. */
const pitchOf = (l: Level, side: number) => 22 + ((l.tiles.length * 7 + l.start.x * 31 + l.start.y * 17 + l.rooms.length * 13 + side * 23) % 37);
/** (the engine's shaft fades toward its edges: this much of its width is seen) */
const SEEN = 0.8;
/** Nothing stands where the light of a window comes down. */
export const isClear = (l: Level, w: Window) => { const [dx, dy] = DIRS[w.side]; return !w.cells.some(c => [0, 1].some(k => l.cover.some(q => q.x === c.x - dx * k && q.y === c.y - dy * k) || tile(l, c.x - dx * k, c.y - dy * k) === WALL)); };

function shafts(l: Level, deck: number, m: Mood) {
	const { star, glass: [wide, low, high] } = deckOf(deck);
	return m.shafts ? windows(l).filter(w => isClear(l, w)).map(({ cells, side }) => {
		const mid = cells[(cells.length - 1) >> 1], even = cells.length % 2 ? 0 : 0.5, [dx, dy] = DIRS[side], up = (low + high) / 2, pitch = pitchOf(l, side);
		return {
			...mid, effect: "beam", color: star, pos: side === 0 ? [even, up, dy * 0.5] : [dx * 0.5, up, even],
			beam: { yaw: { 0: 180, 2: 270, 6: 90 }[side], pitch: -pitch, length: 2.2, width: (cells.length - 1 + wide) / SEEN, height: (high - low) * Math.cos(pitch * Math.PI / 180) / SEEN, round: false, flare: 0.04, strength: l.dark ? 0.75 : 0.6, dust: m.dust, swirl: m.swirl, light: 0.8 },
		};
	}) : [];
}

const FOG = new Set(["Mist Hall", "Cold Store", "Fume Hall", "Coolant Pumps", "Waste Lock", "Autoclave", "Morgue", "Tissue Bank"]), LEAVES = new Set(["Orchard", "Apiary", "Drying Loft", "Seed Vault", "Fountain Court"]);
/** Puddles, failing lamps: how many on each deck. */
const PUDDLES = [2, 1, 4, 1, 1, 4, 0], SPARKS = [1, 0, 0, 1, 0, 1, 2], FIRES = [0, 0, 0, 1, 0, 2, 0];

/** Where the red lamps of a dark deck hang: a floor cell with the upper wall behind it. */
export function redLamps(l: Level): Pos[] {
	if (!l.dark) return [];
	const next = chances(l), lit = new Set(windows(l).flatMap(w => w.cells.map(c => `${c.x},${c.y}`)));
	return l.rooms.flatMap(r => {
		const all = [...Array(r.w).keys()].map(i => ({ x: r.x + i, y: r.y })).filter(c => l.roomAt[c.y * l.w + c.x] === r.id && tile(l, c.x, c.y - 1) === WALL && !lit.has(`${c.x},${c.y}`)), n = next();
		return all.length && n < 0.7 ? [all[Math.floor(n / 0.7 * all.length)]] : [];
	});
}

export interface Lamp extends Pos { color: string; pos?: number[] }
/** All lamps of the deck, the plain ones too. */
export const deckLights = (l: Level, deck: number): Lamp[] => [...(l.dark ? [] : lamps(l).map(p => ({ ...p, color: deckOf(deck).light }))), ...air(l, deck).lights as Lamp[]];
/** Where a streak crosses the picture: at each lamp of a dark deck, and at the glass of a flashlight, not where its beam lands. */
export function glints(l: Level, deck: number): Lamp[] {
	const torches = (l.remains ?? []).filter(q => q.kind === "torch");
	return [...deckLights(l, deck).filter(q => q.color !== BEAM), ...torches.map(q => { const [dx, dy] = DIRS[q.dir], n = Math.hypot(dx, dy); return { x: q.x, y: q.y, pos: [dx / n * 0.14, 0.08, dy / n * 0.14], color: BEAM } as Lamp; })];
}
/** the light of a flashlight, and of nothing else */
const BEAM = "#dfeaff";
export interface Puddle extends Pos { size: number; seed: number }
/** Where water stands: not on the painted lines, and best where a lamp shows in it, which is a cell nearer to you than the lamp. */
export function puddles(l: Level, deck: number): Puddle[] {
	const next = chances(l), lines = new Set(l.stripes.flatMap(s => s.path)), lights = deckLights(l, deck), out: Puddle[] = [], all: Pos[] = [];
	const dry = new Set([...l.cover, ...l.items, ...(l.remains ?? []), l.terminal, ...(l.chairs ?? [])].map(q => q.y * l.w + q.x)), floor = (x: number, y: number) => tile(l, x, y) === FLOOR && !low(l, x, y) && !dry.has(y * l.w + x);
	for (const q of lights) for (const dx of [-1, 0, 1]) { const c = { x: q.x + dx, y: q.y + 1 }; if (floor(c.x, c.y) && [[-1, 0], [1, 0], [0, 1]].every(([a, b]) => floor(c.x + a, c.y + b)) && !lines.has(c.y * l.w + c.x)) all.push(c); }
	for (let tries = 0; all.length && out.length < PUDDLES[deck] && tries < 30; tries++) { const c = all[Math.floor(next() * all.length)]; if (!out.some(q => Math.hypot(q.x - c.x, q.y - c.y) < 4)) out.push({ ...c, size: 1.5 + next() * 0.9, seed: next() * 6 }); }
	return out;
}

/** Where steam comes out: gratings in floor and walls, and the generators of the reactor. */
export function outlets(l: Level, deck: number): Outlet[] {
	const color = deck === 5 ? "#c9ad98" : deck === 2 ? "#b9cdbd" : "#b4bec9";
	return [...grates(l, deck).map((q, i) => q.side === "floor" ? { x: q.x, y: q.y, up: 0.03, dx: 0, dz: -0.1, size: deck === 5 ? 1.25 : 1, color } : { x: q.x, y: q.y - 0.42, up: 0.6, dx: i % 2 ? 0.25 : -0.25, dz: 0.9, size: deck === 5 ? 1 : 0.8, color }),
		...(deck === 5 ? l.cover.filter(c => c.kind === "generator").map(q => ({ x: q.x, y: q.y, up: 1, dx: 0.1, dz: 0, size: 0.9, color })) : [])];
}
/** The generators that burn. */
export const alight = (l: Level, deck: number) => l.cover.filter(c => c.kind === "generator").slice(0, FIRES[deck]);
export function air(l: Level, deck: number): { smokes: object[]; lights: object[] } {
	const next = chances(l), m = mood(l, deck), smokes: object[] = shafts(l, deck, m), lights: object[] = [];
	for (let i = 0; i < 7; i++) next();
	const any = <T>(a: T[]): T | undefined => a[Math.floor(next() * a.length)];
	const taken = (x: number, y: number) => [...l.cover, ...l.items, ...(l.remains ?? []), ...l.doors, l.terminal, ...l.lifts].some(q => Math.abs(q.x - x) + Math.abs(q.y - y) < 1);
	const floor: Pos[] = [];
	for (let y = 1; y < l.h - 1; y++) for (let x = 1; x < l.w - 1; x++) if (tile(l, x, y) === FLOOR && l.roomAt[y * l.w + x] >= 0 && !taken(x, y)) floor.push({ x, y });
	const glass = new Set(windows(l).flatMap(w => w.cells.map(c => `${c.x},${c.y}`))), upper = floor.filter(c => tile(l, c.x, c.y - 1) === WALL && !glass.has(`${c.x},${c.y}`) && !l.actors.some(a => a.kind === "camera" && a.x === c.x && a.y === c.y - 1));

	for (const r of l.rooms) {
		const at = { x: r.x + (r.w >> 1), y: r.y + (r.h >> 1) };
		if (tile(l, at.x, at.y) === WALL) continue;
		if (FOG.has(r.name)) smokes.push({ ...at, pos: [0, 0.08, 0], effect: "groundfog", color: { 2: "#c8f0d0", 4: "#cfe0ff", 5: "#ffd9bd" }[deck] ?? "#dbe6f2", spread: Math.min(4, Math.max(r.w, r.h) / 2), height: 1, density: 1.7, size: 1.3 });
		if (LEAVES.has(r.name)) smokes.push({ ...at, pos: [0, 0.9, 0], effect: "petals", ...(deck === 1 ? {} : { sprite: "leaf1.png" }), color: deck === 1 ? "#ffd0dc" : "#a8d86a", spread: Math.min(r.w, r.h) - 1, density: 0.5, size: 2.2, ownLight: 0 });
	}
	for (let i = 0; i < SPARKS[deck] + (l.dark ? 2 : 0); i++) { const c = any(upper); if (c) lights.push({ ...c, pos: [0, 0.8, -0.4], color: "#a9d4ff", intensity: 1.6, range: 3, effect: next() < 0.5 ? "spark" : "flicker" }); }
	// (the flames are scene.ts's: the engine's are made to be seen from the side)
	for (const c of alight(l, deck)) lights.push({ x: c.x, y: c.y, pos: [0, 1.1, 0], color: "#ff8a3a", intensity: 0.8, range: 3, effect: "flicker" });
	// what burns on the floor, and the smoke it makes
	for (const c of l.fires ?? []) lights.push({ x: c.x, y: c.y, pos: [0, 0.5, 0], color: "#ff7a2a", intensity: 1, range: 3.2, effect: "flicker" });
	if (l.smoke) for (const r of l.rooms) { const at = { x: r.x + (r.w >> 1), y: r.y + (r.h >> 1) }; if (tile(l, at.x, at.y) !== WALL) smokes.push({ ...at, pos: [0, 0.25, 0], effect: "groundfog", color: "#9aa0a8", spread: Math.min(5, Math.max(r.w, r.h) / 2 + 0.5), height: 1.8, density: 4, size: 2.2 }); }
	if (!l.dark) return { smokes, lights };
	redLamps(l).forEach((c, i) => lights.push({ ...c, pos: [0, 0.82, -0.36], color: "#ff2616", intensity: 1.5, range: 4, ...(i % 4 === 1 ? { effect: "pulse" } : {}) }));
	for (const q of l.remains ?? []) {
		if (q.kind === "lantern") lights.push({ x: q.x, y: q.y, pos: [0, 0.3, 0], color: "#ffae55", intensity: 1.7, range: 3.4 });
		if (q.kind !== "torch") continue;
		const [dx, dy] = DIRS[q.dir], n = Math.hypot(dx, dy);
		// as far as the floor is free
		let far = 1; while (far < 4 && sees(l, q, { x: q.x + dx * far, y: q.y + dy * far })) far++;
		smokes.push({ x: q.x, y: q.y, pos: [dx / n * 0.2, 0.1, dy / n * 0.2], effect: "beam", color: BEAM, beam: { yaw: q.dir * 45, pitch: 3, length: Math.max(1, far * n - 0.4), width: 0.14, height: 0.14, round: true, flare: 4, strength: 1.3, dust: 0.8, swirl: 0.7, light: 2 } });
		lights.push({ x: q.x + (tile(l, q.x + dx, q.y + dy) === WALL ? 0 : dx), y: q.y + (tile(l, q.x + dx, q.y + dy) === WALL ? 0 : dy), pos: [0, 0.25, 0], color: BEAM, intensity: 0.8, range: 2 });
	}
	return { smokes, lights };
}
