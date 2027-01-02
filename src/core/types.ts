export type Color = "red" | "blue" | "green" | "violet" | "white" | "orange";
export type Dir = 0 | 1 | 2 | 3 | 4 | 5 | 6 | 7;
/** N, NE, E, SE, S, SW, W, NW */
export const DIRS: readonly (readonly [number, number])[] = [[0, -1], [1, -1], [1, 0], [1, 1], [0, 1], [-1, 1], [-1, 0], [-1, -1]];

export const WALL = 0, FLOOR = 1, DOOR = 2, LIFT = 3;

export interface Pos { x: number; y: number }
export interface Room extends Pos { id: number; w: number; h: number; name: string; zone: number }
/** A sunken floor in the middle of a room. The only ways in and out are its ladders: each stands in a cell of the pit, `dir` is the side it goes up. */
export interface Pit extends Pos { w: number; h: number; ladders: (Pos & { dir: Dir })[]; /** how deep, if deeper than usual */ deep?: number }
/** open: turns until the door shuts by itself (0 = shut) */
export interface Door extends Pos { open: number; lock: Color | null; /** shut by the deck itself, because something alien is in the room with you */ sealed?: true; /** an EMP burnt its lock out: the deck cannot shut it any more */ dead?: true; /** of a lift or the lifeboat: nobody tears it out */ lift?: true; /** one half of the door of a freight lift */ wide?: true; /** you see through it when it is shut (the glass cabin) */ clear?: true; /** shut by the works of its room, until they are done */ works?: true; /** you welded it shut: what it still stands, and the turn you did it */ weld?: number; since?: number; /** one of them went through last: it stays open for those right behind him, who may not know how to open it */ held?: true }
export type FurnitureKind = "bed" | "bunk" | "wheelchair" | "counter" | "cabinet" | "locker" | "tank" | "bench" | "desk" | "table" | "shelf" | "kitchen" | "rack" | "planter" | "seat" | "pallet" | "generator" | "fountain" | "plant";
export type CoverKind = "crate" | "barrier" | "barrel" | /** three on one pallet */ "barrels" | "transformer" | "fueltank" | "pillar" | "container" | /** a ship in its hangar; what holds one to the floor */ "ship" | "clamp" | /** a turret, as what you can hide behind: never in a level's list */ "sentry" | FurnitureKind;
/** dir: the way its front looks. fixed: bolted down, it takes no harm */
export interface Cover extends Pos { kind: CoverKind; hp: number; max: number; /** a specimen tank you stand near to */ near?: true; dir?: Dir; fixed?: true; /** what is in it, until somebody opens or breaks it; stash: a lot, and nothing shows that it is there */ loot?: Find[]; stash?: true; /** on fire, for so many turns more */ lit?: number; /** a generator that takes more than it can: turns until it blows up, and how often its wheel has been turned; tried: it has had its chance */ over?: number; hand?: number; tried?: true; /** a fuel tank with a hole: the cells it will still run into, next ones first; none left: it is empty */ leak?: Pos[]; /** bolted down, and nothing left in it to burn */ burnt?: true }
/** A thick fuel pipe along a wall: the floor cells it runs over, and on which side of them the wall is. Shot, it sprays into the room for a while, once. */
export interface Pipe { cells: Pos[]; side: 0 | 2 | 6; /** where it was hit, and the turns it still runs */ hole?: Pos; t?: number; /** what comes out burns */ lit?: true }
export type WorksKind = "wash" | "burner" | "purge" | "spores" | "rain" | "echo" | "mirror" | "gate" | "crane" | "bay" | "fumes" | "pane";
/** A room that does something itself (see works.ts). t: the turns until it goes on, or how often it has blown. now: the burst that was on just now */
export interface Works { kind: WorksKind; room: number; state: "idle" | "warn" | "on" | "rest"; t: number; /** the burner's timer is stuck */ auto?: true; /** the wash has had you; the fumes have been let off */ done?: true; /** what they guard: they come once it is taken */ prize?: Pos; /** you have got hold of something since the door opened */ held?: true; /** its switches: cells of the upper wall */ levers: Pos[]; /** the big window: how often it has cracked, and the turn when it last did; the door of the cabin beside it, which holds; where he lies who gets up again */ cracks?: number; cracked?: number; cabin?: Pos; body?: Pos & { id: number }; now?: number; /** who stands in the gate */ through?: number; /** puffballs that have not burst yet, and those that have */ caps?: Pos[]; torn?: Pos[]; /** the room where the echo comes out */ other?: number; /** the gate: its cell, the box beside it, and what you have left in there */ gate?: Pos; box?: Pos; kept?: { weapons: Weapon[]; grenades: Partial<Record<GrenadeId, number>> }; /** the crane: where it lets go, and where the container lies */ mark?: Pos; load?: Pos; /** a hangar: the cells of its upper wall that open to space (bay.ts) */ mouth?: Pos & { w: number; /** in the right (2) or the left wall (6), downward from x, y; else in the upper one; in the lower one (4: the big window) */ side?: 2 | 4 | 6 }; /** its shutter is jammed open, for good */ gaping?: true; /** its panel wants this card */ card?: Color; /** the Overseer has been at its panel; "on": it was he who opened it this time */ his?: "on" | "done" }
export type ChairKind = "swivel" | "stool";
/** What lies about and is in nobody's way. */
export type RemainsKind = "body" | "husk" | "bones" | "blood" | "gun" | "casings" | "debris" | "scorch" | "papers" | "glass" | "bottle" | "implant" | "vent" | "vent_open" | "vent_shut" | "lantern" | "torch" | "case";
/** Somebody who fell in the game (`remains` are those who were dead before). */
export interface Fallen extends Pos { id: number; kind: ActorKind; dir: Dir; elite?: true }
/** crater: something blew up; burn: something burnt down; chips: what is left of a thing that was shot to pieces. of: the cover that stood there. size: in cells */
export interface Mark extends Pos { kind: "crater" | "burn" | "chips"; size: number; of?: CoverKind }
export interface Remains extends Pos { kind: RemainsKind; dir: Dir }
/** Something waits behind the gratings of a room until you come near a place. heard: you have been in the room */
export interface Trap extends Pos { room: number; vents: Pos[]; kind: ActorKind; n: number; heard?: true; sprung?: true; /** turns more in which others may come out of it (hard) */ more?: number; /** one loose grating: you never know (n may be 0) */ duct?: true; /** you are beside it now; the turn when something last went through it; the turn when a shot bent its grating shut */ near?: true; last?: number; shut?: number; /** no nest behind it: nobody comes after the first */ few?: true }

