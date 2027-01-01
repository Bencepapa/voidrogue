import { flood, idx, same, tile } from "./grid.ts";
import type { Rng } from "./gen.ts";
import { nameOfCover } from "./rooms.ts";
import { DECKS } from "./text.ts";
import { DIRS, FLOOR, type Cover, type CoverKind, type Level, type Pos } from "./types.ts";

/** Furniture one could imagine something in. */
export const HOLDS: ReadonlySet<CoverKind> = new Set(["desk", "locker", "cabinet", "counter", "crate", "pallet"]);
/** Somebody hid something and told where. {a}: the piece of furniture, {place}: the room and its deck. */
export const STASH_LOGS: [who: string, text: string][] = [
	["Quartermaster Bohl", "The inventory says that we have nothing left. The inventory is right, because I wrote it. The rest is in {a} in {place}. If they come for me, somebody should have it who can shoot."],
	["Medic Anouk", "For whoever is still on two feet: I have put aside what I could carry and hidden it in {a} in {place}. It looks as if there were nothing in it. Do not believe it. Open it."],
	["Guard Hesse", "We agreed to meet and to share what is in {a} in {place}. I was there on time. Nobody else came. I have not touched it, in case they are only late."],
	["Stoker Wim", "They have searched my bunk four times now. Nobody has searched {a} in {place}, and it is full to the top. I am writing this down because there is nobody left whom I would tell."],
	["Clerk Imre", "Lost property, last list: one umbrella, two teeth, and all that the patrol left behind. The umbrella and the teeth are with me. The rest is locked up in {a} in {place}. To be collected in person."],
];
/** What people leave in drawers. */
export const DRAWER_LOGS: [who: string, text: string][] = [
	["Clerk Imre", "To the person who eats my lunch: I know that it is you. There are only two of us left."],
	["Welder Sanna", "I found a photograph behind the drawer, of a beach. On the back somebody has written: You promised. I have put it back where it was."],
	["Cook Anton", "The recipe says six eggs. I went to look for eggs. I will never again go to look for eggs."],
	["Technician Roe", "If something scratches behind a grating, do not go and look. Put a shot into it from the far end of the room. If nobody comes out, it is bent shut, and you may sleep beside it. If it still scratches after that, it is you, and I am sorry."],
	["Guard Hesse", "I have counted the shots that I have left, and I have counted the steps to the lift. There are more steps."],
	["Student Kata", "My first day. They gave me a badge, a desk, and a form to sign that says I was never here."],
];
interface Plan { decks: { deck: number; slots: number[]; order: Map<number, number>; vault: number | null; special: number[] }[] }

/** Now and then there is something useful in a piece of furniture. And once or twice in a station there is a lot in one, and a page elsewhere that says in which. */
export function hide(rng: Rng, plan: Plan, names: string[][], levels: Level[]) {
	const slotOf = (d: number, room: number) => { const p = plan.decks[d]; return p.slots.find((_, i) => names[d][i] === levels[d].rooms.find(r => r.id === room)?.name); }, order = (d: number, room: number) => plan.decks[d].order.get(slotOf(d, room)!) ?? 9;
	const reach = levels.map(l => { const solid = new Set([...l.cover, ...l.actors.filter(a => a.kind === "egg" || a.dormant), ...(l.fires ?? []), l.terminal].map(c => idx(l, c.x, c.y))); return flood(l, l.start, (x, y) => !solid.has(idx(l, x, y))); });
	const at = (l: Level, p: Pos) => l.roomAt[idx(l, p.x, p.y)], beside = (d: number, c: Pos) => DIRS.some(([dx, dy], k) => k % 2 === 0 && tile(levels[d], c.x + dx, c.y + dy) === FLOOR && reach[d][idx(levels[d], c.x + dx, c.y + dy)] >= 0);
	const able = levels.map((l, d) => l.cover.filter(c => HOLDS.has(c.kind) && !c.fixed && at(l, c) >= 0 && slotOf(d, at(l, c)) !== plan.decks[d].vault && beside(d, c)));

	// the big ones
	const texts = rng.shuffle([...STASH_LOGS]), many = rng.next() < 0.5 ? 1 : 2;
	for (const d of rng.shuffle([1, 2, 3, 4, 5]).slice(0, many)) {
		const l = levels[d], c = rng.shuffle(able[d]).sort((a, b) => Number(b.kind !== "crate") - Number(a.kind !== "crate"))[0];
		if (!c) continue;
		const room = at(l, c), alike = l.cover.filter(o => o.kind === c.kind && at(l, o) === room).length, name = nameOfCover(c.kind), some = c.kind === "pallet" ? "stacks of freight" : `${name}s`;
		// (told somewhere you get to before it, or at least not behind another lock)
		const spots = levels.flatMap((o, e) => o.rooms.filter(r => (e !== d || r.id !== room) && order(e, r.id) <= order(d, room) && slotOf(e, r.id) !== plan.decks[e].vault).flatMap(r => {
			const cells: Pos[] = [];
			for (let y = r.y; y < r.y + r.h; y++) for (let x = r.x; x < r.x + r.w; x++) { const q = { x, y }; if (at(o, q) === r.id && tile(o, x, y) === FLOOR && reach[e][idx(o, x, y)] > 2 && ![...o.items, ...o.actors, ...(o.remains ?? []), ...(o.chairs ?? []), ...(o.traps ?? []).flatMap(t => [t, ...t.vents])].some(i => same(i, q))) cells.push(q); }
			return cells.length ? [{ o, at: rng.pick(cells) }] : [];
		}));
		if (!spots.length) continue;
		const [title, text] = texts.pop()!, page = rng.pick(spots);
		c.stash = true;
		c.loot = [{ kind: "plate" }, { kind: "med" }, { kind: "med" }, { kind: "cell" }, { kind: "shells" }, { kind: "grenade", id: "frag", n: 2 }, { kind: "grenade", id: rng.pick(["emp", "napalm"]), n: 2 }];
		page.o.items.push({ ...page.at, kind: "log", title, text: text.replace("{a}", alike > 1 ? `one of the ${some}` : `the ${name}`).replace("{place}", `${l.rooms.find(r => r.id === room)!.name}, ${DECKS[d]}`), clue: null });
	}
	// the small ones
	const notes = rng.shuffle([...DRAWER_LOGS]);
	levels.forEach((_, d) => {
		const n = rng.next() < 0.55 ? 1 : rng.next() < 0.3 ? 2 : 0;
		for (const c of rng.shuffle(able[d].filter(c => !c.stash)).slice(0, n)) {
			const what = rng.next();
			c.loot = [what < 0.28 ? { kind: "shells" } : what < 0.5 ? { kind: "med" } : what < 0.82 ? { kind: "grenade", id: rng.pick(["frag", "frag", "smoke", "emp", "napalm"]), n: 1 } : what < 0.94 ? { kind: "cell" } : { kind: "plate" }];
			if (rng.next() < 0.3 && notes.length) { const [title, text] = notes.pop()!; c.loot.push({ kind: "log", title, text, clue: null }); }
		}
	});
}
/** Where things land that fall out of it: the nearest free cells. */
export function around(l: Level, c: Cover, free: (p: Pos) => boolean, n: number): Pos[] {
	const d = flood(l, c, (x, y) => tile(l, x, y) === FLOOR && !l.cover.some(o => o !== c && o.x === x && o.y === y)), out: Pos[] = [];
	for (let r = 1; r < 5 && out.length < n; r++) d.forEach((k, i) => { const q = { x: i % l.w, y: Math.floor(i / l.w) }; if (k === r && out.length < n && free(q)) out.push(q); });
	return out;
}
