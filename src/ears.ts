import { rearFilter } from "@engine/audio/rear";
import { insulationFactor, wetSend } from "@engine/audio/roomMix";
import { muffle, pathField, pathTo, portalDirection, behindness, wallsBetween, type PathField } from "@engine/audio/soundField";
import { stereoPan } from "@engine/audio/stereo";
import { PRESETS, type Acoustics } from "@engine/game/acousticZones";
import { doorAt, inside, low, tile } from "./core/grid.ts";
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

const mix = (a: Acoustics, b: Acoustics, t: number): Acoustics => ({ reverb: a.reverb + (b.reverb - a.reverb) * t, decay: a.decay * (b.decay / a.decay) ** t, softness: a.softness + (b.softness - a.softness) * t, insulation: a.insulation + (b.insulation - a.insulation) * t });
const known = new WeakMap<number[], Map<number, Acoustics>>();
/** How a place rings: VoidCrew's corridor, room, hall and cave, and what lies between them by how big it is. */
export function ringOf(l: Level, at: Pos): Acoustics {
	let all = known.get(l.tiles);
	if (!all) known.set(l.tiles, all = new Map());
	const id = l.roomAt[at.y * l.w + at.x] ?? -1;
	let out = all.get(id);
	if (!out) {
		let cells = 0, deep = 0;
		if (id >= 0) l.roomAt.forEach((r, i) => { if (r === id && l.tiles[i] !== WALL) { cells++; if (low(l, i % l.w, Math.floor(i / l.w))) deep++; } });
		out = id < 0 ? PRESETS.corridor : mix(PRESETS.room, PRESETS.hall, Math.max(HALLS.has(l.rooms.find(r => r.id === id)?.name ?? "") ? 0.7 : 0, Math.min(1, (cells - 30) / 60)));
		// (over a pit it goes down a long way)
		if (deep > 5) out = mix(out, PRESETS.cave, 0.6);
		// (smoke swallows the highs)
		if (l.smoke) out = { ...out, softness: Math.min(1, out.softness + 0.25), reverb: out.reverb * 0.8 };
		all.set(id, out);
	}
	return out;
}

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
		out.push({ gain: gain * rear.gain, pan: stereoPan(ears, x, z, { distance: way, level: gain, portal }), cutoff: Math.min(cutoff, rear.cutoff, air(way)), wet: wetSend(ring.reverb, way) });
	};
	if (d <= REACH) { const wall = muffle(walls, insulationFactor(Math.max(ring.insulation, ringOf(l, at).insulation))); voice(at.x, at.y, d, loud(d) * wall.gain, wall.cutoff, false); }
	if (!walls) return out;
	const path = pathTo(ways.field ??= pathField({ x: p.x, y: p.y }, blocked, WAY), at);
	if (path && path.length > 1) { const dir = portalDirection({ x: p.x, z: p.y }, path, blocked), way = Math.max(d, path.length - 1); voice(p.x + dir.x, p.y + dir.z, way, loud(way) * 0.8, 18000, true); }
	return out;
}
/** A sound that carries through the whole deck, by the halls and shafts: always heard, always far off, from its own side. */
export const distant = (p: Pos, at: Pos): Voice => ({ gain: 0.2, pan: Math.max(-0.6, Math.min(0.6, (at.x - p.x) / 16)), cutoff: 3800, wet: 0.55 });
