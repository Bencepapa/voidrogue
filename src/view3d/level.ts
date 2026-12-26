import { decals, posts } from "./decals.ts";
import { air, mood } from "./air.ts";
import { doorAt, low as sunken, sees, tile } from "../core/grid.ts";
import { doorTypeId, doorTypeOf } from "./doors.ts";
import { HALLS } from "../core/rooms.ts";
import type { Settings } from "../settings.ts";
import { DIRS, DOOR, WALL, type Cover, type Dir, type Game, type Level, type Pos } from "../core/types.ts";

/** Turns a deck into the engine's map format. Knows nothing about three.js or the page, so the tests can check it. */

const MED = { ceiling: "medceil1", door: "meddoor1", doorFrame: "meddoorframe1", sky: "starfield" }, CREW = { ceiling: "medceil1", door: "crewdoor1", doorFrame: "crewdoorframe1", sky: "starfield" };
const LOOKS: { light: string; star: string; window: string; strip: boolean; textures: { wall?: string; floor?: string; ceiling?: string; door?: string; doorFrame?: string; sky: string } }[] = [
	/* Quarantine */ { light: "#d6e4ff", star: "#b4ccff", window: "medwindow1", strip: true, textures: { wall: "medwall1", floor: "medfloor1", ...MED } },
	/* Concourse */ { light: "#fff0d6", star: "#ffe2a8", window: "crewwindow1", strip: false, textures: { wall: "crewwall1", floor: "floor2", ...CREW } },
	/* Hydroponics */ { light: "#ccffc4", star: "#ffe2a8", window: "crewwindow1", strip: false, textures: { wall: "crewwall1", floor: "medfloor1", ...CREW } },
	/* Cargo Hold */ { light: "#ffd9b0", star: "#c4bcff", window: "window1", strip: true, textures: { wall: "wall5", floor: "floor2", sky: "starfield" } },
	/* Laboratories */ { light: "#dcd8ff", star: "#b4ccff", window: "medwindow1", strip: true, textures: { wall: "bridgewall1", floor: "medfloor1", ...MED } },
	/* Reactor */ { light: "#ffb88a", star: "#c4bcff", window: "window1", strip: true, textures: { sky: "starfield" } },
	/* Signal Deck */ { light: "#b8ccff", star: "#c4bcff", window: "window1", strip: true, textures: { wall: "bridgewall3", floor: "floor1", sky: "starfield" } },
];
const LIGHT_STEP = 4;
/** (the engine's shape of a door type) */
export interface DoorType { name: string; leaf: string; frame: string; motion: "slide" | "swing" | "rise" | "split"; hinge: "left"; swingTo: "front"; angle: number; tuck: true }
export const doorTypes = (): Record<string, DoorType> => Object.fromEntries(LOOKS.map((look, deck) => [doorTypeId(deck), doorTypeOf(deck, look.textures)]));
/** The texture set of a deck's floor ("floor1" is the engine's own default). */
export const floorOf = (deck: number): string => LOOKS[deck].textures.floor ?? "floor1";
/** What shows past the edge of a wall: nothing. (The sky in the windows is drawn by scene.ts.) */
const DARK = { top: "#020308", horizon: "#020308", bottom: "#020308" };
/** The colour of the light that falls in from outside. */
export const starOf = (deck: number): string => LOOKS[deck].star;
/** What the air of a deck needs to know of it. */
export const deckOf = (deck: number) => ({ light: LOOKS[deck].light, star: LOOKS[deck].star, glass: glassOf(deck) });
/** The opening in a deck's window panel: how wide, from what height to what. */
export const glassOf = (deck: number): [number, number, number] => LOOKS[deck].strip ? [0.9, 0.34, 0.74] : [0.74, 0.34, 0.77];
const hash = (x: number, y: number) => ((x * 73856093) ^ (y * 19349663)) >>> 0;

/**
 * How high each room is, in wall panels. From above, a wall hides what lies north of it: at the flattest useful tilt as
 * many cells as it is high. So a room is high only where the wall behind it is as thick as that.
 */
export function heights(l: Level, walls: Settings["walls"]): number[] {
	return l.rooms.map(r => {
		const want = walls === "low" ? 1 : HALLS.has(r.name) ? 2 : walls === "high" ? 1.5 : 1;
		let most = want;
		const low = new Set(inner(l).map(p => p.y * l.w + p.x));
		if (want > 1) for (let y = r.y; y < r.y + r.h; y++) for (let x = r.x; x < r.x + r.w; x++) {
			if (l.roomAt[y * l.w + x] !== r.id || tile(l, x, y) === WALL || l.roomAt[(y - 1) * l.w + x] === r.id || low.has((y - 1) * l.w + x)) continue;
			let thick = 0;
			while (thick < 2 && y - 1 - thick >= 0 && tile(l, x, y - 1 - thick) === WALL) thick++;
			// (a door is one panel high: the wall above it hides a bit of the passage, no more)
			if (thick || !doorAt(l, x, y - 1)) most = Math.min(most, Math.max(1, y - 1 - thick < 0 ? 2 : thick));
		}
		return most;
	});
}

