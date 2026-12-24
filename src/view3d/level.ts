import { sees, tile } from "../core/grid.ts";
import { DOOR, WALL, type Game, type Level, type Pos } from "../core/types.ts";

/** Turns a deck into the engine's map format. Knows nothing about three.js or the page, so the tests can check it. */

const LOOKS = [
	{ light: "#d6e4ff", textures: { wall: "medwall1", floor: "medfloor1", ceiling: "medceil1", door: "meddoor1", doorFrame: "meddoorframe1" } },
	{ light: "#dcffd8", textures: { wall: "crewwall1", floor: "medfloor1", ceiling: "medceil1", door: "crewdoor1", doorFrame: "crewdoorframe1" } },
	{ light: "#ffd9b0", textures: {} },
];
const LIGHT_STEP = 4;

/** Lamps so that every floor cell has one near that shines on it. */
export function lamps(l: Level): Pos[] {
	const out: Pos[] = l.rooms.flatMap(r => [{ x: r.x + 2, y: r.y + (r.h >> 1) }, { x: r.x + r.w - 3, y: r.y + (r.h >> 1) }]);
	for (let y = 0; y < l.h; y++) for (let x = 0; x < l.w; x++) {
		const c = { x, y }, t = tile(l, x, y);
		if (t !== WALL && t !== DOOR && !out.some(o => Math.hypot(o.x - x, o.y - y) <= LIGHT_STEP && sees(l, o, c))) out.push(c);
	}
	return out;
}

export function toMapFile(l: Level, deck: number) {
	const wall = (x: number, y: number) => tile(l, x, y) === WALL;
	return {
		name: l.name, deck, textures: LOOKS[deck].textures, lightColor: LOOKS[deck].light,
		start: { x: l.start.x, y: l.start.y, facing: "S" },
		layout: Array.from({ length: l.h }, (_, y) => Array.from({ length: l.w }, (_, x) => wall(x, y) ? "W" : tile(l, x, y) === DOOR ? "D" : ".").join("")),
		doors: l.doors.map(d => ({ x: d.x, y: d.y, kind: "standard", facing: wall(d.x - 1, d.y) && wall(d.x + 1, d.y) ? "N" : "E" })),
		// (barriers and fuel barrels are drawn by scene.ts)
		props: l.cover.filter(c => c.kind === "crate").map(c => ({ prop: "crate1", x: c.x, y: c.y, scale: 1.5 })),
		lights: lamps(l).map(p => ({ ...p, range: 5 })),
	};
}
/** Changes when the engine has to be given the deck again. */
export const levelKey = (l: Level) => `${l.tiles.join("")}|${l.doors.length}|${l.cover.filter(c => c.kind === "crate").map(c => c.x + "," + c.y).join(";")}`;

export const REMEMBERED = 80;
/** The engine's fog of war: in sight 255, seen before 80 of 255, never seen 0. */
export const revealOf = (g: Game) => ({ width: g.level.w, height: g.level.h, levels: Uint8Array.from(g.explored, (e, i) => g.vis[i] ? 255 : e ? REMEMBERED : 0) });
