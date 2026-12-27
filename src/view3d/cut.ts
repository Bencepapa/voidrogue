/**
 * The short film at a lift: the camera comes down to the hero's eyes, it goes dark, the next deck is built behind the
 * dark, and there it rises from their eyes to its place above. Only the timing; index.tsx moves the camera.
 */
export type Phase = "leave" | "load" | "arrive";
const DOWN = 1.7, HOLD_DOWN = 0.55, DARKEN = 0.45, LIGHTEN = 0.6, HOLD_UP = 1.15, UP = 1.9;
/** The lift's door: shuts as the camera gets to the eyes, opens when it is light again. */
const SHUT = DOWN - 0.15, OPEN = 0.45, CALM_ARRIVE = 0.9;
const LENGTH = { leave: DOWN + HOLD_DOWN + DARKEN, load: Infinity, arrive: HOLD_UP + UP };
const smooth = (x: number) => { x = Math.min(1, Math.max(0, x)); return x * x * x * (x * (6 * x - 15) + 10); };

export class Cut {
	phase: Phase;
	t = 0;
	done = false;
	/** the way the eyes look: 0 north, a quarter turn east */
	yaw = 0;
	/** nothing leads up to it: a new game, or the way out */
	readonly alone: boolean;
	private calm: boolean;

	/** calm: only dark and light, at once. For a deck you know already, and for those who asked for less motion. */
	constructor(phase: Phase, yaw: number, alone = false, calm = false) { this.phase = phase; this.yaw = yaw; this.alone = alone; this.calm = calm; if (calm && phase === "leave") this.t = SHUT; }

	/** Moves on by `dt` seconds. A slow frame does not swallow the picture: at most a tenth counts. */
	step(dt: number) { this.t += Math.min(0.1, Math.max(0, dt)); if (this.phase === "arrive" && this.t >= (this.calm ? CALM_ARRIVE : LENGTH.arrive)) this.done = true; }
	/** The old deck is dark: the next one may be built. */
	get left() { return this.phase === "leave" && this.t >= LENGTH.leave; }
	go(phase: Phase, yaw = this.yaw) { this.phase = phase; this.t = 0; this.yaw = yaw; }
	skip() { if (this.phase === "leave") this.t = LENGTH.leave; else if (this.phase === "arrive") this.done = true; }

	private frames = 0;
	private smooth = 0;
	private began = 0;
	private last = 0;
	/**
	 * Behind the dark the new deck is looked at once from everywhere, from the eyes all round and from above: what the device
	 * does for the first time then (shaders, pictures of the rooms) would make the film stumble. True when it runs smoothly.
	 */
	warmed(now: number): boolean {
		if (!this.frames++) this.began = this.last = now;
		this.smooth = now - this.last < 60 ? this.smooth + 1 : 0; this.last = now;
		return (this.frames > 16 && this.smooth >= 5) || now - this.began > 2800;
	}
	/** Which way the eyes turn from where they look, behind the dark. */
	get look() { return this.phase === "load" && this.frames < 5 ? this.frames * Math.PI / 2 : 0; }

	/** The door of the lift is shut. */
	get shut() { return this.phase === "leave" ? this.t >= SHUT : this.phase === "load" || this.t < OPEN; }
	/** 0: at the hero's eyes, 1: at its place above. */
	get height() {
		if (this.calm) return 1;
		return this.phase === "leave" ? 1 - smooth(this.t / DOWN) : this.phase === "load" ? this.frames >= 5 && this.frames < 11 ? this.frames < 8 ? 1 : 0.7 : 0 : smooth((this.t - HOLD_UP) / UP);
	}
	/** Dark for a moment on the way through the lift's roof, 0 to 1. */
	get roof() { const h = this.height; return smooth((h - 0.04) / 0.1) * (1 - smooth((h - 0.5) / 0.16)); }
	/** How dark it is, 0 to 1. */
	get dark() { return this.phase === "leave" ? smooth((this.t - DOWN - HOLD_DOWN) / DARKEN) : this.phase === "load" ? 1 : 1 - smooth(this.t / LIGHTEN); }
}
