import type { Game, Level, Pos } from "./core/types.ts";
import { voicesOf, type Voice, type Ways } from "./ears.ts";
import { loopOf, LOUD } from "./loops.ts";
export { loopOf, LOUD };

/** What sounds on without an end, each from its place: fire, machines, water. Made here from noise and simple waves, as loops without a seam. */
export type Hum = "fire" | "server" | "engine" | "howl" | "bubbles" | "hiss" | "fizz" | "water" | "beat";
export interface Source { kind: Hum; at: Pos; /** how fast its loop runs: a generator howls higher the nearer it is to the end */ rate: number }
/** At most so many at once, so many of a kind, and from no farther off. */
const MOST = 5, ALIKE = 2, EARSHOT = 14, APART = 3, FAINT = 0.05;
/** Small things are heard only from close by: [alone, a few of them side by side, many], in cells. */
const REACH: Partial<Record<Hum, [number, number, number]>> = { fire: [1, 2, 3], bubbles: [1, 2, 4] };
/** How many of its kind lie side by side with it: enough to know which of the three it is. */
function together(s: Source, alike: readonly Source[]): number {
	const all = [s];
	for (let i = 0; i < all.length && all.length < 5; i++) for (const o of alike) if (!all.includes(o) && Math.max(Math.abs(o.at.x - all[i].at.x), Math.abs(o.at.y - all[i].at.y)) === 1) all.push(o);
	return all.length;
}

/** All that makes a steady sound on a deck now. */
export function sourcesOf(l: Level): Source[] {
	const out: Source[] = [], add = (kind: Hum, at: Pos, rate = 1) => { out.push({ kind, at: { x: at.x, y: at.y }, rate }); };
	for (const q of l.fires ?? []) add("fire", q);
	for (const q of l.pools ?? []) add(q.fire ? "fire" : "fizz", q);
	for (const c of l.cover) {
		if (c.lit) add("fire", c);
		if (c.over) add("howl", c, 1 + Math.max(0, 12 - c.over) * 0.05);
		else if (c.kind === "generator") add("engine", c);
		if (c.kind === "rack") add("server", c); else if (c.kind === "transformer") add("server", c, 0.7); else if (c.kind === "tank") add("bubbles", c); else if (c.kind === "fountain") add("water", c);
		if (c.leak?.length) add("water", c);
	}
	for (const q of l.fuses ?? []) if (!q.out) add("server", { x: q.x, y: q.y + 1 }, 1.5);
	for (const p of l.pipes ?? []) if (p.hole && p.t) add(p.lit ? "fire" : "hiss", p.hole);
	for (const w of l.works ?? []) if (w.state === "on" && (w.kind === "rain" || w.kind === "purge" || w.kind === "fumes")) { const r = l.rooms[w.room]; add(w.kind === "rain" ? "water" : "hiss", { x: r.x + (r.w >> 1), y: r.y + (r.h >> 1) }); }
	if (l.disco !== undefined) { const r = l.rooms[l.disco]; add("beat", { x: r.x + (r.w >> 1), y: r.y + (r.h >> 1) }); }
	return out;
}
/** The few of them that are heard, the loudest first: of a burning floor or a row of servers two, some way apart. */
export function heard(g: Game, ways: Ways = {}): (Source & { voices: Voice[] })[] {
	const p = g.p, way = (s: Source) => Math.hypot(s.at.x - p.x, s.at.y - p.y), every = sourcesOf(g.level), near = every.filter(s => {
		const reach = REACH[s.kind], far = Math.max(Math.abs(s.at.x - p.x), Math.abs(s.at.y - p.y));
		if (!reach) return way(s) <= EARSHOT;
		if (far > reach[2]) return false;
		const n = together(s, every.filter(o => o.kind === s.kind));
		return far <= reach[n > (s.kind === "fire" ? 3 : 2) ? 2 : n > 1 ? 1 : 0];
	}).sort((a, b) => way(a) - way(b)), some: Source[] = [];
	for (const s of near) { const same = some.filter(o => o.kind === s.kind); if (same.length < ALIKE + 1 && same.every(o => Math.hypot(o.at.x - s.at.x, o.at.y - s.at.y) >= APART)) some.push(s); }
	const all = some.map(s => { const voices = voicesOf(g.level, p, s.at, ways); return { ...s, voices, loud: voices.reduce((n, v) => n + v.gain, 0) * LOUD[s.kind] }; }).filter(s => s.voices.some(v => v.gain > FAINT)).sort((a, b) => b.loud - a.loud);
	const count = new Map<Hum, number>();
	return all.filter(s => { const n = count.get(s.kind) ?? 0; count.set(s.kind, n + 1); return n < ALIKE; }).slice(0, MOST).map(({ kind, at, rate, voices }) => ({ kind, at, rate, voices }));
}


