import type { Game, Level, Pos } from "./core/types.ts";
import { voicesOf, type Voice, type Ways } from "./ears.ts";

/** What sounds on without an end, each from its place: fire, machines, water. Made here from noise and simple waves, as loops without a seam. */
export type Hum = "fire" | "server" | "engine" | "howl" | "bubbles" | "hiss" | "fizz" | "water" | "beat";
export interface Source { kind: Hum; at: Pos; /** how fast its loop runs: a generator howls higher the nearer it is to the end */ rate: number }
/** How loud each is on average, right beside you. */
export const LOUD: Record<Hum, number> = { fire: 0.06, server: 0.026, engine: 0.04, howl: 0.07, bubbles: 0.015, hiss: 0.045, fizz: 0.022, water: 0.034, beat: 0.045 };
/** At most so many at once, so many of a kind, and from no farther off. */
const MOST = 5, ALIKE = 2, EARSHOT = 14, APART = 3, FAINT = 0.05;
export const SECONDS = 8;
/** Small things are heard only from close by: [alone, a few of them side by side, many], in cells. */
const REACH: Partial<Record<Hum, [number, number, number]>> = { fire: [1, 2, 3], bubbles: [1, 1, 3] };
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
		if (c.kind === "rack") add("server", c); else if (c.kind === "tank") add("bubbles", c); else if (c.kind === "fountain") add("water", c);
		if (c.leak?.length) add("water", c);
	}
	for (const p of l.pipes ?? []) if (p.hole && p.t) add(p.lit ? "fire" : "hiss", p.hole);
	for (const w of l.works ?? []) if (w.state === "on" && (w.kind === "rain" || w.kind === "purge")) { const r = l.rooms[w.room]; add(w.kind === "rain" ? "water" : "hiss", { x: r.x + (r.w >> 1), y: r.y + (r.h >> 1) }); }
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

/** One loop. All that is in it closes at its end: waves of whole turns, filters that have run round once already, and clicks that wrap. */
export function loopOf(kind: Hum, rate: number, seconds = SECONDS): Float32Array<ArrayBuffer> {
	const n = Math.round(rate * seconds), out = new Float32Array(n), whole = (f: number) => Math.round(f * seconds) / seconds, any = Math.random;
	const wave = (f: number, loud: number, shape = (_: number) => 1) => { const w = 2 * Math.PI * whole(f) / rate, from = any() * 7; for (let i = 0; i < n; i++) out[i] += Math.sin(w * i + from) * loud * shape(i / n); };
	/** noise between two pitches */
	const noise = (low: number, high: number, loud: number, shape = (_: number) => 1) => {
		const raw = Float32Array.from({ length: n }, () => any() * 2 - 1), a = 1 - Math.exp(-2 * Math.PI * high / rate), b = 1 - Math.exp(-2 * Math.PI * low / rate); let x = 0, x2 = 0, y = 0;
		for (let i = -n; i < n; i++) { x += a * (raw[(i + n) % n] - x); x2 += a * (x - x2); y += b * (x2 - y); if (i >= 0) out[i] += (x2 - y) * loud * shape(i / n); }
	};
	const slow = (turns: number, deep: number) => { const from = any() * 7; return (t: number) => 1 - deep / 2 + Math.sin(2 * Math.PI * turns * t + from) * deep / 2; };
	const clicks = (many: number, low: number, high: number, long: number, loud: number) => { for (let k = 0; k < many; k++) { const at = Math.floor(any() * n), f = low * (high / low) ** any(), len = Math.floor(rate * long * (0.3 + any())), v = loud * any() ** 3; for (let i = 0; i < len; i++) out[(at + i) % n] += (Math.sin(2 * Math.PI * f * i / rate) * 0.5 + any() - 0.5) * v * Math.exp(-6 * i / len); } };
	const blips = (many: number, low: number, high: number, long: number, loud: number) => { for (let k = 0; k < many; k++) { const at = Math.floor(any() * n), f = low * (high / low) ** any(), len = Math.floor(rate * long * (0.5 + any())), v = loud * (0.3 + 0.7 * any()); let turn = 0; for (let i = 0; i < len; i++) { turn += 2 * Math.PI * f * (1 + 0.7 * i / len) / rate; out[(at + i) % n] += Math.sin(turn) * v * Math.sin(Math.PI * i / len) ** 2; } } };
	// (the small loudspeaker of a phone gives nothing below 250 hertz or so: each has enough above that)
	switch (kind) {
		case "fire": noise(60, 420, 1.6, slow(5, 0.5)); noise(500, 2400, 0.22, slow(9, 0.7)); clicks(110, 700, 3800, 0.022, 1.5); clicks(14, 300, 900, 0.05, 1.8); break;
		case "server": wave(120, 0.16); wave(240, 0.13); wave(360, 0.1); wave(480, 0.05); wave(961, 0.03, slow(3, 0.8)); noise(300, 1300, 0.7, slow(2, 0.15)); break;
		case "engine": for (const [f, v] of [[50, 0.16], [100, 0.24], [150, 0.16], [200, 0.2], [301, 0.18], [400, 0.13], [602, 0.07]]) wave(f, v, slow(50, 0.35)); noise(150, 1300, 0.8, slow(50, 0.6)); break;
		case "howl": for (const [f, v] of [[210, 0.3], [212, 0.3], [420, 0.3], [633, 0.24], [1270, 0.12]]) wave(f, v, slow(26, 0.5)); noise(400, 2200, 0.5, slow(26, 0.8)); break;
		case "bubbles": blips(20, 230, 520, 0.12, 0.4); blips(12, 140, 260, 0.2, 0.6); noise(80, 260, 0.1); break;
		case "hiss": noise(2200, 9000, 1, slow(7, 0.25)); noise(500, 1500, 0.3); break;
		case "fizz": noise(3500, 9000, 0.2, slow(5, 0.4)); clicks(420, 2500, 7000, 0.006, 0.9); break;
		// (four beats to a second pair: a drum, a cymbal between, and a bass that jumps its octaves)
		case "beat": {
			const put = (at: number, long: number, f: (t: number) => number) => { const from = Math.round(at * rate), len = Math.floor(long * rate); for (let i = 0; i < len; i++) out[(from + i) % n] += f(i / rate); }, step = seconds / 16, notes = [110, 110, 130.8, 98];
			for (let b = 0; b < 16; b++) {
				let x = 0; put(b * step, 0.22, t => Math.sin(2 * Math.PI * (52 * t + 9 * (1 - Math.exp(-t * 26)))) * Math.exp(-t * 16) * 0.9);
				put((b + 0.5) * step, 0.09, t => { const v = any() * 2 - 1, w = v - x; x = v; return w * Math.exp(-t * 45) * 0.16; });
				if (b % 2) put(b * step, 0.12, t => (any() - 0.5) * Math.exp(-t * 30) * 0.5);
				for (let k = 0; k < 2; k++) { const f = notes[b >> 2] * (k + 1); put((b + k / 2) * step, step * 0.42, t => (Math.sin(2 * Math.PI * f * t) + 0.4 * Math.sin(4 * Math.PI * f * t) + 0.25 * Math.sin(6 * Math.PI * f * t)) * Math.min(1, t * 200) * Math.exp(-t * 7) * 0.32); }
				if (b % 4 === 2) for (const m of [2, 2.378, 2.997]) put((b + 0.5) * step, 0.2, t => Math.sin(2 * Math.PI * notes[b >> 2] * m * t) * Math.exp(-t * 14) * 0.13);
			}
			break;
		}
		case "water": noise(400, 2600, 0.6, slow(6, 0.3)); blips(150, 500, 1700, 0.035, 0.22); break;
	}
	let sum = 0, mean = 0; for (const v of out) mean += v / n; for (const v of out) sum += (v - mean) ** 2;
	const to = LOUD[kind] / Math.sqrt(sum / n); for (let i = 0; i < n; i++) out[i] = Math.max(-0.9, Math.min(0.9, (out[i] - mean) * to));
	return out;
}

