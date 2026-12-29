import type { Hum } from "./hums.ts";

/** How loud each is on average, right beside you. */
export const LOUD: Record<Hum, number> = { fire: 0.06, server: 0.026, engine: 0.04, howl: 0.07, bubbles: 0.032, hiss: 0.045, fizz: 0.022, water: 0.034, beat: 0.045 };
export const SECONDS = 8;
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
		case "bubbles": blips(26, 300, 760, 0.1, 0.5); blips(12, 200, 330, 0.18, 0.5); noise(120, 420, 0.12); break;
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
		case "water": noise(400, 2600, 0.6, slow(6, 0.3)); noise(1200, 4200, 0.18, slow(11, 0.6)); break;
	}
	let sum = 0, mean = 0; for (const v of out) mean += v / n; for (const v of out) sum += (v - mean) ** 2;
	const to = LOUD[kind] / Math.sqrt(sum / n); for (let i = 0; i < n; i++) out[i] = Math.max(-0.9, Math.min(0.9, (out[i] - mean) * to));
	return out;
}
