import { flood, idx, path, same, tile } from "./grid.ts";
import { CHAIN, COLS, HUB, planStation, ROWS, type DeckPlan, type Station } from "./station.ts";
import { CLUE_LOGS, DECKS, ENEMIES, ORANGE_LOG, ROOMS, STORY_LOGS, WHITE_LOG } from "./text.ts";
import { DIRS, DOOR, FLOOR, LIFT, WALL, type Actor, type ActorKind, type Color, type CoverKind, type Dir, type Item, type Level, type Place, type Pos, type Room } from "./types.ts";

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

const SW = 13, SH = 11;
export const COVER_HP: Record<CoverKind, number> = { crate: 30, barrier: 60, barrel: 8 };
export const COLOR_HEX: Record<Color, string> = { red: "#ff4d5e", blue: "#4aa8ff", green: "#5fe08a", violet: "#c58bff", white: "#f2f5ff", orange: "#ff7f2a" };
export const LIFT_HEX = "#ffc65c";

/** What lies on a deck, by the slot of its room (see planStation and stock). */
export interface Stock { slot: number; item: Record<string, unknown> }

/** The whole station at once: first the plan, then what lies where, then the walls of every deck. */
export function makeStation(rng: Rng): { station: Station; levels: Level[] } {
	const station = planStation(rng), names = station.decks.map((_, d) => rng.shuffle(ROOMS[d])), room = (deck: number, slot: number) => names[deck][station.decks[deck].slots.indexOf(slot)];
	const stocks = stock(rng, station, room);
	return { station, levels: station.decks.map((d, i) => makeLevel(rng, d, names[i], stocks[i])) };
}

/** Cards, hints, stories and equipment, over all decks. */
function stock(rng: Rng, st: Station, room: (deck: number, slot: number) => string): Stock[][] {
	const out: Stock[][] = st.decks.map(() => []), put = (deck: number, slot: number, item: Record<string, unknown>) => { out[deck].push({ slot, item }); };
	const plain = st.decks.map(d => d.slots.filter(s => !d.special.includes(s) || (s === d.root && d.deck > 0)));
	const colors: Color[] = [...CHAIN, "orange"], logs = rng.shuffle(CLUE_LOGS), card = new Map<Color, Place>(), doors = new Map<Color, Place[]>();
	for (const d of st.decks) {
		for (const c of d.cards) { put(d.deck, c.slot, { kind: "card", color: c.color }); card.set(c.color, { room: room(d.deck, c.slot), deck: d.deck }); }
		for (const e of d.edges) if (e.lock) doors.set(e.lock, [...doors.get(e.lock) ?? [], { room: room(d.deck, e.a), deck: d.deck }]);
	}
	const at = (p: Place) => `${p.room}, ${DECKS[p.deck]}`;
	colors.forEach((color, i) => {
		const door = doors.get(color)![0], where = card.get(color)!, [title, text] = color === "white" ? WHITE_LOG : color === "orange" ? ORANGE_LOG : logs[i];
		// hints lie where you can be before you need them, best on the deck of the lock
		const all = st.before[color].filter(p => p.deck > 0 || color === "red"), here = all.filter(p => p.deck === door.deck), p = rng.pick(here.length && rng.next() < 0.7 ? here : all.length ? all : st.before[color]);
		put(p.deck, p.slot, { kind: "log", title, clue: { color, card: where, door }, text: text.replaceAll("{c}", color).replaceAll("{card}", at(where)).replaceAll("{door}", at(door)) });
	});
	for (const d of st.decks) for (const [title, text] of STORY_LOGS[d.deck]) put(d.deck, rng.pick(plain[d.deck]), { kind: "log", title, text, clue: null });

	// equipment: something new for every lock you get past
	const early = (from: number, to: number) => { const all = st.decks.flatMap(d => plain[d.deck].filter(s => d.order.get(s)! >= from && d.order.get(s)! <= to).map(slot => ({ deck: d.deck, slot }))); return rng.pick(all.length ? all : plain[HUB].map(slot => ({ deck: HUB, slot }))); };
	const toys: [number, number, Record<string, unknown>][] = [
		[0, 0, { kind: "weapon", id: "shotgun", mk: 1 }], [0, 0, { kind: "ware", id: "aegis" }], [1, 1, { kind: "weapon", id: "laser", mk: 1 }], [1, 1, { kind: "weapon", id: "pistol", mk: 2 }],
		[1, 2, { kind: "ware", id: "surge" }], [1, 2, { kind: "plate" }], [2, 4, { kind: "plate" }],
	];
	for (const [from, to, item] of toys) { const p = early(from, to); put(p.deck, p.slot, item); }
	const prizes = rng.shuffle([{ kind: "weapon", id: "shotgun", mk: 2 }, { kind: "weapon", id: "laser", mk: 2 }, { kind: "weapon", id: "pistol", mk: 3 }, { kind: "plate" }]);
	st.decks.filter(d => d.vault !== null).forEach((d, i) => { for (const item of [prizes[i], { kind: "cell" }, { kind: "med" }]) put(d.deck, d.vault!, item); });
	for (const d of st.decks) for (const kind of ["med", "med", "shells", "cell", ...(d.danger > 1 ? ["med", "shells"] : [])]) put(d.deck, rng.pick(plain[d.deck]), { kind });
	return out;
}

