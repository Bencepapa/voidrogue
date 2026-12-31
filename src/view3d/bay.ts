import { EXTRA_LIGHTS } from "@engine/render/extraLights";
import * as THREE from "three";
import { airless, OPEN, sill } from "../core/bay.ts";
import { visible } from "../core/game.ts";
import type { Ev, Game, Level, Pos, Works } from "../core/types.ts";
import { pitAt } from "../core/grid.ts";
import { deepOf, floorOf } from "./level.ts";

/** How high the opening is over the deck, how long the shutter takes, how long somebody flies to it and is seen beyond it (ms). */
const TALL = 1.62, HIGH = TALL, ROLLS = 900, FLIES = 420, FADES = 4600, STREAKS = 220;
/** how high space lies before the big window */
const OUTSIDE = 1.02;
/** Is its opening open? The big window has no shutter down until there is no glass. */
const stands = (w: Works) => w.kind === "pane" ? !w.done && w.state !== "rest" : w.state === "on";
type Gone = Extract<Ev, { type: "gone" }>;
interface Flier { o: THREE.Object3D; from: THREE.Vector3; to: THREE.Vector3; at: number; spin: number; size: number }
export interface Parts { paint(color: string): THREE.Material; glow(color: string): THREE.Material; lit(m: THREE.MeshStandardMaterial, relief: THREE.Texture): void; /** a picture of what flies; null: a piece of scrap */ picture(e: Gone): THREE.Object3D | null }

