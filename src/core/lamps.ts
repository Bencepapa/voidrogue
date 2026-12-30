import { inside, sees, tile } from "./grid.ts";
import { DIRS, WALL, type Level, type Pos } from "./types.ts";

/** What lights a deck whose lamps are out. The picture hangs its lamps by this, and in a nightmare the rules ask who stands in the light. */

/** Numbers from 0 to 1 that belong to this deck. */
export function chances(l: Level): () => number {
	let s = l.rooms.reduce((n, r) => Math.imul(n ^ (r.x * 31 + r.y * 7 + r.w * 131 + r.h), 0x5bd1e995), l.start.x * 97 + l.start.y + 1) >>> 0;
	return () => { s = (s + 0x6d2b79f5) >>> 0; let t = Math.imul(s ^ (s >>> 15), 1 | s); t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t; return ((t ^ (t >>> 14)) >>> 0) / 4294967296; };
}
const hash = (x: number, y: number) => ((x * 73856093) ^ (y * 19349663)) >>> 0;
/** A window: the floor cells along it, and the side it is in (0 north, 2 east, 6 west). */
export interface Window { cells: Pos[]; side: 0 | 2 | 6 }

/**
 * Windows in the outer walls: where nothing of the deck lies behind, all the way to its edge. None to the south, as that
 * wall has its back to the viewer. They only show: no rule knows about them.
 */
export function windows(l: Level): Window[] {
	const out: Window[] = [];
	const space = (x: number, y: number, [dx, dy]: readonly [number, number]) => { for (x += dx, y += dy; x >= 0 && y >= 0 && x < l.w && y < l.h; x += dx, y += dy) if (tile(l, x, y) !== WALL) return false; return true; };
	for (const r of l.rooms) if (!l.works?.some(w => w.room === r.id) && !(l.gates && l.roomAt[(l.gates[0].y + 1) * l.w + l.gates[0].x] === r.id)) for (const side of [0, 2, 6] as const) {
		const v = DIRS[side], n = side === 0 ? r.w : r.h;
		const at = (i: number): Pos => side === 0 ? { x: r.x + i, y: r.y } : { x: side === 2 ? r.x + r.w - 1 : r.x, y: r.y + i };
		const free = (i: number) => {
			const c = at(i);
			return tile(l, c.x, c.y) !== WALL && !l.pipes?.some(q => q.side === side && q.cells.some(o => o.x === c.x && o.y === c.y)) && space(c.x, c.y, v) && !(side === 0 && l.fuses?.some(q => q.x === c.x && q.y === c.y - 1)) && !l.actors.some(a => a.kind === "camera" && Math.abs(a.x - c.x - v[0]) + Math.abs(a.y - c.y - v[1]) <= 1) && !(side === 0 && l.remains?.some(q => q.kind.startsWith("vent") && q.y === c.y && q.x === c.x));
		};
		// the longest run, short of the corners; three panels of it at most
		let best = 0, from = 0;
		for (let i = 1, run = 0; i < n - 1; i++) { run = free(i) ? run + 1 : 0; if (run > best) { best = run; from = i - run + 1; } }
		if (!best || (side !== 0 && hash(r.x, r.y + side) % 3 === 0)) continue;
		const size = Math.min(3, best), first = from + ((best - size) >> 1);
		out.push({ side, cells: Array.from({ length: size }, (_, i) => at(first + i)) });
	}
	return out;
}
/** Where the red lamps of a dark deck hang: a floor cell with the upper wall behind it. */
export function redLamps(l: Level): Pos[] {
	if (!l.dark) return [];
	const next = chances(l), lit = new Set(windows(l).flatMap(w => w.cells.map(c => `${c.x},${c.y}`)));
	return l.rooms.flatMap(r => {
		const all = [...Array(r.w).keys()].map(i => ({ x: r.x + i, y: r.y })).filter(c => l.roomAt[c.y * l.w + c.x] === r.id && tile(l, c.x, c.y - 1) === WALL && !lit.has(`${c.x},${c.y}`) && !l.fuses?.some(q => q.x === c.x && q.y === c.y - 1)), n = next();
		return all.length && n < 0.7 ? [all[Math.floor(n / 0.7 * all.length)]] : [];
	});
}

const RED = 3.5, LANTERN = 3.5, FIRELIGHT = 2.6, standing = new WeakMap<number[], Set<number>>();
/** The cells that lamps, lanterns, flashlights and windows light. They stay as they are. */
function lampLight(l: Level): Set<number> {
	let out = standing.get(l.tiles);
	if (out) return out;
	standing.set(l.tiles, out = new Set());
	const round = (at: Pos, r: number) => { for (let y = Math.ceil(at.y - r); y <= at.y + r; y++) for (let x = Math.ceil(at.x - r); x <= at.x + r; x++) if (inside(l, x, y) && Math.hypot(x - at.x, y - at.y) <= r && sees(l, at, { x, y })) out!.add(y * l.w + x); };
	for (const q of redLamps(l)) round(q, RED);
	for (const w of windows(l)) { const [dx, dy] = DIRS[w.side]; for (const c of w.cells) for (let k = 0; k < 3; k++) if (inside(l, c.x - dx * k, c.y - dy * k)) out.add((c.y - dy * k) * l.w + c.x - dx * k); }
	for (const q of l.remains ?? []) {
		if (q.kind === "lantern") round(q, LANTERN);
		if (q.kind !== "torch") continue;
		const [dx, dy] = DIRS[q.dir]; round(q, 1.5);
		for (let k = 1; k <= 4 && sees(l, q, { x: q.x + dx * k, y: q.y + dy * k }); k++) round({ x: q.x + dx * k, y: q.y + dy * k }, k > 2 ? 1 : 0);
	}
	return out;
}
/** Somebody in this cell stands in some light. */
export function litAt(l: Level, at: Pos): boolean {
	const near = (q: Pos) => Math.hypot(q.x - at.x, q.y - at.y) <= FIRELIGHT;
	return lampLight(l).has(at.y * l.w + at.x) || !!l.fires?.some(near) || !!l.pools?.some(q => q.fire && near(q)) || l.cover.some(c => c.lit && near(c));
}
