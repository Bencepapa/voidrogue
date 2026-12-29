import { Color } from "three";
import { chances, redLamps, windows, type Window } from "../core/lamps.ts";
export { chances, redLamps };
import { isCold } from "../core/works.ts";
import { low, sees, tile } from "../core/grid.ts";
import { DIRS, FLOOR, WALL, type Level, type Pos } from "../core/types.ts";
import { grates } from "./decals.ts";
import { deckOf, lamps } from "./level.ts";

/** What hangs in the air of a deck and lies wet on its floor, and the lights of the dark one. Only to look at: no rule knows of it. The same for a deck every time. */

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
			beam: { yaw: { 0: 180, 2: 270, 6: 90 }[side], pitch: -pitch, length: 2.2, width: (cells.length - 1 + wide) / SEEN, height: (high - low) / SEEN, round: false, upright: true, flare: 0.04, strength: l.dark ? 0.75 : 0.6, dust: m.dust, swirl: m.swirl, light: 0.8 },
		};
	}) : [];
}

const FOG = new Set(["Mist Hall", "Cold Store", "Cold Freight", "Fume Hall", "Coolant Pumps", "Waste Lock", "Autoclave", "Morgue", "Tissue Bank"]), LEAVES = new Set(["Orchard", "Apiary", "Drying Loft", "Seed Vault", "Fountain Court"]);
/** Puddles, failing lamps: how many on each deck. */
const PUDDLES = [2, 1, 4, 1, 1, 4, 0], SPARKS = [1, 0, 0, 1, 0, 1, 2];

export interface Lamp extends Pos { color: string; pos?: number[]; effect?: "flicker" | "spark" | "pulse"; /** which of the deck's lamps it is: the engine times its flicker by that */ nth?: number }
/** All lamps of the deck, the plain ones too. */
export const deckLights = (l: Level, deck: number): Lamp[] => [...(l.dark ? [] : lamps(l).map(p => ({ ...p, color: deckOf(deck).light }))), ...air(l, deck).lights as Lamp[]];
/** Where a streak crosses the picture: at each lamp of a dark deck, and at the glass of a flashlight, not where its beam lands. */
export function glints(l: Level, deck: number): Lamp[] {
	const torches = (l.remains ?? []).filter(q => q.kind === "torch");
	return [...deckLights(l, deck).map((q, nth) => ({ ...q, nth, ...(q.color === RED ? { pos: ON_WALL } : {}) })).filter(q => q.color !== BEAM), ...torches.map(q => { const [dx, dy] = DIRS[q.dir], n = Math.hypot(dx, dy); return { x: q.x, y: q.y, pos: [dx / n * 0.14, 0.08, dy / n * 0.14], color: BEAM } as Lamp; })];
}
/** A lamp on a wall shines from a good way before it: from close by it only grazes the wall, and lights its corners and not its face. */
const RED = "#ff2616", OFF_WALL = [0, 0.82, 0.05], ON_WALL = [0, 0.82, -0.36];
/** the light of a flashlight, and of nothing else */
const BEAM = "#dfeaff";
export interface Puddle extends Pos { size: number; seed: number }
/** Where water stands: not on the painted lines, and best where a lamp shows in it, which is a cell nearer to you than the lamp. */
export function puddles(l: Level, deck: number): Puddle[] {
	const next = chances(l), lines = new Set(l.stripes.flatMap(s => s.path)), lights = deckLights(l, deck), out: Puddle[] = [], all: Pos[] = [], spilt: Pos[] = [];
	const dry = new Set([...l.cover, ...l.items, ...(l.remains ?? []), l.terminal, ...(l.chairs ?? [])].map(q => q.y * l.w + q.x)), floor = (x: number, y: number) => tile(l, x, y) === FLOOR && !low(l, x, y) && !dry.has(y * l.w + x);
	for (const q of lights) for (const dx of [-1, 0, 1]) { const c = { x: q.x + dx, y: q.y + 1 }; if (floor(c.x, c.y) && [[-1, 0], [1, 0], [0, 1]].every(([a, b]) => floor(c.x + a, c.y + b)) && !lines.has(c.y * l.w + c.x)) all.push(c); }
	if (l.disco !== undefined) for (const c of all) if (l.roomAt[c.y * l.w + c.x] === l.disco) spilt.push(c);
	for (let k = 0; k < 2 && spilt.length; k++) { const c = spilt[Math.floor(next() * spilt.length)]; if (!out.some(q => Math.hypot(q.x - c.x, q.y - c.y) < 2)) out.push({ ...c, size: 1.1 + next() * 0.6, seed: next() * 6 }); }
	for (let tries = 0; all.length && out.length < PUDDLES[deck] + (l.disco === undefined ? 0 : 1) && tries < 30; tries++) { const c = all[Math.floor(next() * all.length)]; if (!out.some(q => Math.hypot(q.x - c.x, q.y - c.y) < 4)) out.push({ ...c, size: 1.5 + next() * 0.9, seed: next() * 6 }); }
	return out;
}

