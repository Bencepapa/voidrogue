/**
 * The short film at a lift: the camera comes down to the hero's eyes, it goes dark, the next deck is built behind the
 * dark, and there it rises from their eyes to its place above. Only the timing; index.tsx moves the camera.
 */
export type Phase = "leave" | "load" | "arrive";
const DOWN = 1.7, HOLD_DOWN = 0.55, DARKEN = 0.45, LIGHTEN = 0.6, HOLD_UP = 1.15, UP = 1.9;
/** The lift's door: shuts as the camera gets to the eyes, opens when it is light again. */
const SHUT = DOWN - 0.15, OPEN = 0.45, CALM_ARRIVE = 0.9;
const LENGTH = { leave: DOWN + HOLD_DOWN + DARKEN };
const smooth = (x: number) => { x = Math.min(1, Math.max(0, x)); return x * x * x * (x * (6 * x - 15) + 10); };
/** The same, less sudden in the middle: for somebody who walks. */
const smooth2 = (x: number) => { x = Math.min(1, Math.max(0, x)); return x * x * (3 - 2 * x); };

/** Out of the lift on foot: when it begins, how long it takes, and how long the look to both sides. */
const SET_OFF = 1.25, STROLL = 3, ROUND = 4.4, STRIDES = 5;
export interface Way { from: { x: number; y: number }; to: { x: number; y: number }; /** look round before the camera rises */ round: boolean }

export class Cut {
	/** out of the lift on foot, or not */
	way: Way | null = null;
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
	step(dt: number) { this.t += Math.min(0.1, Math.max(0, dt)); if (this.phase === "arrive" && this.t >= (this.calm ? CALM_ARRIVE : this.rise + UP)) this.done = true; }
	/** The old deck is dark: the next one may be built. */
	get left() { return this.phase === "leave" && this.t >= LENGTH.leave; }
	/** When the camera begins to rise. */
	private get rise() { return !this.way ? HOLD_UP : SET_OFF + STROLL + (this.way.round ? ROUND : 0.5); }
	/** How far you have come on foot, 0 to 1. */
	get walked() { return this.phase === "arrive" ? smooth2((this.t - SET_OFF) / STROLL) : 0; }
	/** Where the eyes are; undefined: with the hero. */
	get at() { const w = this.way, k = this.walked; return w && this.phase !== "leave" ? { x: w.from.x + (w.to.x - w.from.x) * k, y: w.from.y + (w.to.y - w.from.y) * k } : undefined; }
	/** Which stride it is, for the sound; the head goes a little up and down with it. */
	get stride() { return this.way ? Math.floor(this.walked * STRIDES + 0.5) : 0; }
	get bob() { return this.way && this.height === 0 ? 0.02 * Math.sin(this.walked * STRIDES * 2 * Math.PI - Math.PI / 2) + 0.02 * (this.walked > 0 ? 1 : 0) : 0; }
	/** The slow look to the left, then to the right, and back. */
	private get glance() {
		if (!this.way?.round || this.phase !== "arrive") return 0;
		const k = (this.t - SET_OFF - STROLL + 0.2) / (ROUND - 0.2), at = [[0, 0], [0.26, -1], [0.38, -1], [0.72, 1], [0.84, 1], [1, 0]], i = at.findIndex(([t]) => t > k);
		return k <= 0 || i < 0 ? 0 : 0.95 * (at[i - 1][1] + (at[i][1] - at[i - 1][1]) * smooth2((k - at[i - 1][0]) / (at[i][0] - at[i - 1][0])));
	}
	go(phase: Phase, yaw = this.yaw, way = phase === "arrive" ? this.way : null) { this.way = way; this.phase = phase; this.t = 0; this.yaw = yaw; }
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
	get look() { return this.phase === "load" && this.frames < 5 ? this.frames * Math.PI / 2 : this.glance; }

	/** The door of the lift is shut. */
	get shut() { return this.phase === "leave" ? this.t >= SHUT : this.phase === "load" || this.t < OPEN; }
	/** 0: at the hero's eyes, 1: at its place above. */
	get height() {
		if (this.calm) return 1;
		return this.phase === "leave" ? 1 - smooth(this.t / DOWN) : this.phase === "load" ? this.frames >= 5 && this.frames < 11 ? this.frames < 8 ? 1 : 0.7 : 0 : smooth((this.t - this.rise) / UP);
	}
	/** Dark for a moment on the way through the lift's roof, 0 to 1. */
	get roof() { const h = this.height; return smooth((h - 0.04) / 0.1) * (1 - smooth((h - 0.5) / 0.16)); }
	/** How dark it is, 0 to 1. */
	get dark() { return this.phase === "leave" ? smooth((this.t - DOWN - HOLD_DOWN) / DARKEN) : this.phase === "load" ? 1 : 1 - smooth(this.t / LIGHTEN); }
}

/** Through the hero's eyes at one thing, for as long as you like: the camera comes down, stays, and goes up again when you tap. No turn passes. */
const SINK = 1.25, CLIMB = 1;
export class Gaze extends Cut {
	/** how the head is raised, and how wide the eyes open to have all of it in the picture, in degrees */
	readonly pitch: number;
	readonly tight: number;
	readonly name: string;
	private back = -1;
	constructor(yaw: number, pitch: number, tight: number, name: string) { super("arrive", yaw, true); this.pitch = pitch; this.tight = tight; this.name = name; }
	override step(dt: number) { this.t += Math.min(0.1, Math.max(0, dt)); if (this.back >= 0 && this.t >= this.back + CLIMB) this.done = true; }
	override skip() { if (this.back < 0) this.back = Math.max(this.t, SINK); if (this.t < SINK) this.t = SINK; }
	override get height() { return this.back >= 0 ? smooth((this.t - this.back) / CLIMB) : 1 - smooth(this.t / SINK); }
	/** 0 when the eyes have just opened, 1 when they have settled on it: then slowly on, as one stares */
	get stare() { return smooth2((this.t - SINK * 0.7) / 1.4) + 0.12 * smooth2((this.t - 3) / 9); }
	override get dark() { return 0; }
	override get roof() { return 0; }
	override get shut() { return false; }
	override get look() { return 0; }
}
