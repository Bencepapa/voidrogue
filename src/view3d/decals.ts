import { sill } from "../core/bay.ts";
import { low, pitAt, tile } from "../core/grid.ts";
import { PILLARS } from "../core/rooms.ts";
import { DIRS, FLOOR, WALL, type Level, type Pos } from "../core/types.ts";
import { cellsIn, grating, jets, roomOf } from "../core/works.ts";
import { chances } from "./air.ts";
import { pillars, windows } from "./level.ts";
import { SIGN_SIZE } from "./signs.ts";

/** What is painted, stuck and scratched on the walls and floors, and the posts along them. Only to look at, and the same for a deck every time. */

type Side = "N" | "E" | "W";
/** width and height in pixels: 256 are one cell */
const SIZE: Record<string, readonly [number, number]> = {
	...SIGN_SIZE,
	bullet_holes: [72, 74], claw_marks: [90, 95], hazard_stripes: [128, 98], text_danger: [280, 56], text_engine: [280, 56], text_medical: [328, 56], warning: [96, 85], vent_grate: [80, 78], vent_grille: [96, 55], vent_grille_broken: [104, 75],
	oil: [90, 98], patch_plate: [72, 73], poster_planet: [72, 101], poster_home: [72, 101], notice_board: [90, 78], scorch: [110, 108], polaroids: [90, 80],
};
/** The big word of each deck, and what else hangs on its walls. */
const WORDS = ["vr_quarantine", "vr_arrivals", "vr_hydro", "vr_cargo", "vr_labs", "vr_reactor", "vr_signal", "vr_ships"];
const SIGNS = [["text_medical", "vr_authorized", "notice_board", "warning"], ["poster_planet", "poster_home", "notice_board", "vr_authorized"], ["warning", "notice_board", "patch_plate"], ["vr_loaders", "warning", "text_danger", "patch_plate"], ["vr_noopen", "vr_authorized", "warning", "text_danger"], ["vr_hot", "text_engine", "text_danger", "warning", "patch_plate"], ["vr_keepout", "vr_authorized", "patch_plate", "warning"], ["vr_keepout", "warning", "text_danger", "patch_plate"]];
const SCRAWLS = [["vr_days", "vr_hums"], ["vr_smile", "vr_home", "vr_days"], ["vr_nine", "vr_hums", "vr_smile"], ["vr_nine", "vr_days", "vr_back"], ["vr_back", "vr_nine", "vr_wake"], ["vr_listen", "vr_home", "vr_wake"], ["vr_nobody", "vr_listen", "vr_wake"], ["vr_home", "vr_nobody", "vr_back"]];