const at0 = (r: { x: number; y: number; w: number; h: number }): Pos => ({ x: r.x + (r.w - 1) / 2, y: r.y + (r.h - 1) / 2 });
/** What lies over the floor (haze.ts draws it): thick smoke all over the deck, or the mist of some rooms. How thick in each cell, 0 to 1. */
export function haze(l: Level, deck: number): { color: string; at: Float32Array; /** the cells of the cold rooms: their mist is bluish white */ cold: Uint8Array } | null {
	const cold = Uint8Array.from(l.tiles, (_, i) => +isCold(l, { x: i % l.w, y: Math.floor(i / l.w) }));
	const at = new Float32Array(l.tiles.length);
	if (l.smoke) { l.tiles.forEach((t, i) => { if (t !== WALL) at[i] = 1; }); return { color: "#9aa0a8", at, cold: new Uint8Array(l.tiles.length) }; }
	const misty = new Set(l.rooms.filter(r => FOG.has(r.name)).map(r => r.id));
	if (!misty.size) return null;
	l.tiles.forEach((t, i) => { if (t !== WALL && misty.has(l.roomAt[i])) at[i] = 0.62; });
	return { color: { 2: "#c8f0d0", 4: "#cfe0ff", 5: "#ffd9bd" }[deck] ?? "#dbe6f2", at, cold };
}
/** Where steam and smoke come out, how, and for how long at a time (`on` seconds of `every`; none: always). */
export interface Outlet extends Pos { up: number; blow: [number, number, number]; density: number; size: number; life: number; opacity: number; color: string; every?: number; on?: number }
/** What is in the pipes of each deck: more of the first than of the others. */
const FUMES = [["#e4ebf2", "#c9d6e6"], ["#e9e4da", "#b9b2a8"], ["#d6eed8", "#eef6ee", "#b8d6a0"], ["#8f8a86", "#d9d2c6", "#5f5c5c"], ["#e6e2f4", "#cfe6ee", "#d8c8f0"], ["#c8a78c", "#efe4d6", "#6b625c", "#d8b070"], ["#cfd4e6", "#e8e8ee"]];
/** Gratings in floor and walls, and the generators of the reactor. Many are dry, some breathe, a few blow hard: out of a wall as far as two cells. */
export function outlets(l: Level, deck: number): Outlet[] {
	const out: Outlet[] = [];
	for (const q of grates(l, deck)) {
		const r = (k: number) => { const v = Math.sin(q.x * 12.9898 + q.y * 78.233 + k * 37.719 + deck) * 43758.5453; return v - Math.floor(v); }, what = r(1), side = q.side !== "floor", colors = FUMES[deck], color = colors[Math.floor(r(2) ** 1.6 * colors.length)];
		if (what < 0.38) continue;
		const at = side ? { x: q.x, y: q.y - 0.42, up: 0.58 } : { x: q.x, y: q.y, up: 0.04 }, aside = (r(3) - 0.5) * 0.7;
		if (what < 0.66) out.push({ ...at, blow: side ? [aside * 0.4, 0, 0.5] : [0.08, 0.12, 0], density: 0.45, size: 0.95, life: 0.9, opacity: 0.8, color });
		else if (what < 0.8) out.push({ ...at, blow: side ? [aside, -0.1, 1.3] : [0.15, 0.7, 0.1], density: 0.9, size: 1.15, life: 0.9, opacity: 1, color });
		else out.push({ ...at, blow: side ? [aside, -0.35, 2.9 + 0.7 * r(4)] : [aside * 0.5, 1.7, 0.2], density: 1.5, size: 1.2, life: 0.55, opacity: 1.35, color, every: 5 + 5 * r(5), on: 1.3 + 1.4 * r(6) });
	}
	if (deck === 5) for (const c of l.cover) if (c.kind === "generator") out.push({ x: c.x, y: c.y, up: 0.95, blow: [0.1, 0.3, 0], density: 0.5, size: 0.9, life: 0.9, opacity: 0.9, color: FUMES[5][0] });
	return out;
}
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
		if (LEAVES.has(r.name)) smokes.push({ ...at, pos: [0, 0.9, 0], effect: "petals", ...(deck === 1 ? {} : { sprite: "leaf1.png" }), color: deck === 1 ? "#ffd0dc" : "#a8d86a", spread: Math.min(r.w, r.h) - 1, density: 0.5, size: 2.2, ownLight: 0 });
	}
	for (let i = 0; i < SPARKS[deck] + (l.dark ? 2 : 0); i++) { const c = any(upper); if (c) lights.push({ ...c, pos: [0, 0.8, -0.4], color: "#a9d4ff", intensity: 1.6, range: 3, effect: next() < 0.5 ? "spark" : "flicker" }); }
	// (the flames are scene.ts's: the engine's are made to be seen from the side)
	// what burns on the floor, and the smoke it makes
	for (const c of l.fires ?? []) lights.push({ x: c.x, y: c.y, pos: [0, 0.5, 0], color: "#ff7a2a", intensity: 1, range: 3.2, effect: "flicker" });
	// (small coloured lamps round the walls of the kitchen where the ball turns: disco.ts has the rest)
	const party = l.disco === undefined ? undefined : l.rooms[l.disco];
	if (party) {
		const cells = l.tiles.flatMap((t, i) => t !== WALL && l.roomAt[i] === party.id ? [{ x: i % l.w, y: Math.floor(i / l.w) }] : []), put: Pos[] = [];
		for (const c of cells.sort((a, b) => Math.hypot(b.x - at0(party).x, b.y - at0(party).y) - Math.hypot(a.x - at0(party).x, a.y - at0(party).y))) if (put.length < 7 && put.every(q => Math.hypot(q.x - c.x, q.y - c.y) >= 2.6)) put.push(c);
		const middle = at0(party); put.sort((a, b) => Math.atan2(a.y - middle.y, a.x - middle.x) - Math.atan2(b.y - middle.y, b.x - middle.x));
		put.forEach((c, i) => lights.push({ ...c, pos: [0, 0.6, 0], color: `#${new Color().setHSL(i / put.length, 1, 0.55).getHexString()}`, intensity: 0.8, range: 2.6 }));
	}
	if (!l.dark) return { smokes, lights };
	redLamps(l).forEach((c, i) => lights.push({ ...c, pos: OFF_WALL, color: RED, intensity: 1.5, range: 4, ...(i % 4 === 1 ? { effect: "pulse" } : {}) }));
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
