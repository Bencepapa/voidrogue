export type Color = "red" | "blue";
export type Dir = 0 | 1 | 2 | 3 | 4 | 5 | 6 | 7;
/** N, NE, E, SE, S, SW, W, NW */
export const DIRS: readonly (readonly [number, number])[] = [[0, -1], [1, -1], [1, 0], [1, 1], [0, 1], [-1, 1], [-1, 0], [-1, -1]];

export const WALL = 0, FLOOR = 1, DOOR = 2, LIFT = 3;

export interface Pos { x: number; y: number }
export interface Room extends Pos { id: number; w: number; h: number; name: string; zone: number }
/** open: turns until the door shuts by itself (0 = shut) */
export interface Door extends Pos { open: number; lock: Color | null }
export type CoverKind = "crate" | "barrier" | "barrel";
export interface Cover extends Pos { kind: CoverKind; hp: number; max: number }

export type WeaponId = "pistol" | "shotgun" | "laser";
export type WareId = "aegis" | "surge";
export type Item = Pos & (
	| { kind: "card"; color: Color }
	| { kind: "weapon"; id: WeaponId; mk: number }
	| { kind: "ware"; id: WareId }
	| { kind: "med" } | { kind: "shells" } | { kind: "cell" }
	| { kind: "log"; title: string; text: string; clue: Clue | null });

export type ActorKind = "skitter" | "trooper" | "brute" | "turret" | "camera";
export interface Actor extends Pos {
	id: number; kind: ActorKind; hp: number; max: number; dir: Dir;
	/** idle: unaware · hunt: knows where you were · aim: shoots next turn · move: takes a new position · cool: overheated · off */
	state: "idle" | "hunt" | "aim" | "move" | "cool" | "off";
	t: number; goal: Pos | null; home: Dir;
}
export interface Clue { color: Color; card: string; door: string }
/** what the crew log knows about one lock, from logs and from your own eyes */
export interface Fact { color: Color; card: string | null; door: string | null; have: boolean; opened: boolean }
export interface Stripe { to: string; color: string; path: number[] }
export interface Level {
	w: number; h: number; name: string; next: string; prev: string;
	tiles: number[]; rooms: Room[]; roomAt: number[]; doors: Door[]; cover: Cover[]; items: Item[]; actors: Actor[];
	/** doors a brute tore out: where, and which way the pieces flew */
	broken?: (Pos & { dir: Dir })[];
	stripes: Stripe[]; start: Pos; exit: Pos; terminal: Pos & { used: boolean };
}
export interface Weapon { id: WeaponId; mk: number; ammo: number }
export interface Player extends Pos {
	hp: number; maxHp: number; shield: number; maxShield: number; energy: number; maxEnergy: number;
	weapons: Weapon[]; hand: number; wares: WareId[]; on: WareId | null; cards: Color[];
	moved: boolean; dir: Dir;
	/** turns since the last hit; turns until the laser gets a charge back */
	calm: number; calmLaser: number;
}
export interface Msg { turn: number; text: string; tone: "info" | "good" | "bad" | "warn" }
export type Ev =
	| { type: "shot"; from: Pos; to: Pos; by: "pistol" | "shotgun" | "laser" | "enemy"; delay: number }
	| { type: "float"; at: Pos; text: string; tone: "hurt" | "shield" | "block" | "hit" | "info"; delay: number }
	| { type: "boom"; at: Pos; r: number; delay: number }
	| { type: "alarm" } | { type: "deck" };
export interface Game {
	seed: number; rng: number; deck: number; turn: number; level: Level; p: Player; facts: Fact[]; logs: { title: string; text: string; deck: string }[];
	explored: number[]; vis: number[]; alarm: number; alarms: number; suspicion: number; half: boolean; nextId: number;
	msgs: Msg[]; events: Ev[]; over: "" | "dead" | "won"; killer: string; kills: number;
}
export type Action =
	| { type: "move"; dx: number; dy: number } | { type: "wait" } | { type: "fire"; x: number; y: number }
	| { type: "weapon"; i: number } | { type: "ware"; id: WareId };
