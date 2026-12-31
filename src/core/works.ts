import { doorAt, idx, opaque, tile } from "./grid.ts";
import { DIRS, FLOOR, WALL, type Dir, type Door, type Level, type Pos, type Room, type Works, type WorksKind } from "./types.ts";

/**
 * Rooms that do something themselves. A station has some of them, or none.
 *
 * wash: you come in, the doors shut, and what cleans you blows across the room out of the two longer walls. It only stings you, and kills what is alien. Then you may go.
 * burner: a grating in the middle that flames come out of, every third turn or when somebody pulls a switch.
 * spores: puffballs that burst when somebody comes beside them, or when they are shot. Nobody sees through the spores.
 * rain: a switch turns on the sprinklers: out go fires, away go fuel and acid, and nobody outside hears a shot.
 * echo: what is loud in here is heard on the whole deck, but from another room.
 * mirror: walls that throw the laser back.
 * gate: a detector in the only gap of a wall: with a weapon on you it raises the alarm, and with one of theirs as well. A box that opens to both sides stands beside it.
 * crane: from a panel on the wall you say where its container is to fall. It falls a turn later, lies there for a while, and goes up again.
 * bay: a hangar whose door opens to space (bay.ts). No station has one by chance.
 * fumes: a vault whose prize lies on a spring. Take it, and the door goes shut and the fumes come in.
 * purge: smells what is not human, asks the staff to leave, shuts the doors and lets gas in.
 */
export const WORKS: Record<WorksKind, { name: string; decks: number[]; odds: number; sizes: readonly (readonly [w: number, h: number])[]; log: readonly [string, string] }> = {
	wash: { name: "Wash Lock", decks: [4], odds: 0.6, sizes: [[7, 5], [7, 5], [5, 3]], log: ["Tech Sorel", "Nobody walks through {room} dry. The doors shut behind you and the yellow stuff comes out of the walls. On us it only stings. What crawls in the ducts it burns to the bone."] },
	burner: { name: "Waste Disposal", decks: [2, 3, 5], odds: 0.6, sizes: [[9, 8], [9, 7], [8, 7]], log: ["Stoker Reyes", "The burner in {room} takes all that lies on the grating, and it does not ask what it is. When the timer sticks it fires every third turn, all night. Pull one of the two switches on the wall and it stops. Pull one again and you get one good flame. If your hands are full, a bullet does for a switch as well."] },
	purge: { name: "Containment", decks: [4], odds: 1, sizes: [[3, 5], [5, 3], [3, 6]], log: ["Dr. Halloran", "Two of the tubes in {room} are broken, and the glass lies on the outside. The room knows it. When it smells one of them it asks the staff to leave, counts to three, locks the doors and lets the gas in. It asks once. It does not look whether you have gone."] },
	spores: { name: "Spore House", decks: [2], odds: 0.6, sizes: [[8, 6], [9, 7], [9, 6]], log: ["Gardener Ilse", "Do not run in {room}. The white ones burst when you come beside them, and then you do not see your own hand. Neither do they. Yesterday I stood in the middle of it, quite still, and three of them walked past me, one on each side and one so near that I smelled him."] },
	rain: { name: "Rain Room", decks: [2], odds: 0.5, sizes: [[8, 6], [9, 7], [8, 7]], log: ["Beekeeper Tove", "There is a switch in {room} that makes it rain. It puts out what burns and washes away what bites. And it is loud. I have shouted in there for as long as it ran, and next door nobody had heard a thing."] },
	echo: { name: "Echo Chamber", decks: [6], odds: 0.6, sizes: [[8, 7], [9, 7], [10, 8]], log: ["Listener Joss", "They built {room} to test the antenna. What you say in there comes out somewhere else on this deck, much louder. We used to order lunch with it. Now I go in, clap my hands once, and all of them run to the other end. Then I go and fetch my lunch."] },
	mirror: { name: "Mirror Room", decks: [6, 4, 3], odds: 0.55, sizes: [[8, 6], [9, 7], [7, 7]], log: ["Tech Sorel", "Somebody has polished the walls of {room} until you can count your teeth in them. Never fire a cutting laser in there without looking where it goes. Haro did not look. It went round three corners and came back to him, exactly as the drawing said that it would."] },
	gate: { name: "Security Gate", decks: [1], odds: 0.65, sizes: [[9, 5], [9, 6], [9, 7]], log: ["Guard Lomax", "The gate in {room} still works, and it still does not care who you are. A weapon, and it screams for twenty turns, yours or a robot's. So do not let them run after you through it. Put everything into the box beside it, and take it out again on the other side. The box opens both ways."] },
	crane: { name: "Loading Hall", decks: [3], odds: 0.75, sizes: [[9, 7], [9, 8], [10, 7]], log: ["Dockhand Bram", "The crane in {room} still has a container on its hook, and the hook does not hold. Stand at one of the two panels, say where, and one turn later eleven tons are there. Look at the shadow. They do not look at it. You have to think where they will be by then, not where they are."] },
	bay: { name: "Hangar", decks: [], odds: 0, sizes: [], log: ["Dockhand Bram", "Look through the glass before you open {room}. What is not bolted down goes out, and it does not come back. The loaders stay. They have magnets in their feet. We have not."] },
	pane: { name: "Flight Control", decks: [], odds: 0, sizes: [], log: ["", ""] },
	fumes: { name: "Fume Hall", decks: [], odds: 0, sizes: [[6, 5], [7, 5], [5, 6]], log: ["Dr. Halloran", "Somebody keeps helping himself in {room}, orange lock or not. So the best piece in there now lies on a plate with a spring under it. Lift it, and the pumps start and the door goes shut. It is not murder. There is time to leave, for whoever does not stop to admire it."] },
};
/** Those that a station may have, by chance. */
export const COMMON = (Object.keys(WORKS) as WorksKind[]).filter(k => WORKS[k].decks.length);
export const WORKS_NAMES = Object.values(WORKS).map(w => w.name);
/** Turns the purge waits, and lasts; then it needs a rest. The burner fires every `BEAT` turns. */
export const LEAVE = 3, GASSED = 4, REST = 15, BEAT = 3, BURSTS = 3;
/** What the container does where it lands, to others and to you, and how long it lies there and the crane needs after that. */
export const CRUSH = { foe: 90, near: 30, you: 50, nearYou: 18 }, LIES = 4, WINDS = 4;
/** Where the container lands, and the cells round it where the floor jumps. */
export const dropZone = (l: Level, w: Works): Pos[] => w.mark ? cellsIn(l, roomOf(l, w)).filter(c => Math.max(Math.abs(c.x - w.mark!.x), Math.abs(c.y - w.mark!.y)) <= 1) : [];

