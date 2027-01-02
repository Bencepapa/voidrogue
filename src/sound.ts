import { breathless } from "./core/bay.ts";
import { createReverbBus, type ReverbBus } from "@engine/audio/reverbBus";
import type { Actor, ActorKind, Ev, Game, Pos } from "./core/types.ts";
import { distant, ringOf, voicesOf, type Voice, type Ways } from "./ears.ts";
import { Around, heard } from "./hums.ts";
import type { Settings } from "./settings.ts";

/** What you hear: recordings where there are any (public/sounds/fx, cut by tools/sounds.py), and else sounds made here from noise and simple waves. */

type Samples = Partial<Record<string, AudioBuffer>>;
/** The recorded effects, and how loud each is played: as loud as the made one it stands for (measured). */
export const RECORDED: Record<string, number> = { acid: 0.34, aim: 0.16, alarm: 0.15, ally: 0.91, beep: 0.15, bite: 0.15, boom: 1.02, break: 0.34, card: 0.56, console: 0.28, emp: 1.14, enemy: 0.22, hit: 0.08, hum: 0.31, hurt: 0.47, husk: 0.29, insect: 0.5, laser: 0.57, loader: 0.22, locked: 0.39, log: 0.2, mend: 0.73, off: 0.71, pickup: 0.66, pistol: 0.72, robot: 0.24, set: 0.37, shield: 0.41, shielded: 0.33, shotgun: 1.68, shriek: 0.3, strike: 0.15, toss: 0.16, unlock: 1.11, vent: 1.15, door: 0.59, splash: 0.22, page: 0.24, call: 0.69, tannoy: 0.22, voice: 0.49, lift: 0.41, wake: 0.69, smoke: 0.86 };
/** Your own weapons, by make: recording, how loud, how deep, a blow in the chest under it (how loud, from what pitch, how long), and how much of a shotgun's body is in it. */
const GUNS: Record<string, { of: string; loud: number; rate: number; blow: [loud: number, from: number, len: number]; body?: [loud: number, rate: number] }> = {
	pistol: { of: "pistol", loud: 1.05, rate: 0.9, blow: [0.55, 170, 0.14] },
	pistol2: { of: "pistol", loud: 1.3, rate: 0.77, blow: [0.9, 145, 0.2], body: [0.55, 1.3] },
	pistol3: { of: "pistol", loud: 1.45, rate: 0.66, blow: [1.1, 125, 0.27], body: [0.95, 1.1] },
	shotgun: { of: "shotgun", loud: 1.68, rate: 1, blow: [0.5, 120, 0.24] },
	shotgun2: { of: "shotgun", loud: 2, rate: 0.87, blow: [1, 105, 0.32] },
	laser: { of: "laser", loud: 0.57, rate: 1, blow: [0.15, 130, 0.2] },
	laser2: { of: "laser", loud: 0.74, rate: 0.86, blow: [0.4, 115, 0.28] },
	laser3: { of: "laser", loud: 0.9, rate: 0.73, blow: [0.65, 100, 0.36] },
};
/** What only he says or does. */
const HIS: ReadonlySet<string> = new Set(["voice", "tannoy", "call"]);
const MUSIC = ["quarantine", "concourse", "hydroponics", "cargo", "laboratories", "reactor", "signal", "shipbay"];
/** The title and the way out have a piece of their own. */
const TITLE = -2;
const BEASTS: ActorKind[] = ["crawler", "skitter", "stalker", "spitter", "queen"], HUSKS: ActorKind[] = ["trooper", "rewired", "diver", "overseer"];

/** One set of sounds on one audio context, which may be an offline one (for tests). */
export class Synth {
	private noise: AudioBuffer;
	readonly samples: Samples = {};
	private c: BaseAudioContext;
	private to: AudioNode;
	constructor(c: BaseAudioContext, to: AudioNode) {
		this.c = c; this.to = to;
		this.noise = c.createBuffer(1, c.sampleRate, c.sampleRate);
		const d = this.noise.getChannelData(0);
		for (let i = 0; i < d.length; i++) d[i] = Math.random() * 2 - 1;
	}

