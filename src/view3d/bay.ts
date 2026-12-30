import * as THREE from "three";
import { airless, OPEN } from "../core/bay.ts";
import { visible } from "../core/game.ts";
import type { Ev, Game, Level, Pos, Works } from "../core/types.ts";
import { deepOf } from "./level.ts";

/** How high the opening is over the deck, how long the shutter takes, how long somebody flies to it and is seen beyond it (ms). */
const HIGH = 1.62, ROLLS = 900, FLIES = 420, FADES = 4600, STREAKS = 220;
type Gone = Extract<Ev, { type: "gone" }>;
interface Flier { o: THREE.Object3D; from: THREE.Vector3; to: THREE.Vector3; at: number; spin: number; size: number }
export interface Parts { paint(color: string): THREE.Material; glow(color: string): THREE.Material; lit(m: THREE.MeshStandardMaterial): void; /** a picture of what flies; null: a piece of scrap */ picture(e: Gone): THREE.Object3D | null }

/** The door of a hangar: a shutter that rolls up into the wall, behind it space, and the wind that takes everything along. */
export class BayDoor {
	readonly root = new THREE.Group();
	private built = new THREE.Group(); private flying = new THREE.Group();
	private box = new THREE.BoxGeometry(1, 1, 1); private sheet = new THREE.PlaneGeometry(1, 1);
	private parts: Parts; private level: Level["tiles"] | null = null; private work: Works | null = null; private far = 0; private deep = 0;
	private shutter: THREE.Mesh | null = null; private map: THREE.CanvasTexture; private metal: THREE.MeshStandardMaterial;
	private lamps: THREE.Mesh[] = []; private red: THREE.Material; private off: THREE.Material;
	private k = 0; private last = 0; private fliers: Flier[] = []; private seen: unknown = null;
	private space: THREE.ShaderMaterial; private wind: THREE.LineSegments<THREE.BufferGeometry, THREE.ShaderMaterial>; private blows = 0;
	constructor(parts: Parts) {
		this.parts = parts; this.root.visible = false;
		const c = document.createElement("canvas"); c.width = 256; c.height = 256; const q = c.getContext("2d")!;
		// ribs of steel, and a hatched bar at the foot
		for (let y = 0; y < 256; y += 16) { q.fillStyle = "#6c7682"; q.fillRect(0, y, 256, 16); q.fillStyle = "#8d98a5"; q.fillRect(0, y, 256, 3); q.fillStyle = "#3a424d"; q.fillRect(0, y + 12, 256, 4); }
		for (const x of [0, 126, 252]) { q.fillStyle = "#4b5561"; q.fillRect(x, 0, 4, 256); }
		q.fillStyle = "#1b1e23"; q.fillRect(0, 226, 256, 30); q.fillStyle = "#e0a92e"; for (let x = -32; x < 256; x += 32) { q.beginPath(); q.moveTo(x, 256); q.lineTo(x + 16, 256); q.lineTo(x + 46, 226); q.lineTo(x + 30, 226); q.fill(); }
		this.map = new THREE.CanvasTexture(c); this.map.colorSpace = THREE.SRGBColorSpace; this.map.wrapS = this.map.wrapT = THREE.RepeatWrapping; this.map.magFilter = THREE.NearestFilter; this.map.anisotropy = 4;
		this.metal = new THREE.MeshStandardMaterial({ map: this.map, roughness: 0.6, metalness: 0.2, emissive: "#ffffff", emissiveMap: this.map, emissiveIntensity: 0.05 }); parts.lit(this.metal);
		// deep black, stars at the end of each line of sight, and far down the rim of the planet
		this.space = new THREE.ShaderMaterial({ toneMapped: false, vertexShader: "varying vec3 vAt; void main() { vec4 p = modelMatrix * vec4(position, 1.0); vAt = p.xyz; gl_Position = projectionMatrix * viewMatrix * p; }",
			fragmentShader: `varying vec3 vAt; float h(vec2 p) { p = fract(p * vec2(123.34, 456.21)); p += dot(p, p + 45.32); return fract(p.x * p.y); }
				float stars(vec2 q, float odds) { vec2 c = floor(q), f = fract(q) - 0.5; float r = h(c); vec2 o = (vec2(h(c + 3.1), h(c + 7.7)) - 0.5) * 0.7; return step(1.0 - odds, r) * smoothstep(0.13, 0.03, length(f - o)) * (0.35 + 0.65 * h(c + 11.0)); }
				void main() { vec3 d = normalize(vAt - cameraPosition); vec2 q = d.xy / max(0.2, -d.z);
					vec3 c = vec3(0.002, 0.004, 0.011) + vec3(0.02, 0.012, 0.045) * smoothstep(0.35, 1.0, 0.5 + 0.5 * sin(q.x * 5.0 + q.y * 3.0 + 1.0)); c += vec3(0.8, 0.9, 1.0) * stars(q * 95.0, 0.3) + vec3(1.0, 0.85, 0.7) * 0.6 * stars(q * 170.0 + 9.0, 0.3);
					gl_FragColor = vec4(c, 1.0);
					#include <colorspace_fragment>
				}` });
		this.red = parts.glow("#ff3b2a"); this.off = parts.paint("#4a1c18");
		const seeds = new Float32Array(STREAKS * 2 * 4), pos = new Float32Array(STREAKS * 2 * 3), chance = (i: number) => { const v = Math.sin(i * 78.233) * 43758.5453; return v - Math.floor(v); };
		for (let i = 0; i < STREAKS * 2; i++) { const n = i >> 1; seeds.set([chance(n + 0.1), chance(n + 0.4), chance(n + 0.7), i % 2], i * 4); }
		const g = new THREE.BufferGeometry(); g.setAttribute("position", new THREE.BufferAttribute(pos, 3)); g.setAttribute("seed", new THREE.BufferAttribute(seeds, 4));
		this.wind = new THREE.LineSegments(g, new THREE.ShaderMaterial({ transparent: true, depthWrite: false, toneMapped: false, blending: THREE.AdditiveBlending, uniforms: { time: { value: 0 }, much: { value: 0 }, room: { value: new THREE.Vector4() }, mouth: { value: new THREE.Vector4() }, low: { value: 0 } },
			// (from anywhere in the room, faster and faster, to the opening)
			vertexShader: `attribute vec4 seed; uniform float time, low; uniform vec4 room, mouth; varying float vA;
				void main() { float k = fract(seed.z * 7.0 + time * (0.9 + 0.5 * seed.x)); k = clamp(k - seed.w * 0.05, 0.0, 1.0); float e = k * k;
					vec3 a = vec3(mix(room.x, room.z, seed.x), low + 0.1 + 1.3 * seed.y, mix(room.y, room.w, fract(seed.z * 13.0))), b = vec3(mouth.x + (seed.y - 0.5) * mouth.w * 0.8, low + 0.3 + 1.2 * seed.x, mouth.y);
					vA = (1.0 - seed.w) * smoothstep(0.0, 0.25, k) * 0.55; gl_Position = projectionMatrix * modelViewMatrix * vec4(mix(a, b, e), 1.0); }`,
			fragmentShader: "uniform float much; varying float vA; void main() { gl_FragColor = vec4(vec3(0.75, 0.86, 1.0) * vA * much, 1.0); }" }));
		this.wind.frustumCulled = false; this.wind.raycast = () => {}; this.wind.renderOrder = 7; this.wind.visible = false;
		this.root.add(this.built, this.flying, this.wind);
	}
	private part(m: THREE.Material, size: [number, number, number], at: [number, number, number], flat = false) { const o = new THREE.Mesh(flat ? this.sheet : this.box, m); o.scale.set(...size); o.position.set(...at); this.built.add(o); return o; }
	private build(l: Level, w: Works) {
		this.built.clear(); this.lamps = []; this.work = w; const { x, y, w: wide } = w.mouth!, deep = deepOf(l), mid = x + (wide - 1) / 2, z = y + 0.5, tall = HIGH + deep, steel = this.parts.paint("#4c5663"), yellow = this.parts.paint("#e0a92e"); this.far = z; this.deep = deep;
		this.part(this.space, [wide, tall, 1], [mid, HIGH - tall / 2, z + 0.03], true);
		this.shutter = this.part(this.metal, [wide, tall, 1], [mid, HIGH - tall / 2, z + 0.06], true); this.map.repeat.set(wide / 2.5, tall / 2.5);
		for (const s of [-1, 1]) { this.part(steel, [0.2, tall + 0.2, 0.22], [mid + s * (wide / 2 + 0.05), HIGH - tall / 2 + 0.05, z + 0.1]); this.part(yellow, [0.05, tall, 0.24], [mid + s * (wide / 2 - 0.05), HIGH - tall / 2, z + 0.1]); }
		this.part(steel, [wide + 0.3, 0.24, 0.3], [mid, HIGH + 0.1, z + 0.13]); this.part(yellow, [wide, 0.04, 0.32], [mid, HIGH - 0.03, z + 0.13]);
		for (const s of [-0.4, 0, 0.4]) this.lamps.push(this.part(this.off, [0.2, 0.08, 0.06], [mid + s * wide, HIGH + 0.1, z + 0.3]) as THREE.Mesh);
		const r = l.pit ?? l.rooms[w.room], u = this.wind.material.uniforms; u.room.value.set(r.x, r.y, r.x + r.w - 1, r.y + r.h - 1); u.mouth.value.set(mid, z, 0, wide); u.low.value = -deep;
		this.k = w.state === "on" ? 1 : 0;
	}
	sync(g: Game) {
		const l = g.level, w = l.works?.find(w => w.mouth);
		this.root.visible = !!w; if (!w) { this.level = null; this.work = null; return; }
		if (l.tiles !== this.level) { this.level = l.tiles; this.build(l, w); for (const f of this.fliers) f.o.removeFromParent(); this.fliers = []; this.seen = g.events; }
		this.work = w; const here = airless(l, w, g.p), at = { x: w.mouth!.x + (w.mouth!.w >> 1), y: w.mouth!.y + 1 };
		this.root.visible = here || visible(g, at) || !!g.explored[at.y * l.w + at.x]; this.blows = w.state === "on" && (here || visible(g, at)) ? (w.t >= OPEN - 3 ? 1 : 0.45) : 0;
		if (g.events !== this.seen) {
			this.seen = g.events; const low = -deepOf(l);
			for (const e of g.events) if (e.type === "gone" && e.delay >= 0) {
				const o = this.parts.picture(e) ?? this.scrap(), from = new THREE.Vector3(e.at.x, low + 0.1, e.at.y), i = this.fliers.length;
				this.flying.add(o); o.visible = false; this.fliers.push({ o, from, to: new THREE.Vector3(e.to.x + 0.2 * Math.sin(i * 2.1), low + 0.7 + 0.5 * Math.abs(Math.sin(i * 1.3)), this.far + 0.12), at: performance.now() + 60 * (i % 7), spin: (i % 2 ? 1 : -1) * (1.2 + (i % 3) * 0.7), size: o.scale.x });
			}
		}
	}
	/** What had fallen before goes the same way. */
	sweep(all: { sheet: string; at: Pos }[], of: (sheet: string) => THREE.Object3D) {
		if (!this.work) return; const m = this.work.mouth!, low = -this.deep;
		all.forEach((q, i) => { const o = of(q.sheet); o.visible = false; this.flying.add(o); this.fliers.push({ o, from: new THREE.Vector3(q.at.x, low + 0.05, q.at.y), to: new THREE.Vector3(m.x + (m.w - 1) * (0.2 + 0.6 * Math.abs(Math.sin(i * 1.9 + q.at.x))), low + 0.4 + 0.7 * Math.abs(Math.sin(i * 1.1)), this.far + 0.12), at: performance.now() + 90 * (i % 6), spin: (i % 2 ? 1 : -1) * (1 + (i % 3) * 0.6), size: 1 }); });
	}
	private scrap() { const o = new THREE.Mesh(this.box, this.parts.paint("#7b8490")); o.scale.setScalar(0.2); return o; }
	frame(now: number) {
		const w = this.work, dt = Math.min(60, now - this.last); this.last = now; if (!w || !this.shutter) return;
		const to = w.state === "on" ? 1 : 0; if (this.k !== to) this.k = to ? Math.min(1, this.k + dt / ROLLS) : Math.max(0, this.k - dt / ROLLS);
		// (it rolls up: what is left of it is its lower part)
		const { w: wide } = w.mouth!, tall = HIGH + this.deep, e = this.k * this.k * (3 - 2 * this.k), left = Math.max(0.001, 1 - e); this.shutter.visible = left > 0.01; this.shutter.scale.set(wide, tall * left, 1); this.shutter.position.y = HIGH - tall * left / 2; this.map.repeat.y = tall * left / 2.5;
		const on = (w.state === "warn" || w.state === "on") && now % 700 < 380; for (const o of this.lamps) o.material = on ? this.red : this.off;
		const u = this.wind.material.uniforms; u.time.value = now / 1000 % 3600; u.much.value += (this.blows * this.k - u.much.value) * Math.min(1, dt / 250); this.wind.visible = u.much.value > 0.02;
		// first through the room, then ever smaller among the stars: it goes on beyond the wall, and there is nothing to stand before
		for (const f of this.fliers) {
			const t = now - f.at; f.o.visible = t >= 0; if (t < 0) continue;
			const a = Math.min(1, t / FLIES), b = Math.min(1, Math.max(0, (t - FLIES) / FADES)), s = f.size / (1 + 6 * b);
			f.o.position.lerpVectors(f.from, f.to, a * a); f.o.position.y += 0.35 * b; f.o.position.x += Math.sin(f.spin * 3) * 0.6 * b; f.o.rotation.z = f.spin * (a + 2.4 * b); f.o.scale.setScalar(Math.max(0.001, b >= 1 ? 0.001 : s)); if (b >= 1) f.o.removeFromParent();
		}
		this.fliers = this.fliers.filter(f => f.o.parent);
	}
	dispose() { this.box.dispose(); this.sheet.dispose(); this.map.dispose(); this.metal.dispose(); this.space.dispose(); this.wind.geometry.dispose(); this.wind.material.dispose(); }
}
