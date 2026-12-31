import { low, sees, tile } from "./grid.ts";
import { chances, redLamps } from "./lamps.ts";
import { FLOOR, type Level, type Pos } from "./types.ts";

/** Water on the floor. It mirrors the lamps, and beside a fire it boils away and leaves steam (see `boil` in game.ts). */
export interface Puddle extends Pos { size: number; seed: number }
/** How many on each deck. */
const PUDDLES = [2, 1, 4, 1, 1, 4, 0, 0];
/** Where a deck is wet: not on the painted lines, not beside what has burned for ages, and best where a lamp shows in it, which is a cell nearer to you than the lamp. */
export function wetOf(l: Level, deck: number): Puddle[] {
	const next = chances(l), lines = new Set(l.stripes.flatMap(s => s.path)), out: Puddle[] = [], all: Pos[] = [];
	const dry = new Set([...l.cover, ...l.items, ...(l.remains ?? []), l.terminal, ...(l.chairs ?? [])].map(q => q.y * l.w + q.x)), floor = (x: number, y: number) => tile(l, x, y) === FLOOR && !low(l, x, y) && !dry.has(y * l.w + x);
	const lights: Pos[] = l.dark ? [...redLamps(l), ...(l.remains ?? []).filter(q => q.kind === "lantern")] : l.rooms.flatMap(r => r.w >= 7 ? [{ x: r.x + 2, y: r.y + (r.h >> 1) }, { x: r.x + r.w - 3, y: r.y + (r.h >> 1) }] : [{ x: r.x + (r.w >> 1), y: r.y + (r.h >> 1) }]);
	for (const q of lights) for (const dx of [-1, 0, 1]) { const c = { x: q.x + dx, y: q.y + 1 }; if (floor(c.x, c.y) && [[-1, 0], [1, 0], [0, 1]].every(([a, b]) => floor(c.x + a, c.y + b)) && !lines.has(c.y * l.w + c.x) && !l.fires?.some(f => Math.hypot(f.x - c.x, f.y - c.y) < 3)) all.push(c); }
	const put = (some: Pos[], many: number, apart: number, size: number) => { for (let tries = 0, n = 0; some.length && n < many && tries < 30; tries++) { const c = some[Math.floor(next() * some.length)]; if (!out.some(q => Math.hypot(q.x - c.x, q.y - c.y) < apart)) { out.push({ ...c, size: size + next() * 0.9, seed: next() * 6 }); n++; } } };
	// (somebody has spilt his glass where the ball turns)
	if (l.disco !== undefined) put(all.filter(c => l.roomAt[c.y * l.w + c.x] === l.disco), 2, 2, 1.1);
	put(all, PUDDLES[deck], 4, 1.5);
	return out;
}
/** Is there a fire so near that the water boils? */
export const boils = (l: Level, q: Pos): boolean => { const near = (o: Pos) => Math.max(Math.abs(o.x - q.x), Math.abs(o.y - q.y)) <= 1 && sees(l, o, q); return !!l.fires?.some(near) || !!l.pools?.some(o => o.fire && near(o)) || l.cover.some(c => c.lit && near(c)); };
