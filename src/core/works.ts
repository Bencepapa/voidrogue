import { doorAt, idx, tile } from "./grid.ts";
import { DIRS, FLOOR, WALL, type Dir, type Door, type Level, type Pos, type Room, type Works, type WorksKind } from "./types.ts";

/**
 * Rooms that do something themselves. A station has some of them, or none.
 *
 * wash: you come in, the doors shut, and what cleans you blows out of the side walls, row by row in turn. Then you may go.
 * burner: a grating in the middle that flames come out of, every third turn or when somebody pulls a switch.
 * purge: smells what is not human, asks the staff to leave, shuts the doors and lets gas in.
 */
export const WORKS: Record<WorksKind, { name: string; decks: number[]; odds: number; sizes: readonly (readonly [w: number, h: number])[]; log: readonly [string, string] }> = {
	wash: { name: "Wash Lock", decks: [4], odds: 0.75, sizes: [[7, 5], [7, 5], [5, 3]], log: ["Tech Sorel", "Nobody walks through {room} dry. The doors shut behind you and the yellow stuff comes out of the walls: every other row, then the rows between. So step into the row that has just blown. On us it only stings. What crawls in the ducts it burns to the bone."] },
	burner: { name: "Waste Disposal", decks: [2, 3, 5], odds: 0.75, sizes: [[9, 8], [9, 7], [8, 7]], log: ["Stoker Reyes", "The burner in {room} takes all that lies on the grating, and it does not ask what it is. When the timer sticks it fires every third turn, all night. Pull one of the two switches on the wall and it stops. Pull one again and you get one good flame. If your hands are full, a bullet does for a switch as well."] },
	purge: { name: "Containment", decks: [4], odds: 1, sizes: [[3, 5], [5, 3], [3, 6]], log: ["Dr. Halloran", "Two of the tubes in {room} are broken, and the glass lies on the outside. The room knows it. When it smells one of them it asks the staff to leave, counts to three, locks the doors and lets the gas in. It asks once. It does not look whether you have gone."] },
};
export const WORKS_NAMES = Object.values(WORKS).map(w => w.name);
/** Turns the purge waits, and lasts; then it needs a rest. The burner fires every `BEAT` turns. */
export const LEAVE = 3, GASSED = 4, REST = 15, BEAT = 3, BURSTS = 3;

export const roomOf = (l: Level, w: Works): Room => l.rooms[w.room];
export const cellsIn = (l: Level, r: Room): Pos[] => [...Array(r.w * r.h).keys()].map(i => ({ x: r.x + i % r.w, y: r.y + Math.floor(i / r.w) })).filter(c => l.roomAt[idx(l, c.x, c.y)] === r.id && tile(l, c.x, c.y) === FLOOR);
export const doorsOf = (l: Level, room: number): Door[] => l.doors.filter(d => !d.lift && [0, 2, 4, 6].some(k => l.roomAt[idx(l, d.x + DIRS[k][0], d.y + DIRS[k][1])] === room && doorAt(l, d.x, d.y)));
export const worksIn = (l: Level, room: number): Works | undefined => room < 0 ? undefined : l.works?.find(w => w.room === room);
/** The grating: three by three in the middle. */
export const grating = (l: Level, w: Works): Pos[] => { const r = roomOf(l, w), x = r.x + (r.w >> 1), y = r.y + (r.h >> 1); return cellsIn(l, r).filter(c => Math.abs(c.x - x) <= 1 && Math.abs(c.y - y) <= 1); };

export interface Jet extends Pos { /** the wall it comes out of */ side: Dir; /** which of the two turns of the wash */ phase: 0 | 1 }
/** Where it blows out of the walls: floor cells with the wall beside them. */
export function jets(l: Level, w: Works): Jet[] {
	const r = roomOf(l, w), out: Jet[] = [];
	if (w.kind === "burner") return out;
	for (const c of cellsIn(l, r)) for (const side of [6, 2, 0, 4] as Dir[]) {
		if (tile(l, c.x + DIRS[side][0], c.y + DIRS[side][1]) !== WALL) continue;
		const row = c.y - r.y, col = c.x - r.x;
		if (w.kind === "wash") { if (side % 4) out.push({ ...c, side, phase: ((row + (side === 6 ? 0 : 1)) % 2) as 0 | 1 }); }
		// (the gas comes from the two longer walls)
		else if ((side % 4 > 0) === r.h > r.w && (side % 4 ? row : col) % 2 === 0) out.push({ ...c, side, phase: 0 });
	}
	return out;
}
/** What the walls blow at in burst number `n`: each jet of the wash reaches to the middle of the room; the gas runs along the two longer walls first, then it is everywhere. */
export function blown(l: Level, w: Works, n: number): Pos[] {
	const r = roomOf(l, w), far = (r.w >> 1) + 1;
	if (w.kind === "wash") { const on = jets(l, w).filter(j => j.phase === n % 2); return cellsIn(l, r).filter(c => on.some(j => j.y === c.y && Math.abs(j.x - c.x) < far)); }
	return cellsIn(l, r).filter(c => n > 0 || (r.h > r.w ? Math.min(c.x - r.x, r.x + r.w - 1 - c.x) : Math.min(c.y - r.y, r.y + r.h - 1 - c.y)) === 0);
}
/** What it will do next turn, if you stay where you are. */
export function worksNext(l: Level): Pos[] {
	return (l.works ?? []).flatMap(w => w.kind === "burner" ? w.state === "warn" ? grating(l, w) : [] : w.state === "on" ? blown(l, w, w.t) : w.kind === "purge" && w.state === "warn" && w.t === 1 ? blown(l, w, 0) : []);
}