	/** What to do when a sound is asked for that has not been fetched yet. */
	late: ((name: string, out: AudioNode) => void) | null = null;
	/** The echo of the room: what is sent there rings on. */
	echo: AudioNode | null = null;
	/** Where a sound goes: by each way it takes to your ears, and a share of each to the echo. */
	place(voices: Voice[], louder = 1): AudioNode {
		const from = this.c.createGain();
		for (const v of voices) {
			const f = this.c.createBiquadFilter(), g = this.c.createGain(), p = this.c.createStereoPanner();
			f.type = "lowpass"; f.frequency.value = v.cutoff; g.gain.value = v.gain * louder; p.pan.value = v.pan;
			from.connect(f).connect(g).connect(p).connect(this.to);
			if (this.echo && v.wet > 0) { const w = this.c.createGain(); w.gain.value = v.wet; g.connect(w).connect(this.echo); }
		}
		return from;
	}
	/** Up in `a` seconds, gone after `len`. */
	private swell(out: AudioNode, t: number, len: number, loud: number, a = 0.004) {
		const g = this.c.createGain();
		g.gain.setValueAtTime(0.0001, t); g.gain.exponentialRampToValueAtTime(loud, t + a); g.gain.exponentialRampToValueAtTime(0.0001, t + len);
		g.connect(out);
		return g;
	}
	/** A tone that slides from one pitch to another; `wobble`: how many hertz, how often. */
	private tone(out: AudioNode, t: number, len: number, loud: number, type: OscillatorType, from: number, to = from, a = 0.004, wobble?: [number, number]) {
		const o = this.c.createOscillator();
		o.type = type; o.frequency.setValueAtTime(from, t); o.frequency.exponentialRampToValueAtTime(Math.max(1, to), t + len);
		if (wobble) { const w = this.c.createOscillator(), d = this.c.createGain(); w.frequency.value = wobble[1]; d.gain.value = wobble[0]; w.connect(d).connect(o.frequency); w.start(t); w.stop(t + len); }
		o.connect(this.swell(out, t, len, loud, a)); o.start(t); o.stop(t + len);
	}
	/** Hiss through a filter that slides. */
	private hiss(out: AudioNode, t: number, len: number, loud: number, type: BiquadFilterType, from: number, to = from, q = 1, a = 0.003) {
		const n = this.c.createBufferSource(), f = this.c.createBiquadFilter();
		n.buffer = this.noise; n.loop = true; f.type = type; f.Q.value = q;
		f.frequency.setValueAtTime(from, t); f.frequency.exponentialRampToValueAtTime(to, t + len);
		n.connect(f).connect(this.swell(out, t, len, loud, a)); n.start(t, Math.random() * 0.9); n.stop(t + len);
	}
	/** A man who talks calmly behind a door: about nine syllables, and it goes down at the end. */
	private murmur(out: AudioNode, t: number, loud: number, mouth: number, q: number) {
		const f = this.c.createBiquadFilter(); f.type = "bandpass"; f.frequency.value = mouth; f.Q.value = q; f.connect(out);
		for (let i = 0, at = t; i < 9; i++) { const len = 0.13 + Math.random() * 0.12, p = 104 + Math.random() * 16 - i * 2.4; this.tone(f, at, len, loud, "sawtooth", p, p * 0.94, 0.03); at += len + (i === 4 ? 0.16 : 0.02); }
	}
	private sample(name: string, out: AudioNode, t: number, loud: number, rate: number) {
		const b = this.samples[name];
		if (!b) return false;
		const s = this.c.createBufferSource(), g = this.c.createGain();
		s.buffer = b; s.playbackRate.value = rate; g.gain.value = loud;
		s.connect(g).connect(out); s.start(t);
		return true;
	}

