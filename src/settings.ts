/** What the player has set. It belongs to the device, not to a game. */
export interface Settings {
	/** how steeply the 3D view looks down, in degrees */
	tilt: number;
	/** what to do next, at the top */
	goal: boolean;
	/** the panel about an enemy: all of it, not only the numbers */
	details: boolean;
	/** what tells an enemy from the dark: a ring at its feet, a bright outline (never on Nightmare, see `seen` in main.ts) */
	rings: boolean; outlines: boolean;
	/** how fast short ways are walked: 1 slow to 5 quick */
	pace: number;
	/** a fisheye lens, 0 (none) to 10; the lamps of dark decks glow */
	fisheye: number; glow: boolean;
	/** how many pixels are drawn, 1 to 3; smoke in several layers; floors that mirror the room */
	sharp: 1 | 2 | 3; fog: boolean; mirror: boolean;
	/** walls and floors with real bumps, not only their shading */
	relief: boolean;
	/** light from behind along the outline of figures */
	rim: boolean;
	/** blood where somebody is shot, and what lies about */
	blood: boolean;
	/** which settings these are: before 1, phones had the smoke in all its layers without being asked */
	rev: 1;
	/** hot air trembles over fires, and round an explosion */
	heat: boolean;
	/** on a phone: the whole screen, from the first tap on */
	full: boolean;
	/** of the next new game: 0 calm (once ten games are lost and none won), 1 normal, 2 hard, 3 nightmare, 4 the choir (once a nightmare is won) */
	hard: 0 | 1 | 2 | 3 | 4;
	/** how loud, 0 (off) to 10 */
	sound: number; music: number;
	/** how much rooms and corridors ring, 0 (not at all) to 10 */
	echo: number;
	/** how loud fire and machines are, 0 to 10 */
	around: number;
}
export const TILTS = { min: 45, max: 65, step: 5 };
const DEFAULTS: Settings = { tilt: 45, goal: true, details: false, rings: true, outlines: true, pace: 3, fisheye: 0, glow: true, heat: true, sharp: 3, fog: true, mirror: false, relief: false, rim: true, full: true, hard: 1, blood: true, rev: 1, sound: 8, music: 6, echo: 6, around: 6 };

/** What was stored, as far as it makes sense. A phone begins with the quick kind of smoke. */
export function readSettings(raw: string | null, phone = false): Settings {
	let was: Omit<Partial<Settings>, "rev"> & { rev?: number } = {};
	try { was = JSON.parse(raw ?? "{}") as typeof was ?? {}; } catch { /* not ours */ }
	const one = <T>(v: T | undefined, all: readonly T[], or: T) => all.includes(v as T) ? v as T : or;
	const loud = (v: unknown, or: number) => typeof v === "number" && v >= 0 && v <= 10 ? v : or;
	return {
		tilt: typeof was.tilt === "number" && was.tilt >= TILTS.min && was.tilt <= TILTS.max ? was.tilt : DEFAULTS.tilt,
		goal: was.goal !== false, details: was.details === true, rings: was.rings !== false, outlines: was.outlines !== false, pace: one(was.pace, [1, 2, 3, 4, 5], DEFAULTS.pace), fisheye: loud(was.fisheye, DEFAULTS.fisheye), glow: was.glow !== false, heat: was.heat !== false, sharp: one(was.sharp, [1, 2, 3], DEFAULTS.sharp), fog: phone && was.rev !== 1 ? false : was.fog !== false, blood: was.blood !== false, rev: 1, mirror: was.mirror === true, relief: was.relief === true, rim: was.rim !== false, hard: one(was.hard, [0, 1, 2, 3, 4], DEFAULTS.hard),
		full: was.full !== false, sound: loud(was.sound, DEFAULTS.sound), music: loud(was.music, DEFAULTS.music), echo: loud(was.echo, DEFAULTS.echo), around: loud(was.around, DEFAULTS.around),
	};
}
