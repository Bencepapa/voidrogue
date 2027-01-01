import { makeActor, type Rng } from "./gen.ts";
import { low, pitsOf, tile } from "./grid.ts";
import { COVER_HP } from "./rooms.ts";
import { BAY_LOGS, CARGO, DECKS, SHIP_BAY } from "./text.ts";
import { DOOR, FLOOR, LIFT, WALL, type ActorKind, type Color, type CoverKind, type Dir, type Find, type Hardness, type Level, type Pit, type Pos, type RemainsKind, type Room, type Works } from "./types.ts";

/**
 * The Ship Bay (art/SHIP-BAY.md): three by three. The loading bay lies in the middle, seven hangars round it, and below it the
 * control room. A hangar opens to where there is nothing but space: the upper three upward, the others to their side. Each lies a
 * floor deeper than the deck, has a gallery with two ladders, and below it a room behind glass with the panel of its door.
 */
const W = 18, H = 15, WIDE = 14, TALL = 9;
/** The Concourse: from the hall beside the liner a lift goes up to Departures, one for each gate; one runs. */
const CONCOURSE = 1;
/** How much of his strength on the Signal Deck he has here: this fight goes on after he has fallen. */
export const TIRED = 0.75;
/** Where each hangar lies, which way it opens, and on which side its gallery is. */
const HANGARS: { col: number; row: number; side: 0 | 2 | 6; gallery: "left" | "right"; what: "wreck" | "names" | "liner" | "torn" | "gaping" | "queue" | "marr" }[] = [
	{ col: 0, row: 0, side: 0, gallery: "left", what: "wreck" }, { col: 1, row: 0, side: 0, gallery: "left", what: "names" }, { col: 2, row: 0, side: 0, gallery: "right", what: "liner" },
	{ col: 0, row: 1, side: 6, gallery: "right", what: "torn" }, { col: 2, row: 1, side: 2, gallery: "left", what: "gaping" },
	{ col: 0, row: 2, side: 6, gallery: "right", what: "queue" }, { col: 2, row: 2, side: 2, gallery: "left", what: "marr" },
];
/** `berth`: at which of its three places the liner lies, as the board of its gate says. */
export function shipBay(hard: Hardness = 3, berth = 1): Level {
	const w = 3 * W + 14, h = 3 * H + 2, l: Level = {
		w, h, name: "Ship Bay", danger: 3, tiles: new Array(w * h).fill(WALL), rooms: [], roomAt: new Array(w * h).fill(-1), doors: [], cover: [], items: [], actors: [], stripes: [], start: { x: 26, y: 22 },
		lifts: [], pod: null, terminal: { x: 0, y: 0, used: false }, pits: [], ships: [], works: [], glass: [], chairs: [], remains: [],
	};
	const dig = (x: number, y: number, w: number, h: number, id = -1) => { for (let j = y; j < y + h; j++) for (let i = x; i < x + w; i++) { l.tiles[j * l.w + i] = FLOOR; l.roomAt[j * l.w + i] = id; } };
	const room = (name: string, x: number, y: number, w: number, h: number): Room => { const r: Room = { id: l.rooms.length, name, x, y, w, h, zone: 5 }; l.rooms.push(r); dig(x, y, w, h, r.id); return r; };
	const door = (x: number, y: number, lock: Color | null = null) => { l.tiles[y * w + x] = DOOR; l.roomAt[y * w + x] = -1; l.doors.push({ x, y, open: 0, lock }); };
	const put = (kind: CoverKind, x: number, y: number, dir: Dir = 4) => { const hp = COVER_HP[kind]; l.cover.push({ x, y, kind, hp: hp ?? 1, max: hp ?? 1, dir, ...(hp ? {} : { fixed: true as const }) }); };
	const foe = (kind: ActorKind, x: number, y: number, dir: Dir = 4, elite = false) => { const a = makeActor(l.actors.length + 1, kind, { x, y }, dir, elite, hard); l.actors.push(a); return a; };
	const lay = (kind: RemainsKind, x: number, y: number, dir: Dir = 4) => l.remains!.push({ kind, x, y, dir });
	/** What was left in a crate. It is heavy: it stays, and all that is in it, when the door to space takes the rest. */
	const fill = (x: number, y: number, ...loot: Find[]) => { l.cover.find(c => c.x === x && c.y === y)!.loot = loot; };
	const page = (id: keyof typeof BAY_LOGS, x: number, y: number) => { const q = BAY_LOGS[id]; if (q) l.items.push({ x, y, kind: "log", title: q[0], text: q[1], clue: null }); };
	const cell: Find = { kind: "cell" }, med: Find = { kind: "med" }, shells: Find = { kind: "shells" }, plate: Find = { kind: "plate" }, throwing = (id: "frag" | "emp" | "smoke" | "napalm", n: number): Find => ({ kind: "grenade", id, n });
	/** A ship, and the cells it takes: `wide` of them, `long` minus one the other way. */
	const ship = (kind: "wreck" | "marr" | "liner", x: number, y: number, dir: 0 | 2 | 6, long: number, wide: number) => {
		l.ships!.push({ kind, x, y, dir, long }); const [a, b] = dir ? [long - 1, wide] : [wide, long - 1], x0 = Math.ceil(x - a / 2), y0 = Math.ceil(y - b / 2);
		for (let j = y0; j < y0 + b; j++) for (let i = x0; i < x0 + a; i++) put("ship", i, j);
	};

	HANGARS.forEach(({ col, row, side, gallery, what }, i) => {
		const X = col * W + 2, Y = row * H + 2, left = gallery === "left", bay = room(`Hangar ${i + 1}`, X, Y, WIDE, TALL), seen = room(`Observation ${i + 1}`, X, Y + TALL + 1, WIDE, 3);
		const pit: Pit = { x: left ? X + 2 : X, y: Y, w: WIDE - 2, h: TALL, deep: 1, ladders: [Y + 2, Y + TALL - 2].map(y => ({ x: left ? X + 2 : X + WIDE - 3, y, dir: left ? 6 : 2 })) };
		if (l.pit) l.pits!.push(pit); else l.pit = pit;
		const ours = what === "liner" || what === "marr";
		door(left ? X : X + WIDE - 1, Y + TALL, ours ? "white" : null);
		const panel = pit.x + 5; for (let x = pit.x + 1; x < pit.x + pit.w - 1; x++) l.glass!.push({ x, y: Y + TALL });
		const work: Works = { kind: "bay", room: bay.id, state: "idle", t: 0, levers: [{ x: panel, y: Y + TALL }], mouth: side ? { x: side === 6 ? X - 1 : X + WIDE, y: Y + 1, w: 7, side } : { x: pit.x + 2, y: Y - 1, w: 8 } };
		if (ours) work.card = "white";
		if (what === "gaping") { work.gaping = true; work.state = "on"; }
		l.works!.push(work);
		// (what stands in there: from the corner of its floor)
		const at = (x: number, y: number): [number, number] => [pit.x + (left ? x : pit.w - 1 - x), pit.y + y], cx = pit.x + (pit.w - 1) / 2, cy = pit.y + 4;
		if (what === "wreck") {
			ship("wreck", cx, cy, 0, 7, 3); for (const [x, y] of [[2, 6], [9, 7], [3, 3]]) put("crate", ...at(x, y)); fill(...at(2, 6), throwing("frag", 2), cell); fill(...at(3, 3), med); put("barrel", ...at(10, 2)); lay("debris", ...at(8, 6)); lay("glass", ...at(8, 2)); lay("scorch", ...at(3, 5)); lay("implant", ...at(9, 4));
			foe("trooper", ...at(2, 2), 4); foe("trooper", ...at(10, 5), 6); foe("diver", ...at(8, 7), 0);
		} else if (what === "names") {
			for (const x of [3, 8]) for (const y of [2, 6]) put("clamp", ...at(x, y)); for (const [x, y] of [[1, 7], [2, 7], [10, 1]]) put("crate", ...at(x, y)); fill(...at(2, 7), med, shells); fill(...at(10, 1), plate); put("wheelchair", ...at(5, 5)); for (const [x, y] of [[5, 3], [6, 6], [9, 4]]) lay("papers", ...at(x, y)); lay("bottle", ...at(2, 7 - 2)); for (const [x, y] of [[4, 3], [7, 5], [6, 4]]) lay("case", ...at(x, y));
			for (const [x, y] of [[4, 4], [6, 2], [9, 6], [7, 7], [2, 3]]) foe("crawler", ...at(x, y));
		} else if (what === "liner") {
			// (three places, and one ship is left: the one behind the gate in Departures)
			l.berths = [-4, 0, 4].map((x, i) => ({ x: cx + x, y: cy - 0.5, letter: "ABC"[i] })); ship("liner", l.berths[berth].x, cy - 0.5, 0, 6, 2); l.hatches = [{ x: Math.floor(l.berths[berth].x) + 2, y: cy + 1, ship: "liner" }];
			for (const [x, y] of [[2, 8], [9, 8]]) put("barrel", ...at(x, y)); put("crate", ...at(6, 8)); fill(...at(6, 8), med, cell, shells); const beside = [0, 1, 2].filter(i => i !== berth).map(i => l.berths![i]); foe("robot", Math.floor(beside[0].x), Y + 7); foe("robot", Math.floor(beside[1].x), Y + 3); foe("mender", Math.floor(beside[1].x), Y + 6);
			// the hall where one waits, with a lift from each gate
			const hall = room("Embarkation", X + WIDE + 1, Y, 11, 6); door(X + WIDE, Y + 4);
			l.gates = [0, 1, 2].map(i => ({ x: hall.x + 1 + i * 4, y: Y - 1, letter: "ABC"[i], state: i === berth ? "BOARDING" : (i + berth) % 2 ? "DELAYED" : "CANCELLED" }));
			const x = l.gates[berth].x; l.lifts.push({ x, y: Y - 2, to: CONCOURSE, name: DECKS[CONCOURSE], oneway: true }); l.tiles[(Y - 2) * l.w + x] = LIFT; l.tiles[(Y - 1) * l.w + x] = DOOR; l.doors.push({ x, y: Y - 1, open: 0, lock: null, lift: true });
			for (const [x, y] of [[0, 0], [3, 0], [7, 0], [10, 5], [0, 5]]) put("plant", hall.x + x, hall.y + y); for (const x of [2, 3, 4, 6, 7, 8]) put("seat", hall.x + x, hall.y + 3, 4); put("desk", hall.x + 5, hall.y + 5, 0); lay("papers", hall.x + 9, hall.y + 2); for (const x of [3, 8]) lay("case", hall.x + x, hall.y + 2); lay("bottle", hall.x + 5, hall.y + 2);
		} else if (what === "torn") {
			for (const [x, y] of [[3, 2], [8, 2], [3, 6], [8, 6]]) put("clamp", ...at(x, y)); for (const [x, y] of [[4, 2], [7, 6], [9, 2], [6, 4]]) lay("debris", ...at(x, y)); lay("scorch", ...at(6, 5)); put("fueltank", ...at(1, 7)); put("barrel", ...at(10, 7)); for (const [x, y] of [[1, 1], [10, 1]]) put("crate", ...at(x, y)); fill(...at(1, 1), throwing("emp", 2)); fill(...at(10, 1), cell, med);
			foe("diver", ...at(5, 3)); foe("diver", ...at(8, 5));
		} else if (what === "gaping") { for (const [x, y] of [[3, 2], [8, 2], [3, 6], [8, 6]]) put("clamp", ...at(x, y)); put("crate", ...at(0, 0)); put("crate", ...at(10, 4)); fill(...at(0, 0), { kind: "override" }, cell);
			// (the best lies where nobody breathes)
			fill(...at(10, 4), { kind: "weapon", id: "laser", mk: 3 }, plate); }
		else if (what === "queue") {
			// (they stand in line for a ship that has gone, with what they had packed)
			for (let n = 0; n < 7; n++) { foe("rewired", ...at(2 + n, 4), side as Dir).trance = true; lay("case", ...at(2 + n, 4)); }
			for (const [x, y] of [[3, 3], [5, 7], [7, 3]]) put("crate", ...at(x, y)); fill(...at(3, 3), med); fill(...at(5, 7), throwing("smoke", 2)); fill(...at(7, 3), cell); for (const x of [2, 4, 6]) lay("papers", ...at(x, 5)); put("clamp", ...at(10, 2)); put("clamp", ...at(10, 6));
		} else { ship("marr", cx, cy, side as 2 | 6, 8, 2); (l.hatches ??= []).push({ x: Math.round(cx), y: cy + 2, ship: "marr" }); for (const [x, y] of [[1, 1], [1, 7]]) put("plant", ...at(x, y)); foe("diver", ...at(1, 4), 4, true); foe("turret", ...at(10, 1), 4); }
		// the room behind the glass
		page(what, panel - 2, seen.y + 1); if (what === "marr") page("relay", ...at(3, 1));
		put("desk", panel + 3, seen.y + 2, 0); l.chairs!.push({ x: panel + 3, y: seen.y + 1, kind: "swivel", dir: 4 }); put("cabinet", seen.x + (left ? 13 : 0), seen.y, left ? 6 : 2);
	});

	const hall = room("Loading Bay", W + 2, H + 4, WIDE, 10), X = hall.x, Y = hall.y;
	for (const [x, y] of [[1, 0], [2, 1], [3, 1], [2, 2], [8, 1], [13, 2], [12, 2], [13, 0], [0, 4], [1, 6], [13, 3], [12, 5], [6, 8], [10, 9]]) put("crate", X + x, Y + y);
	for (const [x, y] of [[2, 7], [11, 6], [0, 1], [0, 2], [4, 1], [9, 1], [13, 1], [1, 3], [12, 3], [3, 7], [10, 6], [4, 9]]) put("pallet", X + x, Y + y); put("barrier", X + 5, Y + 6, 4); put("barrier", X + 8, Y + 6, 4); for (const x of [4, 9]) put("pillar", X + x, Y + 4);
	fill(X + 2, Y + 2, shells, throwing("napalm", 1)); fill(X + 12, Y + 2, cell); fill(X + 10, Y + 9, med);
	page("leader", X + 1, Y + 8); page("cabin", X + 7, Y + 9); foe("brute", X + 4, Y + 8); foe("cantor", X + 12, Y + 7); foe("robot", X + 2, Y + 5);
	// (the freight lift, two by two)
	freight(l, X + 10, Y, CARGO); l.start = { x: X + 10, y: Y - 2 };
	const mind = room("Flight Control", W + 2, 2 * H + 3, WIDE, 11);
	// (two rows of desks that look at the big window, and along the walls all that hums)
	for (const x of [0, 1, 2, 3, 4, 7, 11, 12]) put("rack", mind.x + x, mind.y, 4); for (const x of [2, 3, 4, 7, 8, 9]) { put("desk", mind.x + x, mind.y + 3, 4); if (x % 5 !== 3) l.chairs!.push({ x: mind.x + x, y: mind.y + 4, kind: "swivel", dir: 0 }); }
	for (const x of [3, 4, 7, 8]) { put("desk", mind.x + x, mind.y + 6, 4); l.chairs!.push({ x: mind.x + x, y: mind.y + 7, kind: "swivel", dir: 0 }); } for (const y of [2, 3, 5]) put("bench", mind.x, mind.y + y, 2); for (const y of [2, 3]) put("cabinet", mind.x + 13, mind.y + y, 6); put("generator", mind.x + 12, mind.y + 5); put("plant", mind.x, mind.y + 9);
	for (const [x, y] of [[5, 5], [10, 2], [6, 9]] as const) lay("papers", mind.x + x, mind.y + y);
	// (he stands at the big window and looks out; the white card is in his hand)
	{ const m = foe("overseer", mind.x + 5, mind.y + 9, 4); m.hp = m.max = Math.round(m.max * TIRED); } foe("trooper", mind.x + 2, mind.y + 8);
	// the big window, and the cabin in the corner: glass all round
	for (let x = mind.x + 1; x < mind.x + 9; x++) l.glass!.push({ x, y: mind.y + mind.h });
	const wall = (x: number, y: number) => { l.tiles[y * w + x] = WALL; l.roomAt[y * w + x] = -1; }, cx = mind.x + 10, cy = mind.y + 7;
	const cabin: Room = { id: l.rooms.length, name: "Glass Cabin", x: cx + 1, y: cy + 1, w: 3, h: 3, zone: 5 }; l.rooms.push(cabin);
	for (let x = cx; x < cx + 4; x++) { wall(x, cy); l.glass!.push({ x, y: cy }); } for (let y = cy + 1; y < cy + 4; y++) { wall(cx, y); if (y !== cy + 2) l.glass!.push({ x: cx, y }); }
	l.works!.push({ kind: "pane", room: mind.id, state: "idle", t: 0, levers: [], mouth: { x: mind.x + 1, y: mind.y + mind.h, w: 8, side: 4 }, cabin: { x: cx, y: cy + 2 } });
	door(cx, cy + 2); l.doors.at(-1)!.clear = true; dig(cabin.x, cabin.y, 3, 3, cabin.id);
	// (in there the console for all cameras and sentries of the deck: it is worth going in before one has to)
	l.terminal = { x: cabin.x + 1, y: cabin.y, used: false }; l.chairs!.push({ x: cabin.x + 2, y: cabin.y + 1, kind: "swivel", dir: 6 }); page("laser", cabin.x, cabin.y + 2);
	foe("camera", X + 3, Y - 1, 4); foe("turret", X + 7, Y + 5, 4); foe("camera", mind.x + 8, mind.y - 1, 4); foe("camera", HANGARS[1].col * W + 2 + 12, H - 4, 4);

	// the ways between them
	const pass = (cells: Pos[]) => { for (const c of cells) if (l.tiles[c.y * w + c.x] === WALL) dig(c.x, c.y, 1, 1); }, across = (x0: number, x1: number, y: number) => pass(Array.from({ length: x1 - x0 + 1 }, (_, i) => ({ x: x0 + i, y }))), down = (x: number, y0: number, y1: number) => pass(Array.from({ length: y1 - y0 + 1 }, (_, i) => ({ x, y: y0 + i })));
	across(W - 2, W + 1, 13); door(W - 2, 13); across(2 * W - 2, 2 * W + 1, 13); door(2 * W + 1, 13);
	down(26, H, H + 3); door(26, H); door(26, H + 3);
	across(W - 2, W + 1, H + 13); door(W - 2, H + 13); across(2 * W - 2, 2 * W + 1, H + 13); door(2 * W + 1, H + 13);
	down(26, 2 * H - 1, 2 * H + 2); door(26, 2 * H - 1); door(26, 2 * H + 2);
	down(W - 3, 2 * H, 2 * H + 1); door(W - 3, 2 * H + 1); across(W - 2, W + 1, 2 * H + 13); door(W - 2, 2 * H + 13);
	// (to Marr's ship only through the room he sits in)
	down(2 * W - 1, 2 * H + 8, 2 * H + 13); across(2 * W - 2, 2 * W, 2 * H + 8); across(2 * W - 1, 2 * W + 1, 2 * H + 13); l.tiles[(2 * H + 8) * w + 2 * W] = WALL; door(2 * W - 2, 2 * H + 8); door(2 * W + 1, 2 * H + 13);
	return sunk(l, 1);
}
/** A freight lift behind the upper wall: two cells wide and two deep, with a double door over the cells x and x + 1 of the row y. */
function freight(l: Level, x: number, y: number, to: number, lock: Color | null = null) {
	for (const i of [x, x + 1]) {
		for (const k of [2, 3]) l.tiles[(y - k) * l.w + i] = LIFT; l.tiles[(y - 1) * l.w + i] = DOOR;
		l.doors.push({ x: i, y: y - 1, open: 0, lock, lift: true, wide: true }); l.lifts.push({ x: i, y: y - 2, to, name: DECKS[to] });
	}
}
/** The other end of it, in some room of the Cargo Hold, behind a lock that is violet as well. */
export function goDown(rng: Rng, l: Level, vault: string | null) {
	const all = l.rooms.filter(r => r.name !== vault && !l.works?.some(w => w.room === r.id)).flatMap(r => Array.from({ length: Math.max(0, r.w - 3) }, (_, i) => ({ x: r.x + 1 + i, y: r.y, r }))).filter(({ x, y, r }) => {
		for (let j = 1; j <= 4; j++) for (let i = -1; i <= 2; i++) if (j < 4 || y - 4 >= 0) { if (y - j < 0 || tile(l, x + i, y - j) !== WALL || l.actors.some(a => a.x === x + i && a.y === y - j) || l.fuses?.some(q => q.x === x + i && q.y === y - j) || l.works?.some(w => w.levers.some(q => q.x === x + i && q.y === y - j))) return false; }
		return y > 2 && [0, 1].every(i => tile(l, x + i, y) === FLOOR && l.roomAt[y * l.w + x + i] === r.id && !low(l, x + i, y) && !l.pipes?.some(p => p.cells.some(q => q.x === x + i && q.y === y)) && !l.traps?.some(q => q.x === x + i && q.y === y));
	});
	// (best where nothing stands before it)
	const near = (x: number, y: number) => [...l.cover, ...l.items, ...l.lifts.map(q => ({ x: q.x, y: q.y + 2 }))].filter(q => q.y >= y && q.y <= y + 1 && q.x >= x && q.x <= x + 1).length, at = rng.shuffle(all).sort((a, b) => near(a.x, a.y) - near(b.x, b.y))[0];
	if (!at) return false;
	l.cover = l.cover.filter(c => !(c.y >= at.y && c.y <= at.y + 1 && c.x >= at.x && c.x <= at.x + 1)); l.remains = l.remains?.filter(q => !(q.y === at.y && q.x >= at.x && q.x <= at.x + 1 && q.kind.startsWith("vent")));
	freight(l, at.x, at.y, SHIP_BAY, "violet");
	const busy = [...l.cover, ...l.items, ...l.actors, ...l.lifts.map(q => ({ x: q.x, y: q.y + 2 })), ...l.traps ?? [], l.terminal], lie = [[-1, 0], [2, 0], [-1, 1], [2, 1], [0, 1], [1, 1]].map(([i, j]) => ({ x: at.x + i, y: at.y + j })).find(q => tile(l, q.x, q.y) === FLOOR && !low(l, q.x, q.y) && !busy.some(o => o.x === q.x && o.y === q.y));
	if (lie) l.items.push({ ...lie, kind: "log", title: BAY_LOGS.lift[0], text: BAY_LOGS.lift[1], clue: null });
	return true;
}
/** The same deck, so many rows farther down: the lift stands above its highest wall. */
function sunk(l: Level, n: number): Level {
	const all: Pos[] = [...l.rooms, ...l.doors, ...l.cover, ...l.items, ...l.actors, ...l.chairs!, ...l.remains!, ...l.glass!, ...l.ships!, ...l.lifts, ...l.hatches ?? [], ...l.berths ?? [], ...l.gates ?? [], ...pitsOf(l).flatMap(p => [p, ...p.ladders]), ...l.works!.flatMap(w => [...w.levers, w.mouth!, ...w.cabin ? [w.cabin] : []]), l.terminal, l.start];
	for (const q of new Set(all)) q.y += n; l.h += n; l.tiles = [...new Array(l.w * n).fill(WALL), ...l.tiles]; l.roomAt = [...new Array(l.w * n).fill(-1), ...l.roomAt]; return l;
}