/** hands: what is left when you have put everything else away */
export type WeaponId = "hands" | "pistol" | "shotgun" | "laser";
export type GrenadeId = "frag" | "emp" | "smoke" | "napalm";
/** Grenades set on the floor of one cell. They go off together. */
export interface Mine extends Pos { ids: GrenadeId[] }
export type WareId = "aegis" | "surge";
export type Item = Pos & Find;
export type Find =
	| { kind: "card"; color: Color }
	| { kind: "weapon"; id: WeaponId; mk: number }
	| { kind: "ware"; id: WareId }
	| { kind: "grenade"; id: GrenadeId; n: number }
	| { kind: "plate" } | { kind: "override" } | { kind: "med" } | { kind: "shells"; /** what is left of a packet, if it is not whole */ n?: number } | { kind: "cell" }
	| { kind: "log"; title: string; text: string; clue: Clue | null };

export type ActorKind = "crawler" | "skitter" | "stalker" | "spitter" | "trooper" | "rewired" | "queen" | "egg" | "cantor" | "controller" | "overseer" | "brute" | "robot" | "bomb" | "mender" | "cleaner" | "turret" | "camera" | "diver" | "revenant";
export interface Actor extends Pos {
	id: number; kind: ActorKind; hp: number; max: number; dir: Dir; /** was thrown back, and does nothing this turn */ reels?: true;
	/** idle: unaware · hunt: knows where you were · aim: shoots next turn · move: takes a new position · cool: overheated · off */
	state: "idle" | "hunt" | "aim" | "move" | "cool" | "off";
	t: number; goal: Pos | null; home: Dir;
	/** a stronger one of its kind; the cell it is about to spit at or leap to */
	elite?: true; mark?: Pos;
	/** stands and stares until it is touched, shot at, or you come right beside it */
	trance?: true; /** the Overseer at the door of the glass cabin: how often he has knocked */ knocks?: number; /** he stands, and nothing wakes him any more */ still?: true;
	/** a sentry that works for you */
	ally?: true;
	/** the Overseer behind the glass of a hangar: he only comes to its panel, and goes. back: he has been there; from: the door he came by */
	visit?: { from: Pos; back?: true; /** the hangar */ to?: number; /** he who stands at his own desk meanwhile does not */ own?: Actor };
	/** a robot in store: off until something starts it */
	dormant?: true;
	/** a rewired husk that fell: turns until its implant starts it again; it does so once (and a robot is put together again only once) */
	down?: number; again?: true;
	/** it only looks dead: it waits until you are beside it, and gets up a little later */
	feign?: true;
	/** how often the Overseer has called for help in his room; the alarm he gave when he saw you: when he last sent the lift, and how often */
	calls?: number; rang?: { at: number; n: number };
	/** the shield he wears: what is left of it, what it holds, and when something last hit him. broke: at half his health he fell back into smoke, and for so many turns he still goes */
	/** a sergeant has one grenade: it is gone */
	threw?: true;
	/** the turn in which something last hurt it */
	stung?: number;
	/** a stronger one has left what it carried */
	robbed?: true;
	/** has found somebody dead, and minds nothing else until you are close */
	busy?: true;
	guard?: { n: number; most: number; hit: number }; broke?: number;
	/** where it was before its last step; the door it makes for, to come at you from another side; its goal when it decided that */
	was?: Pos; via?: Pos; went?: Pos;
	/** turns it stands still, after an EMP or in the cold; frozen: it was the cold. chill: how long it has been in it */
	stun?: number; frozen?: true; chill?: number; /** in a vacuum: what it holds on to */ grip?: Pos;
}
export interface Place { room: string; deck: number }
export interface Clue { color: Color; card: Place; door: Place }
/** what the crew log knows about one lock, from logs and from your own eyes */
export interface Fact { color: Color; card: Place | null; doors: Place[]; have: boolean; opened: boolean }
export interface Stripe { to: string; color: string; path: number[]; /** its place beside the others; all the ways to lifts share one */ lane: number }
export interface Lift extends Pos { to: number; name: string; /** leads there, and not back */ oneway?: true }
export interface Level {
	w: number; h: number; name: string; danger: number;
	tiles: number[]; rooms: Room[]; roomAt: number[]; doors: Door[]; cover: Cover[]; items: Item[]; actors: Actor[];
	/** the lamps are out */ dark?: true; /** smoke: nobody sees far */ smoke?: true; /** its doors shut you in with what is alien */ seal?: true; /** floor that burns, for good */ fires?: Pos[]; pit?: Pit; /** more of them, all as deep as the first */ pits?: Pit[]; /** ships in hangars: which, where the middle of each is, which way its nose points, and how long it is */ ships?: { kind: "wreck" | "marr" | "liner"; x: number; y: number; dir: 0 | 2 | 6; long: number }[]; /** where you get into one */ hatches?: (Pos & { ship: "marr" | "liner" })[]; /** the places for liners, by the letters of their gates: the middle of each */ berths?: (Pos & { letter: string })[]; /** cells of a wall that are glass: you see through them, and that is all */ glass?: Pos[]; /** hatched floor: where the fuel is kept */ pads?: { x: number; y: number; w: number; h: number }[]; /** generators that overloaded here */ surges?: number; /** the turn a fuel tank blew up last */ blown?: number;
	/** doors a brute tore out: where, and which way the pieces flew */
	/** from Hard on: robots that were shot, and how many turns a repair drone has worked on each */ wrecks?: { a: Actor; t: number; /** it has begun: the turns count from the next one on */ begun?: true }[];
	/** how often something came out of a grating you had already passed */ lurks?: number; /** when a specimen tank last burst by itself */ stirred?: number;
	/** boxes on the upper walls (the cell of the wall) that let off a charge when something hits them, once */ fuses?: (Pos & { out?: true })[]; broken?: (Pos & { dir: Dir })[]; alarms?: number; /** they are in the lift: turns until it opens, who, and where they will look for you */ coming?: { t: number; who: ActorKind[]; goal: Pos }; /** turns until the next ones come up in a lift (hard) */ visit?: number; /** acid on the floor, and for how long */ pools?: (Pos & { t: number; /** burning, not acid */ fire?: true })[]; /** fuel on the floor, until something sets fire to it */ spills?: Pos[]; pipes?: Pipe[];
	/** cameras and sentries that burnt out: thin smoke, for so many turns more */ smoulder?: (Pos & { t: number; up: number })[];
	/** smoke of a grenade, cell by cell */ clouds?: (Pos & { t: number })[]; mines?: Mine[];
	/** what you can walk over */ chairs?: (Pos & { kind: ChairKind; dir: Dir })[]; remains?: Remains[]; traps?: Trap[];
	/** those that fell here, and lie here */ fallen?: Fallen[]; /** what fire and force have left on the floor */ marks?: Mark[];
	/** grenades of theirs that lie there: turns until they go off */ live?: (Pos & { t: number })[];
	works?: Works[];
	/** puddles (water.ts) */ wet?: (Pos & { size: number; seed: number })[];
	/** the room where the crew had its party, by number: the lamps are out there, and a ball of mirrors turns */ disco?: number;
	/** the departure gates: the wall behind each, and what its board says; only one has a door */ gates?: (Pos & { letter: string; state: "DELAYED" | "CANCELLED" | "BOARDING" })[];
	/** the stories told on this deck (see scenes.ts) */ tales?: string[];
	stripes: Stripe[]; start: Pos; lifts: Lift[]; pod: Pos | null; terminal: Pos & { used: boolean };
}
export interface Weapon { id: WeaponId; mk: number; ammo: number }
export interface Player extends Pos {
	hp: number; maxHp: number; shield: number; maxShield: number; energy: number; maxEnergy: number;
	weapons: Weapon[]; hand: number; wares: WareId[]; /** those that are on */ on: WareId[]; cards: Color[]; /** boxes that turn a sentry round */ overrides?: number; grenades?: Partial<Record<GrenadeId, number>>;
	moved: boolean; dir: Dir;
	/** turns since the last hit; turns until the laser gets a charge back */
	calm: number; calmLaser: number;
	/** Aegis came on by itself, and goes off by itself; you switched something off, so it stays off for this fight */
	auto?: boolean; hold?: boolean;
	/** in a vacuum: what you hold on to */
	grip?: Pos;
	/** this turn there was no air where you are */
	breath?: true;
}
export interface Msg { turn: number; text: string; tone: "info" | "good" | "bad" | "warn" }
export type Ev =
	| { type: "shot"; from: Pos; to: Pos; /** of a laser between mirrors: all the corners of its way */ path?: [number, number][]; /** of your own weapon: which make */ mk?: number; by: WeaponId | "enemy" | "acid" | /** out of the barrels of husks and sentries; of a sentry that is yours */ "bullet" | "ally"; delay: number }
	| { type: "float"; at: Pos; text: string; tone: "hurt" | "shield" | "block" | "hit" | "info"; delay: number; /** ms it stays, if longer than usual */ hold?: number }
	| { type: "toss"; id: GrenadeId; from: Pos; to: Pos; delay: number }
	| { type: "boom"; at: Pos; r: number; delay: number; /** audiovisual intensity when it differs from the effect radius */ strength?: number; /** what is not fire: two of the grenades, the Overseer's signal, and somebody of flesh who falls */ hue?: "emp" | "smoke" | "signal" | "flesh" }
	| { type: "impact"; at: Pos; delay: number; kind: "door" | "charge" | "ram" }
	/** what a hit knocks off cover (or a door). of: what it is; heavy: a lot of it */
	| { type: "dust"; at: Pos; from: Pos; hard: boolean; of?: CoverKind; heavy?: true; delay: number }
	/** goes out into space; delay below 0: is only gone */
	| { type: "gone"; at: Pos; to: Pos; id?: number; of?: ActorKind | CoverKind | ChairKind | RemainsKind; delay: number }
	| { type: "alarm" } | { type: "deck" }
	/** only to be heard */
	| { type: "cue"; what: Cue; at: Pos; kind?: ActorKind };
