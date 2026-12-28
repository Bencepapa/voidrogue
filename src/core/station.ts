import type { Rng } from "./gen.ts";
import type { Color } from "./types.ts";

/**
 * The plan of the whole station, made before a single wall is drawn: which decks there are and how lifts join them,
 * the rooms of each and how doors join those, and then, on that one big tree of rooms, the locks and their cards.
 * (The idea of planning it all as one graph first comes from TraumaRL by flend; the code here is this game's own.)
 *
 * The locks are laid from the end back. The lifeboat has one. The way to its card gets the next; the way to that one's
 * card another, and so on to the first room. A card is always put where nothing is in the way that depends on it, and
 * for choice on another deck than its lock: so there is always a way on, and it leads back through known places.
 */
export const COLS = 4, ROWS = 3, SLOTS = COLS * ROWS;
export const QUARANTINE = 0, HUB = 1, SIGNAL = 6, DECK_COUNT = 7;
/** In the order they are opened. */
export const CHAIN = ["red", "blue", "green", "violet", "white"] as const;

export interface Edge { a: number; b: number; lock: Color | null }
export interface DeckPlan {
	deck: number; danger: number;
	/** where you come in: the ward you wake in, or the lift from the deck above */
	root: number; slots: number[]; up: number;
	/** a is nearer to the root; a lock is on its side */
	edges: Edge[];
	lifts: { slot: number; to: number }[]; pod: number | null; vault: number | null;
	cards: { slot: number; color: Color }[];
	/** rooms with a lift, the pod, a vault: nobody lives there and no loop leads in */
	special: number[];
	/** how many of the chain's locks have to be opened to get to each slot */
	order: Map<number, number>;
}
export interface Station { decks: DeckPlan[]; /** where each lock's hints may lie: the slots, deck by deck, you can reach before you open it */ before: Record<Color, { deck: number; slot: number }[]>; rides: number }

export const near = (s: number) => [s % COLS ? s - 1 : -1, s % COLS < COLS - 1 ? s + 1 : -1, s - COLS, s + COLS].filter(n => n >= 0 && n < SLOTS);

/** Rooms growing from one: a tree with at least `ends` dead ends. */
function grow(rng: Rng, count: number, ends: number) {
	for (;;) {
		const root = rng.pick([0, COLS, 2 * COLS, COLS - 1, 2 * COLS - 1, 3 * COLS - 1]), used = [root], parent = new Map<number, number>();
		while (used.length < count) {
			const from = rng.next() < 0.55 ? used[used.length - 1] : rng.pick(used), open = (s: number) => near(s).filter(n => !used.includes(n));
			const a = open(from).length ? from : rng.pick(used.filter(u => open(u).length)), b = rng.pick(open(a));
			used.push(b); parent.set(b, a);
		}
		const depth = (s: number): number => parent.has(s) ? 1 + depth(parent.get(s)!) : 0;
		const leaves = used.filter(u => u !== root && ![...parent.values()].includes(u)).sort((x, y) => depth(y) - depth(x));
		if (leaves.length >= ends && depth(leaves[0]) >= 3) return { root, used, parent, leaves };
	}
}

/** Which deck hangs from which: the hub under quarantine, three decks from the hub, the rest further down. */
function links(rng: Rng): number[] {
	const up = [-1, QUARANTINE, 0, 0, 0, 0, 0], mid = rng.shuffle([2, 3, 4, 5]);
	for (const d of mid.slice(0, 3)) up[d] = HUB;
	up[mid[3]] = rng.pick(mid.slice(0, 3));
	up[SIGNAL] = rng.next() < 0.6 ? mid[3] : rng.pick(mid.slice(0, 3).filter(d => d !== up[mid[3]]));
	return up;
}

export function planStation(rng: Rng): Station {
	for (;;) { const s = attempt(rng); if (s) return s; }
}

