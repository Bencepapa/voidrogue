import * as THREE from "three";

let sheet: THREE.Texture | null = null;
/** The painted puffs of the engine: 6 x 6, each column one that thins away row by row. */
function puffs(): THREE.Texture {
	if (sheet) return sheet;
	sheet = new THREE.TextureLoader().load("textures/smoke1/puffs.png"); sheet.magFilter = THREE.NearestFilter; sheet.minFilter = THREE.LinearFilter; sheet.generateMipmaps = false;
	return sheet;
}
/** Fire as it looks from above: painted puffs that leap up in tongues, thin out and cool, and a few sparks. One draw for all that burns. */
const EACH = 40, MAX = 72;
export interface Burning { x: number; y: number; /** height of its foot */ up: number; size: number }

export class Fire {
	readonly points: THREE.Points;
	private at = new THREE.BufferAttribute(new Float32Array(MAX * EACH * 3), 3);
	private foot = new THREE.BufferAttribute(new Float32Array(MAX * EACH), 1);
	private material: THREE.ShaderMaterial;
	constructor() {
		const geometry = new THREE.BufferGeometry(), chance = (i: number) => { const v = Math.sin(i * 12.9898) * 43758.5453; return v - Math.floor(v); };
		const seeds = new Float32Array(MAX * EACH * 4);
		for (let i = 0; i < MAX * EACH; i++) seeds.set([chance(i + 0.1), chance(i + 0.4), chance(i + 0.7), i % EACH < EACH - 7 ? 0 : 1], i * 4);
		geometry.setAttribute("position", this.at); geometry.setAttribute("seed", new THREE.BufferAttribute(seeds, 4));
		this.material = new THREE.ShaderMaterial({
			transparent: true, depthWrite: false, toneMapped: false, uniforms: { time: { value: 0 }, cell: { value: 40 }, puffs: { value: puffs() } },
			vertexShader: `
				attribute vec4 seed; attribute float size; uniform float time, cell; varying vec4 vTint; varying vec2 vTile;
				void main() {
					float spark = seed.w, life = fract(time * mix(1.15 + 0.7 * seed.z, 0.8 + 0.5 * seed.z, spark) + seed.x);
					// tongues: a few places from which it leaps, wide at the foot and one point at the top
					float tongue = floor(seed.y * 3.0), a = tongue * 2.1 + position.x, lick = sin(time * 5.0 + tongue * 2.0 + life * 4.0) * 0.1 * life;
					vec3 at = position;
					at.x += (cos(a) * 0.17 + (seed.z - 0.5) * 0.24 * (1.0 - life) + lick + spark * (seed.x - 0.5) * 0.7 * life) * size;
					at.z += (sin(a) * 0.1 + (fract(seed.y * 7.0) - 0.5) * 0.16 * (1.0 - life)) * size;
					at.y += (0.12 + life * mix(1.05 + 0.55 * fract(tongue * 0.37 + 0.2 * sin(time * 1.7 + tongue)), 2.3, spark)) * size;
					gl_Position = projectionMatrix * modelViewMatrix * vec4(at, 1.0);
					gl_PointSize = max(1.5, cell * size * mix(0.52 - 0.24 * life, 0.05, spark));
					vec3 hot = mix(vec3(1.0, 0.62, 0.13), vec3(1.0, 0.25, 0.012), smoothstep(0.0, 0.3, life));
					vTint = vec4(mix(hot, vec3(0.5, 0.025, 0.004), smoothstep(0.3, 0.9, life)), mix(0.7, 1.0, spark) * smoothstep(0.0, 0.08, life) * (1.0 - smoothstep(0.75, 1.0, life)));
					vTile = spark > 0.5 ? vec2(-1.0) : vec2(floor(seed.z * 5.99), floor(life * 3.6));
				}`,
			fragmentShader: `
				uniform sampler2D puffs; varying vec4 vTint; varying vec2 vTile;
				void main() {
					float d = vTile.x < 0.0 ? 1.0 : texture2D(puffs, vec2(vTile.x + gl_PointCoord.x, 6.0 - vTile.y - gl_PointCoord.y) / 6.0).a;
					if (d < 0.03) discard;
					gl_FragColor = vec4(vTint.rgb * (0.7 + 0.6 * d), vTint.a * d);
					#include <colorspace_fragment>
				}`,
		});
		geometry.setAttribute("size", this.foot);
		geometry.setDrawRange(0, 0);
		this.points = new THREE.Points(geometry, this.material); this.points.frustumCulled = false; this.points.raycast = () => {}; this.points.renderOrder = 4;
	}
	set(all: Burning[]) {
		const n = Math.min(MAX, all.length);
		for (let f = 0; f < n; f++) for (let i = 0; i < EACH; i++) { const q = all[f]; this.at.setXYZ(f * EACH + i, q.x, q.up, q.y); this.foot.setX(f * EACH + i, q.size); }
		this.at.needsUpdate = this.foot.needsUpdate = true; this.points.geometry.setDrawRange(0, n * EACH); this.points.visible = n > 0;
	}
	/** cell: how many pixels a cell is wide on the screen */
	frame(now: number, cell: number) { this.material.uniforms.time.value = now / 1000 % 3600; this.material.uniforms.cell.value = cell; }
	dispose() { this.points.geometry.dispose(); this.material.dispose(); }
}