/** Lamps so that every floor cell has one near that shines on it. */
export function lamps(now: Level): Pos[] {
	// (as the deck was built, with every door in place and shut: they do not move when one is torn out)
	const l: Level = { ...now, tiles: [...now.tiles], doors: [...now.doors.map(d => ({ ...d, open: 0 })), ...(now.broken ?? []).map(b => ({ x: b.x, y: b.y, open: 0, lock: null }))] };
	for (const b of now.broken ?? []) l.tiles[b.y * l.w + b.x] = DOOR;
	// (a big room has two, a small one the one in its middle)
	// (where the outline of the room or a pillar leaves no floor there, the cells below see to it)
	const out: Pos[] = l.rooms.flatMap(r => r.w >= 7 ? [{ x: r.x + 2, y: r.y + (r.h >> 1) }, { x: r.x + r.w - 3, y: r.y + (r.h >> 1) }] : [{ x: r.x + (r.w >> 1), y: r.y + (r.h >> 1) }]).filter(p => tile(l, p.x, p.y) !== WALL);
	for (let y = 0; y < l.h; y++) for (let x = 0; x < l.w; x++) {
		const c = { x, y }, t = tile(l, x, y);
		if (t !== WALL && t !== DOOR && !out.some(o => Math.hypot(o.x - x, o.y - y) <= LIGHT_STEP && sees(l, o, c))) out.push(c);
	}
	return out;
}

/** A window: the floor cells along it, and the side it is in (0 north, 2 east, 6 west). */
export interface Window { cells: Pos[]; side: 0 | 2 | 6 }

/**
 * Windows in the outer walls: where nothing of the deck lies behind, all the way to its edge. None to the south, as that
 * wall has its back to the viewer. They only show: no rule knows about them.
 */