export const roomOf = (l: Level, w: Works): Room => l.rooms[w.room];
export const cellsIn = (l: Level, r: Room): Pos[] => [...Array(r.w * r.h).keys()].map(i => ({ x: r.x + i % r.w, y: r.y + Math.floor(i / r.w) })).filter(c => l.roomAt[idx(l, c.x, c.y)] === r.id && tile(l, c.x, c.y) === FLOOR);
export const doorsOf = (l: Level, room: number): Door[] => l.doors.filter(d => !d.lift && [0, 2, 4, 6].some(k => l.roomAt[idx(l, d.x + DIRS[k][0], d.y + DIRS[k][1])] === room && doorAt(l, d.x, d.y)));
export const worksIn = (l: Level, room: number): Works | undefined => room < 0 ? undefined : l.works?.find(w => w.room === room);
/** The grating: three by three in the middle. */
export const grating = (l: Level, w: Works): Pos[] => { const r = roomOf(l, w), x = r.x + (r.w >> 1), y = r.y + (r.h >> 1); return cellsIn(l, r).filter(c => Math.abs(c.x - x) <= 1 && Math.abs(c.y - y) <= 1); };

export interface Jet extends Pos { /** the wall it comes out of */ side: Dir }
/** Where it blows out of the walls: floor cells with the wall beside them. */
export function jets(l: Level, w: Works): Jet[] {
	const r = roomOf(l, w), out: Jet[] = [];
	if (w.kind !== "wash" && w.kind !== "purge" && w.kind !== "fumes") return out;
	for (const c of cellsIn(l, r)) for (const side of [6, 2, 0, 4] as Dir[]) {
		if (tile(l, c.x + DIRS[side][0], c.y + DIRS[side][1]) !== WALL) continue;
		const row = c.y - r.y, col = c.x - r.x;
		// (both come from the two longer walls; the wash from the whole length of them)
		if ((side % 4 > 0) === r.h > r.w && (w.kind === "wash" || (side % 4 ? row : col) % 2 === 0)) out.push({ ...c, side });
	}
	return out;
}
/** What the gas is at in burst number `n`: it runs along the two longer walls first, then it is everywhere. */
export function blown(l: Level, w: Works, n: number): Pos[] {
	const r = roomOf(l, w);
	return cellsIn(l, r).filter(c => n > 0 || (r.h > r.w ? Math.min(c.x - r.x, r.x + r.w - 1 - c.x) : Math.min(c.y - r.y, r.y + r.h - 1 - c.y)) === 0);
}
/** What it will do next turn, if you stay where you are. */
export function worksNext(l: Level): Pos[] {
	return (l.works ?? []).flatMap(w => w.kind === "crane" ? w.state === "warn" ? dropZone(l, w) : [] : !["burner", "purge", "fumes"].includes(w.kind) ? [] : w.kind === "burner" ? w.state === "warn" ? grating(l, w) : [] : w.state === "on" ? blown(l, w, w.t) : w.kind !== "wash" && w.state === "warn" && w.t === 1 ? blown(l, w, 0) : []);
}