const PUFFS = 30, OUTLETS = 28;
/** Where steam comes out: which way it blows (it rises in any case), and how much of it. */
export interface Outlet extends Pos3 { dx: number; dz: number; size: number; color: string }
interface Pos3 { x: number; y: number; up: number }
/** Steam and smoke out of gratings and pipes, made to be seen from above: soft puffs that rise, grow and thin out. */
export class Steam {
	readonly points: THREE.Points;
	private at = new THREE.BufferAttribute(new Float32Array(OUTLETS * PUFFS * 3), 3);
	private blow = new THREE.BufferAttribute(new Float32Array(OUTLETS * PUFFS * 3), 3);
	private tint = new THREE.BufferAttribute(new Float32Array(OUTLETS * PUFFS * 3), 3);
	private material: THREE.ShaderMaterial;
	constructor() {
		const geometry = new THREE.BufferGeometry(), chance = (i: number) => { const v = Math.sin(i * 78.233) * 43758.5453; return v - Math.floor(v); }, seeds = new Float32Array(OUTLETS * PUFFS * 3);
		// (evenly apart in time, or it would come in gusts)
		for (let i = 0; i < OUTLETS * PUFFS; i++) seeds.set([(i % PUFFS + chance(i)) / PUFFS + chance(Math.floor(i / PUFFS) + 0.5), chance(i + 0.3), chance(i + 0.6)], i * 3);
		geometry.setAttribute("position", this.at); geometry.setAttribute("blow", this.blow); geometry.setAttribute("tint", this.tint); geometry.setAttribute("seed", new THREE.BufferAttribute(seeds, 3));
		this.material = new THREE.ShaderMaterial({
			transparent: true, depthWrite: false, toneMapped: false, uniforms: { time: { value: 0 }, cell: { value: 40 }, puffs: { value: puffs() } },
			vertexShader: `
				attribute vec3 seed, blow, tint; uniform float time, cell; varying vec4 vTint; varying vec2 vTile;
				void main() {
					float life = fract(time * 0.24 + seed.x), push = 1.0 - pow(1.0 - life, 2.4), turn = seed.y * 6.283 + life * 1.6;
					vec3 at = position;
					at.xz += blow.xy * push + vec2(cos(turn), sin(turn)) * (0.1 + 0.28 * life) * seed.z * blow.z + vec2(0.16, 0.05) * life * sin(time * 0.35 + position.x);
					at.y += life * (0.75 + 0.6 * seed.z) * blow.z;
					gl_Position = projectionMatrix * modelViewMatrix * vec4(at, 1.0);
					gl_PointSize = cell * blow.z * mix(0.4, 1.35, sqrt(life));
					vTile = vec2(floor(seed.y * 5.99), floor(life * 2.6));
					vTint = vec4(tint, 0.36 * smoothstep(0.0, 0.1, life) * pow(1.0 - life, 1.3));
				}`,
			fragmentShader: `
				uniform sampler2D puffs; varying vec4 vTint; varying vec2 vTile;
				void main() {
					float d = texture2D(puffs, vec2(vTile.x + gl_PointCoord.x, 6.0 - vTile.y - gl_PointCoord.y) / 6.0).a;
					if (d < 0.03) discard;
					gl_FragColor = vec4(vTint.rgb, vTint.a * d);
					#include <colorspace_fragment>
				}`,
		});
		geometry.setDrawRange(0, 0);
		this.points = new THREE.Points(geometry, this.material); this.points.frustumCulled = false; this.points.raycast = () => {}; this.points.renderOrder = 5;
	}
	/** light: how bright it is where they are */
	set(all: Outlet[], light: number) {
		const n = Math.min(OUTLETS, all.length), c = new THREE.Color();
		for (let f = 0; f < n; f++) { const q = all[f]; c.set(q.color).multiplyScalar(light); for (let i = f * PUFFS; i < (f + 1) * PUFFS; i++) { this.at.setXYZ(i, q.x, q.up, q.y); this.blow.setXYZ(i, q.dx, q.dz, q.size); this.tint.setXYZ(i, c.r, c.g, c.b); } }
		this.at.needsUpdate = this.blow.needsUpdate = this.tint.needsUpdate = true; this.points.geometry.setDrawRange(0, n * PUFFS); this.points.visible = n > 0;
	}
	frame(now: number, cell: number) { this.material.uniforms.time.value = now / 1000 % 3600; this.material.uniforms.cell.value = cell; }
	dispose() { this.points.geometry.dispose(); this.material.dispose(); }
}