export function windows(l: Level): Window[] {
	const out: Window[] = [];
	const space = (x: number, y: number, [dx, dy]: readonly [number, number]) => { for (x += dx, y += dy; x >= 0 && y >= 0 && x < l.w && y < l.h; x += dx, y += dy) if (tile(l, x, y) !== WALL) return false; return true; };
	for (const r of l.rooms) for (const side of [0, 2, 6] as const) {
		const v = DIRS[side], n = side === 0 ? r.w : r.h;
		const at = (i: number): Pos => side === 0 ? { x: r.x + i, y: r.y } : { x: side === 2 ? r.x + r.w - 1 : r.x, y: r.y + i };
		const free = (i: number) => {
			const c = at(i);
			return tile(l, c.x, c.y) !== WALL && !l.pipes?.some(q => q.side === side && q.cells.some(o => o.x === c.x && o.y === c.y)) && space(c.x, c.y, v) && !l.actors.some(a => a.kind === "camera" && Math.abs(a.x - c.x - v[0]) + Math.abs(a.y - c.y - v[1]) <= 1) && !(side === 0 && l.remains?.some(q => (q.kind === "vent" || q.kind === "vent_open") && q.y === c.y && q.x === c.x));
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

const FACE = { 0: "N", 2: "E", 6: "W" } as const;
function windowParts(l: Level, deck: number) {
	const look = LOOKS[deck], all = windows(l);
	return {
		faceTextures: all.flatMap(({ cells, side }) => cells.map((c, i) => {
			// (left and right as seen from inside)
			const k = side === 6 ? cells.length - 1 - i : i, part = !look.strip || cells.length === 1 ? "" : k === 0 ? "_left" : k === cells.length - 1 ? "_right" : "_mid";
			return { ...c, face: FACE[side], level: 0, texture: look.window + part };
		})),
	};
}

/** Pillars and pieces of wall inside a room, however high its outer walls are: this high. To the engine they are raised floor, so they have a top. */
const LOW = 0.75;
/** How deep the pit is. */
export const DEEP = 0.75;
/** How high the floor is under a place on the deck. */
export const floorAt = (l: Level, p: Pos) => sunken(l, Math.round(p.x), Math.round(p.y)) ? -DEEP : 0;
const inners = new WeakMap<number[], Pos[]>();
const inner = (l: Level) => inners.get(l.tiles) ?? inners.set(l.tiles, pillars(l)).get(l.tiles)!;
/** Wall cells that stand alone inside a room. */
export function pillars(l: Level): Pos[] {
	const out: Pos[] = [], done = new Set<number>();
	for (const r of l.rooms) for (let y = r.y + 1; y < r.y + r.h - 1; y++) for (let x = r.x + 1; x < r.x + r.w - 1; x++) {
		if (tile(l, x, y) !== WALL || done.has(y * l.w + x)) continue;
		const block = [{ x, y }];
		done.add(y * l.w + x);
		// (up to eight cells; anything bigger is the wall itself)
		for (let i = 0; i < block.length && block.length < 10; i++) for (const [dx, dy] of [DIRS[0], DIRS[2], DIRS[4], DIRS[6]]) { const c = { x: block[i].x + dx, y: block[i].y + dy }, n = c.y * l.w + c.x; if (tile(l, c.x, c.y) === WALL && !done.has(n)) { done.add(n); block.push(c); } }
		if (block.length < 9) out.push(...block);
	}
	return out;
}
/** What the engine has a model for: how it stands in its cell. The rest of the furniture is in furniture.ts. */
const SIDE = { 0: "S", 2: "W", 4: "N", 6: "E" } as Record<number, string>;
const PROPS: Partial<Record<Cover["kind"], (c: Cover) => object>> = {
	crate: () => ({ prop: "crate1", scale: 1.5 }),
	kitchen: c => ({ prop: "kitchen1", scale: 1.05, at: SIDE[c.dir!] }), shelf: c => ({ prop: "shelf1", scale: 1.1, at: SIDE[c.dir!] }),
	table: () => ({ prop: "table1", scale: 1.5 }),
};
/** Cells where an upper wall goes on in steps: a slanted piece in the corner makes it one line. (The lower ones have their backs to the viewer.) */
export function slants(l: Level): { x: number; y: number; at: string }[] {
	const low = new Set(inner(l).map(p => p.x + "," + p.y)), out = [], wall = (x: number, y: number) => tile(l, x, y) === WALL && !low.has(x + "," + y), lit = new Set(windows(l).flatMap(w => w.cells.map(c => c.x + "," + c.y)));
	for (const r of l.rooms) { const mine = (x: number, y: number) => l.roomAt[y * l.w + x] === r.id; for (let y = r.y; y < r.y + r.h; y++) for (let x = r.x; x < r.x + r.w; x++) if (!wall(x, y) && !lit.has(x + "," + y)) for (const [sx, at] of [[1, "NE"], [-1, "NW"]] as const)
		if (wall(x + sx, y) && wall(x, y - 1) && [[-sx, 0], [0, 1]].every(([dx, dy]) => mine(x + dx, y + dy)) && (mine(x + sx, y + 1) || mine(x - sx, y - 1))) out.push({ x, y, at }); }
	return out;
}

export function toMapFile(l: Level, deck: number, walls: Settings["walls"] = "low") {
	const high = heights(l, walls), low = new Map(inner(l).map(p => { const by = DIRS.map(([dx, dy]) => high[l.roomAt[(p.y + dy) * l.w + p.x + dx]]).find(h => h); return [p.y * l.w + p.x, by ?? 1]; }));
	const up = (x: number, y: number) => low.get(y * l.w + x) ?? high[l.roomAt[y * l.w + x]] ?? 1, more = air(l, deck), { hue } = mood(l, deck);
	const wall = (x: number, y: number) => tile(l, x, y) === WALL && !low.has(y * l.w + x), broken = l.broken ?? [];
	const door = (x: number, y: number) => !!doorAt(l, x, y) || broken.some(b => b.x === x && b.y === y);
	return {
		name: l.name, deck, textures: { ...LOOKS[deck].textures, skyGradient: DARK }, lightColor: LOOKS[deck].light, ...(hue === null ? {} : { accent: { hue } }),
		start: { x: l.start.x, y: l.start.y, facing: "S" },
		layout: Array.from({ length: l.h }, (_, y) => Array.from({ length: l.w }, (_, x) => wall(x, y) ? "W" : door(x, y) ? "D" : ".").join("")),
		layers: { floor: { legend: { a: 0, b: LOW, c: -DEEP }, rows: Array.from({ length: l.h }, (_, y) => Array.from({ length: l.w }, (_, x) => low.has(y * l.w + x) ? "b" : sunken(l, x, y) ? "c" : "a").join("")) },
			// (another plate on top, so that it does not look like floor)
			floorTexture: { legend: { b: LOOKS[deck].textures.ceiling ?? "ceiling1", c: "floor1" }, rows: Array.from({ length: l.h }, (_, y) => Array.from({ length: l.w }, (_, x) => low.has(y * l.w + x) ? "b" : sunken(l, x, y) ? "c" : ".").join("")) }, ceiling: { legend: { a: 1, b: 1.5, c: 2 }, rows: Array.from({ length: l.h }, (_, y) => Array.from({ length: l.w }, (_, x) => ({ 1: "a", 1.5: "b", 2: "c" })[up(x, y)]).join("")) } },
		// (a door that was torn out keeps its frame: to the engine it is one that stays open. In one order, whatever broke when)
		doors: [...l.doors, ...broken].sort((a, b) => a.y - b.y || a.x - b.x).map(d => ({ x: d.x, y: d.y, kind: "standard", type: doorTypeId(deck), facing: wall(d.x - 1, d.y) && wall(d.x + 1, d.y) ? "N" : "E", ...("lift" in d && d.lift ? { leafTexture: LOOKS[deck].textures.door?.replace("door", "liftdoor") ?? "liftdoor1" } : {}) })),
		...(l.pit ? { ladders: l.pit.ladders.map(q => ({ x: q.x, y: q.y, wall: { 0: "N", 2: "E", 4: "S", 6: "W" }[q.dir as 0] })) } : {}),
		// (barriers and fuel barrels are drawn by scene.ts)
		props: [...l.cover.filter(c => PROPS[c.kind]).map(c => ({ x: c.x, y: c.y, ...PROPS[c.kind]!(c) })), ...slants(l).map(c => ({ prop: "chamfer1", ...c })), ...posts(l, deck).map(p => ({ ...p, prop: `${p.prop}_${up(p.x, p.y)}` }))],
		decals: decals(l, deck),
		lights: [...(l.dark ? [] : lamps(l).map(p => ({ ...p, range: 5 + up(p.x, p.y) - 1 }))), ...more.lights], smokes: more.smokes,
		...windowParts(l, deck),
	};
}
export const openDoors = (l: Level) => [...l.doors.filter(d => d.open), ...l.broken ?? []].map(d => `${d.x},${d.y}`);
/** Changes when the engine has to be given the deck again: when a crate goes. */
export const levelKey = (l: Level) => l.cover.filter(c => c.kind === "crate").map(c => c.x + "," + c.y).join(";");

/** The pieces of a torn out door: where each lies on the floor, how it is turned and how big it is. */
export function wreck(l: Level, b: Pos & { dir: Dir }): { x: number; y: number; yaw: number; w: number; d: number; tilt: number }[] {
	const [dx, dy] = DIRS[b.dir], out = [];
	for (let i = 0; i < 15; i++) {
		const r = hash(b.x * 31 + i * 7, b.y * 17 + i * 13), f = (k: number) => ((r >>> k) & 255) / 255;
		const far = 0.35 + 1.1 * f(0), off = (f(8) - 0.5) * (0.3 + far * 0.9), x = b.x + dx * far - dy * off, y = b.y + dy * far + dx * off, c = tile(l, Math.round(x), Math.round(y));
		if (c === WALL) continue;
		out.push({ x, y, yaw: f(16) * 6.28, w: i < 2 ? 0.62 : 0.1 + 0.16 * f(4), d: i < 2 ? 0.32 : 0.05 + 0.09 * f(12), tilt: (f(20) - 0.5) * 0.3 });
	}
	return out;
}

export const REMEMBERED = 80;
/** The engine's fog of war: in sight 255, seen before 80 of 255, never seen 0. */
export const revealOf = (g: Game) => ({ width: g.level.w, height: g.level.h, levels: Uint8Array.from(g.explored, (e, i) => g.vis[i] ? 255 : e ? REMEMBERED : 0) });

/**
 * A floor line, `off` to the right of its path all along (so lines side by side stay apart on diagonals and in bends).
 * points[i] belongs to path[i]; arrow[i]: the stretch that ends there has a gap that shows the way. Those are on
 * straight stretches only, three cells apart.
 */
export function guide(path: readonly number[], w: number, off: number): { points: Pos[]; arrow: boolean[] } {
	const at = path.map(i => ({ x: i % w, y: Math.floor(i / w) })), arrow = path.map(() => false);
	const way = (i: number) => { const a = at[i - 1], b = at[i], n = Math.hypot(b.x - a.x, b.y - a.y) || 1; return { x: (b.x - a.x) / n, y: (b.y - a.y) / n }; };
	const points = at.map((p, i) => {
		const a = way(Math.max(1, i)), b = way(Math.min(at.length - 1, i + 1)), x = -(a.y + b.y), y = a.x + b.x, n = Math.hypot(x, y);
		if (n < 0.1) return { x: p.x - a.y * off, y: p.y + a.x * off };
		// (the corner of the two shifted stretches; not too far out in a sharp bend)
		const far = off * Math.min(1.6, 2 / n);
		return { x: p.x + x / n * far, y: p.y + y / n * far };
	});
	for (let from = 1; from < at.length;) {
		let to = from + 1;
		while (to < at.length && way(to).x === way(from).x && way(to).y === way(from).y) to++;
		const n = to - from;
		// (not on the last cell before a bend: the two shapes would run together)
		if (n > 1) for (let i = from + ((n - 2) % 3 >> 1); i < to - 1; i += 3) arrow[i] = true;
		from = to;
	}
	return { points, arrow };
}