	/** The voice of somebody who has noticed you: small ones higher, big ones deeper. */
	private voiceOf(kind?: ActorKind): [name: string, rate: number] {
		return kind === "cantor" ? ["hum", 1] : kind === "brute" ? ["loader", 0.85] : kind && BEASTS.includes(kind) ? ["insect", { crawler: 1.35, skitter: 1.1, spitter: 0.85, stalker: 0.72, queen: 0.55 }[kind as "crawler"]] : kind && HUSKS.includes(kind) ? ["husk", kind === "overseer" ? 0.8 : 1] : ["robot", kind === "controller" ? 1.2 : 1];
	}
	/** Names are those of the events (see Cue and Ev), and a few of its own. */
	play(name: string, out: AudioNode, t: number, kind?: ActorKind) {
		const r = 0.94 + Math.random() * 0.12, gun = GUNS[name];
		if (gun) {
			const { of, loud, rate, blow, body } = gun;
			this.tone(out, t, blow[2], blow[0], "sine", blow[1] * r, 36, 0.003);
			if (body) this.sample("shotgun", out, t, body[0], body[1] * r);
			if (this.sample(of, out, t, loud, rate * r)) return;
			name = of;
		}
		{ const [rec, rate] = name === "notice" ? this.voiceOf(kind) : name === "bullet" ? ["pistol", 0.78] : [name, 1]; if (rec in RECORDED && this.sample(rec, out, t, RECORDED[rec] * (name === "bullet" ? 0.6 : 1), rate * (["card", "log", "hum", "alarm", "shield", "voice", "tannoy", "call", "lift", "bell"].includes(rec) ? 1 : r))) { if (name === "smoke") this.hiss(out, t + 0.08, 1.4, 0.3, "bandpass", 3400, 900, 0.7, 0.08); return; } }
		// (Marr has a voice of his own. As long as it has not come he says nothing, rather than hum with a made one)
		if (HIS.has(name)) { this.late?.(name, out); return; }
		switch (name) {
			// (the motor of a sentry that turns: a short low buzz)
			case "servo": for (const [f, v] of [[98, 0.1], [196, 0.075], [294, 0.045], [393, 0.02]]) this.tone(out, t, 0.42, v, "sine", f * 0.96, f, 0.07, [24, f * 0.02]); this.hiss(out, t, 0.36, 0.035, "bandpass", 620, 700, 1.5, 0.07); break;
			case "step": if (!this.sample("step", out, t, 0.5, r)) this.hiss(out, t, 0.07, 0.2, "lowpass", 500, 150); this.tone(out, t, 0.06, 0.05, "sine", 1700 * r, 1500); break; // (a metal floor)
			case "bullet": this.hiss(out, t, 0.14, 0.5, "bandpass", 1900 * r, 420, 0.7); this.tone(out, t, 0.1, 0.45, "triangle", 260 * r, 55); break;
			case "pistol": this.hiss(out, t, 0.16, 0.7, "bandpass", 2400 * r, 500, 0.7); this.tone(out, t, 0.12, 0.6, "triangle", 320 * r, 60); break;
			case "shotgun": this.hiss(out, t, 0.42, 1, "lowpass", 4200 * r, 220, 0.5); this.tone(out, t, 0.25, 0.8, "sine", 150, 38); this.hiss(out, t + 0.4, 0.06, 0.18, "bandpass", 2600, 2600, 3); this.hiss(out, t + 0.52, 0.07, 0.2, "bandpass", 1700, 1700, 3); break;
			case "laser": this.tone(out, t, 0.34, 0.22, "sawtooth", 2300 * r, 180); this.tone(out, t, 0.34, 0.2, "square", 1160 * r, 90); this.hiss(out, t, 0.2, 0.2, "highpass", 5000, 2500); break;
			case "enemy": this.hiss(out, t, 0.11, 0.55, "bandpass", 1500 * r, 420, 0.8); this.tone(out, t, 0.09, 0.4, "square", 210 * r, 70); break;
			case "acid": this.hiss(out, t, 0.4, 0.4, "bandpass", 700 * r, 2600, 2, 0.05); this.tone(out, t, 0.2, 0.25, "sine", 420, 130, 0.01, [60, 23]); break;
			case "boom": this.hiss(out, t, 1.1, 1, "lowpass", 1800, 60, 0.6); this.tone(out, t, 0.8, 0.9, "sine", 95, 26); break;
			case "shatter": this.hiss(out, t, 0.35, 0.55, "highpass", 2600 * r, 1500, 0.7); for (let i = 0; i < 7; i++) this.tone(out, t + 0.02 + i * 0.045 * (0.6 + Math.random()), 0.12, 0.09, "sine", (1900 + Math.random() * 2600) * r, 1500); this.hiss(out, t + 0.1, 0.7, 0.4, "lowpass", 900, 250, 0.8); break;
			case "break": this.hiss(out, t, 0.28, 0.5, "bandpass", 1300 * r, 300, 0.8); for (let i = 0; i < 3; i++) this.tone(out, t + 0.03 + i * 0.05, 0.09, 0.1, "triangle", 900 * r - i * 170, 400); break;
			case "hit": this.hiss(out, t, 0.08, 0.35, "bandpass", 900 * r, 300, 1.2); break;
			case "hurt": this.tone(out, t, 0.22, 0.6, "sine", 170 * r, 50); this.hiss(out, t, 0.12, 0.35, "lowpass", 900, 200); break;
			case "shielded": this.tone(out, t, 0.25, 0.16, "sine", 1250 * r, 620); this.hiss(out, t, 0.15, 0.12, "highpass", 4000, 6000); break;
			case "strike": this.hiss(out, t, 0.12, 0.3, "bandpass", 500, 1600, 1.5, 0.05); this.tone(out, t + 0.06, 0.12, 0.5, "triangle", 190 * r, 60); break;
			case "bite": this.hiss(out, t, 0.14, 0.4, "bandpass", 1800 * r, 700, 4); if (kind && !BEASTS.includes(kind)) this.tone(out, t, 0.2, 0.6, "sine", 120, 40); else this.tone(out, t, 0.12, 0.14, "sawtooth", 700 * r, 260); break;
			// (a foot in something wet: dull, and what drips back. No step on a dry floor with it, see turnDone)
			case "splash": this.hiss(out, t, 0.2, 0.42, "lowpass", 760 * r, 300, 0.7, 0.02); for (let i = 0; i < 4; i++) { const f = 480 + Math.random() * 620; this.tone(out, t + 0.05 + i * 0.045 + Math.random() * 0.03, 0.06, 0.09, "sine", f, f * 1.7, 0.006); } break;
			case "weld": this.hiss(out, t, 1.3, 0.3, "highpass", 4200, 5600, 0.8, 0.03); this.tone(out, t, 1.25, 0.12, "sawtooth", 100, 98, 0.03, [30, 47]); for (let i = 0; i < 12; i++) this.hiss(out, t + Math.random() * 1.2, 0.03, 0.35, "bandpass", 2600 + Math.random() * 4000, 3000, 3); break;
			case "bang": this.tone(out, t, 0.5, 0.75, "sine", 105 * r, 44); this.hiss(out, t, 0.12, 0.6, "lowpass", 1500, 260, 0.8); for (const [f, v] of [[311, 0.17], [497, 0.12], [823, 0.07]]) this.tone(out, t, 0.55, v, "triangle", f * r, f * r * 0.985); break;
			case "klaxon": for (const d of [0, 0.42]) { this.tone(out, t + d, 0.34, 0.2, "square", 311, 311, 0.01); this.tone(out, t + d, 0.34, 0.14, "sawtooth", 233, 233, 0.01); } break;
			case "gas": this.hiss(out, t, 1.7, 0.4, "bandpass", 3100, 1500, 0.6, 0.06); this.hiss(out, t, 1.5, 0.22, "highpass", 6000, 4200, 0.7, 0.1); this.tone(out, t, 0.1, 0.35, "triangle", 210, 80); break;
			case "switch": this.tone(out, t, 0.07, 0.4, "triangle", 240 * r, 120); this.hiss(out, t, 0.05, 0.3, "bandpass", 1900, 900, 2); this.tone(out, t + 0.09, 0.12, 0.45, "sine", 130, 60); break;
			case "pop": this.tone(out, t, 0.09, 0.5, "sine", 210 * r, 90); this.hiss(out, t + 0.02, 0.7, 0.34, "lowpass", 2600, 500, 0.6, 0.02); break;
			case "rain": this.hiss(out, t, 2.6, 0.2, "highpass", 2600, 2300, 0.4, 0.5); this.hiss(out, t, 2.6, 0.14, "bandpass", 900, 800, 0.5, 0.5); for (let i = 0; i < 14; i++) { const f = 900 + Math.random() * 1600; this.tone(out, t + Math.random() * 2.3, 0.04, 0.05, "sine", f, f * 1.5, 0.004); } break;
			// (a bang that comes back from a long way off, again and again)
			case "echo": for (let i = 0; i < 6; i++) { const v = 0.7 * 0.62 ** i; this.hiss(out, t + 0.35 + i * 0.34, 0.3, v, "bandpass", 1100 - i * 120, 300, 0.7); this.tone(out, t + 0.35 + i * 0.34, 0.22, v * 0.7, "triangle", 230 - i * 14, 60); } break;
			case "freeze": for (let i = 0; i < 9; i++) this.tone(out, t + i * 0.045 + Math.random() * 0.03, 0.12, 0.12, "triangle", 2300 + Math.random() * 2600, 2100); this.hiss(out, t, 0.6, 0.2, "highpass", 5200, 7000, 0.8, 0.05); break;
			case "door": this.hiss(out, t, 0.45, 0.22, "bandpass", 3200, 900, 0.8, 0.05); this.tone(out, t + 0.36, 0.09, 0.22, "sine", 130, 60); break;
			case "lift": this.hiss(out, t, 0.6, 0.2, "bandpass", 2600, 700, 0.8, 0.06); this.tone(out, t + 0.3, 3, 0.2, "sawtooth", 44, 58, 0.8, [2, 7]); this.hiss(out, t + 0.3, 3, 0.12, "lowpass", 240, 320, 1, 0.9); this.tone(out, t + 3.2, 0.7, 0.1, "sine", 880, 878); break;
			case "pickup": this.tone(out, t, 0.09, 0.16, "triangle", 620); this.tone(out, t + 0.07, 0.13, 0.16, "triangle", 930); break;
			case "card": for (const [i, f] of [523, 784, 1047].entries()) this.tone(out, t + i * 0.09, 0.3, 0.14, "triangle", f); break;
			case "log": this.hiss(out, t, 0.12, 0.14, "highpass", 3000, 5000); this.tone(out, t + 0.1, 0.5, 0.08, "sine", 392, 390, 0.02); this.tone(out, t + 0.1, 0.5, 0.06, "sine", 466, 464, 0.02); break;
			case "unlock": this.tone(out, t, 0.07, 0.2, "square", 660); this.tone(out, t + 0.1, 0.16, 0.2, "square", 990); this.tone(out, t + 0.26, 0.14, 0.5, "sine", 120, 55); break;
			case "locked": for (const d of [0, 0.13]) this.tone(out, t + d, 0.1, 0.18, "square", 155, 150); break;
			case "console": for (let i = 0; i < 5; i++) this.tone(out, t + i * 0.06, 0.05, 0.1, "square", 700 + 300 * ((i * 7) % 4)); this.tone(out, t + 0.35, 0.5, 0.2, "sawtooth", 300, 40); break;
			case "off": this.tone(out, t, 0.7, 0.25, "sawtooth", 420, 28); this.hiss(out, t, 0.2, 0.25, "highpass", 2500, 4000); break;
			case "roll": this.hiss(out, t, 0.3, 0.16, "bandpass", 1500, 1100, 5, 0.05); this.tone(out, t, 0.25, 0.05, "sine", 1900, 2300, 0.05, [90, 13]); break;
			case "shield": this.tone(out, t, 0.7, 0.12, "sine", 330, 880, 0.3); this.tone(out, t, 0.7, 0.07, "sine", 495, 1320, 0.3); break;
			case "aim": for (const d of [0, 0.12, 0.24]) this.tone(out, t + d, 0.06, 0.16, "square", 1320); break;
			case "beep": for (const d of [0, 0.16, 0.32, 0.44]) this.tone(out, t + d, 0.07, 0.24, "square", 1760); break;
			case "alarm": for (let i = 0; i < 3; i++) this.tone(out, t + i * 0.55, 0.5, 0.16, "sawtooth", 420, 760, 0.05); break;
			case "scratch": for (let i = 0; i < 9; i++) this.hiss(out, t + i * 0.13 + Math.random() * 0.08, 0.07, 0.3, "bandpass", 2200 + Math.random() * 2200, 3200, 7, 0.02); this.tone(out, t, 1.6, 0.12, "sine", 62, 56, 0.6); break;
			case "rustle": for (let i = 0; i < 5; i++) this.hiss(out, t + i * 0.16, 0.06, 0.2 - i * 0.03, "bandpass", 2600 - i * 260, 2900, 7, 0.02); break;
			case "seal": for (let i = 0; i < 3; i++) this.tone(out, t + i * 0.26, 0.2, 0.22, "square", 440, 440, 0.005); this.tone(out, t + 0.1, 0.5, 0.5, "sine", 90, 38); this.hiss(out, t + 0.1, 0.25, 0.5, "lowpass", 900, 200, 1); break;
			case "shriek": this.tone(out, t, 1.1, 0.34, "sawtooth", 520, 1500, 0.08, [160, 41]); this.tone(out, t + 0.2, 0.9, 0.2, "sawtooth", 1300, 380, 0.05, [90, 23]); this.hiss(out, t, 1, 0.3, "bandpass", 2400, 900, 2, 0.1); break;
			case "ally": for (const [i, f] of [330, 440, 660].entries()) this.tone(out, t + i * 0.09, 0.22, 0.24, "triangle", f, f, 0.005); break;
			case "toss": this.hiss(out, t, 0.26, 0.16, "bandpass", 700, 1900, 2, 0.08); this.tone(out, t + 0.22, 0.06, 0.2, "triangle", 900 * r, 500); break;
			case "set": this.tone(out, t, 0.05, 0.25, "triangle", 420, 200); for (const d of [0.12, 0.24]) this.tone(out, t + d, 0.05, 0.14, "square", 1480); break;
			case "emp": this.tone(out, t, 0.9, 0.35, "sawtooth", 1900, 40, 0.004, [220, 63]); this.tone(out, t, 1, 0.5, "sine", 70, 28); this.hiss(out, t, 0.5, 0.35, "highpass", 6000, 1800); break;
			case "burn": this.hiss(out, t, 0.7, 0.55, "bandpass", 300, 1500, 0.6, 0.12); this.tone(out, t, 0.5, 0.35, "sine", 58, 92, 0.15); for (let i = 0; i < 7; i++) this.hiss(out, t + 0.25 + Math.random() * 1.1, 0.03, 0.25, "highpass", 1800 + Math.random() * 2500, 3000, 2); break;
			case "smoke": this.tone(out, t, 0.08, 0.3, "triangle", 300, 90); this.hiss(out, t, 1.5, 0.45, "bandpass", 3600, 900, 0.7, 0.05); break;
			case "leak": this.tone(out, t, 0.16, 0.3, "square", 520, 210, 0.002); this.hiss(out, t + 0.03, 1.1, 0.5, "bandpass", 2600, 900, 0.8, 0.02); for (let i = 0; i < 5; i++) this.tone(out, t + 0.25 + i * 0.13, 0.09, 0.1, "sine", 420 + Math.random() * 260, 240, 0.004); break;
			case "vent": this.hiss(out, t, 0.7, 0.9, "bandpass", 1700, 260, 0.6); for (let i = 0; i < 4; i++) { this.tone(out, t + i * 0.11, 0.35, 0.16, "square", 340 - i * 37, 300 - i * 40, 0.003, [30, 61]); this.play("notice", out, t + 0.25 + i * 0.14, "crawler"); } break;
			case "mend": this.hiss(out, t, 0.35, 0.2, "highpass", 5200, 3500, 1, 0.03); this.tone(out, t, 0.35, 0.06, "sawtooth", 118, 122, 0.03, [40, 50]); break;
			// a note with no breath in it, a little off
			case "hum": for (const [f, v] of [[146.8, 0.2], [148.1, 0.18], [220.5, 0.09], [293, 0.05]]) this.tone(out, t, 2.6, v, "sine", f, f * 0.995, 0.7, [1.4, 4.6]); break;
			// he speaks: no words, only how a voice goes up and down, in your head or out of a tin cone
			case "voice": for (const f of [73.4, 74.1, 110.3]) this.tone(out, t, 3, 0.16, "sine", f, f * 1.01, 1, [1.2, 5]); this.murmur(out, t + 0.8, 0.5, 420, 1.2); break;
			// (a loudspeaker that is switched on: a click and its crackle. No chime, or it is taken for a lift)
			case "tannoy": this.hiss(out, t, 0.05, 0.4, "bandpass", 1500, 900, 2); this.tone(out, t, 0.06, 0.2, "triangle", 190, 90); this.hiss(out, t + 0.06, 2.6, 0.05, "bandpass", 2200, 2000, 1, 0.1); this.murmur(out, t + 0.45, 0.4, 1300, 3); this.hiss(out, t + 2.75, 0.04, 0.3, "bandpass", 1300, 800, 2); break;
			// he calls the others to him: a deep chord that bends down, and his voice under it
			case "call": for (const f of [98, 99.5, 146.8, 195]) this.tone(out, t, 1.9, 0.2, "sawtooth", f, f * 0.72, 0.22, [3, 5]); this.tone(out, t, 1.6, 0.4, "sine", 62, 41, 0.1); this.murmur(out, t + 0.2, 0.35, 420, 1.2); break;
			// a page like any other. (One that tells of a card or a lock has the chime: "log")
			case "page": this.hiss(out, t, 0.09, 0.22, "bandpass", 2400 * r, 3600, 1.2, 0.03); this.hiss(out, t + 0.1, 0.16, 0.26, "bandpass", 3400 * r, 1700, 1.1, 0.05); break;
			// (the same note as at the end of your own ride)
			case "bell": this.tone(out, t, 0.7, 0.4, "sine", 880, 878); break;
			case "wake": for (const f of [110, 113, 164]) this.tone(out, t, 1.6, 0.2, "sawtooth", f, f * 0.55, 0.25, [5, 6]); this.hiss(out, t, 1.2, 0.2, "bandpass", 500, 260, 3, 0.4); break;
			case "seen": for (const d of [0, 0.1]) this.tone(out, t + d, 0.06, 0.16, "sine", 1320 - 330 * Number(d > 0)); break;
			case "notice":
				if (kind === "cantor") this.play("hum", out, t);
				else if (kind && BEASTS.includes(kind)) { const f = kind === "crawler" ? 1500 : kind === "stalker" ? 420 : 820; this.tone(out, t, 0.32, 0.2, "sawtooth", f * r, f * 0.45, 0.02, [f * 0.25, 37]); this.hiss(out, t, 0.3, 0.2, "bandpass", f * 2.2, f, 3, 0.03); }
				else if (kind && HUSKS.includes(kind)) { this.tone(out, t, 0.65, 0.3, "sawtooth", 96 * r, 58, 0.12, [9, 11]); this.hiss(out, t, 0.6, 0.18, "bandpass", 420, 240, 3, 0.15); }
				else if (kind === "brute") { this.tone(out, t, 0.6, 0.4, "sawtooth", 52, 38, 0.05, [6, 15]); this.hiss(out, t + 0.4, 0.35, 0.3, "bandpass", 1500, 700, 1, 0.02); }
				else { this.tone(out, t, 0.09, 0.14, "square", 880 * r); this.tone(out, t + 0.1, 0.16, 0.14, "square", 587 * r); }
				break;
		}
	}
}

