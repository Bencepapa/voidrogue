import { flood, idx, path, same, tile } from "./grid.ts";
import { CLUE_LOGS, DECKS, ENEMIES, ROOMS, STORY_LOGS } from "./text.ts";
import { DIRS, DOOR, FLOOR, LIFT, WALL, type Actor, type ActorKind, type Color, type CoverKind, type Dir, type Item, type Level, type Pos, type Room } from "./types.ts";

export interface Rng { next(): number; int(n: number): number; pick<T>(a: readonly T[]): T; shuffle<T>(a: readonly T[]): T[]; state(): number }
/** mulberry32: the state is one number, so it fits in a save */
export function makeRng(state: number): Rng {
	const next = () => {
		state = (state + 0x6d2b79f5) | 0;
		let t = Math.imul(state ^ (state >>> 15), 1 | state);
		t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
		return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
	};
	const int = (n: number) => Math.floor(next() * n);
	return {
		next, int, pick: a => a[int(a.length)], state: () => state,
		shuffle: a => { const b = [...a]; for (let i = b.length - 1; i > 0; i--) { const j = int(i + 1); [b[i], b[j]] = [b[j], b[i]]; } return b; },
	};
}

const COLS = 4, ROWS = 3, SW = 13, SH = 11;
export const COVER_HP: Record<CoverKind, number> = { crate: 30, barrier: 60, barrel: 8 };
export const COLOR_HEX: Record<Color, string> = { red: "#ff4d5e", blue: "#4aa8ff" };
interface Edge { a: number; b: number; lock: Color | null }

/**
 * Graph first, map second: a tree of rooms gets its two locks, then the cards go where they can be reached
 * without the lock they open. Only then are walls and corridors drawn. Loops never join two lock zones.
 */
function plan(rng: Rng) {
	for (;;) {
		const near = (s: number) => [s % COLS ? s - 1 : -1, s % COLS < COLS - 1 ? s + 1 : -1, s - COLS, s + COLS].filter(n => n >= 0 && n < COLS * ROWS);
		const start = rng.pick([0, COLS, 2 * COLS, COLS - 1, 2 * COLS - 1, 3 * COLS - 1]), used = [start], edges: Edge[] = [], parent = new Map<number, number>();
		const count = 10 + rng.int(3);
		while (used.length < count) {
			const from = rng.next() < 0.6 ? used[used.length - 1] : rng.pick(used);
			const free = near(from).filter(n => !used.includes(n));
			const a = free.length ? from : rng.pick(used.filter(u => near(u).some(n => !used.includes(n))));
			const b = rng.pick(near(a).filter(n => !used.includes(n)));
			used.push(b); parent.set(b, a); edges.push({ a, b, lock: null });
		}
		const way = (r: number) => { const w = [r]; while (parent.has(w[0])) w.unshift(parent.get(w[0])!); return w; };
		const leaves = used.filter(u => u !== start && !edges.some(e => e.a === u));
		const exit = leaves.sort((x, y) => way(y).length - way(x).length)[0], main = way(exit);
		if (main.length < 5) continue;
		// blue: the last edge, to the exit lift. red: about halfway
		const red = Math.max(1, Math.floor((main.length - 1) / 2) - rng.int(2));
		const lock = (i: number, c: Color) => { edges.find(e => e.a === main[i] && e.b === main[i + 1])!.lock = c; };
		lock(red, "red"); lock(main.length - 2, "blue");
		const zone = (r: number) => { const w = way(r); return w.includes(exit) ? 2 : w.includes(main[red + 1]) ? 1 : 0; };
		// a card lies as far from the main route as it can
		const spot = (z: number) => {
			const off = (r: number) => way(r).filter(x => !main.includes(x)).length;
			return used.filter(r => r !== start && zone(r) === z).sort((x, y) => off(y) - off(x) || way(y).length - way(x).length)[0];
		};
		const redRoom = spot(0), blueRoom = spot(1);
		if (redRoom === undefined || blueRoom === undefined || used.filter(r => zone(r) === 1).length < 2) continue;
		for (const a of used) for (const b of near(a))
			if (a < b && used.includes(b) && zone(a) === zone(b) && zone(a) < 2 && !edges.some(e => (e.a === a && e.b === b) || (e.a === b && e.b === a)) && rng.next() < 0.3)
				edges.push({ a, b, lock: null });
		return { start, exit, used, edges, zone, redRoom, blueRoom, main };
	}
}