function attempt(rng: Rng): Station | null {
	const up = links(rng), id = (deck: number, slot: number) => deck * SLOTS + slot, deckOf = (r: number) => Math.floor(r / SLOTS);
	const parent = new Map<number, number>(), decks: DeckPlan[] = [];
	for (let deck = 0; deck < DECK_COUNT; deck++) {
		const down = up.flatMap((u, d) => u === deck ? [d] : []), count = deck === HUB ? 11 + rng.int(2) : deck === QUARANTINE ? 8 + rng.int(2) : 8 + rng.int(3);
		const t = grow(rng, count, down.length + (deck === HUB ? 2 : 1));
		// the lifts at the far ends; in the hub any of them, so that some lie near
		const ends = deck === HUB ? rng.shuffle(t.leaves) : t.leaves, lifts = down.map((to, i) => ({ slot: ends[i], to }));
		// (the gates take the whole upper wall of their room: nobody may come in by it)
		const pod = deck === HUB ? ends.slice(down.length).find(s => t.parent.get(s) !== s - COLS) ?? null : null;
		if (deck === HUB && pod === null) return null;
		decks.push({
			deck, up: up[deck], danger: 0, root: t.root, slots: t.used, edges: [...t.parent].map(([b, a]) => ({ a, b, lock: null })), lifts, pod, vault: null, cards: [],
			special: [t.root, ...lifts.map(l => l.slot), ...(pod === null ? [] : [pod])], order: new Map(),
		});
		for (const [b, a] of t.parent) parent.set(id(deck, b), id(deck, a));
	}
	for (const d of decks) for (const l of d.lifts) parent.set(id(l.to, decks[l.to].root), id(d.deck, l.slot));

	const rooms = decks.flatMap(d => d.slots.map(s => id(d.deck, s))), wayTo = (r: number) => { const w = [r]; while (parent.has(w[0])) w.unshift(parent.get(w[0])!); return w; };
	const isSpecial = (r: number) => decks[deckOf(r)].special.includes(r % SLOTS), isEnd = (r: number) => ![...parent.values()].includes(r);
	/** each lock closes the door into this room, and with it everything beyond */
	const locks = new Map<Color, number>(), keys = new Map<Color, number>();
	const behind = (r: number) => { const w = wayTo(r); return [...locks].filter(([, at]) => w.includes(at)).map(([c]) => c); };

	// ---- the chain, from the lifeboat back
	locks.set("white", id(HUB, decks[HUB].pod!));
	const last = rooms.filter(r => deckOf(r) === SIGNAL && !isSpecial(r)).sort((x, y) => wayTo(y).length - wayTo(x).length);
	keys.set("white", last[0]);
	for (let i = CHAIN.length - 2; i >= 0; i--) {
		const color = CHAIN[i], goal = keys.get(CHAIN[i + 1])!, first = i === 0;
		// the first lock and its card are in quarantine, all others beyond it
		let doors = wayTo(goal).slice(1).filter(r => (deckOf(r) === QUARANTINE) === first && ![...locks.values()].includes(r) && r % SLOTS !== decks[deckOf(r)].root);
		if (first) doors = doors.slice(1);
		const tries = rng.shuffle(doors).sort((x, y) => Number(isLift(y)) - Number(isLift(x)));
		// mostly the door to a lift, sometimes one on the way
		if (tries.length > 1 && rng.next() < 0.3) tries.push(tries.shift()!);
		let done = false;
		for (const door of tries) {
			locks.set(color, door);
			const used = [...keys.values()].map(deckOf);
			const spots = rooms.filter(r => !isSpecial(r) && ![...keys.values()].includes(r) && (deckOf(r) === QUARANTINE) === first && !behind(r).length);
			const score = (r: number) => (deckOf(r) !== deckOf(door) ? 4 : 0) + (used.includes(deckOf(r)) ? 0 : 3) + (deckOf(r) === HUB ? 0 : 2) + (isEnd(r) ? 1.5 : 0) + (wayTo(door).includes(r) ? 0 : 1) + rng.next() * 1.5;
			const spot = spots.map(r => [score(r), r]).sort((x, y) => y[0] - x[0])[0]?.[1];
			if (spot === undefined) { locks.delete(color); continue; }
			keys.set(color, spot); done = true;
			break;
		}
		if (!done) return null;
	}
	function isLift(r: number) { return decks[deckOf(r)].lifts.some(l => l.slot === r % SLOTS); }

	// (somebody has to live behind the first lock)
	if (!rooms.some(r => deckOf(r) === QUARANTINE && !isSpecial(r) && behind(r).length)) return null;

	// ---- how many locks lie before each room (the chain opens in one order only)
	const order = (r: number) => Math.max(0, ...behind(r).map(c => CHAIN.indexOf(c as typeof CHAIN[number]) + 1));
	const need = new Map(rooms.map(r => [r, order(r)]));

	// ---- vaults: dead ends on several decks that one orange card opens; it turns up late enough to send you back
	const vaults: number[] = [];
	for (const r of rng.shuffle(rooms.filter(r => isEnd(r) && !isSpecial(r) && ![...keys.values()].includes(r) && ![...locks.values()].includes(r))).sort((x, y) => Math.min(2, need.get(x)!) - Math.min(2, need.get(y)!)))
		if (vaults.length < 4 && !vaults.some(v => deckOf(v) === deckOf(r))) vaults.push(r);
	if (vaults.length < 3 || need.get(vaults[0])! > 1) return null;
	const cardSpots = rooms.filter(r => !isSpecial(r) && !vaults.includes(r) && ![...keys.values()].includes(r) && need.get(r)! >= 2 && need.get(r)! <= 4 && deckOf(r) > HUB);
	if (!cardSpots.length) return null;
	const unused = cardSpots.filter(r => ![...keys.values()].some(k => deckOf(k) === deckOf(r)));
	keys.set("orange", rng.pick(unused.length ? unused : cardSpots));

	// ---- how far you travel, taking the shortest way every time
	let rides = 0, at = id(QUARANTINE, decks[QUARANTINE].root);
	for (const to of [...CHAIN.map(c => keys.get(c)!), locks.get("white")!]) {
		const a = wayTo(at), b = wayTo(to);
		let n = 0;
		while (n < a.length && a[n] === b[n]) n++;
		const route = [...a.slice(n - 1).reverse(), ...b.slice(n)];
		for (let i = 1; i < route.length; i++) if (deckOf(route[i]) !== deckOf(route[i - 1])) rides++;
		at = to;
	}
	if (rides < 8 || rides > 18) return null;

	// ---- back to the decks
	for (const [color, r] of locks) decks[deckOf(r)].edges.find(e => e.b === r % SLOTS)!.lock = color;
	for (const r of vaults) { const d = decks[deckOf(r)]; d.vault = r % SLOTS; d.special.push(r % SLOTS); d.edges.find(e => e.b === r % SLOTS)!.lock = "orange"; }
	for (const [color, r] of keys) decks[deckOf(r)].cards.push({ slot: r % SLOTS, color });
	for (const d of decks) {
		for (const s of d.slots) d.order.set(s, need.get(id(d.deck, s))!);
		const entry = d.order.get(d.root)!;
		d.danger = d.deck === QUARANTINE ? 0 : d.deck === HUB ? 1 : Math.min(3, 1 + Math.floor(entry / 1.5));
		// ways round, but never past a lock: only between rooms that lie behind the very same ones
		const zone = (s: number) => behind(id(d.deck, s)).join() + (d.vault === s ? "vault" : "");
		for (const a of d.slots) for (const b of near(a))
			if (a < b && d.slots.includes(b) && zone(a) === zone(b) && !d.edges.some(e => (e.a === a && e.b === b) || (e.a === b && e.b === a)) && rng.next() < 0.3) d.edges.push({ a, b, lock: null });
	}
	const before = Object.fromEntries([...CHAIN, "orange" as const].map(c => {
		const n = c === "orange" ? need.get(keys.get("orange")!)! : CHAIN.indexOf(c);
		return [c, rooms.filter(r => need.get(r)! <= n && !isSpecial(r) && !vaults.includes(r)).map(r => ({ deck: deckOf(r), slot: r % SLOTS }))];
	})) as Station["before"];
	return { decks, before, rides };
}
