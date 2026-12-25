import { flood, idx, line, same, steps, tile } from "./grid.ts";
import type { Rng } from "./gen.ts";
import { DIRS, FLOOR, WALL, type Actor, type ActorKind, type CoverKind, type Dir, type Item, type Level, type Pos, type RemainsKind, type Room } from "./types.ts";

/**
 * Rooms where something happened. Each is one small story told twice: by what lies there, and by the log that goes
 * with it. What killed them is mostly still in the room, so the scene is also a warning to those who look.
 */
export type SceneId = "ward" | "wall" | "gardener" | "stand" | "specimen" | "fixer" | "choir" | "vents" | "squad" | "window" | "hoard";
/** What each deck is remembered for. */
export const SIGNATURE: SceneId[] = ["ward", "wall", "gardener", "stand", "specimen", "fixer", "choir"];

/** What a scene can do in its room. A place that is not free is refused or replaced by one that is. */
export interface Stage {
	rng: Rng; l: Level; r: Room;
	/** a free cell of the room (off the doors), the nearest to `to` if given; it is taken from then on */
	spot(test?: (p: Pos) => boolean, to?: Pos): Pos | null;
	put(p: Pos, kind: CoverKind, dir?: Dir): boolean;
	/** nothing more may stand here */
	keep(p: Pos): void;
	enemy(kind: ActorKind, at: Pos, dir: Dir, elite?: boolean): Actor;
	/** the same, but in another room of the deck */
	elsewhere(): Pos | null;
}
interface Scene {
	/** rooms it would like best, by name; the least floor it needs */
	rooms?: string[]; size: number;
	/** one, or as many as there may be of this scene in a station */
	logs: [who: string, text: string][]; play(s: Stage, tell: (at: Pos | null) => void): void;
}

const lay = (s: Stage, kind: RemainsKind, at: Pos | null, dir: Dir = s.rng.int(8) as Dir) => { if (at) (s.l.remains ??= []).push({ x: at.x, y: at.y, kind, dir }); return at; };
const give = (s: Stage, item: object, at: Pos | null) => { if (at) s.l.items.push({ ...item, x: at.x, y: at.y } as Item); };
const middle = (r: Room): Pos => ({ x: r.x + (r.w >> 1), y: r.y + (r.h >> 1) });
/** Floor of this room. (A room's numbers cover its outline's walls as well.) */
const inRoom = (l: Level, r: Room, x: number, y: number) => l.roomAt[idx(l, x, y)] === r.id && tile(l, x, y) === FLOOR;
const cellsOf = (l: Level, r: Room) => [...Array(r.w * r.h).keys()].map(i => ({ x: r.x + i % r.w, y: r.y + Math.floor(i / r.w) })).filter(c => inRoom(l, r, c.x, c.y));
/** How far each cell is from where you come in. */
const depth = (s: Stage) => { const d = flood(s.l, s.l.start, () => true); return (p: Pos) => d[idx(s.l, p.x, p.y)]; };
const deepest = (s: Stage) => { const d = depth(s); return cellsOf(s.l, s.r).sort((a, b) => d(b) - d(a))[0]; };
const entry = (s: Stage) => { const d = depth(s); return cellsOf(s.l, s.r).sort((a, b) => d(a) - d(b))[0]; };
const head = (a: Pos, b: Pos) => ((Math.round(Math.atan2(b.y - a.y, b.x - a.x) / (Math.PI / 4)) + 10) % 8) as Dir;
/** A body with blood under it. */
const body = (s: Stage, to?: Pos, test?: (p: Pos) => boolean) => { const at = s.spot(test, to); if (at) lay(s, "blood", at); return lay(s, "body", at); };
const around = (s: Stage, at: Pos | null, kinds: RemainsKind[]) => { if (at) for (const k of kinds) lay(s, k, s.spot(p => steps(p, at) <= 2, at)); };
const upperWall = (l: Level, p: Pos) => tile(l, p.x, p.y - 1) === WALL && !l.actors.some(a => a.kind === "camera" && Math.abs(a.x - p.x) <= 1 && a.y === p.y - 1);