/** Thought out once for a deck: what is shot, torn out or carried away later must not move the signs. */
function once<T>(make: (l: Level, deck: number) => T): (l: Level, deck?: number) => T {
	const known = new WeakMap<number[], T>();
	return (l, deck = 0) => { let t = known.get(l.tiles); if (!t) known.set(l.tiles, t = make(l, deck)); return t; };
}
export interface Post { prop: string; x: number; y: number; at: string; offset?: [number, number]; /** on which sides the wall is: what would stand in it is cut off (ribs.ts) */ cut?: [number, number] }
export interface Grate extends Pos { side: Side | "floor" }
/** All cover of the deck, also what has been broken since (its marks tell): what hangs and is painted here must not move when a game is loaded. */
const furnished = (l: Level): (Pos & { kind?: string })[] => [...l.cover.filter(c => c.kind !== "container"), ...(l.marks ?? []).filter(m => m.of).map(m => ({ x: m.x, y: m.y, kind: m.of }))];
/** Floor cells with a plain piece of wall on one side, with nothing on it or in front of it yet. */
function free(l: Level): { floor: Pos[]; wall: Record<Side, Pos[]> } {
	const taken = new Set([...furnished(l).filter(c => c.kind !== "barrel"), ...(l.remains ?? []), ...l.doors, ...(l.broken ?? []), l.terminal, ...l.lifts, ...(l.chairs ?? []), l.start, ...(l.gates ?? []).flatMap(q => [-1, 0, 1].map(k => ({ x: q.x + k, y: q.y + 1 }))), ...(l.fuses ?? []).map(q => ({ x: q.x, y: q.y + 1 })), ...(l.works ?? []).flatMap(w => [...w.levers.map(q => ({ x: q.x, y: q.y + 1 })), ...jets(l, w), ...(w.kind === "burner" ? grating(l, w) : [])])].map(q => q.y * l.w + q.x)), glass = new Set(windows(l).flatMap(w => w.cells.map(c => c.y * l.w + c.x)));
	const panes = new Set((l.glass ?? []).map(q => q.y * l.w + q.x)), floor: Pos[] = [], wall: Record<Side, Pos[]> = { N: [], E: [], W: [] };
	for (let y = 1; y < l.h - 1; y++) for (let x = 1; x < l.w - 1; x++) {
		const k = y * l.w + x;
		if (tile(l, x, y) !== FLOOR || low(l, x, y) || taken.has(k)) continue;
		floor.push({ x, y });
		if (glass.has(k)) continue;
		// (what is painted beside a window would run on into it)
		if (tile(l, x, y - 1) === WALL && !panes.has(k - l.w)) wall.N.push({ x, y });
		if (tile(l, x + 1, y) === WALL && !panes.has(k + 1)) wall.E.push({ x, y });
		if (tile(l, x - 1, y) === WALL && !panes.has(k - 1)) wall.W.push({ x, y });
	}
	// (nothing hangs where a pipe runs)
	const bare = (side: number) => (c: Pos) => !l.pipes?.some(q => q.side === side && q.cells.some(o => o.x === c.x && o.y === c.y));
	return { floor, wall: { N: wall.N.filter(bare(0)), E: wall.E.filter(bare(2)), W: wall.W.filter(bare(6)) } };
}
/** Gratings that breathe out smoke: how many in the floor and in the walls of each deck. */
const GRATES = [[2, 1], [2, 1], [2, 2], [3, 2], [3, 2], [6, 5], [2, 1], [3, 2]];
export const grates = once(growGrates), decals = once(hangDecals), posts = once((l: Level, deck: number) => standPosts(l, deck).filter(p => {
	// (their tops are black, as what lies behind a wall is: not in a hangar, whose walls stand out against that, nor where one looks over the wall)
	const room = l.roomAt[p.y * l.w + p.x]; return !l.works?.some(w => w.kind === "bay" && w.room === room) && !l.glass?.some(q => Math.abs(q.y - p.y) <= 1);
}));
function growGrates(l: Level, deck: number): Grate[] {
	const next = chances(l), { floor, wall } = free(l), out: Grate[] = [], lines = new Set(l.stripes.flatMap(s => s.path));
	for (let i = 0; i < 5; i++) next();
	const take = (all: Pos[], side: Grate["side"], n: number) => { for (let k = 0; k < n * 6 && n > 0 && all.length; k++) { const c = all[Math.floor(next() * all.length)]; if (out.some(q => Math.hypot(q.x - c.x, q.y - c.y) < 5)) continue; out.push({ ...c, side }); n--; } };
	take(floor.filter(c => !lines.has(c.y * l.w + c.x)), "floor", GRATES[deck][0]); take(wall.N, "N", GRATES[deck][1]);
	return out;
}
function hangDecals(l: Level, deck: number): object[] {
	const next = chances(l), out: object[] = [], { floor, wall } = free(l), used = new Set<string>(), vents = grates(l, deck), lines = new Set(l.stripes.flatMap(s => s.path));
	for (let i = 0; i < 11; i++) next();
	const pick = <T>(a: T[]): T => a[Math.floor(next() * a.length)];
	/** up: where its middle is on the wall, 0 to 1 */
	const put = (decal: string, c: Pos, surface: Side | "floor", up = 0.5, scale = 1, rotation = 0, opacity = 1) => {
		const [w, h] = SIZE[decal] ?? [0, 0];
		used.add(`${surface}${c.x},${c.y}`); out.push({ decal, x: c.x, y: c.y, surface, px: Math.round(128 - w / 2), py: Math.round(256 * (1 - up) - h / 2), scale, rotation, opacity });
	};
	for (const q of vents) if (q.side === "floor") put("vent_grate", q, "floor", 0.5, 2.1); else put(next() < 0.3 ? "vent_grille_broken" : "vent_grille", q, "N", 0.62, 1.6);
	/** a piece of wall with `side` more cells free on both sides, away from what hangs there already */
	const place = (all: Pos[], s: Side, side: number): Pos | undefined => {
		const has = new Set(all.map(c => `${c.x},${c.y}`)), step = s === "N" ? [1, 0] : [0, 1];
		const ok = all.filter(c => [...Array(2 * side + 1).keys()].every(k => { const q = { x: c.x + step[0] * (k - side), y: c.y + step[1] * (k - side) }; return has.has(`${q.x},${q.y}`) && !used.has(`${s}${q.x},${q.y}`); }));
		return ok.length ? pick(ok) : undefined;
	};
	const hang = (decal: string, side: number, up: number, scale: number, turn = 0) => { const s: Side = next() < 0.8 ? "N" : next() < 0.5 ? "E" : "W", c = place(wall[s], s, side); if (c) { put(decal, c, s, up, scale, turn); for (let k = -side; k <= side; k++) used.add(s === "N" ? `N${c.x + k},${c.y}` : `${s}${c.x},${c.y + k}`); } };
	for (let i = 0; i < 2; i++) hang(WORDS[deck], 1, 0.6, 1.25);
	for (let i = 0; i < 6; i++) { const d = pick(SIGNS[deck]); hang(d, d.startsWith("vr_") || d.startsWith("text") ? 1 : 0, 0.58, d.startsWith("vr_") ? 1.15 : 1.9); }
	for (let i = 0; i < 2; i++) hang(pick(SCRAWLS[deck]), 1, 0.5, 1.1, next() * 8 - 4);
	// the number of the deck, on the floor where you come in
	const still = furnished(l).filter(c => c.kind !== "barrel"), near = floor.filter(c => Math.hypot(c.x - l.start.x, c.y - l.start.y) < 7 && !lines.has(c.y * l.w + c.x) && DIRS.every(([dx, dy]) => tile(l, c.x + dx, c.y + dy) === FLOOR && !still.some(q => q.x === c.x + dx && q.y === c.y + dy)));
	if (near.length) put("vr_deck" + deck, pick(near), "floor", 0.5, 1.1, 0, 0.7);
	// where the fuel is kept (drawn at half size; between two cells, if it is an even number of them)
	for (const q of l.pads ?? []) { const [a, b] = [Math.min(q.w, q.h), Math.max(q.w, q.h)], decal = `vr_pad${b}${a}`, [w, h] = SIZE[decal]; for (let y = q.y; y < q.y + q.h; y++) for (let x = q.x; x < q.x + q.w; x++) used.add(`floor${x},${y}`); out.push({ decal, x: q.x + (q.w >> 1), y: q.y + (q.h >> 1), surface: "floor", px: Math.round((q.w % 2 ? 128 : 0) - w / 2), py: Math.round((q.h % 2 ? 128 : 0) - h / 2), scale: 2, rotation: q.h > q.w ? 90 : 0, opacity: 0.8 }); }
	for (const w of l.works ?? []) if (w.kind === "burner") { const r = roomOf(l, w), [a, b] = SIZE.vr_burner; for (const c of cellsIn(l, r)) used.add(`floor${c.x},${c.y}`); out.push({ decal: "vr_burner", x: r.x + (r.w >> 1), y: r.y + (r.h >> 1), surface: "floor", px: Math.round(128 - a / 2), py: Math.round(128 - b / 2), scale: 2, rotation: 0, opacity: 1 }); }
	// (a hangar is dirty where ships have stood: under their middle and under their stern. By the walls only, so that nothing else of the deck moves)
	for (const w of l.works ?? []) if (w.kind === "bay" && w.mouth) {
		const q = sill(w)[0], p = pitAt(l, q.x, q.y); if (!p) continue;
		const side = w.mouth.side ?? 0, mine = (l.berths ?? []).filter(b => l.roomAt[Math.round(b.y) * l.w + Math.round(b.x)] === w.room), mids = mine.length ? mine : [{ x: p.x + (p.w - 1) / 2, y: p.y + (p.h - 1) / 2 }];
		for (const [n, m] of mids.entries()) for (const [k, [back, off, size]] of ([[-0.6, 0.3, 3.6], [0.7, -0.5, 2.4], [2.9, 0.2, 4.2], [3.2, 1.1, 2]] as const).entries()) {
			const [dx, dy] = side === 6 ? [back, off] : side === 2 ? [-back, -off] : [off, back], x = Math.round(m.x + dx), y = Math.round(m.y + dy);
			if (tile(l, x, y) === FLOOR) out.push({ decal: "oil", x, y, surface: "floor", px: Math.round(128 + (m.x + dx - x) * 256 - SIZE.oil[0] / 2), py: Math.round(128 + (m.y + dy - y) * 256 - SIZE.oil[1] / 2), scale: size, rotation: (n * 97 + k * 71 + w.room * 53) % 360, opacity: 1 });
		}
	}
	for (const x of l.lifts) if (tile(l, x.x, x.y + 2) === FLOOR) put("hazard_stripes", { x: x.x, y: x.y + 2 }, "floor", 0.82, 1.5, 0, 0.85);
	// what happened here has left its marks on the walls near by
	for (const r of l.remains ?? []) {
		if (r.kind === "scorch" && l.marks?.some(m => m.of && m.x === r.x && m.y === r.y)) continue;
		const what = r.kind === "casings" || r.kind === "gun" ? "bullet_holes" : r.kind === "bones" ? "claw_marks" : r.kind === "scorch" ? "scorch" : null;
		if (!what) continue;
		for (const s of ["N", "E", "W"] as const) for (const c of wall[s]) if (Math.max(Math.abs(c.x - r.x), Math.abs(c.y - r.y)) <= 2 && !used.has(`${s}${c.x},${c.y}`) && next() < 0.4) put(what, c, s, 0.3 + next() * 0.4, 1.3 + next() * 0.7, next() * 50 - 25);
	}
	for (let i = 0; i < 5; i++) { const c = pick(floor); if (c && !used.has(`floor${c.x},${c.y}`)) put(next() < (deck === 3 || deck === 5 ? 0.8 : 0.35) ? "oil" : "scorch", c, "floor", 0.3 + next() * 0.4, 1.4 + next(), next() * 360, 0.8); }
	return out;
}

