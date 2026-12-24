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
}
export const TILTS = { min: 45, max: 65, step: 5 };
const DEFAULTS: Settings = { tilt: 45, walls: "halls", camera: "stay", details: false };

/** What was stored, as far as it makes sense. */
export function readSettings(raw: string | null): Settings {
	let was: Partial<Settings> = {};
	try { was = JSON.parse(raw ?? "{}") as Partial<Settings> ?? {}; } catch { /* not ours */ }
	const one = <T>(v: T | undefined, all: readonly T[], or: T) => all.includes(v as T) ? v as T : or;
	return {
		tilt: typeof was.tilt === "number" && was.tilt >= TILTS.min && was.tilt <= TILTS.max ? was.tilt : DEFAULTS.tilt,
		walls: one(was.walls, ["low", "halls", "high"], DEFAULTS.walls), camera: one(was.camera, ["stay", "return"], DEFAULTS.camera), details: was.details === true,
	};
}
