import { flood, idx, line, same, steps, tile } from "./grid.ts";
import type { Rng } from "./gen.ts";
import { DIRS, FLOOR, WALL, type Actor, type ActorKind, type CoverKind, type Dir, type Item, type Level, type Pos, type RemainsKind, type Room } from "./types.ts";

/**
 * Rooms where something happened. Each is one small story told twice: by what lies there, and by the log that goes
 * with it. What killed them is mostly still in the room, so the scene is also a warning to those who look.
 */
export type SceneId = "ward" | "wall" | "gardener" | "stand" | "specimen" | "fixer" | "choir" | "vents" | "squad" | "window" | "hoard"
	| "morgue" | "waiting" | "queue" | "waiter" | "heist" | "hive" | "picnic" | "compost" | "minefield" | "duel" | "smuggler" | "surgery" | "exam" | "lockers" | "charges" | "friend" | "chess" | "funeral" | "bait"
	| "birthday" | "deserter" | "radio" | "wreck" | "nurse" | "pet" | "wager" | "blackout" | "smokers" | "captain" | "letters";
/** What each deck is best known for. It is told in about half of the stations; in the others something else happened there. */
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
	/** one of these that is off and stands in the way, unless it would close something off */
	stand(kind: ActorKind, at: Pos, dir: Dir): boolean;
}
interface Scene {
	/** rooms it would like best, by name; the least floor it needs */
	rooms?: string[]; size: number;
	/** the decks it belongs to (none: any), and how often it comes compared with the others (1) */
	decks?: number[]; w?: number;
	/** nobody in it: fit for the first deck */
	calm?: true;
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

/** A husk that is dead for good, or one that only looks like it: it gets up behind you. */
const husk = (s: Stage, at: Pos | null, feign = false) => {
	if (!at) return;
	if (feign) Object.assign(s.enemy("rewired", at, 4), { state: "off", hp: 1, down: 1, again: true, feign: true }); else lay(s, "husk", at, 4);
};
/** A sentry that looks as nearly as can be toward `d`: the cell at its open back has to stay free. */
const sentry = (s: Stage, at: Pos, d: Dir): Actor | null => {
	const back = (d: Dir) => ({ x: at.x - DIRS[d][0], y: at.y - DIRS[d][1] }), free = (d: Dir) => { const b = back(d); return inRoom(s.l, s.r, b.x, b.y) && !same(b, s.l.terminal) && ![...s.l.cover, ...s.l.actors].some(c => same(c, b)); };
	const dir = [0, 1, 7, 2, 6, 3, 5, 4].map(k => ((d + k) % 8) as Dir).find(free);
	if (dir === undefined) return null;
	s.keep(back(dir)); return s.enemy("turret", at, dir);
};
const near = (s: Stage, at: Pos, n = 2) => s.spot(p => steps(p, at) <= n, at);
/** In a ring round the middle, as far as there is floor: up to `n` places. */
const ring = (s: Stage, mid: Pos, r: number, n: number) => { const out: Pos[] = []; for (const [dx, dy] of s.rng.shuffle([...DIRS])) { if (out.length >= n) break; const want = { x: mid.x + dx * r, y: mid.y + dy * r }, at = s.spot(p => same(p, want)); if (at) out.push(at); } return out; };

/** What lies in the kitchen where the ball still turns: two of these. */
export const PARTY_ROOMS = ["Canteen", "Staff Mess", "Tea House", "Crew Lounge"], PARTY_LOGS: [who: string, text: string][] = [
	["Cook Anton", "COMPANY SATURDAY in {room}! Doors at eight, shoes off at nine. The mirror ball came up from the hold in a crate marked \"navigation\". If a shuttle misses the station tonight, we know why."],
	["Dockhand Bram", "So, the dance contest. Serving robot took it, and fair's fair, it's only got the one move but it believes in it. I came third, and there were only the two of us, so you work that one out."],
	["Nurse Ivo", "Sunday, nine in the morning. Eleven twisted ankles, one swallowed whistle, and a man who says the bass bit him. I gave him water. I gave all of them water."],
	["Clerk Rosalind", "From Personnel: Saturday fever is not an illness, and nobody gets Monday off for it. PS: whoever is dancing with my left shoe, I can see you."],
	["Barber Nils", "We turned the music off at two. The floor went on by itself, the same beat, up through the plates. We thought that was the best joke of the night. So we danced to it."],
];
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
		logs: [["Gardener Ilse", "I took mine out myself, with the grafting knife. There now, all done. It's so quiet. I can hear the pumps again, and the leaves. I can hear them coming, too. The door won't lock from this side."]],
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
		logs: [["Guard Ferreira", "We have barriers, two shotguns and everything Lund would sign for. It is only a loader. It has to come through that door, and it is slow. Hesse says aim for the legs."]],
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
		logs: [["Dr. Halloran", "Specimen six. One: it has been dead for four days. Two: this morning it asked me what I was writing. Three: it has no throat for words. Edda is to stay away from the glass. Edda says that it only wants to be read to."]],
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
		logs: [["Tech Okoro", "The drone found Abara on Monday. Still trying to mend her. Keeps fetching parts. Nobody can bring themselves to switch it off. And the robot that did it is still walking its round, so keep your voice down."]],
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
		logs: [["Surveyor Pike", "The gratings in {room} are loose and something lives in the ducts. Willem went in for a box of supplies. We heard him reach it. Leave it where it is. If you must go in, leave the door at your back, and shut it behind you."],
			["Tech Okoro", "Work order 88, {room}. Gratings bent outward. From inside. Work order 89, {room}. Find whoever went to do 88. His tool box is still in there. If they offer you 90, you're ill."]],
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
			["Guard Hesse", "They tell you it covers the whole room. It does not. It covers what is in front of it, very well. We were in front of it. Cable is at the back. Tell the next lot: the back."]],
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
		size: 20, calm: true,
		logs: [["Cook Anton", "Mira, I moved the bench so you can see the stars from it. I have turned the lights down and wedged the door. Nobody hums in here. There is half a bottle left. Let us just sit here until somebody comes."],
			["Barber Nils", "They came for the last of us today and we did not open. Sanne has stopped being afraid. She says if I hold her hand hard enough she cannot hear it. So I hold it."]],
		play(s, tell) {
			// nobody comes. That is all.
			const one = lay(s, "body", s.spot(p => upperWall(s.l, p)) ?? s.spot(), 2);
			if (!one) return;
			lay(s, "body", s.spot(p => steps(p, one) === 1, one), 6); lay(s, "bottle", s.spot(p => steps(p, one) <= 2, one)); tell(s.spot(p => steps(p, one) <= 2, one));
		},
	},
	morgue: {
		rooms: ["Cold Store", "Tissue Bank", "Theatre 2", "Isolation"], size: 26, decks: [0, 4],
		logs: [["Orderly Vance", "We laid the dead ones out in {room}, by number. Four went in on Monday. I counted again this morning and there were four, but not the same four places. I count them from the door now."]],
		play(s, tell) {
			const mid = middle(s.r), places = [0, 1, 2, 3].map(i => s.spot(p => (p.x - s.r.x) % 2 === 1, { x: mid.x - 3 + i * 2, y: mid.y })), up = s.rng.int(4);
			places.forEach((p, i) => husk(s, p, i === up));
			tell(s.spot(undefined, entry(s))); give(s, { kind: "med" }, s.spot(undefined, deepest(s)));
		},
	},
	waiting: {
		rooms: ["Waiting Hall", "Nurse Post", "Dispensary"], size: 20, decks: [0], calm: true,
		logs: [["Visitor Jonas", "They said it would take an hour. My sister went in smiling and I kept her coat. That was on the ninth. The nurse still comes by and tells me it will take an hour. She says it in exactly the same way."]],
		play(s, tell) {
			const jonas = lay(s, "body", s.spot(p => upperWall(s.l, p)) ?? s.spot(), 4);
			around(s, jonas, ["papers", "bottle", "papers"]); tell(jonas && near(s, jonas)); give(s, { kind: "med" }, jonas && near(s, jonas, 3));
		},
	},
	queue: {
		rooms: ["Ticket Hall", "Arrivals", "Customs"], size: 30, decks: [1, 3],
		logs: [["Clerk Rosalind", "The last shuttle left eleven days ago. They still queue. I closed the window and they still queue. The first one put his ticket down in front of me, and it was a blank sheet of paper, and he waited."]],
		play(s, tell) {
			const from = middle(s.r);
			for (let i = 0; i < 4; i++) { const at = s.spot(p => p.y === from.y && Math.abs(p.x - from.x) <= 3, { x: from.x - 2 + i, y: from.y }); if (at) s.enemy("trooper", at, 6).trance = true; }
			around(s, from, ["papers", "papers", "papers"]); tell(s.spot(undefined, entry(s))); give(s, { kind: "shells" }, s.spot(undefined, deepest(s)));
		},
	},
	waiter: {
		rooms: ["Tea House", "Canteen", "Staff Mess", "Crew Lounge"], size: 26, decks: [6],
		logs: [["Cook Anton", "The serving robot in {room} has not been told. It still brings them their cups, takes away the full ones and brings them new ones. It does not like it when somebody gets up without paying."]],
		play(s, tell) {
			const mid = middle(s.r);
			for (const at of ring(s, mid, 2, 3)) { lay(s, "body", at, head(at, mid)); lay(s, "bottle", near(s, at, 1)); }
			const at = s.spot(p => steps(p, mid) >= 2); if (at) s.enemy("robot", at, head(at, mid));
			tell(s.spot(undefined, entry(s))); give(s, { kind: "cell" }, s.spot(undefined, mid));
		},
	},
	heist: {
		rooms: ["Small Bank", "Lost Property", "Security Desk", "Customs"], size: 26, decks: [1, 3],
		logs: [["Porter Anselm", "Two of the baggage crew broke into {room} on the day the shuttles stopped. For money! They got the bags as far as the middle of the floor. Nobody had told the sentry that money was over."]],
		play(s, tell) {
			const mid = middle(s.r), one = body(s, mid), two = one && body(s, one, p => steps(p, one) === 2);
			around(s, one, ["papers", "papers", "casings"]); around(s, two, ["papers", "gun"]);
			const at = s.spot(p => steps(p, mid) >= 3 && steps(p, mid) <= 5 && DIRS.every(([dx, dy]) => inRoom(s.l, s.r, p.x + dx, p.y + dy)));
			if (at) sentry(s, at, head(at, mid));
			tell(s.elsewhere()); if (one) { give(s, { kind: "shells" }, near(s, one)); give(s, { kind: "grenade", id: "frag", n: 1 }, near(s, one, 3)); }
		},
	},
	hive: {
		rooms: ["Apiary", "Seed Vault", "Drying Loft"], size: 28, decks: [2],
		logs: [["Beekeeper Amadou", "Something else has moved into the hives. It is tidy, I will say that. It has kept the wax and thrown out the bees. I left my medicine in there and I am not going back for it."]],
		play(s, tell) {
			const far = deepest(s); give(s, { kind: "med" }, s.spot(undefined, far)); give(s, { kind: "med" }, near(s, far, 3));
			for (let i = 0; i < 4; i++) { const at = near(s, far, 4); if (at) s.enemy(i ? "crawler" : "skitter", at, s.rng.int(8) as Dir); }
			around(s, far, ["bones", "bones", "blood"]); tell(s.spot(undefined, entry(s)));
		},
	},
	picnic: {
		rooms: ["Orchard", "Lamp Bay", "Mist Hall"], size: 24, decks: [2], calm: true, w: 0.7,
		logs: [["Gardener Ilse", "Four of us had our lunch under the lamps today, like a Sunday. Nobody said a word. The beans are coming on nicely. Then we shook hands, and they all went back to where the hum is loudest. It was only polite."]],
		play(s, tell) { const mid = s.spot(undefined, middle(s.r)); if (!mid) return tell(null); tell(mid); around(s, mid, ["bottle", "bottle", "papers", "bottle"]); give(s, { kind: "med" }, near(s, mid)); },
	},
	compost: {
		rooms: ["Compost", "Potting Room", "Waste Lock"], size: 28, decks: [2, 5],
		logs: [["Gardener Ilse", "Hush. It lives in the heap, where it's warm. It isn't hungry, we made sure of that. We won't write down how."]],
		play(s, tell) {
			const heap = deepest(s), at = s.spot(undefined, heap);
			if (at) s.enemy("spitter", at, head(at, entry(s)), true);
			around(s, heap, ["bones", "bones", "bones", "blood"]); body(s, heap, p => steps(p, heap) <= 4); tell(s.elsewhere()); give(s, { kind: "plate" }, near(s, heap, 3));
		},
	},
	minefield: {
		size: 34, w: 0.6,
		logs: [["Sapper Idris", "If you can read this, you are not one of them, so walk where you like. They are not for you. I set four in {room}, one beside the other. When the first goes, the rest go with it. Take them if you need them."],
			["Sapper Idris", "I went back to {room} to see if anything had come through. One boot, standing up. So it works. I have put new ones down. They never wait for me, only for whoever comes behind me."]],
		play(s, tell) {
			const mid = middle(s.r);
			for (let i = 0; i < 4; i++) { const at = s.spot(p => Math.abs(p.y - mid.y) <= 1, { x: mid.x - 3 + i * 2, y: mid.y }); if (at) (s.l.mines ??= []).push({ x: at.x, y: at.y, ids: ["frag"] }); }
			lay(s, "scorch", near(s, mid, 3)); tell(s.spot(undefined, entry(s)));
		},
	},
	duel: {
		rooms: ["Loader Garage", "Bay 1", "Bay 2", "Bay 3", "Weighing Room"], size: 38, decks: [3],
		logs: [["Dockhand Bram", "Number five and number nine both had the order for the same crate, right, and neither of them would let go. We had bets on it. I had nine. That's two days now that five's been standing over what's left of nine, and it still won't put its half down."]],
		play(s, tell) {
			const mid = s.spot(undefined, middle(s.r)); if (!mid) return tell(null);
			// (it won, but only just)
			const five = s.enemy("brute", mid, s.rng.int(8) as Dir, true); five.hp = Math.round(five.max * 0.45);
			around(s, mid, ["debris", "debris", "debris", "scorch", "scorch"]); tell(s.spot(undefined, entry(s))); give(s, { kind: "plate" }, near(s, mid, 3));
		},
	},
	smuggler: {
		rooms: ["Lost Freight", "Strapping Room", "Pallet Store", "Customs"], size: 26, decks: [3, 1],
		logs: [["Quartermaster Lund", "Form 12, irregular contents. Crate 4417, opened by me, against regulations. Item: drink. Item: cartridges. Item: one hand-written list of who has paid. Half of the names are officers. Now stored in {room}, under my signature. Let them ask me."]],
		play(s, tell) {
			const far = deepest(s), at = s.spot(undefined, far); if (!at) return tell(null);
			for (const k of ["crate", "crate", "barrel", "crate"] as const) { const c = near(s, at, 3); if (c) { s.put(c, k); } }
			around(s, at, ["bottle", "bottle", "papers"]); give(s, { kind: "shells" }, near(s, at)); give(s, { kind: "grenade", id: "smoke", n: 2 }, near(s, at, 3)); tell(s.elsewhere());
			const who = s.spot(p => steps(p, at) >= 3); if (who) s.enemy("trooper", who, 4);
		},
	},
	surgery: {
		rooms: ["Implant Shop", "Theatre 2", "Clean Room", "Autoclave"], size: 26, decks: [4],
		logs: [["Dr. Halloran", "Surgical unit, overnight. Patients delivered: two. Patients fitted: nine. Origin of the other seven: unknown. Condition of its hands: very clean."]],
		play(s, tell) {
			const mid = middle(s.r), one = body(s, mid); if (!one) return tell(null);
			around(s, one, ["implant", "implant", "implant", "blood"]);
			const by = s.spot(p => steps(p, one) === 1, one); if (by) s.enemy("mender", by, head(by, one));
			for (let i = 0; i < 2; i++) husk(s, s.spot(p => steps(p, one) >= 2 && steps(p, one) <= 4), !i);
			tell(s.spot(undefined, entry(s))); give(s, { kind: "med" }, near(s, one, 3));
		},
	},
	exam: {
		rooms: ["Seminar Room", "Optics", "Assay Room"], size: 34, decks: [6],
		logs: [["Student Milo", "The lecture has been going on since Friday. It is one note. Everyone takes it down. I looked at my own page, and I have been writing it too, the same line, in very good handwriting."]],
		play(s, tell) {
			const mid = middle(s.r), desk = s.spot(p => p.y <= mid.y - 1, { x: mid.x, y: s.r.y + 1 }) ?? mid;
			s.enemy("cantor", desk, 4);
			for (let i = 0; i < 4; i++) { const at = s.spot(p => p.y > desk.y + 1, { x: mid.x - 3 + i * 2, y: desk.y + 3 }); if (!at) continue; if (i % 2) s.enemy("trooper", at, 0).trance = true; else { lay(s, "body", at, 0); lay(s, "papers", near(s, at, 1)); } }
			tell(s.spot(undefined, entry(s))); give(s, { kind: "cell" }, s.spot(undefined, deepest(s)));
		},
	},
	lockers: {
		rooms: ["Shift Lockers", "Decontamination", "Control Room"], size: 20, decks: [5], calm: true,
		logs: [["Shift Lead Abara", "Eighteen lockers. I have written on each door who it belonged to, and one thing they were good at. It took all night. I could not think of anything for the Overseer, so I left his blank. That was unkind. He could whistle."]],
		play(s, tell) { const at = s.spot(p => upperWall(s.l, p)) ?? s.spot(); if (!at) return; tell(at); around(s, at, ["papers", "papers", "papers", "bottle"]); give(s, { kind: "shells" }, near(s, at)); give(s, { kind: "med" }, near(s, at, 3)); },
	},
	charges: {
		rooms: ["Rod Store", "Steam Trap", "Pump Room", "Cold Freight"], size: 32, decks: [5, 3],
		logs: [["Tech Okoro", "{room}. Security's rolling charges, parked next to the fuel. I wrote to them. They say it's perfectly safe as long as nobody walks in. So. Don't walk in."]],
		play(s, tell) {
			const mid = middle(s.r);
			for (let i = 0; i < 3; i++) { const c = s.spot(p => steps(p, mid) <= 3 && steps(p, mid) >= 1); if (c) s.put(c, "barrel"); }
			for (let i = 0; i < 3; i++) { const at = s.spot(undefined, mid); if (at) s.enemy("bomb", at, s.rng.int(8) as Dir); }
			tell(s.elsewhere()); give(s, { kind: "shells" }, s.spot(undefined, deepest(s))); give(s, { kind: "cell" }, s.spot(undefined, deepest(s)));
		},
	},
	friend: {
		size: 34, w: 0.6,
		logs: [["Stoker Reyes", "This one's ours. Name's Bo. Six nights it's held {room}, and it hasn't turned on us once. Say good night to it when you leave. Everybody does."]],
		play(s, tell) {
			const at = s.spot(p => DIRS.every(([dx, dy]) => inRoom(s.l, s.r, p.x + dx, p.y + dy)), middle(s.r)); if (!at) return tell(null);
			const bo = sentry(s, at, head(at, entry(s))); if (!bo) return tell(null);
			bo.ally = true;
			around(s, at, ["bottle", "papers", "casings"]); husk(s, s.spot(p => steps(p, at) >= 2, entry(s))); tell(near(s, at)); give(s, { kind: "med" }, near(s, at, 3));
		},
	},
	chess: {
		size: 18, calm: true,
		logs: [["Night watch Pell", "Thirty-one moves, and he has not made his since last Thursday. I know he is dead. But he had me in four, and I would like to see if he saw it."],
			["Tape clerk Ottilie", "We agreed to play until one of us heard it. I have heard it for two days. I have not told her. She plays so much better when she thinks that there is time."]],
		play(s, tell) { const one = lay(s, "body", s.spot(undefined, middle(s.r)), 2); if (!one) return; lay(s, "body", s.spot(p => steps(p, one) === 2 && p.y === one.y, one), 6); around(s, one, ["papers", "bottle"]); tell(near(s, one)); give(s, { kind: s.rng.pick(["med", "cell"]) }, near(s, one, 3)); },
	},
	funeral: {
		size: 40, decks: [3, 4, 5, 6], w: 0.6,
		logs: [["Tech Okoro", "Hedda died last night. Her robots came to {room}. One by one. Stood around her, switched themselves off. That isn't in the program. I've read all of the program."]],
		play(s, tell) {
			const mid = s.spot(undefined, middle(s.r)); if (!mid) return tell(null);
			lay(s, "body", mid, 4); let n = 0;
			for (const at of ring(s, mid, 2, 5)) if (s.stand("robot", at, head(at, mid))) n++;
			if (n) lay(s, "papers", near(s, mid, 1)); tell(s.spot(undefined, entry(s))); give(s, { kind: "plate" }, near(s, mid, 1));
		},
	},
	bait: {
		size: 30, w: 0.8,
		logs: [["Surveyor Pike", "Somebody has left good things in the middle of {room}, with nobody near them but the dead. Think about who does that. I stood in the door for an hour and one of the dead scratched its nose."]],
		play(s, tell) {
			const mid = middle(s.r);
			for (const kind of ["med", "shells", "cell"]) give(s, { kind }, near(s, mid));
			const places = [0, 1, 2, 3].map(() => s.spot(p => steps(p, mid) >= 2 && steps(p, mid) <= 4)); places.forEach((p, i) => husk(s, p, i < 2)); tell(s.elsewhere());
		},
	},
	birthday: {
		rooms: ["Crew Lounge", "Staff Mess", "Canteen", "Tea House"], size: 20, decks: [0, 1, 2, 6], calm: true, w: 0.7,
		logs: [["Barber Nils", "Sanne is thirty today. I found one candle and a tin of peaches. We sang very quietly, and only the first half, because the second half has that long note in it."]],
		play(s, tell) { const at = s.spot(undefined, middle(s.r)); if (!at) return; tell(at); around(s, at, ["bottle", "papers", "bottle"]); give(s, { kind: "med" }, near(s, at)); },
	},
	deserter: {
		size: 28,
		logs: [["Guard Tomo", "I ran. Write that down if you find me. Ruiz went round the back to pull the cable, the way we had planned, and I was to draw its fire, and I ran. I have built a wall of everything in {room}. It is a very good wall."]],
		play(s, tell) {
			const far = deepest(s), at = body(s, far); if (!at) return tell(null);
			for (let i = 0; i < 4; i++) { const c = s.spot(p => steps(p, at) === 2, entry(s)); if (c) s.put(c, i % 2 ? "crate" : "barrier"); }
			around(s, at, ["gun", "casings"]); tell(near(s, at)); give(s, { kind: "shells" }, near(s, at)); give(s, { kind: "grenade", id: "smoke", n: 1 }, near(s, at, 3));
			const who = s.spot(p => steps(p, at) >= 4); if (who) s.enemy("skitter", who, head(who, at));
		},
	},
	radio: {
		rooms: ["Listening Post", "Array Control", "Tape Archive", "Control Room"], size: 26, decks: [6],
		logs: [["Listener Farid", "I have turned the big antenna round, away from the planet. It is louder there. So it does not come from us, and it is not sent to us. We are only standing in the way, and we have begun to ring."]],
		play(s, tell) {
			const at = s.spot(p => upperWall(s.l, p)) ?? s.spot(); if (!at) return tell(null);
			s.enemy("cantor", at, 0, true); body(s, at, p => steps(p, at) >= 2); around(s, at, ["papers", "papers", "debris"]);
			tell(s.spot(undefined, entry(s))); give(s, { kind: "cell" }, near(s, at, 3));
			const by = s.spot(p => steps(p, at) >= 3); if (by) s.enemy("rewired", by, s.rng.int(8) as Dir);
		},
	},
	wreck: {
		rooms: ["Baggage", "Lost Freight", "Loader Garage", "Workshop", "Assay Room"], size: 26, decks: [3, 4, 6], w: 0.6,
		logs: [["Surveyor Pike", "We took the wreck apart in {room}. One seat, and a log with nine entries in it, one for each day of the flight. All nine are the same word: No. The pilot was still breathing. I want it on record that some of us said to leave the hatch shut."]],
		play(s, tell) {
			const at = s.spot(undefined, middle(s.r)); if (!at) return tell(null);
			for (const k of ["debris", "debris", "glass", "scorch", "debris", "implant"] as RemainsKind[]) lay(s, k, near(s, at, 3));
			tell(near(s, at)); give(s, { kind: "override" }, near(s, at, 3)); const who = s.spot(p => steps(p, at) >= 3); if (who) s.enemy("robot", who, head(who, at));
		},
	},
	nurse: {
		rooms: ["Ward A", "Nurse Post", "Dispensary", "Animal House"], size: 32, decks: [4, 2, 5], w: 0.8,
		logs: [["Nurse Ivo", "They let me change their bandages. They hold out their arms for it. If I stop too soon, they hold them out again. I have run out of bandages, and I am using the curtains now."]],
		play(s, tell) {
			const mid = middle(s.r), ivo = body(s, mid); if (!ivo) return tell(null);
			for (const at of ring(s, ivo, 2, 3)) s.enemy("trooper", at, head(at, ivo)).trance = true;
			around(s, ivo, ["papers", "papers"]); tell(s.spot(undefined, entry(s))); give(s, { kind: "med" }, near(s, ivo, 1)); give(s, { kind: "med" }, near(s, ivo, 1));
		},
	},
	pet: {
		size: 20, decks: [4, 5, 6], w: 0.7,
		logs: [["Dockhand Bram", "The little repair drone in {room}, that's Biscuit. Don't shoot Biscuit. It doesn't like noise and it likes having people about, same as my old dog did. It's mended my radio four times. There was never anything wrong with the radio, but you don't tell it that."]],
		play(s, tell) { const at = s.spot(undefined, middle(s.r)); if (!at) return tell(null); s.enemy("mender", at, 4); around(s, at, ["debris", "debris"]); tell(s.spot(undefined, entry(s))); give(s, { kind: "cell" }, near(s, at)); },
	},
	wager: {
		size: 24, w: 0.8,
		logs: [["Armourer Tull", "We played for the last grenades. Whoever won had to go out there and use them. I have never seen four people try so hard to lose. We are all still sitting here, so nobody has won yet."]],
		play(s, tell) {
			const mid = middle(s.r);
			for (const at of ring(s, mid, 1, 3)) lay(s, "body", at, head(at, mid));
			around(s, mid, ["bottle", "papers", "bottle"]); tell(near(s, mid, 3)); give(s, { kind: "grenade", id: "frag", n: 2 }, near(s, mid)); give(s, { kind: "grenade", id: "emp", n: 1 }, near(s, mid, 3));
			const who = s.spot(p => steps(p, mid) >= 3); if (who) s.enemy("skitter", who, s.rng.int(8) as Dir);
		},
	},
	blackout: {
		size: 34, w: 0.7, decks: [3, 4, 5, 6],
		logs: [["Tech Okoro", "One pulse. Seven by seven. Every machine in {room} stood still, and so did the pump in Joost's chest. Nobody told me about the pump. The other pulses are on the floor. You take them. I can't."]],
		play(s, tell) {
			const mid = middle(s.r), joost = lay(s, "body", s.spot(undefined, mid)); if (!joost) return tell(null);
			for (const at of ring(s, joost, 3, 3)) s.stand("robot", at, s.rng.int(8) as Dir);
			tell(near(s, joost)); give(s, { kind: "grenade", id: "emp", n: 2 }, near(s, joost));
		},
	},
	smokers: {
		size: 20, w: 0.8, calm: true,
		logs: [["Dockhand Bram", "Cameras can't see through smoke, so we smoke. You get yourself a crate of the grey cans, you put a chair against the door, and that's eight minutes when nobody on this station knows where you are. Last time I had a sandwich. Cheese, if you're asking."]],
		play(s, tell) { const at = s.spot(undefined, deepest(s)); if (!at) return; tell(at); around(s, at, ["bottle", "papers"]); give(s, { kind: "grenade", id: "smoke", n: 2 }, near(s, at)); },
	},
	captain: {
		size: 34, w: 0.6, decks: [1, 2, 4, 6],
		logs: [["Guard Ruiz", "The sergeant is one of them now. He still stands guard over the room his men died in, and he still salutes. I saluted back before I could think. He let me go. I do not believe he will do it twice."]],
		play(s, tell) {
			const far = deepest(s), at = s.spot(undefined, far); if (!at) return tell(null);
			s.enemy("trooper", at, head(at, entry(s)), true).trance = true;
			for (let i = 0; i < 3; i++) lay(s, "body", near(s, at, 3), 4);
			around(s, at, ["gun", "casings"]); tell(s.elsewhere()); give(s, { kind: "shells" }, near(s, at)); give(s, { kind: "plate" }, near(s, at, 1));
		},
	},
	letters: {
		size: 18, calm: true,
		logs: [["Tape clerk Ottilie", "The post still comes in from Kestrel Base, sixteen days late, as ever. I print it and put it in heaps, by name. The tallest heap is for a pilot who is not on any of our lists. The same question is in every letter: have you got the crate back?"],
			["Porter Anselm", "I read my wife's letters aloud in the evening. The others come and stand at the door and listen. I do not think they follow the words any more, but they leave when I stop, and nobody has been hurt so far."]],
		play(s, tell) { const at = s.spot(undefined, middle(s.r)); if (!at) return; tell(at); around(s, at, ["papers", "papers", "papers", "papers"]); give(s, { kind: s.rng.pick(["med", "shells", "cell"]) }, near(s, at, 3)); },
	},
	hoard: {
		size: 0,
		logs: [["Quartermaster Lund", "Inventory, day nine. Doors: one, holding. Food: for a year. Air: less than yesterday, and yesterday less than the day before. Somebody calm is shutting it. Remarks: I should have shared."]],
		play(s, tell) {
			const lund = lay(s, "body", s.spot(undefined, deepest(s)));
			if (!lund) return;
			around(s, lund, ["papers", "bottle", "bottle"]);
			tell(s.spot(p => steps(p, lund) <= 2, lund));
			for (const kind of ["med", "med", "shells", "cell"]) give(s, { kind }, s.spot(p => steps(p, lund) <= 4, lund));
		},
	},
};
/** What does not hang on a place: the world, and what people had found out. A few of these come up in each station, on any deck. */
export const LORE: [who: string, text: string][] = [
	["Surveyor Pike", "The planet below has no name, only a number, and the company will not have it said over the radio. The first crew called it Mother. They stopped, and nobody wrote down why."],
	["Dr. Halloran", "Batch nine, side effects as reported. One: sound sleep. Two: good appetite. Three: no quarrels. Control group: requested. Refused by the Overseer, as cruel to the control group."],
	["Clerk Rosalind", "Population of this station by the books: two hundred and twelve. By the number of meals: two hundred and twelve. By the number of people who answer when I say good morning: nine."],
	["Night watch Pell", "On nights you hear the decks tick as they cool. Lately they tick in time."],
	["Porter Anselm", "A child's drawing came up with the freight. The station, seven boxes, and a big face behind it with its mouth open. We have no children here. It was addressed to the crew."],
	["Rigger Tove", "I was outside today. Beautiful. Then I saw that all the lit windows were flashing together, very slowly, like something breathing. I came in by the other lock."],
	["Cook Anton", "They do not eat, but they come and sit at the tables at noon. I lay the places. You cannot just let people sit in front of nothing."],
	["Gardener Ilse", "Good morning, my dears. You grow toward the lamps, as you should. Only you up there by the ceiling, you've turned round again. That's where the Signal Deck is. We'll leave you as you are."],
	["Guard Ferreira", "New order: we are no longer to say zombie, monster or husk. The approved word is colleague."],
	["Barber Nils", "You can tell from the hair. It goes on growing, but all at one length, on all of them. I have not had an honest customer in weeks."],
	["Tech Okoro", "Measured the hum. At night, with the door taped up. A little below the lowest key on a piano, not quite steady. Slow it down and there are gaps in it. I think they're commas. You didn't get this from me."],
	["Dockhand Bram", "There's a bonus for every week without an accident, and that's three running now, which we've never had, not once in all my years. It's the ones who hum. They don't slip, they don't drop things, they're never in a hurry. So I've got money for once, and I went and bought a second lock for my door."],
	["Dr. Halloran", "Night eleven. Corridor. Door. Light under the door. The same dream in all staff. I had not meant to count myself."],
	["Shift Lead Abara", "I asked the reactor for a report and got a poem. It was not bad. I have asked for no more reports."],
	["Listener Farid", "There is a second voice in the signal. Very faint, and only since the wreck came in. The first one asks something and stops. The second one says: No. It comes from bed four, in quarantine, and the pilot is asleep."],
	["Overseer Marr", "People ask me if I am not afraid. Of what? I was alone in a room with forty people every day of my life. That is what I was afraid of."],
];
/** How Marr came to be what he is, in order. Three of them in each station, the earlier ones on the earlier decks. */
export const MARR_LOGS: [who: string, text: string][] = [
	["Overseer Marr", "Relay Four, day 212. One man, one antenna, one chair. The supply boat is late again. I have begun to whistle while I work, so that there is somebody in the room."],
	["Overseer Marr", "Relay Four, day 340. Last night I whistled the first half of a tune and stopped, because I was tired. Something in the headphones finished it."],
	["Overseer Marr", "They fetched me home after two years and gave me a dinner. Forty people, all of them kind, each one shut up in his own head. I whistled the first half, very quietly. Nobody knew that it was a question."],
	["Overseer Marr", "They asked me why anybody would want this station. I said that I liked the view. It has the largest antenna the company ever built, and on my first night here I sat down under it and whistled."],
	["Overseer Marr", "I took nine kilos out of the crate and put the seal back. I am not a thief. I have not kept any of it. I have given it all away."],
];
/** Three people who found out what can be done with a grenade besides throwing it. In half of the stations one of them tells. */
export const TRAP_LOGS: [who: string, text: string][] = [
	["Sapper Idris", "You can throw a grenade. I would rather leave it. Aim it at your own feet and it stays there, and waits. It never goes off under you, only under them. So put it in a doorway, walk away, and let them follow."],
	["Guard Ruiz", "One of them does nothing to a big loader. So I left three on the floor behind me as I ran, one beside the other, and it came after me. The first took the other two with it. We are still finding pieces of loader."],
	["Cleaner Odile", "Somebody leaves grenades lying about on the floor. I picked one up, looked at it, and put it down again by my feet. It clicked. I went for my broom, and when I came round the corner, so did one of them. I need a bigger broom."],
];
/** Found on another deck, while there is still time to wonder what became of him. */
export const HOARD_PLAN: [string, string] = ["Quartermaster Lund", "Transfer note. From: all stores. To: the vault by {place}. Medkits and shells, complete. Orange cards still in circulation: one, mine. I shall go in tonight, lock it, and wait until they come for us. Forgive me, all of you."];

/** What the ones who live in a room leave lying about. */
export function litter(rng: Rng, l: Level, who: ActorKind[], spot: () => Pos | null) {
	const beasts = who.some(k => k === "crawler" || k === "skitter" || k === "stalker" || k === "spitter" || k === "queen"), machines = who.some(k => k === "brute" || k === "robot" || k === "controller" || k === "bomb");
	const kinds: RemainsKind[] = beasts ? ["bones", "blood", "bones"] : machines ? ["debris", "scorch", "debris"] : who.length ? ["papers", "bottle", "blood"] : ["papers"];
	for (let n = rng.int(who.length ? 4 : 2); n > 0; n--) { const at = spot(); if (at && l.tiles[idx(l, at.x, at.y)] === FLOOR) (l.remains ??= []).push({ x: at.x, y: at.y, kind: rng.pick(kinds), dir: rng.int(8) as Dir }); }
}