export function makeLevel(rng: Rng, deck: number): Level {
	const g = plan(rng), w = COLS * SW + 1, h = ROWS * SH + 1;
	const names = rng.shuffle(ROOMS[deck]);
	const l: Level = {
		w, h, name: DECKS[deck], next: DECKS[deck + 1], prev: deck ? DECKS[deck - 1] : "", tiles: new Array(w * h).fill(WALL), rooms: [], roomAt: new Array(w * h).fill(-1),
		doors: [], cover: [], items: [], actors: [], stripes: [], start: { x: 0, y: 0 }, exit: { x: 0, y: 0 }, terminal: { x: 0, y: 0, used: false },
	};
	const bySlot = new Map<number, Room>();
	for (const s of g.used) {
		// some are closets and narrow passages: never where you arrive, leave, or fight for a card
		const small = ![g.start, g.exit, g.redRoom, g.blueRoom].includes(s) && rng.next() < 0.45, tall = rng.next() < 0.5;
		const rw = small ? (tall ? 4 : 6) + rng.int(2) : 7 + rng.int(4), rh = small ? (tall ? 6 : 4) + rng.int(2) : 6 + rng.int(3);
		const room: Room = {
			id: l.rooms.length, w: rw, h: rh, x: (s % COLS) * SW + 2 + rng.int(SW - 3 - rw + 1), y: Math.floor(s / COLS) * SH + 2 + rng.int(SH - 3 - rh + 1),
			name: names[l.rooms.length], zone: g.zone(s),
		};
		l.rooms.push(room); bySlot.set(s, room);
		for (let y = room.y; y < room.y + rh; y++) for (let x = room.x; x < room.x + rw; x++) { l.tiles[idx(l, x, y)] = FLOOR; l.roomAt[idx(l, x, y)] = room.id; }
	}
	const dig = (x: number, y: number) => { if (tile(l, x, y) === WALL) l.tiles[idx(l, x, y)] = FLOOR; };
	for (const e of g.edges) {
		const [s, t] = e.a < e.b ? [e.a, e.b] : [e.b, e.a], A = bySlot.get(s)!, B = bySlot.get(t)!;
		// corridors turn on the line between two slots, so two of them never meet
		const door = (x: number, y: number, first: boolean) => {
			l.tiles[idx(l, x, y)] = DOOR;
			l.doors.push({ x, y, open: 0, lock: first ? e.lock : null });
		};
		if (t === s + 1) {
			const y1 = A.y + 1 + rng.int(A.h - 2), y2 = B.y + 1 + rng.int(B.h - 2), mid = (t % COLS) * SW;
			for (let x = A.x + A.w; x <= mid; x++) dig(x, y1);
			for (let y = Math.min(y1, y2); y <= Math.max(y1, y2); y++) dig(mid, y);
			for (let x = mid; x < B.x; x++) dig(x, y2);
			door(A.x + A.w, y1, e.a === s); door(B.x - 1, y2, e.a === t);
		} else {
			const x1 = A.x + 1 + rng.int(A.w - 2), x2 = B.x + 1 + rng.int(B.w - 2), mid = Math.floor(t / COLS) * SH;
			for (let y = A.y + A.h; y <= mid; y++) dig(x1, y);
			for (let x = Math.min(x1, x2); x <= Math.max(x1, x2); x++) dig(x, mid);
			for (let y = mid; y < B.y; y++) dig(x2, y);
			door(x1, A.y + A.h, e.a === s); door(x2, B.y - 1, e.a === t);
		}
	}

	const start = bySlot.get(g.start)!, exit = bySlot.get(g.exit)!;
	const center = (r: Room): Pos => ({ x: r.x + (r.w >> 1), y: r.y + (r.h >> 1) });
	l.start = center(start); l.exit = center(exit);
	l.tiles[idx(l, l.exit.x, l.exit.y)] = LIFT;

	const taken = new Set<number>([idx(l, l.start.x, l.start.y), idx(l, l.exit.x, l.exit.y)]);
	const nearDoor = (x: number, y: number) => l.doors.some(d => Math.abs(d.x - x) + Math.abs(d.y - y) <= 2);
	const cells = (r: Room, test: (x: number, y: number) => boolean = () => true) => {
		const out: Pos[] = [];
		for (let y = r.y; y < r.y + r.h; y++) for (let x = r.x; x < r.x + r.w; x++) if (!taken.has(idx(l, x, y)) && !nearDoor(x, y) && test(x, y)) out.push({ x, y });
		return rng.shuffle(out);
	};
	// (in a small room every cell may be near a door)
	const anyCell = (r: Room) => rng.shuffle([...Array(r.w * r.h).keys()].map(i => ({ x: r.x + i % r.w, y: r.y + Math.floor(i / r.w) }))).find(c => !taken.has(idx(l, c.x, c.y)));
	const isSmall = (r: Room) => r.w * r.h < 42;
	const claim = (r: Room, test?: (x: number, y: number) => boolean): Pos => {
		const c = cells(r, test)[0] ?? cells(r)[0] ?? anyCell(r) ?? center(r);
		taken.add(idx(l, c.x, c.y));
		return { x: c.x, y: c.y };
	};
	const zoneRooms = (z: number) => l.rooms.filter(r => r.zone === z && r !== start && r !== exit);

	// cards, clues and logs
	const logs = rng.shuffle(CLUE_LOGS), cardRoom: Record<Color, Room> = { red: bySlot.get(g.redRoom)!, blue: bySlot.get(g.blueRoom)! };
	const doorRoom = (c: Color) => bySlot.get(g.edges.find(e => e.lock === c)!.a)!;
	(["red", "blue"] as const).forEach((color, z) => {
		l.items.push({ kind: "card", color, ...claim(cardRoom[color]) });
		const clue = { color, card: cardRoom[color].name, door: doorRoom(color).name }, [title, text] = logs[z];
		const put = rng.pick(zoneRooms(z).filter(r => r !== cardRoom[color]).concat(z === 0 ? [start] : zoneRooms(0)));
		l.items.push({ kind: "log", title, clue, text: text.replaceAll("{c}", color).replace("{card}", clue.card).replace("{door}", clue.door), ...claim(put) });
	});
	const [title, text] = rng.pick(STORY_LOGS[deck]);
	l.items.push({ kind: "log", title, text, clue: null, ...claim(rng.pick(zoneRooms(0).concat(zoneRooms(1)))) });

	// equipment: the new toy of each deck comes before the red lock
	const drop = (z: number, item: Record<string, unknown>) => { l.items.push({ ...item, ...claim(rng.pick(zoneRooms(z))) } as Item); };
	const loot: [number, Record<string, unknown>][][] = [
		[[0, { kind: "weapon", id: "shotgun", mk: 1 }], [0, { kind: "ware", id: "aegis" }], [1, { kind: "ware", id: "surge" }]],
		[[0, { kind: "weapon", id: "laser", mk: 1 }], [1, { kind: "weapon", id: "pistol", mk: 2 }]],
		[[0, { kind: "weapon", id: "shotgun", mk: 2 }], [1, { kind: "weapon", id: "laser", mk: 2 }]],
	];
	for (const [z, item] of loot[deck]) drop(z, item);
	for (const kind of ["med", "shells", "cell"]) { drop(0, { kind }); drop(1, { kind }); }

	// a sentry in a room behind the red lock; from deck 2 also one before it
	const enemy = (kind: ActorKind, at: Pos, dir: Dir): Actor => {
		const a: Actor = { id: l.actors.length + 1, kind, ...at, hp: ENEMIES[kind].hp, max: ENEMIES[kind].hp, dir, home: dir, state: "idle", t: 0, goal: null };
		l.actors.push(a);
		return a;
	};
	const guarded = new Set<Room>();
	for (const z of deck ? [1, 0] : [1]) {
		const r = z === 1 && cardRoom.blue.zone === 1 ? cardRoom.blue : rng.pick([zoneRooms(z).filter(r => !isSmall(r)), zoneRooms(z)].find(a => a.length)!);
		guarded.add(r);
		const at = claim(r, (x, y) => (x === r.x || x === r.x + r.w - 1) && y > r.y && y < r.y + r.h - 1);
		enemy("turret", at, at.x < r.x + r.w / 2 ? 2 : 6);
	}

	// a console that cuts the cameras, near the start
	const console_ = rng.pick(zoneRooms(0));
	l.terminal = { ...claim(console_, (_x, y) => y === console_.y), used: false };

	// cameras hang in the upper or lower wall of a room and sweep it
	let cameras = 2 + deck;
	for (const r of rng.shuffle(l.rooms.filter(r => r !== start && r !== exit && !guarded.has(r)))) {
		if (!cameras) break;
		const first = rng.next() < 0.5;
		for (const top of [first, !first]) {
			const y = top ? r.y - 1 : r.y + r.h;
			const xs = rng.shuffle([...Array(r.w - 2).keys()].map(i => r.x + 1 + i)).filter(x => tile(l, x, y) === WALL && !l.doors.some(d => Math.abs(d.x - x) + Math.abs(d.y - y) <= 1));
			if (!xs.length) continue; // a small room may have no wall free: the other one, or the next room
			enemy("camera", { x: xs[0], y }, top ? 4 : 0);
			cameras--;
			break;
		}
	}

	for (const r of l.rooms) {
		if (r === start || r === exit) continue;
		const roll = rng.next(), at = () => claim(r), any = () => rng.int(8) as Dir;
		if (guarded.has(r)) { if (deck > 1) enemy("trooper", at(), any()); continue; }
		if (deck && roll < 0.2) enemy("brute", at(), any());
		else if (roll < 0.55) { for (let n = 1 + rng.int(2) + (deck > 1 ? 1 : 0); n > 0; n--) enemy("skitter", at(), any()); }
		else if (roll < 0.9) { for (let n = deck > 1 ? 2 : 1; n > 0; n--) enemy("trooper", at(), any()); }
	}

	// cover last: a piece that would close off anything is taken away again
	const goals = () => [...l.doors, ...l.items, ...l.rooms.map(center), ...l.actors.filter(a => a.kind !== "camera")];
	const blocked = () => {
		const solid = new Set(l.cover.map(c => idx(l, c.x, c.y)).concat(idx(l, l.terminal.x, l.terminal.y)));
		const d = flood(l, l.start, (x, y) => !solid.has(idx(l, x, y)));
		return goals().some(p => d[idx(l, p.x, p.y)] < 0);
	};
	taken.add(idx(l, l.terminal.x, l.terminal.y));
	for (const r of l.rooms) taken.add(idx(l, center(r).x, center(r).y));
	for (const r of l.rooms) {
		if (r === exit) continue;
		const groups = guarded.has(r) ? 5 : r === start || isSmall(r) ? 1 : 2 + rng.int(3);
		for (let n = 0; n < groups; n++) {
			const clearOfGun = (x: number, y: number) => !l.actors.some(a => a.kind === "turret" && Math.max(Math.abs(a.x - x), Math.abs(a.y - y)) < 2); // cover is for you, not for the turret
			const c = cells(r, (x, y) => clearOfGun(x, y) && x > r.x && x < r.x + r.w - 1 && y > r.y && y < r.y + r.h - 1)[0];
			if (!c) break;
			const [dx, dy] = rng.pick([DIRS[2], DIRS[4]]), kind: CoverKind = guarded.has(r) ? rng.pick(["barrier", "crate"]) : rng.pick(["crate", "crate", "barrier", "barrel"]);
			for (const p of kind === "barrel" ? [c] : [c, { x: c.x + dx, y: c.y + dy }]) {
				if (taken.has(idx(l, p.x, p.y)) || nearDoor(p.x, p.y) || !clearOfGun(p.x, p.y) || l.roomAt[idx(l, p.x, p.y)] !== r.id) continue;
				l.cover.push({ ...p, kind, hp: COVER_HP[kind], max: COVER_HP[kind] });
				if (blocked()) l.cover.pop(); else taken.add(idx(l, p.x, p.y));
			}
		}
	}

	// guide lines on the floor, from the arrival lift to each lock and to the way out
	const clear = (x: number, y: number) => !l.cover.some(c => c.x === x && c.y === y) && !same(l.terminal, { x, y });
	const run = (to: string, color: string, goal: Pos) => l.stripes.push({ to, color, path: [l.start, ...path(l, l.start, goal, clear)].map(c => idx(l, c.x, c.y)) });
	run(`Lift to ${l.next}`, "#ffc65c", l.exit);
	for (const c of ["red", "blue"] as const) run(`${c} door`, COLOR_HEX[c], l.doors.find(d => d.lock === c)!);
	return l;
}