export const SCENES: Record<SceneId, Scene> = {
	ward: {
		rooms: ["Ward B", "Ward A", "Isolation", "Theatre 2"], size: 26,
		logs: [["Orderly Vance", "The patients in {room} hum at night. The same note, all of them. One has stood with his face to the wall since Tuesday. I will go in now and turn him round. It is my job."]],
		play(s, tell) {
			// he did turn one round; another still stands there
			const vance = body(s, middle(s.r));
			around(s, vance, ["papers", "papers"]);
			tell(vance && s.spot(p => steps(p, vance) <= 2, vance));
			const at = s.spot(p => upperWall(s.l, p));
			if (at) s.enemy("trooper", at, 0).trance = true;
		},
	},
	wall: {
		rooms: ["Promenade", "Ticket Hall", "Chapel", "Fountain Court"], size: 30,
		logs: [["Porter Anselm", "Eleven people stood in {room} this morning, facing the same wall. I asked if they were waiting for something. They said yes. If you have to pass, pass quietly, and do not touch them."]],
		play(s, tell) {
			tell(s.spot(undefined, entry(s)));
			for (let i = 0, to = undefined as Pos | undefined; i < 3; i++) { const at = s.spot(p => upperWall(s.l, p), to); if (!at) break; s.enemy("trooper", at, 0).trance = true; to = at; }
			around(s, middle(s.r), ["papers", "debris"]);
		},
	},
	gardener: {
		rooms: ["Potting Room", "Orchard", "Lamp Bay", "Mist Hall"], size: 26,
		logs: [["Gardener Ilse", "I took mine out myself, with the grafting knife. It is very quiet now. I can hear the pumps again. I can hear them coming, too. The door will not lock from this side."]],
		play(s, tell) {
			// from the door to where she got to
			const from = entry(s), ilse = body(s, deepest(s));
			if (!ilse) return;
			for (const p of line(from, ilse).filter((_, i) => i % 2 === 1)) if (inRoom(s.l, s.r, p.x, p.y) && !same(p, ilse)) lay(s, "blood", p);
			lay(s, "implant", s.spot(p => steps(p, ilse) <= 2, ilse));
			tell(s.spot(p => steps(p, ilse) <= 2, ilse)); give(s, { kind: "med" }, s.spot(p => steps(p, ilse) <= 3, ilse));
			const at = s.spot(p => steps(p, ilse) > 2, ilse);
			if (at) s.enemy("spitter", at, head(at, ilse));
		},
	},
	stand: {
		rooms: ["Loader Garage", "Bay 1", "Bay 2", "Bay 3", "Crane Pit"], size: 36,
		logs: [["Guard Ferreira", "We have barriers, two shotguns and everything Lund would sign for. It is only a loader. It has to come through that door, and it is slow. Pell says aim for the legs."]],
		play(s, tell) {
			const far = deepest(s), from = entry(s), d = head(far, from), [dx, dy] = DIRS[d];
			// a line of barriers across the way, with a hole where it came through
			const mid = { x: far.x + dx * 2, y: far.y + dy * 2 };
			for (const k of [-2, -1, 1, 2]) s.put({ x: mid.x - dy * k, y: mid.y + dx * k }, "barrier");
			lay(s, "debris", s.spot(p => steps(p, mid) <= 1, mid)); lay(s, "scorch", s.spot(p => steps(p, mid) <= 2, mid));
			const first = body(s, far);
			for (let i = 0; i < 2; i++) body(s, far, p => steps(p, far) <= 4);
			around(s, first, ["gun", "casings", "casings"]);
			tell(first && s.spot(p => steps(p, first) <= 3, first));
			give(s, { kind: "shells" }, s.spot(p => steps(p, far) <= 4, far)); give(s, { kind: "med" }, s.spot(p => steps(p, far) <= 4, far));
			const at = s.spot(p => steps(p, far) >= 3, middle(s.r));
			if (at) s.enemy("brute", at, head(at, far), true);
		},
	},
	specimen: {
		rooms: ["Animal House", "Tissue Bank", "Sample Store", "Isolation"], size: 26,
		logs: [["Dr. Halloran", "Specimen six has been dead for four days. This morning it asked me what I was writing. I have told Edda to stay away from the glass. She says it only wants to be read to."]],
		play(s, tell) {
			// the empty tank, and the one who stood nearest
			const tank = s.spot(p => upperWall(s.l, p)) ?? s.spot();
			if (!tank) return;
			lay(s, "glass", tank, 4); lay(s, "glass", s.spot(p => steps(p, tank) <= 1, tank));
			const edda = body(s, tank, p => steps(p, tank) >= 2);
			around(s, edda, ["papers", "papers"]);
			tell(edda && s.spot(p => steps(p, edda) <= 2, edda));
			give(s, { kind: "cell" }, s.spot(p => steps(p, tank) <= 3, tank));
			const at = s.spot(p => steps(p, entry(s)) >= 4) ?? s.spot();
			if (at) s.enemy("stalker", at, s.rng.int(8) as Dir, s.l.danger > 1);
		},
	},
	fixer: {
		rooms: ["Turbine Hall", "Heat Exchange", "Coolant Pumps", "Control Room"], size: 26,
		logs: [["Tech Okoro", "The repair drone found Abara on Monday. It has been trying to mend her ever since. It fetches parts. Nobody has the heart to switch it off, and the robot that did it is still walking its round."]],
		play(s, tell) {
			const abara = body(s, middle(s.r));
			if (!abara) return;
			around(s, abara, ["debris", "debris", "implant"]);
			const by = s.spot(p => steps(p, abara) === 1, abara);
			if (by) s.enemy("mender", by, head(by, abara));
			tell(s.spot(p => steps(p, abara) >= 2, entry(s)));
			const at = s.spot(p => steps(p, abara) >= 3);
			if (at) s.enemy("robot", at, s.rng.int(8) as Dir);
		},
	},
	choir: {
		rooms: ["Echo Lab", "Crew Lounge", "Relay Hall", "Listening Post"], size: 34,
		logs: [["Overseer Marr", "They sat down in {room}, in a ring, and began. No one told them to. By the second night some had stopped breathing, but the note did not change. I have never felt less alone."]],
		play(s, tell) {
			const mid = middle(s.r);
			s.enemy("cantor", s.spot(undefined, mid) ?? mid, 4);
			// some of the ring are dead, two are not
			for (const [i, [dx, dy]] of s.rng.shuffle([[2, 0], [-2, 0], [0, 2], [0, -2], [2, 2], [-2, 2], [2, -2]] as const).entries()) {
				const want = { x: mid.x + dx, y: mid.y + dy }, at = s.spot(p => same(p, want));
				if (!at) continue;
				if (i < 2) s.enemy("trooper", at, head(at, mid)).trance = true; else { lay(s, "blood", at); lay(s, "body", at, head(at, mid)); }
			}
			tell(s.spot(undefined, entry(s)));
		},
	},
	vents: {
		size: 34,
		logs: [["Surveyor Pike", "The gratings in {room} are loose and something lives in the ducts. Bram went in for a box of supplies. We heard him reach it. Leave it where it is. If you must go in, leave the door at your back, and shut it behind you."],
			["Tech Okoro", "Work order 88, {room}: gratings bent outward, from inside. Work order 89, {room}: find whoever went to do work order 88. His tool box is still in there. Nobody has signed for 90."]],
		play(s, tell) {
			const far = deepest(s), bram = body(s, far);
			tell(s.elsewhere());
			if (!bram) return;
			around(s, bram, ["bones", "bones"]);
			for (const kind of ["med", "shells", "cell"]) give(s, { kind }, s.spot(p => steps(p, bram) <= 2, bram));
			const vents = s.rng.shuffle(cellsOf(s.l, s.r).filter(p => upperWall(s.l, p) && steps(p, bram) >= 2 && !s.l.doors.some(d => steps(d, p) < 2))).slice(0, 3).sort((a, b) => a.x - b.x).filter((p, i, all) => !i || p.x - all[i - 1].x > 1);
			if (!vents.length) return;
			for (const v of vents) lay(s, "vent", v, 4);
			(s.l.traps ??= []).push({ x: bram.x, y: bram.y, room: s.r.id, vents, kind: "crawler", n: 5 });
		},
	},
	squad: {
		size: 40,
		logs: [["Guard Tomo", "It only sees what it looks at. It fires three, then it has to cool, and while it cools it cannot turn. I counted. Next time it fires, Ruiz draws it and I go round the back and pull the cable. Next time."],
			["Guard Pell", "They tell you it covers the whole room. It does not. It covers what is in front of it, very well. We were in front of it. Cable is at the back. Tell the next lot: the back."]],
		play(s, tell) {
			// the turret still looks at them
			const gun = s.spot(p => DIRS.every(([dx, dy]) => inRoom(s.l, s.r, p.x + dx, p.y + dy)) && !s.l.actors.some(a => steps(a, p) < 2), deepest(s));
			if (!gun) return;
			// (the console or a barrier at its back would make it safe from you)
			const free = (d: Dir) => { const b = { x: gun.x - DIRS[d][0], y: gun.y - DIRS[d][1] }; return !same(b, s.l.terminal) && !s.l.cover.some(c => same(c, b)); };
			const open = ([0, 1, 2, 3, 4, 5, 6, 7] as Dir[]).filter(free).map(d => { let n = 0; while (n < 6 && inRoom(s.l, s.r, gun.x + DIRS[d][0] * (n + 1), gun.y + DIRS[d][1] * (n + 1))) n++; return { d, n }; }).sort((a, b) => b.n - a.n)[0], [dx, dy] = DIRS[open.d];
			s.enemy("turret", gun, open.d);
			s.keep({ x: gun.x - dx, y: gun.y - dy });
			const ahead = (k: number) => ({ x: gun.x + dx * k, y: gun.y + dy * k }), first = body(s, ahead(3), p => steps(p, gun) >= 2);
			body(s, ahead(4), p => steps(p, gun) >= 2);
			around(s, first, ["gun", "casings", "casings"]);
			s.put(ahead(open.n), "barrier");
			tell(first && s.spot(p => steps(p, gun) >= 3, first)); give(s, { kind: "shells" }, s.spot(p => steps(p, gun) >= 2, first ?? gun));
		},
	},
	window: {
		size: 20,
		logs: [["Cook Anton", "Mira, I moved the bench so you can see the stars from it. I have turned the lights down and wedged the door. Nobody hums in here. There is half a bottle left. Let us just sit here until somebody comes."],
			["Barber Nils", "They came for the last of us today and we did not open. Sanne has stopped being afraid. She says if I hold her hand hard enough she cannot hear it. So I hold it."]],
		play(s, tell) {
			// nobody comes. That is all.
			const one = lay(s, "body", s.spot(p => upperWall(s.l, p)) ?? s.spot(), 2);
			if (!one) return;
			lay(s, "body", s.spot(p => steps(p, one) === 1, one), 6); lay(s, "bottle", s.spot(p => steps(p, one) <= 2, one)); tell(s.spot(p => steps(p, one) <= 2, one));
		},
	},
	hoard: {
		size: 0,
		logs: [["Quartermaster Lund", "Day nine. The door holds and nobody can get in. I have food for a year. It is the air: somebody calm has shut the air, a little more every day. I should have shared."]],
		play(s, tell) {
			const lund = lay(s, "body", s.spot(undefined, deepest(s)));
			if (!lund) return;
			around(s, lund, ["papers", "bottle", "bottle"]);
			tell(s.spot(p => steps(p, lund) <= 2, lund));
			for (const kind of ["med", "med", "shells", "cell"]) give(s, { kind }, s.spot(p => steps(p, lund) <= 4, lund));
		},
	},
};
/** Found on another deck, while there is still time to wonder what became of him. */
export const HOARD_PLAN: [string, string] = ["Quartermaster Lund", "I have moved the last of the medkits and the shells into the vault by {place}. Nobody else has an orange card any more. I will go in tonight, lock it, and wait until they come for us. Forgive me, all of you."];

/** What the ones who live in a room leave lying about. */
export function litter(rng: Rng, l: Level, who: ActorKind[], spot: () => Pos | null) {
	const beasts = who.some(k => k === "crawler" || k === "skitter" || k === "stalker" || k === "spitter" || k === "queen"), machines = who.some(k => k === "brute" || k === "robot" || k === "controller" || k === "bomb");
	const kinds: RemainsKind[] = beasts ? ["bones", "blood", "bones"] : machines ? ["debris", "scorch", "debris"] : who.length ? ["papers", "bottle", "blood"] : ["papers"];
	for (let n = rng.int(who.length ? 4 : 2); n > 0; n--) { const at = spot(); if (at && l.tiles[idx(l, at.x, at.y)] === FLOOR) (l.remains ??= []).push({ x: at.x, y: at.y, kind: rng.pick(kinds), dir: rng.int(8) as Dir }); }
}