/** The names Synth.play knows, for tests. */
/** The sentries near you that have turned since the last time; `faces` keeps where each looks. */
export function turned(g: Game, faces: Map<number, number>): Actor[] {
	const out = g.level.actors.filter(a => a.kind === "turret" && a.state !== "off" && !a.stun && faces.has(a.id) && faces.get(a.id) !== a.dir && Math.hypot(a.x - g.p.x, a.y - g.p.y) <= 9);
	faces.clear(); for (const a of g.level.actors) if (a.kind === "turret") faces.set(a.id, a.dir);
	return out.sort((a, b) => Math.hypot(a.x - g.p.x, a.y - g.p.y) - Math.hypot(b.x - g.p.x, b.y - g.p.y));
}
export const NAMES = ["shatter", "servo", "step", "splash", "weld", "bang", "klaxon", "gas", "pop", "rain", "echo", "freeze", "switch", "burn", "leak", "pistol", "pistol2", "pistol3", "shotgun", "shotgun2", "laser", "laser2", "laser3", "enemy", "bullet", "acid", "boom", "break", "hit", "hurt", "shielded", "strike", "bite", "door", "lift", "pickup", "card", "log", "page", "call", "unlock", "locked", "console", "off", "roll", "shield", "aim", "seen", "beep", "alarm", "scratch", "rustle", "seal", "shriek", "ally", "toss", "set", "emp", "smoke", "vent", "mend", "hum", "voice", "tannoy", "bell", "wake", "notice"];