/** Rooms that are so cold that machines stop in them and everybody else is slow. */
const COLD: ReadonlySet<string> = new Set(["Cold Store", "Coolant Pumps", "Cold Freight"]);
export const isCold = (l: Level, q: Pos) => COLD.has(l.rooms[l.roomAt[idx(l, q.x, q.y)]]?.name ?? "");
export const coldRooms = (l: Level) => l.rooms.filter(r => COLD.has(r.name));

/** A laser on a deck with a mirror room: the cells it crosses, and all the corners of its way. It leaves the mirrors at the angle it came in. */
export function reflected(l: Level, from: Pos, to: Pos, range: number): { cells: Pos[]; path: [number, number][] } {
	const room = l.works?.find(w => w.kind === "mirror")?.room, reach = Math.hypot(to.x - from.x, to.y - from.y), cells: Pos[] = [], path: [number, number][] = [[from.x, from.y]];
	let x = from.x, y = from.y, dx = (to.x - from.x) / reach, dy = (to.y - from.y) / reach, cx = from.x, cy = from.y, gone = 0, turns = 0, since = 0;
	const leave = () => { if (gone - since >= 0.3 && !(cx === from.x && cy === from.y && !turns)) cells.push({ x: cx, y: cy }); since = gone; };
	for (let i = 0; i < 400 && gone < range; i++) {
		const sx = Math.sign(dx), sy = Math.sign(dy), tx = sx ? (cx + sx * 0.5 - x) / dx : Infinity, ty = sy ? (cy + sy * 0.5 - y) / dy : Infinity, t = Math.max(0, Math.min(tx, ty)), across = tx <= ty + 1e-9, down = ty <= tx + 1e-9;
		x += dx * t; y += dy * t; gone += t;
		const solid = (a: number, b: number) => opaque(l, a, b), nx = cx + (across ? sx : 0), ny = cy + (down ? sy : 0);
		// (what you see you can hit, though a corner of the wall may stand a little in the way)
		const early = !turns && gone < reach - 0.75;
		let flipX = across && solid(cx + sx, cy), flipY = down && solid(cx, cy + sy);
		if (across && down && !flipX && !flipY && solid(nx, ny)) flipX = flipY = true;
		if (!early && (flipX || flipY)) {
			const wall = (a: number, b: number) => tile(l, a, b) === WALL;
			if (l.roomAt[idx(l, cx, cy)] !== room || (flipX && !flipY && !wall(cx + sx, cy)) || (flipY && !flipX && !wall(cx, cy + sy))) break;
			path.push([x, y]); if (++turns > 6) break;
			if (flipX) dx = -dx; if (flipY) dy = -dy;
			// (on the other axis it may cross into the next cell at the same moment)
			if (across && !flipX && !solid(cx + sx, cy)) { leave(); cx += sx; } else if (down && !flipY && !solid(cx, cy + sy)) { leave(); cy += sy; }
			continue;
		}
		leave(); cx = nx; cy = ny;
	}
	leave(); path.push([x, y]);
	return { cells: cells.filter(c => !opaque(l, c.x, c.y)), path };
}