interface Way { filter: BiquadFilterNode; gain: GainNode; pan: StereoPannerNode; wet: GainNode }
interface Playing { kind: Hum; /** none as long as its loop is being made or fetched */ source?: AudioBufferSourceNode; to: AudioNode; rate: number; ways: [Way, Way] }
/** Plays them. They change softly: you walk from one to the next, and a door that opens lets them in. */
export class Around {
	private readonly c: BaseAudioContext;
	private readonly dry: GainNode;
	private readonly wet: GainNode;
	private loops = new Map<Hum, AudioBuffer>();
	private playing = new Map<string, Playing>();
	constructor(c: BaseAudioContext, to: AudioNode, echo: AudioNode) { this.c = c; this.dry = c.createGain(); this.wet = c.createGain(); this.dry.connect(to); this.wet.connect(echo); }
	/** 0 to 10; and whether there is any echo */
	level(n: number, echo: boolean) { const v = (n / 6) ** 2; this.dry.gain.setTargetAtTime(v, this.c.currentTime, 0.05); this.wet.gain.setTargetAtTime(echo ? v : 0, this.c.currentTime, 0.05); }
	set(all: readonly (Source & { voices: Voice[] })[]) {
		const now = this.c.currentTime, left = new Set(this.playing.keys());
		for (const s of all) {
			const key = `${s.kind} ${s.at.x} ${s.at.y}`; let q = this.playing.get(key); const fresh = !q; left.delete(key);
			if (!q) this.playing.set(key, q = this.start(s.kind));
			q.rate = s.rate; q.source?.playbackRate.setTargetAtTime(s.rate, now, 0.3);
			q.ways.forEach((w, i) => {
				const v = s.voices[i], soft = fresh ? 0.001 : 0.15;
				w.gain.gain.setTargetAtTime(v?.gain ?? 0, now, 0.2);
				if (v) { w.filter.frequency.setTargetAtTime(v.cutoff, now, soft); w.pan.pan.setTargetAtTime(v.pan, now, soft); w.wet.gain.setTargetAtTime(v.wet, now, soft); }
			});
		}
		for (const key of left) {
			const q = this.playing.get(key)!; this.playing.delete(key);
			for (const w of q.ways) w.gain.gain.setTargetAtTime(0, now, 0.25);
			const off = () => { for (const w of q.ways) { w.gain.disconnect(); w.pan.disconnect(); w.wet.disconnect(); } };
			if (q.source) { q.source.stop(now + 1.6); q.source.onended = off; } else off();
		}
	}
	/** A recording takes the place of what is made here: its end runs over into its beginning, and it is brought to the same loudness. */
	record(kind: Hum, b: AudioBuffer) {
		const edge = Math.round(b.sampleRate * 0.08), over = Math.round(b.sampleRate * 0.6), n = b.length - 2 * edge - over, raw = b.getChannelData(0), out = new Float32Array(n);
		let sum = 0;
		for (let i = 0; i < n; i++) { const k = i / over; out[i] = i < over ? raw[edge + i] * Math.sqrt(k) + raw[edge + n + i] * Math.sqrt(1 - k) : raw[edge + i]; sum += out[i] ** 2; }
		const to = LOUD[kind] / Math.sqrt(sum / n || 1); for (let i = 0; i < n; i++) out[i] *= to;
		const loop = this.c.createBuffer(1, n, b.sampleRate); loop.copyToChannel(out, 0); this.ready(kind, loop);
	}
	/** A loop is there: whoever waits for it begins. */
	private ready(kind: Hum, loop: AudioBuffer) {
		if (this.loops.has(kind)) return;
		this.loops.set(kind, loop); for (const q of this.playing.values()) if (q.kind === kind && !q.source) this.run(q, loop);
	}
	private run(q: Playing, loop: AudioBuffer) {
		const source = q.source = this.c.createBufferSource(); source.buffer = loop; source.loop = true; source.playbackRate.value = q.rate; source.connect(q.to);
		// (two of a kind do not beat in time)
		source.start(this.c.currentTime, Math.random() * loop.duration);
	}
	private asked = new Set<Hum>();
	private worker: Worker | null = null;
	/** Has a loop made, beside the game and not in its way; where there is no worker to be had, here. One that is being fetched is not made (see sound.ts, which asks if that fails). */
	make(kind: Hum) {
		if (this.asked.has(kind)) return;
		this.asked.add(kind); const rate = this.c.sampleRate, put = (loop: Float32Array<ArrayBuffer>) => { const b = this.c.createBuffer(1, loop.length, rate); b.copyToChannel(loop, 0); this.ready(kind, b); };
		try {
			if (!this.worker) {
				this.worker = new Worker(new URL("./loops.worker.ts", import.meta.url), { type: "module" });
				this.worker.onerror = () => { for (const k of this.asked) if (!this.loops.has(k)) { const b = loopOf(k, rate), o = this.c.createBuffer(1, b.length, rate); o.copyToChannel(b, 0); this.ready(k, o); } };
				this.worker.onmessage = ({ data }: MessageEvent<{ kind: Hum; loop: Float32Array<ArrayBuffer> }>) => { const o = this.c.createBuffer(1, data.loop.length, rate); o.copyToChannel(data.loop, 0); this.ready(data.kind, o); };
			}
			this.worker.postMessage({ kind, rate });
		} catch { put(loopOf(kind, rate)); }
	}
	private start(kind: Hum): Playing {
		const c = this.c, to = c.createGain(), loop = this.loops.get(kind);
		const way = (): Way => {
			const filter = c.createBiquadFilter(), gain = c.createGain(), pan = c.createStereoPanner(), wet = c.createGain();
			filter.type = "lowpass"; gain.gain.value = 0; to.connect(filter).connect(gain).connect(pan).connect(this.dry); gain.connect(wet).connect(this.wet);
			return { filter, gain, pan, wet };
		};
		const q: Playing = { kind, to, rate: 1, ways: [way(), way()] };
		if (loop) this.run(q, loop); else if (kind !== "fire") this.make(kind);
		return q;
	}
}
