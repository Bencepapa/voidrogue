/** What the player has set. It belongs to the device, not to a game. */
export interface Settings {
	/** how steeply the 3D view looks down, in degrees */
	tilt: number;
	/** how high the walls stand in 3D: all one panel, higher in the big halls, or higher wherever nothing lies behind */
	walls: "low" | "halls" | "high";
	/** when the camera goes back to the hero: when you walk and nobody is in sight, or after every turn */
	camera: "stay" | "return";
	/** the panel about an enemy: all of it, not only the numbers */
	details: boolean;
	/** what tells an enemy from the dark: a ring at its feet, a bright outline */
	rings: boolean; outlines: boolean;
	/** the state of furniture: bars, and what a shot would do to it */
	wear: boolean;
	/** how fast short ways are walked: 1 slow to 5 quick */
	pace: number;
	/** a fisheye lens, 0 (none) to 10; the lamps of dark decks glow */
	fisheye: number; glow: boolean;
	/** on a phone: the whole screen, from the first tap on */
	full: boolean;
	/** of the next new game: 1 normal, 2 hard, 3 nightmare, 4 the choir (once a nightmare is won) */
	hard: 1 | 2 | 3 | 4;
	/** how loud, 0 (off) to 10 */
	sound: number; music: number;
	/** how much rooms and corridors ring, 0 (not at all) to 10 */
	echo: number;
	/** recorded effects, not the made ones */
	real: boolean;
}
export const TILTS = { min: 45, max: 65, step: 5 };
const DEFAULTS: Settings = { tilt: 45, walls: "halls", camera: "stay", details: false, rings: true, outlines: true, wear: false, pace: 3, fisheye: 0, glow: true, full: true, hard: 1, sound: 8, music: 6, echo: 6, real: true };

/** What was stored, as far as it makes sense. */
export function readSettings(raw: string | null): Settings {
	let was: Partial<Settings> = {};
	try { was = JSON.parse(raw ?? "{}") as Partial<Settings> ?? {}; } catch { /* not ours */ }
	const one = <T>(v: T | undefined, all: readonly T[], or: T) => all.includes(v as T) ? v as T : or;
	const loud = (v: unknown, or: number) => typeof v === "number" && v >= 0 && v <= 10 ? v : or;
	return {
		tilt: typeof was.tilt === "number" && was.tilt >= TILTS.min && was.tilt <= TILTS.max ? was.tilt : DEFAULTS.tilt,
		walls: one(was.walls, ["low", "halls", "high"], DEFAULTS.walls), camera: one(was.camera, ["stay", "return"], DEFAULTS.camera), details: was.details === true, rings: was.rings !== false, outlines: was.outlines !== false, wear: was.wear === true, pace: one(was.pace, [1, 2, 3, 4, 5], DEFAULTS.pace), fisheye: loud(was.fisheye, DEFAULTS.fisheye), glow: was.glow !== false, hard: one(was.hard, [1, 2, 3, 4], DEFAULTS.hard),
		full: was.full !== false, real: was.real !== false, sound: loud(was.sound, DEFAULTS.sound), music: loud(was.music, DEFAULTS.music), echo: loud(was.echo, DEFAULTS.echo),
	};
}