/** What has to be heard over the shots although it is a small sound (measured: these came out faint). */
const LOUDER: Record<string, number> = { splash: 1.4, weld: 0.8, bang: 0.7, bell: 2.4, voice: 1.4, tannoy: 1.4, hit: 2.2, bite: 2.2, roll: 2.5, notice: 1.8, aim: 1.7, beep: 1.5, alarm: 1.8, scratch: 2, door: 1.7, lift: 1.5, pickup: 1.5, card: 1.6, log: 1.4, page: 1.6, break: 1.8, locked: 1.5, acid: 1.5 };

/** What an event sounds like; null: like nothing. */
export function soundOf(ev: Ev, p: Pos): { name: string; at: Pos; delay: number; kind?: ActorKind; gain?: number } | null {
	switch (ev.type) {
		case "shot": return { name: ev.by === "ally" ? "bullet" : (ev.mk ?? 1) > 1 && `${ev.by}${ev.mk}` in GUNS ? `${ev.by}${ev.mk}` : ev.by, at: ev.from, delay: ev.delay };
		case "toss": return { name: "toss", at: ev.from, delay: ev.delay };
		case "boom": {
			const name = ev.hue === "emp" ? "emp" : ev.hue === "smoke" ? "smoke" : ev.r ? "boom" : "break";
			const strength = ev.strength ?? (ev.hue ? 0 : ev.r);
			return { name, at: ev.at, delay: ev.delay, ...(strength > 0 ? { gain: 1 + strength } : {}) };
		}
		case "float": return ev.tone === "hit" ? { name: "hit", at: ev.at, delay: ev.delay } : ev.tone === "hurt" ? { name: "hurt", at: ev.at, delay: ev.delay } : ev.tone === "shield" ? { name: "shielded", at: ev.at, delay: ev.delay } : null;
		case "dust": case "gone": case "impact": return null;
		case "alarm": return { name: "alarm", at: p, delay: 0 };
		case "deck": return { name: "lift", at: p, delay: 0 };
		case "cue": return { name: ev.what, at: ev.at, delay: 0, ...(ev.kind ? { kind: ev.kind } : {}) };
	}
}