const HITS = 14, BITS = 44, CHIPS = 16;
/** Where cover took half of a hit: chips fly back to where it came from, and a cloud of dust hangs there and sinks slowly to the floor. */
export class Dust {
	readonly points: THREE.Points;
	private at = new THREE.BufferAttribute(new Float32Array(HITS * BITS * 3), 3);
	/** which way it flies, and when it was struck */
	private fly = new THREE.BufferAttribute(new Float32Array(HITS * BITS * 3), 3);
	private tint = new THREE.BufferAttribute(new Float32Array(HITS * BITS * 3), 3);
	private material: THREE.ShaderMaterial;
	private next = 0;
	private until = 0;
	constructor() {
		const geometry = new THREE.BufferGeometry(), chance = (i: number) => { const v = Math.sin(i * 41.719) * 43758.5453; return v - Math.floor(v); }, seeds = new Float32Array(HITS * BITS * 4);
		for (let i = 0; i < HITS * BITS; i++) seeds.set([chance(i + 0.2), chance(i + 0.5), chance(i + 0.8), i % BITS < CHIPS ? 1 : 0], i * 4);
		this.fly.array.fill(-1e6);
		geometry.setAttribute("position", this.at); geometry.setAttribute("fly", this.fly); geometry.setAttribute("tint", this.tint); geometry.setAttribute("seed", new THREE.BufferAttribute(seeds, 4));
		this.material = new THREE.ShaderMaterial({
			transparent: true, depthWrite: false, toneMapped: false, uniforms: { time: { value: 0 }, cell: { value: 40 }, puffs: { value: puffs() } },
			vertexShader: `
				attribute vec4 seed; attribute vec3 fly, tint; uniform float time, cell; varying vec4 vTint; varying vec2 vTile;
				void main() {
					float chip = seed.w, t = time - fly.z, whole = mix(2.2 + 1.2 * seed.z, 0.55 + 0.35 * seed.z, chip), life = clamp(t / whole, 0.0, 1.0), turn = seed.x * 6.283;
					vec3 at = position, out_ = vec3(fly.x, 0.0, fly.y);
					vec3 side = vec3(cos(turn), 0.0, sin(turn));
					// chips: thrown, and down again. Dust: a push, then it hangs and sinks
					vec3 thrown = (out_ * (1.0 + 1.6 * seed.y) + side * 0.9 * seed.z) * t; thrown.y = (1.6 + 1.5 * seed.y) * t - 4.6 * t * t;
					float push = 1.0 - exp(-t * 5.0);
					vec3 cloud = (out_ * 0.42 * seed.y + side * (0.16 + 0.34 * seed.z)) * push; cloud.y = (0.12 + 0.4 * seed.y) * push - 0.16 * t;
					at += mix(cloud, thrown, chip); at.y = max(at.y, position.y - 0.42);
					bool off = t < 0.0 || life >= 1.0;
					gl_Position = off ? vec4(2.0, 2.0, 2.0, 1.0) : projectionMatrix * modelViewMatrix * vec4(at, 1.0);
					gl_PointSize = off ? 0.0 : max(2.0, cell * mix(0.24 + 0.3 * sqrt(life), 0.055, chip));
					vTile = chip > 0.5 ? vec2(-1.0) : vec2(floor(seed.y * 5.99), floor(life * 3.4));
					vTint = vec4(tint * mix(1.0, 1.25, chip), mix(0.62 * smoothstep(0.0, 0.04, life) * pow(1.0 - life, 1.1), 1.0 - life * life, chip));
				}`,
			fragmentShader: `
				uniform sampler2D puffs; varying vec4 vTint; varying vec2 vTile;
				void main() {
					float d = vTile.x < 0.0 ? 1.0 : texture2D(puffs, vec2(vTile.x + gl_PointCoord.x, 6.0 - vTile.y - gl_PointCoord.y) / 6.0).a;
					if (d < 0.03) discard;
					gl_FragColor = vec4(vTint.rgb, vTint.a * d);
					#include <colorspace_fragment>
				}`,
		});
		this.points = new THREE.Points(geometry, this.material); this.points.frustumCulled = false; this.points.raycast = () => {}; this.points.renderOrder = 6; this.points.visible = false;
	}
	/** `up`: the height of the floor there. When: as in frame, in ms */
	strike(at: { x: number; y: number }, from: { x: number; y: number }, up: number, hard: boolean, light: number, when: number) {
		const d = Math.hypot(from.x - at.x, from.y - at.y) || 1, dx = (from.x - at.x) / d, dz = (from.y - at.y) / d, f = this.next++ % HITS, dust = new THREE.Color(hard ? "#b9bec6" : "#b48a58").multiplyScalar(light), chip = new THREE.Color(hard ? "#ffd58a" : "#7a4f28");
		for (let i = f * BITS; i < (f + 1) * BITS; i++) { const c = i % BITS < CHIPS ? chip : dust; this.at.setXYZ(i, at.x + dx * 0.3, up + 0.5, at.y + dz * 0.3); this.fly.setXYZ(i, dx, dz, when / 1000 % 3600); this.tint.setXYZ(i, c.r, c.g, c.b); }
		this.at.needsUpdate = this.fly.needsUpdate = this.tint.needsUpdate = true; this.until = Math.max(this.until, when + 3600);
	}
	frame(now: number, cell: number) { this.points.visible = now < this.until; this.material.uniforms.time.value = now / 1000 % 3600; this.material.uniforms.cell.value = cell; }
	dispose() { this.points.geometry.dispose(); this.material.dispose(); }
}