export type Cue = "door" | "seen" | "pickup" | "card" | "log" | "page" | "call" | "unlock" | "locked" | "strike" | "bite" | "notice" | "aim" | "beep" | "scratch" | "vent" | "off" | "shield" | "roll" | "wake" | "hum" | "console" | "mend" | "rustle" | "seal" | "shriek" | "ally" | "set" | "burn" | "leak" | "voice" | "tannoy" | "bell" | "weld" | "bang" | "splash" | "klaxon" | "gas" | "switch" | "pop" | "rain" | "echo" | "freeze" | "shatter";
export type Hardness = 0 | 1 | 2 | 3;
/** What is told at the end. */
export interface Tally { steps: number; shots: Partial<Record<WeaponId, number>>; thrown: number; dealt: number; lost: number; shield: number; by: Record<string, number>; fell: Partial<Record<ActorKind, number>>; alarms: number; welds: number; picked: number; decks: number[]; /** seconds at the game */ time: number }
export interface Game {
	seed: number; rng: number; deck: number; turn: number; level: Level;
	/** the other decks as you left them (null: the one you are on), and when that was (-1: never seen) */
	decks: ({ level: Level; explored: number[] } | null)[]; left: number[]; p: Player; facts: Fact[]; logs: { title: string; text: string; deck: string; /** not found but heard: the Overseer, and by which way */ way?: "head" | "speaker" | "face"; /** you have marked it */ star?: true; /** the turn it was found */ at?: number }[];
	explored: number[]; vis: number[]; alarm: number; suspicion: number; half: boolean; nextId: number;
	/** you have fired in this turn */ fired?: boolean; /** where you have dug yourself in, and for how many turns they have known it */ sat?: Pos & { n: number };
	/** beyond a nightmare (hard is 3 then): the troopers get up again as well, most decks are dark, and he leaves you no peace */ choir?: true;
	/** the cold is in your joints: the next step is a slow one */ chill?: boolean; /** counted for the end */ tally?: Tally; /** what you know of each card, as you have last looked at it */ noted?: Record<string, string>; /** lines of his from your earlier games: he says others first */ heard?: string[]; /** secrets you have come upon, in this game or an earlier one (secrets.ts) */ found?: string[];
	msgs: Msg[]; events: Ev[]; over: "" | "dead" | "won"; killer: string; /** he went with you: neither of you gets away */ both?: true; /** a husk has let you by */ polite?: true; /** the ship you left in, if it was not the lifeboat of old */ ship?: "marr" | "liner"; /** the hit you died of: by whom, as it stands in a sentence, what you still had, and what it did */ last?: { who: string; hp: number; shield: number; dmg: number }; kills: number; /** generators shut down by hand */ saved?: number; /** the Overseer: what he has said and done, how long he keeps quiet, and what he is about to do */ marr?: { said: string[]; quiet: number; /** what he will keep to himself in this game has been drawn */ drawn?: true; /** the lines you have heard */ lines?: string[]; now?: { deed: "help" | "offer"; t: number; room: number; still: number } }; /** 0 calm, 1 normal, 2 hard, 3 nightmare */ hard?: Hardness;
}
export type Action =
	| { type: "move"; dx: number; dy: number } | { type: "wait" } | { type: "fire"; x: number; y: number }
	| { type: "lift" } | { type: "weapon"; i: number } | { type: "ware"; id: WareId }
	/** at your own feet: set as a trap */
	| { type: "throw"; id: GrenadeId; x: number; y: number }
	/** from beside its panel: the container comes down there next turn */
	| { type: "crane"; x: number; y: number };