/** The game's sound: silent until the first touch or key, as browsers want it, and while the page is hidden. */
export class Sound {
	private c: AudioContext | null = null;
	private synth: Synth | null = null;
	private effects!: GainNode;
	private bus!: ReverbBus;
	private wet!: GainNode;
	private music!: GainNode;
	private deck = -1;
	private track: { el: HTMLAudioElement; gain: GainNode } | null = null;
	private set: Pick<Settings, "sound" | "music" | "echo" | "around">;
	/** fire and machines, and the game they belong to (none on the title) */
	private around: Around | null = null;
	private last: Game | null = null;
	private faces = new Map<number, number>();
	private base = `${import.meta.env.BASE_URL}sounds/`;
	constructor(set: Pick<Settings, "sound" | "music" | "echo" | "around">) {
		this.set = set;
		const wake = () => { this.start(); };
		for (const type of ["pointerup", "keydown"]) addEventListener(type, wake, { capture: true });
		document.addEventListener("visibilitychange", () => {
			if (!this.c) return;
			if (document.hidden) { void this.c.suspend(); this.track?.el.pause(); } else { void this.c.resume(); this.turn(); }
		});
	}
	private start() {
		if (this.c) { if (this.c.state === "suspended" && !document.hidden) { void this.c.resume(); this.turn(); } return; }
		try { this.c = new AudioContext(); } catch { return; }
		const c = this.c, limit = c.createDynamicsCompressor();
		// (many shots at once must not clip)
		limit.threshold.value = -14; limit.ratio.value = 8; limit.attack.value = 0.003; limit.release.value = 0.16;
		this.effects = c.createGain(); this.music = c.createGain();
		// (where there is no air next to nothing is heard: what comes through the boots)
		const dull = () => { const f = c.createBiquadFilter(), g = c.createGain(); f.type = "lowpass"; f.frequency.value = 20000; f.connect(g); this.air.push({ f, g }); return { in: f, out: g }; }, a = dull(), b = dull(), d = dull();
		this.effects.connect(a.in); a.out.connect(limit).connect(c.destination); this.music.connect(b.in); b.out.connect(c.destination); d.out.connect(c.destination);
		this.synth = new Synth(c, this.effects);
		// (what goes in is already as loud as it is heard, so the echo is turned down with the effects)
		this.wet = c.createGain(); this.wet.connect(this.effects); this.bus = createReverbBus(c, this.wet); this.synth.echo = this.bus.input;
		this.around = new Around(c, d.in, this.bus.input);
		const synth = this.synth;
		for (const name of ["step"] as const) void fetch(`${this.base}${name}.mp3`).then(r => r.arrayBuffer()).then(b => c.decodeAudioData(b)).then(b => { synth.samples[name] = b; }).catch(() => { /* made ones do as well */ });
		void fetch(`${this.base}fx/burning.mp3`).then(r => r.arrayBuffer()).then(b => c.decodeAudioData(b)).then(b => this.around?.record("fire", b)).catch(() => this.around?.make("fire"));
		// (some forty at once: on a phone one of them fails now and then, so each is asked for again. Until then the made ones do)
		const coming = new Map<string, Promise<boolean>>(), get = (name: string): Promise<boolean> => { let p = coming.get(name); if (!p) { p = this.fetched(c, name).then(b => { if (b) synth.samples[name] = b; else coming.delete(name); return !!b; }); coming.set(name, p); } return p; };
		for (const name of Object.keys(RECORDED)) void get(name);
		synth.late = (name, out) => { const asked = performance.now(); void get(name).then(ok => { if (ok && performance.now() - asked < 2500) synth.play(name, out, c.currentTime + 0.01); }); };
		this.levels(this.set);
	}
	/** One recorded sound, asked for up to five times. */
	private async fetched(c: AudioContext, name: string): Promise<AudioBuffer | null> {
		for (let n = 0; n < 5; n++) {
			if (n) await new Promise(done => setTimeout(done, 600 * 2 ** n));
			try { const r = await fetch(`${this.base}fx/${name}.mp3`); if (r.ok) return await c.decodeAudioData(await r.arrayBuffer()); } catch { /* once more */ }
		}
		return null;
	}
	/** From the settings: 0 to 10 each, 0 is off. */
	levels(set: Pick<Settings, "sound" | "music" | "echo" | "around">) {
		this.set = { sound: set.sound, music: set.music, echo: set.echo, around: set.around };
		if (!this.c) return;
		this.around?.level(set.around, set.echo > 0); this.breathe();
		this.effects.gain.setTargetAtTime((set.sound / 10) ** 2 * 1.1, this.c.currentTime, 0.03);
		// (6 is as in VoidCrew, 10 nearly three times that; at 0 the echo has nothing to work out)
		if (this.synth) this.synth.echo = set.echo ? this.bus.input : null;
		this.wet.gain.setTargetAtTime((set.echo / 6) ** 2, this.c.currentTime, 0.05);
		this.music.gain.setTargetAtTime((set.music / 10) ** 2 * 1.2, this.c.currentTime, 0.1);
		this.turn();
	}
	/** The music of the title and of the ending, until a deck has its own again. */
	theme() { this.slow(false); this.hush(false); this.deck = TITLE; this.last = null; this.breathe(); this.turn(); }
	/** The steady sounds, as they are heard from where the hero stands now. */
	private breathe(ways: Ways = {}) { const g = this.last; this.around?.set(g && !g.over && this.set.around ? heard(g, ways) : []); }
	/** Each deck has its music; from one to the next they cross. Turned off, nothing is loaded. */
	private turn() {
		if (!this.c || this.deck === -1) return;
		const c = this.c, name = this.deck === TITLE ? "title" : MUSIC[this.deck], now = this.track;
		if (!this.set.music) { now?.el.pause(); return; }
		if (now?.el.dataset.name === name) { if (now.el.paused) void now.el.play().catch(() => { /* the next touch tries again */ }); return; }
		if (now) { now.gain.gain.setTargetAtTime(0, c.currentTime, 0.9); setTimeout(() => { now.el.pause(); now.el.removeAttribute("src"); now.el.load(); now.gain.disconnect(); }, 5000); }
		const el = new Audio(`${this.base}${name}.mp3`), gain = c.createGain();
		el.loop = true; el.dataset.name = name; el.preservesPitch = false; el.defaultPlaybackRate = el.playbackRate = this.rate;
		gain.gain.value = 0; gain.gain.setTargetAtTime(1, c.currentTime + 0.4, 1.2);
		c.createMediaElementSource(el).connect(gain).connect(this.music);
		this.track = { el, gain };
		void el.play().catch(() => { /* the next touch tries again */ });
	}
	/** With Surge on the music runs slower and lower, as a tape does; the sounds of the deck do not. */
	slow(on: boolean) {
		const to = on ? 0.72 : 1; if (this.goal === to) return; this.goal = to; clearInterval(this.gliding);
		this.gliding = window.setInterval(() => { this.rate += Math.sign(to - this.rate) * Math.min(0.02, Math.abs(to - this.rate)); if (this.track) this.track.el.playbackRate = this.rate; if (this.rate === to) clearInterval(this.gliding); }, 40);
	}
	private air: { f: BiquadFilterNode; g: GainNode }[] = []; private hushed = false;
	/** In a vacuum: the music far off and dull, everything else a thud. */
	private hush(on: boolean) {
		if (this.hushed === on || !this.c) return; this.hushed = on; const t = this.c.currentTime, k = on ? 0.25 : 0.6;
		this.air.forEach(({ f, g }, i) => { f.frequency.setTargetAtTime(on ? [260, 130, 200][i] : 20000, t, k); g.gain.setTargetAtTime(on ? [0.8, 0.45, 0.4][i] : 1, t, k); });
	}
	private rate = 1; private goal = 1; private gliding = 0;
	/** After every turn, and for a new game: what happened, and whether the hero took a step. */
	/** One step, in the film at a lift. */
	stride(g: Game) { if (this.c && this.synth && this.set.sound && this.c.state === "running") this.synth.play("step", this.synth.place(voicesOf(g.level, g.p, g.p, {}), 0.7), this.c.currentTime + 0.01); }
	turnDone(g: Game, stepped: boolean) {
		if (this.deck !== g.deck) { this.deck = g.deck; this.turn(); }
		this.last = g; this.hush(!g.over && breathless(g.level, g.p));
		const ways: Ways = {};
		if (this.c) { const ring = ringOf(g.level, g.p); this.bus.setRoom(ring.decay, ring.softness); this.breathe(ways); }
		if (!this.c || !this.synth || !this.set.sound || this.c.state !== "running") return;
		const t = this.c.currentTime + 0.01, count = new Map<string, number>();
		const wet = g.events.some(e => e.type === "cue" && e.what === "splash" && e.at.x === g.p.x && e.at.y === g.p.y);
		if (stepped && !wet) this.synth.play("step", this.synth.place(voicesOf(g.level, g.p, g.p, ways), 0.7), t);
		for (const a of turned(g, this.faces).slice(0, 2)) { const voices = voicesOf(g.level, g.p, a, ways); if (voices.length && this.set.around) this.synth.play("servo", this.synth.place(voices, 0.8 * this.set.around / 6), t + 0.05); }
		for (const ev of g.events) {
			const s = soundOf(ev, g.p);
			if (!s) continue;
			// (of a swarm that bites three are heard, not five at the same instant)
			const n = count.get(s.name) ?? 0, voices = s.name === "bell" || s.name === "echo" ? [distant(g.p, s.at)] : voicesOf(g.level, g.p, s.at, ways);
			if (!voices.length || n >= 3) continue;
			count.set(s.name, n + 1);
			this.synth.play(s.name, this.synth.place(voices, s.gain ?? LOUDER[s.name] ?? 1), t + s.delay / 1000 + (s.delay ? 0 : n * 0.06), s.kind);
		}
	}
}
