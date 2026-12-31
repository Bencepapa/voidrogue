import { rearFilter } from "@engine/audio/rear";
import { insulationFactor, wetSend } from "@engine/audio/roomMix";
import { muffle, pathField, pathTo, portalDirection, behindness, wallsBetween, type PathField } from "@engine/audio/soundField";
import { stereoPan } from "@engine/audio/stereo";
import type { Acoustics } from "@engine/game/acousticZones";
import { doorAt, inside, pitsOf, tile } from "./core/grid.ts";
import { HALLS } from "./core/rooms.ts";
import { DOOR, WALL, type Level, type Pos } from "./core/types.ts";

/**
 * Where a sound comes from and what the place does to it, by VoidCrew's own model of sound (engine/src/audio).
 *
 * The ears are where the hero is: what is near him is loud, and walls and doors count from his cell. But they look the way the
 * camera does, up the screen, and not where he happens to face: what you see at the right you hear at the right, always. So
 * "behind" is what lies nearer to you than he does, down the screen.
 */
const EARS = { fx: 0, fz: -1 }, REACH = 18, WAY = 24;

/** One way by which a sound arrives. */
export interface Voice { gain: number; /** -1 left, 1 right */ pan: number; /** no highs above, in hertz */ cutoff: number; /** its share of echo */ wet: number }

/** A wall or a shut door stops sound. */
const shut = (l: Level) => (x: number, y: number) => !inside(l, x, y) || tile(l, x, y) === WALL || (tile(l, x, y) === DOOR && !doorAt(l, x, y)?.open);

/**
 * How places ring. VoidCrew's own numbers are made for headphones and for sounds some way off: of your own step or shot a tenth went
 * into the echo, and on a phone every room was the same. So here the places are farther apart, and what is close by rings as well.
 */
export const RINGS = {
	/** a dull small room */ small: { reverb: 0.22, decay: 0.35, softness: 0.6, insulation: 0.3 },
	big: { reverb: 0.62, decay: 1.2, softness: 0.4, insulation: 0.25 },
	hall: { reverb: 0.85, decay: 2.3, softness: 0.3, insulation: 0.2 },
	/** two panels high */ high: { reverb: 1, decay: 3.1, softness: 0.35, insulation: 0.2 },
	/** metal on all sides, and near: short and bright */ corridor: { reverb: 0.75, decay: 0.8, softness: 0.05, insulation: 0.2 },
	/** over a pit it goes down a long way */ pit: { reverb: 1.15, decay: 3.9, softness: 0.6, insulation: 0.1 },
	/** the echo chamber: far too much of it */ echo: { reverb: 1.7, decay: 6.5, softness: 0.15, insulation: 0.05 },
} satisfies Record<string, Acoustics>;
const known = new WeakMap<number[], Map<number, number>>();
/** How much floor lies open round a place, through every gap and open door. */
function open(l: Level, at: Pos): number {
	const stop = shut(l), rays = 24; let area = 0;
	for (let i = 0; i < rays; i++) { const a = (i + 0.5) / rays * 2 * Math.PI; let r = 0; while (r < 16 && !stop(Math.round(at.x + Math.cos(a) * (r + 0.5)), Math.round(at.y + Math.sin(a) * (r + 0.5)))) r += 0.5; area += r * r * Math.PI / rays; }
	return area;
}
/** What the place you stand in is like: by its size, its height, and what lies open to it. */
export function ringOf(l: Level, at: Pos): Acoustics {
	const id = l.roomAt[at.y * l.w + at.x] ?? -1;
	if (id >= 0 && l.works?.some(w => w.kind === "echo" && w.room === id)) return RINGS.echo;
	let all = known.get(l.tiles);
	if (!all) known.set(l.tiles, all = new Map());
	let cells = all.get(id);
	if (cells === undefined) { cells = 0; if (id >= 0) l.roomAt.forEach((r, i) => { if (r === id && l.tiles[i] !== WALL) cells!++; }); all.set(id, cells); }
	const area = Math.max(cells, open(l, at)), tall = HALLS.has(l.rooms.find(r => r.id === id)?.name ?? ""), pit = id >= 0 && pitsOf(l).some(q => l.roomAt[q.y * l.w + q.x] === id);
	const out: Acoustics = pit ? RINGS.pit : tall ? RINGS.high : area >= 75 ? RINGS.hall : area >= 38 ? RINGS.big : id < 0 ? RINGS.corridor : RINGS.small;
	// (smoke swallows the highs)
	return l.smoke ? { ...out, softness: Math.min(1, out.softness + 0.25), reverb: out.reverb * 0.8 } : out;
}
/** The share of a sound that goes into the echo: more from far off, but never little. */
const share = (reverb: number, way: number) => reverb * (0.5 + 0.5 * wetSend(1, way));

/** The ways round corners and through doors from where the hero stands; made once a turn, and only if something is behind a wall. */
export type Ways = { field?: PathField };
/** By which ways a sound reaches the hero, none if it does not. Through a wall it is dull; if there is a way round, it comes clear from the doorway as well. */
export function voicesOf(l: Level, p: Pos, at: Pos, ways: Ways = {}): Voice[] {
	const ears = { x: p.x, z: p.y, ...EARS }, d = Math.hypot(at.x - p.x, at.y - p.y), blocked = shut(l), ring = ringOf(l, p), out: Voice[] = [];
	const walls = wallsBetween(p.x, p.y, at.x, at.y, blocked);
	// (gentler with distance than in VoidCrew: here a sound also tells you what goes on outside the picture. The air takes the highs)
	const loud = (way: number) => 1 / (1 + way * 0.16), air = (way: number) => 18000 * 0.4 ** (way / REACH);
	const voice = (x: number, z: number, way: number, gain: number, cutoff: number, portal: boolean) => {
		const rear = rearFilter(behindness(ears, x, z));
		out.push({ gain: gain * rear.gain, pan: stereoPan(ears, x, z, { distance: way, level: gain, portal }), cutoff: Math.min(cutoff, rear.cutoff, air(way)), wet: share(ring.reverb, way) });
	};
	if (d <= REACH) { const wall = muffle(walls, insulationFactor(Math.max(ring.insulation, ringOf(l, at).insulation))); voice(at.x, at.y, d, loud(d) * wall.gain, wall.cutoff, false); }
	if (!walls) return out;
	const path = pathTo(ways.field ??= pathField({ x: p.x, y: p.y }, blocked, WAY), at);
	if (path && path.length > 1) { const dir = portalDirection({ x: p.x, z: p.y }, path, blocked), way = Math.max(d, path.length - 1); voice(p.x + dir.x, p.y + dir.z, way, loud(way) * 0.8, 18000, true); }
	return out;
}
/** A sound that carries through the whole deck, by the halls and shafts: always heard, always far off, from its own side. */
export const distant = (p: Pos, at: Pos): Voice => ({ gain: 0.2, pan: Math.max(-0.6, Math.min(0.6, (at.x - p.x) / 16)), cutoff: 3800, wet: 0.55 });