interface Way { filter: BiquadFilterNode; gain: GainNode; pan: StereoPannerNode; wet: GainNode }
interface Playing { source: AudioBufferSourceNode; ways: [Way, Way] }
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
			q.source.playbackRate.setTargetAtTime(s.rate, now, 0.3);
			q.ways.forEach((w, i) => {
				const v = s.voices[i], soft = fresh ? 0.001 : 0.15;
				w.gain.gain.setTargetAtTime(v?.gain ?? 0, now, 0.2);
				if (v) { w.filter.frequency.setTargetAtTime(v.cutoff, now, soft); w.pan.pan.setTargetAtTime(v.pan, now, soft); w.wet.gain.setTargetAtTime(v.wet, now, soft); }
			});
		}
		for (const key of left) {
			const q = this.playing.get(key)!; this.playing.delete(key);
			for (const w of q.ways) w.gain.gain.setTargetAtTime(0, now, 0.25);
			q.source.stop(now + 1.6); q.source.onended = () => { for (const w of q.ways) { w.gain.disconnect(); w.pan.disconnect(); w.wet.disconnect(); } };
		}
	}
	/** A recording takes the place of what is made here: its end runs over into its beginning, and it is brought to the same loudness. */
	record(kind: Hum, b: AudioBuffer) {
		const edge = Math.round(b.sampleRate * 0.08), over = Math.round(b.sampleRate * 0.6), n = b.length - 2 * edge - over, raw = b.getChannelData(0), out = new Float32Array(n);
		let sum = 0;
		for (let i = 0; i < n; i++) { const k = i / over; out[i] = i < over ? raw[edge + i] * Math.sqrt(k) + raw[edge + n + i] * Math.sqrt(1 - k) : raw[edge + i]; sum += out[i] ** 2; }
		const to = LOUD[kind] / Math.sqrt(sum / n || 1); for (let i = 0; i < n; i++) out[i] *= to;
		const loop = this.c.createBuffer(1, n, b.sampleRate); loop.copyToChannel(out, 0); this.loops.set(kind, loop);
	}
	private start(kind: Hum): Playing {
		const c = this.c; let loop = this.loops.get(kind);
		if (!loop) { loop = c.createBuffer(1, Math.round(c.sampleRate * SECONDS), c.sampleRate); loop.copyToChannel(loopOf(kind, c.sampleRate), 0); this.loops.set(kind, loop); }
		const source = c.createBufferSource(); source.buffer = loop; source.loop = true;
		const way = (): Way => {
			const filter = c.createBiquadFilter(), gain = c.createGain(), pan = c.createStereoPanner(), wet = c.createGain();
			filter.type = "lowpass"; gain.gain.value = 0; source.connect(filter).connect(gain).connect(pan).connect(this.dry); gain.connect(wet).connect(this.wet);
			return { filter, gain, pan, wet };
		};
		const ways: [Way, Way] = [way(), way()];
		// (two of a kind do not beat in time)
		source.start(c.currentTime, Math.random() * loop.duration);
		return { source, ways };
	}
}