/** All hangar doors of a deck. */
export class BayDoors {
	readonly root = new THREE.Group();
	private all: BayDoor[] = []; private level: Level["tiles"] | null = null; private parts: Parts; private spare: BayDoor;
	// (one is there from the start, so that its programs are made while the deck loads)
	constructor(parts: Parts) { this.parts = parts; this.spare = new BayDoor(parts); this.root.add(this.spare.root); }
	sync(g: Game) {
		const works = g.level.works?.filter(w => w.mouth) ?? [];
		if (g.level.tiles !== this.level) { this.level = g.level.tiles; while (this.all.length > Math.max(1, works.length)) { const o = this.all.pop()!; o.root.removeFromParent(); o.dispose(); } if (!this.all.length) this.all.push(this.spare); while (this.all.length < works.length) { const o = new BayDoor(this.parts); this.all.push(o); this.root.add(o.root); } if (!works.length) EXTRA_LIGHTS.list = []; }
		this.all.forEach((o, i) => o.sync(g, works[i]));
	}
	sweep(all: { sheet: string; at: Pos }[], of: (sheet: string) => THREE.Object3D) { for (const o of this.all) o.sweep(all.filter(q => o.owns(q.at)), of); }
	frame(now: number) { for (const o of this.all) o.frame(now); if (this.all.some(o => o.work)) EXTRA_LIGHTS.list = this.all.flatMap((o, i) => o.lights.map(q => ({ ...q, key: `${q.key} ${i}` }))); }
	dispose() { for (const o of new Set([this.spare, ...this.all])) o.dispose(); EXTRA_LIGHTS.list = []; }
}
/** The door of a hangar: a shutter that rolls up into the wall, behind it space, and the wind that takes everything along. All in the door's own directions: the middle of its foot is 0, 0, and the hangar lies toward +z. */
class BayDoor {
	readonly root = new THREE.Group();
	private built = new THREE.Group(); private flying = new THREE.Group();
	private box = new THREE.BoxGeometry(1, 1, 1); private sheet = new THREE.PlaneGeometry(1, 1);
	private parts: Parts; private level: Level["tiles"] | null = null; private tiles: Level | null = null; work: Works | null = null; private deep = 0; private far = false; private high = HIGH; lights: typeof EXTRA_LIGHTS.list = [];
	private shutter: THREE.Mesh | null = null; private map: THREE.Texture; private relief: THREE.Texture; private post: THREE.MeshStandardMaterial; private maps: THREE.Texture[] = []; private beams: THREE.Mesh<THREE.PlaneGeometry, THREE.ShaderMaterial>; private shines: { x: number; y: number; z: number }[] = []; private metal: THREE.MeshStandardMaterial;
	private lamps: THREE.Mesh[] = []; private red: THREE.Material; private off: THREE.Material;
	private k = 0; private last = 0; private fliers: Flier[] = []; private seen: unknown = null;
	private space: THREE.ShaderMaterial; private wind: THREE.LineSegments<THREE.BufferGeometry, THREE.ShaderMaterial>; private blows = 0;
	constructor(parts: Parts) {
		this.parts = parts; this.root.visible = false;
		const load = (name: string, color = true) => { const t = new THREE.TextureLoader().load(`${import.meta.env.BASE_URL}props/${name}.png`); if (color) t.colorSpace = THREE.SRGBColorSpace; t.wrapS = t.wrapT = THREE.RepeatWrapping; t.magFilter = THREE.NearestFilter; t.anisotropy = 4; this.maps.push(t); return t; };
		const steel = (map: THREE.Texture, relief: THREE.Texture) => { const m = new THREE.MeshStandardMaterial({ map, roughness: 0.6, metalness: 0.2, emissive: "#ffffff", emissiveMap: map, emissiveIntensity: 0.03 }); parts.lit(m, relief); return m; };
		this.metal = steel(this.map = load("bay_shutter"), this.relief = load("bay_shutter_normal", false));
		// (of the post only its middle, the rail)
		{ const map = load("bay_frame"), relief = load("bay_frame_normal", false); for (const t of [map, relief]) { t.repeat.set(0.3, 2.6); t.offset.set(0.35, 0); } this.post = steel(map, relief); }
		// what the warning lamps throw over the floor as they turn, and the day that falls in through the open door
		this.beams = new THREE.Mesh(new THREE.PlaneGeometry(1, 1), new THREE.ShaderMaterial({ transparent: true, depthWrite: false, toneMapped: false, blending: THREE.AdditiveBlending, uniforms: { back: { value: new THREE.Matrix4() }, floor1: { value: null }, time: { value: 0 }, warn: { value: 0 }, day: { value: 0 }, mouth: { value: new THREE.Vector4() } },
			vertexShader: "uniform mat4 back; varying vec3 vAt, vWorld; void main() { vec4 p = modelMatrix * vec4(position, 1.0); vWorld = p.xyz; vAt = (back * p).xyz; gl_Position = projectionMatrix * viewMatrix * p; }",
			fragmentShader: `uniform sampler2D floor1; uniform float time, warn, day; uniform vec4 mouth; varying vec3 vAt, vWorld;
				void main() { vec3 f = texture2D(floor1, vec2(vWorld.x + 0.5, 0.5 - vWorld.z)).rgb * 2.6 + 0.05, sum = vec3(0.0);
					if (warn > 0.0) for (int i = 0; i < 3; i++) { float s = float(i) - 1.0; vec2 d = vAt.xz - vec2(mouth.x + s * mouth.w * 0.4, mouth.y); float far = length(d), a = atan(d.y, d.x) - time * 9.0 * (i == 1 ? -1.0 : 1.0) - s * 2.1; sum += vec3(1.0, 0.42, 0.06) * pow(0.5 + 0.5 * cos(a), 22.0) * smoothstep(0.0, 0.8, far) * 2.2 / (1.0 + 0.10 * far * far); }
					float side = max(0.0, abs(vAt.x - mouth.x) - mouth.w * 0.5), out1 = max(0.0, vAt.z - mouth.y); sum = sum * warn + vec3(0.78, 0.88, 1.0) * day * 1.5 * exp(-side * side / (0.4 + out1 * 0.9)) / (1.0 + 0.13 * out1 * out1);
					gl_FragColor = vec4(sum * f, 1.0);
					#include <colorspace_fragment>
				}` }));
		this.beams.rotation.x = -Math.PI / 2; this.beams.renderOrder = 2; this.beams.raycast = () => {}; this.beams.material.uniforms.floor1.value = this.plates("floor1");
		// deep black, stars at the end of each line of sight, and far down the rim of the planet
		this.space = new THREE.ShaderMaterial({ toneMapped: false, uniforms: { back: { value: new THREE.Matrix4() } }, vertexShader: "varying vec3 vAt; void main() { vec4 p = modelMatrix * vec4(position, 1.0); vAt = p.xyz; gl_Position = projectionMatrix * viewMatrix * p; }",
			fragmentShader: `uniform mat4 back; varying vec3 vAt; float h(vec2 p) { p = fract(p * vec2(123.34, 456.21)); p += dot(p, p + 45.32); return fract(p.x * p.y); }
				float stars(vec2 q, float odds) { vec2 c = floor(q), f = fract(q) - 0.5; float r = h(c); vec2 o = (vec2(h(c + 3.1), h(c + 7.7)) - 0.5) * 0.7; return step(1.0 - odds, r) * smoothstep(0.13, 0.03, length(f - o)) * (0.35 + 0.65 * h(c + 11.0)); }
				void main() { vec3 d = mat3(back) * normalize(vAt - cameraPosition); vec2 q = d.xy / max(0.2, -d.z);
					vec3 c = vec3(0.002, 0.004, 0.011) + vec3(0.02, 0.012, 0.045) * smoothstep(0.35, 1.0, 0.5 + 0.5 * sin(q.x * 5.0 + q.y * 3.0 + 1.0)); c += vec3(0.8, 0.9, 1.0) * stars(q * 95.0, 0.3) + vec3(1.0, 0.85, 0.7) * 0.6 * stars(q * 170.0 + 9.0, 0.3);
					gl_FragColor = vec4(c, 1.0);
					#include <colorspace_fragment>
				}` });
		this.red = parts.glow("#ff9a2e"); this.off = parts.paint("#5a3312");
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
		this.root.add(this.built, this.flying, this.wind, this.beams);
	}
	/** The floor that the light falls on, as it is painted. */
	private plates(name: string) { const t = new THREE.TextureLoader().load(`${import.meta.env.BASE_URL}textures/${name}/diffuse.png`); t.wrapS = t.wrapT = THREE.RepeatWrapping; t.colorSpace = THREE.SRGBColorSpace; this.maps.push(t); return t; }
	private part(m: THREE.Material, size: [number, number, number], at: [number, number, number], flat = false) { const o = new THREE.Mesh(flat ? this.sheet : this.box, m); o.scale.set(...size); o.position.set(...at); this.built.add(o); return o; }
	/** Behind steel instead of glass the room is darker, most of all where the window was; not the cabin, which has its own lamp. */
	private dusk: THREE.Mesh<THREE.PlaneGeometry, THREE.ShaderMaterial> | null = null;
	private darken(l: Level, w: Works) {
		const r = l.rooms[w.room], c = w.cabin!, m = new THREE.Mesh(new THREE.PlaneGeometry(1, 1), new THREE.ShaderMaterial({ transparent: true, depthWrite: false, toneMapped: false, uniforms: { k: { value: 0 }, corner: { value: new THREE.Vector2(c.x - 0.5, c.y - 2.5) }, from: { value: new THREE.Vector2(r.y - 0.5, r.y + r.h - 0.5) } },
			vertexShader: "varying vec2 vAt; void main() { vec4 p = modelMatrix * vec4(position, 1.0); vAt = p.xz; gl_Position = projectionMatrix * viewMatrix * p; }",
			fragmentShader: "uniform float k; uniform vec2 corner, from; varying vec2 vAt; void main() { if (vAt.x > corner.x && vAt.y > corner.y) discard; gl_FragColor = vec4(0.0, 0.0, 0.0, k * mix(0.55, 0.82, smoothstep(from.x, from.y, vAt.y))); }" }));
		m.rotation.x = -Math.PI / 2; m.scale.copy(this.beams.scale); m.position.copy(this.beams.position); m.position.y = 0.056; m.renderOrder = 1; m.raycast = () => {}; this.dusk = m; this.root.add(m);
	}
	private build(l: Level, w: Works, deck: number) {
		// (only the pit of a hangar has the grating)
		this.beams.material.uniforms.floor1.value = this.plates(w.kind === "pane" ? floorOf(deck) : "floor1");
		this.built.clear(); this.lamps = []; this.work = w; const { x, y, w: wide, side } = w.mouth!, big = side === 4, deep = big ? 0 : deepOf(l), mid = 0, z = 0, HIGH = this.high = side ? 0.98 : TALL, tall = HIGH + deep, steel = this.parts.paint("#4c5663"), yellow = this.parts.paint("#e0a92e"); this.deep = deep;
		this.root.position.set(side && !big ? x + (side === 6 ? 0.5 : -0.5) : x + (wide - 1) / 2, 0, big ? y - 0.5 : side ? y + (wide - 1) / 2 : y + 0.5); this.root.rotation.y = big ? Math.PI : side === 6 ? Math.PI / 2 : side === 2 ? -Math.PI / 2 : 0; this.root.updateMatrixWorld(true);
		const back = this.root.matrixWorld.clone().invert(); this.beams.material.uniforms.back.value.copy(back); this.space.uniforms.back.value.copy(back);
		// (its floor, in those directions)
		const q = pitAt(l, x + (side === 6 ? 1 : side === 2 ? -1 : 0), y + (big ? -1 : side ? 0 : 1)) ?? l.rooms[w.room], one = this.root.worldToLocal(new THREE.Vector3(q.x - 0.5, 0, q.y - 0.5)), two = this.root.worldToLocal(new THREE.Vector3(q.x + q.w - 0.5, 0, q.y + q.h - 0.5)), r = { x: Math.min(one.x, two.x), y: Math.min(one.z, two.z), w: Math.abs(one.x - two.x), h: Math.abs(one.z - two.z) };
		// (the big window: its shutter hangs where the glass was, and space lies before it, where you look from)
		if (big) { const o = this.part(this.space, [wide + 40, 24, 1], [mid, OUTSIDE, -13.7], true); o.rotation.x = -Math.PI / 2; }
		else this.part(this.space, [wide, tall, 1], [mid, HIGH - tall / 2, z + 0.03], true);
		this.metal.side = big ? THREE.DoubleSide : THREE.FrontSide;
		this.shutter = this.part(this.metal, [wide, tall, 1], [mid, HIGH - tall / 2, big ? -0.5 : z + 0.06], true); this.map.repeat.set(wide / 2.6, 1); this.relief.repeat.copy(this.map.repeat);
		if (!big) for (const s of [-1, 1]) { this.part(steel, [0.34, tall + 0.2, 0.2], [mid + s * (wide / 2 + 0.12), HIGH - tall / 2 + 0.05, z + 0.09]); this.part(this.post, [0.34, tall, 1], [mid + s * (wide / 2 + 0.12), HIGH - tall / 2, z + 0.196], true); this.part(yellow, [0.03, tall, 0.2], [mid + s * (wide / 2 - 0.05), HIGH - tall / 2, z + 0.09]); }
		if (!big) this.part(steel, [wide + 0.3, 0.24, 0.3], [mid, HIGH + 0.1, z + 0.13]); if (!big) this.part(yellow, [wide, 0.04, 0.32], [mid, HIGH - 0.03, z + 0.13]);
		for (const s of [-0.4, 0, 0.4]) this.lamps.push(this.part(this.off, [0.2, 0.08, 0.06], [mid + s * wide, HIGH + (big ? 0.06 : 0.1), big ? -0.5 : z + 0.3]) as THREE.Mesh);
		this.shines = [-0.4, 0, 0.4].map(s => ({ x: mid + s * wide, y: HIGH - 0.1, z: z + 0.75 }));
		this.beams.scale.set(r.w, r.h, 1); this.beams.position.set(r.x + r.w / 2, -deep + 0.05, r.y + r.h / 2); if (this.dusk) { this.dusk.removeFromParent(); this.dusk.geometry.dispose(); this.dusk.material.dispose(); this.dusk = null; } if (w.cabin) this.darken(l, w); this.beams.material.uniforms.mouth.value.set(mid, z, 0, wide);
		const u = this.wind.material.uniforms; u.room.value.set(r.x + 0.5, r.y + 0.5, r.x + r.w - 0.5, r.y + r.h - 0.5);
		// (not out of the cabin: that keeps its air. In these directions it lies at the left)
		if (w.cabin) u.room.value.x += l.rooms[w.room].x + l.rooms[w.room].w - w.cabin.x;
		 u.mouth.value.set(mid, z, 0, wide); u.low.value = -deep;
		this.k = stands(w) ? 1 : 0;
	}
	/** Is that place in this hangar? */
	owns(q: Pos) { const l = this.tiles, w = this.work; return !!l && !!w && l.roomAt[q.y * l.w + q.x] === w.room; }
	private local(q: Pos, y: number) { return this.root.worldToLocal(new THREE.Vector3(q.x, y, q.y)); }
	sync(g: Game, w: Works | undefined) {
		this.far = !!w && Math.min(...sill(w).map(c => Math.hypot(c.x - g.p.x, c.y - g.p.y))) > 19;
		const l = this.tiles = g.level;
		this.root.visible = !!w; if (!w) { this.level = null; this.work = null; this.lights = []; return; }
		if (l.tiles !== this.level) { this.level = l.tiles; this.build(l, w, g.deck); for (const f of this.fliers) f.o.removeFromParent(); this.fliers = []; this.seen = g.events; }
		this.work = w; const here = !w.gaping && airless(l, w, g.p), at = sill(w)[w.mouth!.w >> 1];
		this.root.visible = here || visible(g, at) || !!g.explored[at.y * l.w + at.x]; this.blows = w.state === "on" && !w.gaping && (here || visible(g, at)) ? (w.t >= OPEN - 3 ? 1 : 0.45) : 0;
		if (g.events !== this.seen) {
			this.seen = g.events; const low = w.kind === "pane" ? 0 : -deepOf(l);
			for (const e of g.events) if (e.type === "gone" && e.delay >= 0 && w.state !== "idle" && !w.gaping && airless(l, w, e.at)) {
				const o = this.parts.picture(e) ?? this.scrap(), from = this.local(e.at, low + 0.1), to = this.local(e.to, 0), i = this.fliers.length;
				this.flying.add(o); o.visible = false; this.fliers.push({ o, from, to: new THREE.Vector3(to.x + 0.2 * Math.sin(i * 2.1), low + 0.7 + 0.5 * Math.abs(Math.sin(i * 1.3)), 0.12), at: performance.now() + 60 * (i % 7), spin: (i % 2 ? 1 : -1) * (1.2 + (i % 3) * 0.7), size: o.scale.x });
			}
		}
	}
	/** What had fallen before goes the same way. */
	sweep(all: { sheet: string; at: Pos }[], of: (sheet: string) => THREE.Object3D) {
		if (!this.work) return; const m = this.work.mouth!, low = -this.deep;
		all.forEach((q, i) => { const o = of(q.sheet); o.visible = false; this.flying.add(o); this.fliers.push({ o, from: this.local(q.at, low + 0.05), to: new THREE.Vector3((m.w - 1) * (-0.3 + 0.6 * Math.abs(Math.sin(i * 1.9 + q.at.x))), low + 0.4 + 0.7 * Math.abs(Math.sin(i * 1.1)), 0.12), at: performance.now() + 90 * (i % 6), spin: (i % 2 ? 1 : -1) * (1 + (i % 3) * 0.6), size: 1 }); });
	}
	private scrap() { const o = new THREE.Mesh(this.box, this.parts.paint("#7b8490")); o.scale.setScalar(0.2); return o; }
	frame(now: number) {
		const w = this.work, dt = Math.min(60, now - this.last); this.last = now; if (!w || !this.shutter) return;
		const to = stands(w) ? 1 : 0; if (this.k !== to) this.k = to ? Math.min(1, this.k + dt / ROLLS) : Math.max(0, this.k - dt / ROLLS);
		// (it rolls up: what is left of it is its lower part)
		const { w: wide } = w.mouth!, HIGH = this.high, tall = HIGH + this.deep, e = this.k * this.k * (3 - 2 * this.k), left = Math.max(0.001, 1 - e); this.shutter.visible = left > 0.01; this.shutter.scale.set(wide, tall * left, 1); this.shutter.position.y = HIGH - tall * left / 2; this.map.repeat.y = this.relief.repeat.y = left;
		// (one after the other, and real light with them: the engine's lamps, the nearest eight)
		const warn = this.root.visible && !w.gaping && (w.state === "warn" || w.state === "on"), b = this.beams.material.uniforms, day = w.kind === "pane" ? 0 : this.k * this.k * (3 - 2 * this.k);
		this.lamps.forEach((o, i) => { o.material = warn && (now / 260 + i) % 3 < 1.5 ? this.red : this.off; });
		const out = (x: number, y: number, z: number) => { const v = this.root.localToWorld(new THREE.Vector3(x, y, z)); return { x: v.x, y: v.y, z: v.z }; };
		if (this.dusk) { this.dusk.material.uniforms.k.value = 1 - this.k; this.dusk.visible = !this.far && this.k < 0.99; }
		b.time.value = now / 1000 % 3600; b.warn.value += ((warn ? 1 : 0) - b.warn.value) * Math.min(1, dt / 200); b.day.value = this.root.visible ? day : 0; this.beams.visible = !this.far && (b.warn.value > 0.02 || day > 0);
		const m = w.mouth!, low = -this.deep;
		this.lights = !this.root.visible || this.far ? [] : [
			...(warn ? this.shines.filter((_, i) => i !== 1).map((q, i) => ({ key: `bay warn ${i}`, ...out(q.x, q.y - 0.3, q.z), color: 0xff7a1e, intensity: (0.15 + 0.85 * Math.max(0, Math.sin(now / 115 + i * Math.PI)) ** 2) * 2.6, range: 5.5 })) : []),
			...(day > 0.01 ? [-0.25, 0.25].map((s, i) => ({ key: `bay day ${i}`, ...out(s * m.w, low + 1.15, 0.5), color: 0xdcebff, intensity: day * 3.4, range: 9 })) : []),
		];
		const u = this.wind.material.uniforms; u.time.value = now / 1000 % 3600; u.much.value += (this.blows * this.k - u.much.value) * Math.min(1, dt / 250); this.wind.visible = u.much.value > 0.02;
		// first through the room, then ever smaller among the stars: it goes on beyond the wall, and there is nothing to stand before
		for (const f of this.fliers) {
			const t = now - f.at; f.o.visible = t >= 0; if (t < 0) continue;
			const a = Math.min(1, t / FLIES), b = Math.min(1, Math.max(0, (t - FLIES) / FADES)), s = f.size / (1 + 6 * b);
			f.o.position.lerpVectors(f.from, f.to, a * a); f.o.position.y += 0.35 * b; f.o.position.x += Math.sin(f.spin * 3) * 0.6 * b; f.o.rotation.z = f.spin * (a + 2.4 * b); f.o.scale.setScalar(Math.max(0.001, b >= 1 ? 0.001 : s)); if (b >= 1) f.o.removeFromParent();
		}
		this.fliers = this.fliers.filter(f => f.o.parent);
	}
	dispose() { this.dusk?.geometry.dispose(); this.dusk?.material.dispose(); this.box.dispose(); this.sheet.dispose(); for (const t of this.maps) t.dispose(); this.post.dispose(); this.beams.geometry.dispose(); this.beams.material.dispose(); this.metal.dispose(); this.space.dispose(); this.wind.geometry.dispose(); this.wind.material.dispose(); }
}