/** Pillars: free ones that hold the ceiling up (they are cover, see gen.ts), and on some decks others let into walls and corners, half of them in the wall: nobody has to go round those. */
function standPosts(l: Level, deck: number): Post[] {
	const out: Post[] = l.cover.filter(c => c.kind === "pillar").map(c => ({ prop: "post", x: c.x, y: c.y, at: "center" })), much = PILLARS[deck].walls;
	if (!much) return out;
	// (not at the low walls inside a room: it would stand up behind them, cut in half)
	const lows = new Set(pillars(l).map(c => c.y * l.w + c.x)), wall = (x: number, y: number) => tile(l, x, y) === WALL && !lows.has(y * l.w + x), busy = new Set([...l.doors, ...(l.pipes ?? []).flatMap(q => q.cells), ...(l.broken ?? []), ...l.lifts, ...furnished(l), l.terminal, ...(l.gates ?? []).flatMap(q => [-1, 0, 1].map(k => ({ x: q.x + k, y: q.y + 1 }))), ...(l.fuses ?? []).map(q => ({ x: q.x, y: q.y + 1 })), ...(l.works ?? []).flatMap(w => [...w.levers.map(q => ({ x: q.x, y: q.y + 1 })), ...jets(l, w)]), ...(l.chairs ?? []), ...(l.remains ?? []).filter(q => q.kind.startsWith("vent"))].map(q => q.y * l.w + q.x)), glass = new Set(windows(l).flatMap(w => w.cells.map(c => c.y * l.w + c.x)));
	// (nothing stands before a sign; the long ones reach over their neighbours)
	const signs = new Set((decals(l, deck) as { decal: string; x: number; y: number; surface: string }[]).filter(d => d.surface !== "floor").flatMap(d => [-1, 0, 1].map(k => d.surface === "N" ? `N${d.x + k},${d.y}` : `${d.surface}${d.x},${d.y + k}`)));
	const plain = (x: number, y: number) => tile(l, x, y) === FLOOR && !low(l, x, y) && !busy.has(y * l.w + x) && !glass.has(y * l.w + x);
	// (two cells may want one in the same corner)
	const stood = new Set<string>(), rib = (x: number, y: number, dx: number, dy: number) => { const cut: [number, number] = [wall(x + 2 * dx, y) ? Math.sign(dx) : 0, dy < 0 || wall(x, y + 2 * dy) ? Math.sign(dy) : 0]; const at = `${x + dx},${y + dy}`; if (!stood.has(at)) { stood.add(at); out.push({ prop: "rib", x, y, at: "center", offset: [dx, dy], cut }); } };
	const upper = (x: number, y: number) => plain(x, y) && wall(x, y - 1) && !signs.has(`N${x},${y}`), side = (x: number, y: number, s: number) => plain(x, y) && wall(x + s, y) && !signs.has(`${s < 0 ? "W" : "E"}${x},${y}`);
	const chosen = l.rooms.map(r => ((r.x * 31 + r.y * 17 + r.id * 7) % 10) / 10 < much);
	for (let y = 1; y < l.h - 1; y++) for (let x = 1; x < l.w - 1; x++) {
		const id = l.roomAt[y * l.w + x], r = l.rooms[id];
		if (r) {
			if (!chosen[id]) continue;
			for (const s of [-1, 1]) if (upper(x, y) && side(x, y, s) && wall(x + s, y - 1)) rib(x, y, s / 2, -0.5);
			// (between two cells, where the panels of the wall meet)
			if ((x - r.x) % 3 === 2 && x + 2 < r.x + r.w && upper(x, y) && upper(x + 1, y)) rib(x, y, 0.5, -0.5);
			for (const s of [-1, 1]) if ((y - r.y) % 3 === 2 && y + 2 < r.y + r.h && side(x, y, s) && side(x, y + 1, s)) rib(x, y, s / 2, 0.5);
		} else if (wall(x - 1, y) && wall(x + 1, y) && y % 3 === 0 && plain(x, y + 1)) for (const s of [-1, 1]) { if (side(x, y, s) && side(x, y + 1, s)) rib(x, y, s / 2, 0.5); }
		else if (wall(x, y + 1) && x % 3 === 0 && upper(x, y) && upper(x + 1, y)) rib(x, y, 0.5, -0.5);
	}
	return out;
}
/** What the engine has to know of them: as high as the room (in panels) and a bit, with a top, since we look at them from above. */
export const postTypes = () => Object.fromEntries([1, 1.5, 2].flatMap(h => [
	[`post_${h}`, { kind: "pillar", size: [0.5, 1, 0.5], shaft: 0.34, flare: 0.14, height: h + 0.02 }], [`rib_${h}`, { kind: "pillar", size: [0.42, 1, 0.42], shaft: 0.28, flare: 0.14, height: h + 0.02 }],
]));
