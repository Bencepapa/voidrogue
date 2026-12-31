import { coverAt, doorAt, idx, inside, same, steps, tile } from "./grid.ts";
import { DIRS, WALL, type ActorKind, type Cover, type CoverKind, type Level, type Pos, type Works } from "./types.ts";

/**
 * A hangar: a deep room with a door to space in its upper wall. From the panel in the room above, behind glass, you open it. The
 * inner doors lock, and what does not hold on goes out: each turn everybody slides some cells toward the opening.
 */
export const WARNS = 3, OPEN = 5, REFILLS = 8;
/** Cells they slide in a turn, and you. */
export const DRIFT = { foe: 4, you: 1 };
/** What the vacuum takes of your energy each turn, as long as there is any; then of you. And of other flesh that found something to hold on to. */
export const AIRLESS = { energy: 4, you: 25, flesh: 14 };
/** Too heavy, or bolted down. */
export const HEAVY: ReadonlySet<ActorKind> = new Set(["brute", "turret", "camera", "diver"]);
/** Cover that flies. */
export const LOOSE: ReadonlySet<CoverKind> = new Set(["barrel", "wheelchair", "plant"]);

/** The cells right before the opening. */
export const sill = (w: Works): Pos[] => Array.from({ length: w.mouth!.w }, (_, i) => w.mouth!.side === 4 ? { x: w.mouth!.x + i, y: w.mouth!.y - 1 } : w.mouth!.side ? { x: w.mouth!.x + (w.mouth!.side === 6 ? 1 : -1), y: w.mouth!.y + i } : { x: w.mouth!.x + i, y: w.mouth!.y + 1 });
/** Is that cell of a wall a piece of its shutter? */
export const shutter = (w: Works, q: Pos) => !!w.mouth && (w.mouth.side && w.mouth.side !== 4 ? q.x === w.mouth.x && q.y >= w.mouth.y && q.y < w.mouth.y + w.mouth.w : q.y === w.mouth.y && q.x >= w.mouth.x && q.x < w.mouth.x + w.mouth.w);
const toGo = (w: Works, q: Pos) => Math.min(...sill(w).map(c => steps(c, q) + Math.hypot(c.x - q.x, c.y - q.y) / 100));
/** Does the air of that room pull here? In its doorway too, as long as that stands open. */
export const airless = (l: Level, w: Works, q: Pos): boolean => l.roomAt[idx(l, q.x, q.y)] === w.room || (!!doorAt(l, q.x, q.y)?.open && DIRS.some(([dx, dy]) => inside(l, q.x + dx, q.y + dy) && l.roomAt[idx(l, q.x + dx, q.y + dy)] === w.room));
/** Is there no air at that place? */
export const breathless = (l: Level, q: Pos): boolean => !!l.works?.some(w => w.mouth && w.state === "on" && airless(l, w, q));
/** What he who is there gets hold of: something heavy beside him, anywhere on the side of the opening. */
export const grip = (l: Level, w: Works, q: Pos): Cover | undefined => nearer(l, w, q).map(c => coverAt(l, c.x, c.y) ?? bolted(l, c)).find(holds);
/** (a sentry is screwed to the floor, whether it is on or not) */
const bolted = (l: Level, q: Pos): Cover | undefined => l.actors.some(a => a.kind === "turret" && same(a, q)) ? { x: q.x, y: q.y, kind: "sentry", hp: 1, max: 1, fixed: true } : undefined;
const holds = (c: Cover | undefined) => !!c && !LOOSE.has(c.kind);
const nearer = (l: Level, w: Works, q: Pos): Pos[] => { const here = toGo(w, q); return DIRS.map(([dx, dy]) => ({ x: q.x + dx, y: q.y + dy })).filter(c => tile(l, c.x, c.y) !== WALL && toGo(w, c) < here - 1e-6).sort((a, b) => toGo(w, a) - toGo(w, b)); };
/** `hard`: nothing holds against it, it lifts them over whatever stands there. The way out: the next cell nearer to the opening ("out" at its end). Null: something heavy stands in the way, and he who is behind it stays. */
export function pull(l: Level, w: Works, q: Pos, taken: (c: Pos) => boolean, hard = false): Pos | "out" | null {
	if (sill(w).some(c => same(c, q))) return "out";
	const near = nearer(l, w, q); if (!near.length || (!hard && grip(l, w, q))) return null;
	return near.find(c => !taken(c)) ?? null;
}