export function makeLevel(rng: Rng, g: DeckPlan, names: string[], items: Stock[]): Level {
	const w = COLS * SW + 1, h = ROWS * SH + 1, deck = g.danger;
	const l: Level = {
		w, h, name: DECKS[g.deck], danger: g.danger, tiles: new Array(w * h).fill(WALL), rooms: [], roomAt: new Array(w * h).fill(-1),
		doors: [], cover: [], items: [], actors: [], stripes: [], start: { x: 0, y: 0 }, lifts: [], pod: null, terminal: { x: 0, y: 0, used: false },
	};
	const bySlot = new Map<number, Room>(), wide = [g.root, ...g.lifts.map(x => x.slot), g.pod, ...g.cards.map(c => c.slot)];
	for (const s of g.slots) {
		// some are closets and narrow passages: never where you arrive, leave, or fight for a card
		const small = !wide.includes(s) && rng.next() < 0.45, tall = rng.next() < 0.5;
		const rw = small ? (tall ? 4 : 6) + rng.int(2) : 7 + rng.int(4), rh = small ? (tall ? 6 : 4) + rng.int(2) : 6 + rng.int(3);
		const room: Room = {
			id: l.rooms.length, w: rw, h: rh, x: (s % COLS) * SW + 2 + rng.int(SW - 3 - rw + 1), y: Math.floor(s / COLS) * SH + 2 + rng.int(SH - 3 - rh + 1),
			name: names[l.rooms.length], zone: g.order.get(s)!,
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

	const start = bySlot.get(g.root)!, calm = new Set(g.special.map(s => bySlot.get(s)!)), keyRooms = g.cards.map(c => bySlot.get(c.slot)!);
	const center = (r: Room): Pos => ({ x: r.x + (r.w >> 1), y: r.y + (r.h >> 1) });
	l.start = center(start);
	if (g.deck > 0) l.lifts.push({ ...l.start, to: g.up, name: DECKS[g.up] });
	for (const x of g.lifts) l.lifts.push({ ...center(bySlot.get(x.slot)!), to: x.to, name: DECKS[x.to] });
	if (g.pod !== null) l.pod = center(bySlot.get(g.pod)!);
	const taken = new Set<number>([idx(l, l.start.x, l.start.y)]);
	for (const p of [...l.lifts, ...(l.pod ? [l.pod] : [])]) { l.tiles[idx(l, p.x, p.y)] = LIFT; taken.add(idx(l, p.x, p.y)); }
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
	const lived = l.rooms.filter(r => !calm.has(r));
	for (const { slot, item } of items) l.items.push({ ...item, ...claim(bySlot.get(slot)!) } as Item);

	const enemy = (kind: ActorKind, at: Pos, dir: Dir): Actor => {
		const a: Actor = { id: l.actors.length + 1, kind, ...at, hp: ENEMIES[kind].hp, max: ENEMIES[kind].hp, dir, home: dir, state: "idle", t: 0, goal: null };
		l.actors.push(a);
		return a;
	};
	// a sentry over every card but the first, and on the deeper decks one more
	const guarded = new Set<Room>();
	const big = rng.shuffle(lived.filter(r => !keyRooms.includes(r))).sort((a, b) => Number(isSmall(a)) - Number(isSmall(b)));
	// (in quarantine it waits behind the lock: the first rooms teach the rest)
	if (g.deck === 0) big.sort((a, b) => b.zone - a.zone);
	for (const r of [...(g.deck > 0 && keyRooms.length ? keyRooms : big.slice(0, 1)), ...(deck > 1 && keyRooms.length ? big.slice(0, 1) : [])]) {
		guarded.add(r);
		const at = claim(r, (x, y) => (x === r.x || x === r.x + r.w - 1) && y > r.y && y < r.y + r.h - 1);
		enemy("turret", at, at.x < r.x + r.w / 2 ? 2 : 6);
	}

	// a console that cuts the cameras, near the start
	const console_ = rng.pick([lived.filter(r => !guarded.has(r)), lived].find(a => a.length)!);
	l.terminal = { ...claim(console_, (_x, y) => y === console_.y), used: false };

	// cameras hang in the upper or lower wall of a room and sweep it
	let cameras = 2 + (deck > 1 ? 1 : 0);
	for (const r of [...rng.shuffle(lived.filter(r => !guarded.has(r))), ...guarded, ...l.rooms.filter(r => calm.has(r) && r !== start)]) {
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
		if (calm.has(r)) continue;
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
		if (calm.has(r) && r !== start) continue;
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

	// guide lines on the floor, from where you come in: yellow to the lifts, and to two locks at most in their colours
	const clear = (x: number, y: number) => !l.cover.some(c => c.x === x && c.y === y) && !same(l.terminal, { x, y });
	const run = (to: string, color: string, goal: Pos, lane: number) => l.stripes.push({ to, color, lane, path: [l.start, ...path(l, l.start, goal, clear)].map(c => idx(l, c.x, c.y)) });
	for (const x of l.lifts) if (!same(x, l.start)) run(`Lift to ${x.name}`, LIFT_HEX, x, 0);
	[...CHAIN, "orange" as const].filter(c => l.doors.some(d => d.lock === c)).slice(0, 2).forEach((c, i) => run(`${c} door`, COLOR_HEX[c], l.doors.find(d => d.lock === c)!, i + 1));
	return l;
}
