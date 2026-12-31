import { makeActor } from "./gen.ts";
import { COVER_HP } from "./rooms.ts";
import { DOOR, FLOOR, WALL, type ActorKind, type CoverKind, type Dir, type Hardness, type Level, type Pit, type Pos, type RemainsKind, type Room, type Works } from "./types.ts";

/**
 * The Ship Bay (art/SHIP-BAY.md): three by three. The loading bay lies in the middle, seven hangars round it, and below it the
 * control room. A hangar opens to where there is nothing but space: the upper three upward, the others to their side. Each lies a
 * floor deeper than the deck, has a gallery with two ladders, and below it a room behind glass with the panel of its door.
 */
const W = 18, H = 15, WIDE = 14, TALL = 9;
/** Where each hangar lies, which way it opens, and on which side its gallery is. */
const HANGARS: { col: number; row: number; side: 0 | 2 | 6; gallery: "left" | "right"; what: "wreck" | "names" | "liners" | "torn" | "gaping" | "queue" | "marr" }[] = [
	{ col: 0, row: 0, side: 0, gallery: "left", what: "wreck" }, { col: 1, row: 0, side: 0, gallery: "left", what: "names" }, { col: 2, row: 0, side: 0, gallery: "right", what: "liners" },
	{ col: 0, row: 1, side: 6, gallery: "right", what: "torn" }, { col: 2, row: 1, side: 2, gallery: "left", what: "gaping" },
	{ col: 0, row: 2, side: 6, gallery: "right", what: "queue" }, { col: 2, row: 2, side: 2, gallery: "left", what: "marr" },
];
export function shipBay(hard: Hardness = 3): Level {
	const w = 3 * W + 1, h = 3 * H + 2, l: Level = {
		w, h, name: "Ship Bay", danger: 3, tiles: new Array(w * h).fill(WALL), rooms: [], roomAt: new Array(w * h).fill(-1), doors: [], cover: [], items: [], actors: [], stripes: [], start: { x: 26, y: 22 },
		lifts: [], pod: null, terminal: { x: 0, y: 0, used: false }, pits: [], ships: [], works: [], glass: [], chairs: [], remains: [],
	};
	const dig = (x: number, y: number, w: number, h: number, id = -1) => { for (let j = y; j < y + h; j++) for (let i = x; i < x + w; i++) { l.tiles[j * l.w + i] = FLOOR; l.roomAt[j * l.w + i] = id; } };
	const room = (name: string, x: number, y: number, w: number, h: number): Room => { const r: Room = { id: l.rooms.length, name, x, y, w, h, zone: 5 }; l.rooms.push(r); dig(x, y, w, h, r.id); return r; };
	const door = (x: number, y: number) => { l.tiles[y * w + x] = DOOR; l.roomAt[y * w + x] = -1; l.doors.push({ x, y, open: 0, lock: null }); };
	const put = (kind: CoverKind, x: number, y: number, dir: Dir = 4) => { const hp = COVER_HP[kind]; l.cover.push({ x, y, kind, hp: hp ?? 1, max: hp ?? 1, dir, ...(hp ? {} : { fixed: true as const }) }); };
	const foe = (kind: ActorKind, x: number, y: number, dir: Dir = 4, elite = false) => { const a = makeActor(l.actors.length + 1, kind, { x, y }, dir, elite, hard); l.actors.push(a); return a; };
	const lay = (kind: RemainsKind, x: number, y: number, dir: Dir = 4) => l.remains!.push({ kind, x, y, dir });
	/** A ship, and the cells it takes: `wide` of them, `long` minus one the other way. */
	const ship = (kind: "wreck" | "marr" | "liner", x: number, y: number, dir: 0 | 2 | 6, long: number, wide: number) => {
		l.ships!.push({ kind, x, y, dir, long }); const [a, b] = dir ? [long - 1, wide] : [wide, long - 1], x0 = Math.ceil(x - a / 2), y0 = Math.ceil(y - b / 2);
		for (let j = y0; j < y0 + b; j++) for (let i = x0; i < x0 + a; i++) put("ship", i, j);
	};

	HANGARS.forEach(({ col, row, side, gallery, what }, i) => {
		const X = col * W + 2, Y = row * H + 2, left = gallery === "left", bay = room(`Hangar ${i + 1}`, X, Y, WIDE, TALL), seen = room(`Observation ${i + 1}`, X, Y + TALL + 1, WIDE, 3);
		const pit: Pit = { x: left ? X + 2 : X, y: Y, w: WIDE - 2, h: TALL, deep: 1, ladders: [Y + 2, Y + TALL - 2].map(y => ({ x: left ? X + 2 : X + WIDE - 3, y, dir: left ? 6 : 2 })) };
		if (l.pit) l.pits!.push(pit); else l.pit = pit;
		door(left ? X : X + WIDE - 1, Y + TALL);
		const panel = pit.x + 5; for (let x = pit.x + 1; x < pit.x + pit.w - 1; x++) l.glass!.push({ x, y: Y + TALL });
		const work: Works = { kind: "bay", room: bay.id, state: "idle", t: 0, levers: [{ x: panel, y: Y + TALL }], mouth: side ? { x: side === 6 ? X - 1 : X + WIDE, y: Y + 1, w: 7, side } : { x: pit.x + 2, y: Y - 1, w: 8 } };
		if (what === "gaping") { work.gaping = true; work.state = "on"; }
		l.works!.push(work);
		// (what stands in there: from the corner of its floor)
		const at = (x: number, y: number): [number, number] => [pit.x + (left ? x : pit.w - 1 - x), pit.y + y], cx = pit.x + (pit.w - 1) / 2, cy = pit.y + 4;
		if (what === "wreck") {
			ship("wreck", cx, cy, 0, 7, 3); for (const [x, y] of [[2, 6], [9, 7], [3, 3]]) put("crate", ...at(x, y)); put("barrel", ...at(10, 2)); lay("debris", ...at(8, 6)); lay("glass", ...at(8, 2)); lay("scorch", ...at(3, 5)); lay("implant", ...at(9, 4));
			foe("trooper", ...at(2, 2), 4); foe("trooper", ...at(10, 5), 6); foe("diver", ...at(8, 7), 0);
		} else if (what === "names") {
			for (const x of [3, 8]) for (const y of [2, 6]) put("clamp", ...at(x, y)); for (const [x, y] of [[1, 7], [2, 7], [10, 1]]) put("crate", ...at(x, y)); put("wheelchair", ...at(5, 5)); for (const [x, y] of [[5, 3], [6, 6], [9, 4]]) lay("papers", ...at(x, y)); lay("bottle", ...at(2, 6));
			for (const [x, y] of [[4, 4], [6, 2], [9, 6], [7, 7], [2, 3]]) foe("crawler", ...at(x, y));
		} else if (what === "liners") {
			for (const x of [-4, 0, 4]) ship("liner", cx + x, cy - 0.5, 0, 6, 2); for (const [x, y] of [[2, 8], [6, 8]]) put("barrel", ...at(x, y));
			foe("robot", ...at(3, 7)); foe("robot", ...at(8, 7)); foe("mender", ...at(5, 8));
		} else if (what === "torn") {
			for (const [x, y] of [[3, 2], [8, 2], [3, 6], [8, 6]]) put("clamp", ...at(x, y)); for (const [x, y] of [[4, 2], [7, 6], [9, 2], [6, 4]]) lay("debris", ...at(x, y)); lay("scorch", ...at(6, 5)); put("fueltank", ...at(1, 7)); put("barrel", ...at(10, 7));
			foe("diver", ...at(5, 3)); foe("diver", ...at(8, 5));
		} else if (what === "gaping") { for (const [x, y] of [[3, 2], [8, 2], [3, 6], [8, 6]]) put("clamp", ...at(x, y)); put("crate", ...at(0, 0)); }
		else if (what === "queue") {
			// (they stand in line for a ship that has gone, with what they had packed)
			for (let n = 0; n < 7; n++) foe("rewired", ...at(2 + n, 4), side as Dir).trance = true;
			for (const [x, y] of [[3, 3], [5, 5], [7, 3]]) put("crate", ...at(x, y)); for (const x of [2, 4, 6]) lay("papers", ...at(x, 5)); put("clamp", ...at(10, 2)); put("clamp", ...at(10, 6));
		} else { ship("marr", cx, cy, side as 2 | 6, 8, 2); for (const [x, y] of [[1, 1], [1, 7]]) put("plant", ...at(x, y)); foe("diver", ...at(1, 4), 4, true); foe("turret", ...at(10, 1), 4); }
		// the room behind the glass
		put("desk", panel + 3, seen.y + 2, 0); l.chairs!.push({ x: panel + 3, y: seen.y + 1, kind: "swivel", dir: 4 }); put("cabinet", seen.x + (left ? 13 : 0), seen.y, left ? 6 : 2);
	});

	const hall = room("Loading Bay", W + 2, H + 4, WIDE, 10), X = hall.x, Y = hall.y;
	for (const [x, y] of [[2, 1], [3, 1], [2, 2], [10, 1], [11, 1], [11, 2]]) put("crate", X + x, Y + y);
	for (const [x, y] of [[2, 7], [11, 6]]) put("pallet", X + x, Y + y); put("barrier", X + 5, Y + 6, 4); put("barrier", X + 8, Y + 6, 4); for (const x of [4, 9]) put("pillar", X + x, Y + 4);
	foe("brute", X + 11, Y + 8); foe("robot", X + 3, Y + 5);
	const mind = room("Control Room", W + 2, 2 * H + 3, WIDE, 11);
	for (const x of [1, 2, 4, 5]) put("rack", mind.x + x, mind.y, 4); for (const x of [3, 6]) put("desk", mind.x + x, mind.y + 4, 4); l.chairs!.push({ x: mind.x + 3, y: mind.y + 5, kind: "swivel", dir: 0 }, { x: mind.x + 6, y: mind.y + 5, kind: "swivel", dir: 0 });
	l.terminal = { x: mind.x + 9, y: mind.y, used: false };
	foe("cantor", mind.x + 5, mind.y + 7); foe("trooper", mind.x + 2, mind.y + 7);
	// the big window, and the cabin in the corner: glass all round
	for (let x = mind.x + 1; x < mind.x + 9; x++) l.glass!.push({ x, y: mind.y + mind.h });
	const wall = (x: number, y: number) => { l.tiles[y * w + x] = WALL; l.roomAt[y * w + x] = -1; }, cx = mind.x + 10, cy = mind.y + 7;
	const cabin: Room = { id: l.rooms.length, name: "Glass Cabin", x: cx + 1, y: cy + 1, w: 3, h: 3, zone: 5 }; l.rooms.push(cabin);
	for (let x = cx; x < cx + 4; x++) { wall(x, cy); l.glass!.push({ x, y: cy }); } for (let y = cy + 1; y < cy + 4; y++) { wall(cx, y); if (y !== cy + 2) l.glass!.push({ x: cx, y }); }
	door(cx, cy + 2); dig(cabin.x, cabin.y, 3, 3, cabin.id);

	// the ways between them
	const pass = (cells: Pos[]) => { for (const c of cells) if (l.tiles[c.y * w + c.x] === WALL) dig(c.x, c.y, 1, 1); }, across = (x0: number, x1: number, y: number) => pass(Array.from({ length: x1 - x0 + 1 }, (_, i) => ({ x: x0 + i, y }))), down = (x: number, y0: number, y1: number) => pass(Array.from({ length: y1 - y0 + 1 }, (_, i) => ({ x, y: y0 + i })));
	across(W - 2, W + 1, 13); door(W - 2, 13); across(2 * W - 2, 2 * W + 1, 13); door(2 * W + 1, 13);
	down(26, H, H + 3); door(26, H); door(26, H + 3);
	across(W - 2, W + 1, H + 13); door(W - 2, H + 13); across(2 * W - 2, 2 * W + 1, H + 13); door(2 * W + 1, H + 13);
	down(26, 2 * H - 1, 2 * H + 2); door(26, 2 * H - 1); door(26, 2 * H + 2);
	for (const x of [W - 3, 2 * W + 2]) { down(x, 2 * H, 2 * H + 1); door(x, 2 * H); }
	across(W - 2, W + 1, 2 * H + 13); door(W - 2, 2 * H + 13);
	return l;
}
