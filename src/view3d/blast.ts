import * as THREE from "three";
import { puffs } from "./fire.ts";

/** What blows up, as it looks from above: a flash, a ball of fire that turns to smoke, sparks, and two waves that run out over the floor. An EMP is all light and no smoke. */
export type Bang = "fire" | "emp" | "small" | "flesh";
const MOST = 8, BITS = 96, SPARKS = 34, LASTS = 1900;
const WAVE = { vertexShader: "varying vec2 vAt; void main() { vAt = position.xy * 2.0; gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0); }" };
interface One { floor: THREE.Mesh<THREE.PlaneGeometry, THREE.ShaderMaterial>; air: THREE.Mesh<THREE.PlaneGeometry, THREE.ShaderMaterial>; at: number }

export class Blasts {
	readonly group = new THREE.Group();
	private points: THREE.Points;
	private at = new THREE.BufferAttribute(new Float32Array(MOST * BITS * 3), 3);
	/** how far it goes, when it went off, what it is (0 fire, 1 an EMP, 2 only something small, 3 somebody of flesh) */
	private how = new THREE.BufferAttribute(new Float32Array(MOST * BITS * 3), 3);
	private material: THREE.ShaderMaterial;
	private plane = new THREE.PlaneGeometry(1, 1);
	private all: One[] = [];
	private next = 0;
	private until = 0;
	/** blood sprays from who falls */
	blood = true;
	constructor() {
		const geometry = new THREE.BufferGeometry(), chance = (i: number) => { const v = Math.sin(i * 27.173) * 43758.5453; return v - Math.floor(v); }, seeds = new Float32Array(MOST * BITS * 4);
		for (let i = 0; i < MOST * BITS; i++) seeds.set([chance(i + 0.3), chance(i + 0.55), chance(i + 0.9), i % BITS < SPARKS ? 1 : 0], i * 4);
		this.how.array.fill(-1e6);
		geometry.setAttribute("position", this.at); geometry.setAttribute("how", this.how); geometry.setAttribute("seed", new THREE.BufferAttribute(seeds, 4));
		this.material = new THREE.ShaderMaterial({
			transparent: true, depthWrite: false, toneMapped: false, uniforms: { time: { value: 0 }, cell: { value: 40 }, puffs: { value: puffs() } },
			vertexShader: `
				attribute vec4 seed; attribute vec3 how; uniform float time, cell; varying vec4 vTint; varying vec2 vTile; varying float vHot;
				void main() {
					float spark = seed.w, reach = how.x, t = time - how.y, emp = step(0.5, how.z) * step(how.z, 1.5), small = step(1.5, how.z);
					float whole = mix(mix(0.75 + 0.95 * seed.z, 0.5 + 0.3 * seed.z, small), 0.35 + 0.5 * seed.z, max(spark, emp)), life = clamp(t / whole, 0.0, 1.0), turn = seed.x * 6.283;
					vec3 side = vec3(cos(turn), 0.0, sin(turn)), at = position;
					// the ball: out at once, then it hangs and climbs. Sparks: thrown far, and down again
					float push = 1.0 - exp(-t * 11.0);
					vec3 ball = side * reach * 0.62 * sqrt(seed.y) * push; ball.y = (0.25 + 0.55 * (1.0 - seed.y)) * push * min(1.4, reach) + 0.42 * t * (0.5 + seed.z);
					vec3 thrown = side * reach * (0.9 + 1.5 * seed.y) * (1.0 - exp(-t * 3.4)); thrown.y = 0.3 + (1.4 + 2.2 * seed.z) * t - 4.2 * t * t;
					at += mix(ball, thrown, spark); at.y = max(at.y, position.y - 0.2);
					bool off = t < 0.0 || life >= 1.0;
					gl_Position = off ? vec4(2.0, 2.0, 2.0, 1.0) : projectionMatrix * modelViewMatrix * vec4(at, 1.0);
					gl_PointSize = off ? 0.0 : max(2.0, cell * mix(mix(0.5, 0.3, small) * (0.55 + 0.75 * sqrt(life)) * min(1.5, 0.75 + 0.3 * reach), 0.07 * (1.0 - 0.5 * life), spark));
					vTile = spark > 0.5 ? vec2(-1.0) : vec2(floor(seed.y * 5.99), floor(life * 3.6));
					// white hot, orange, dull red, and then only smoke
					vec3 hot = mix(vec3(1.0, 0.93, 0.66), vec3(1.0, 0.42, 0.04), smoothstep(0.0, 0.16, life)); hot = mix(hot, vec3(0.42, 0.05, 0.01), smoothstep(0.14, 0.36, life)); hot = mix(hot, vec3(0.055, 0.05, 0.05), smoothstep(0.32, 0.55, life));
					vec3 cold = mix(vec3(0.9, 0.98, 1.0), vec3(0.08, 0.45, 1.0), smoothstep(0.0, 0.5, life));
					if (how.z > 2.5) hot = mix(vec3(0.4, 0.02, 0.03), vec3(0.1, 0.01, 0.015), life);
					float seen = mix(1.0 - smoothstep(0.55, 1.0, life), 1.0 - life * life, spark);
					vTint = vec4(mix(mix(hot, how.z > 2.5 ? hot : vec3(1.0, 0.62, 0.2), spark), cold, emp), seen * mix(0.9, mix(0.5, 1.0, spark), emp)); vHot = spark;
				}`,
			fragmentShader: `
				uniform sampler2D puffs; varying vec4 vTint; varying vec2 vTile; varying float vHot;
				void main() {
					float d = vTile.x < 0.0 ? 1.0 : texture2D(puffs, vec2(vTile.x + gl_PointCoord.x, 6.0 - vTile.y - gl_PointCoord.y) / 6.0).a;
					if (d < 0.03) discard;
					gl_FragColor = vec4(vTint.rgb * (1.0 + 0.6 * vHot), vTint.a * d);
					#include <colorspace_fragment>
				}`,
		});
		this.points = new THREE.Points(geometry, this.material); this.points.renderOrder = 7;
		for (let i = 0; i < MOST; i++) {
			const floor = new THREE.Mesh(this.plane, new THREE.ShaderMaterial({ ...WAVE, transparent: true, depthWrite: false, toneMapped: false, blending: THREE.AdditiveBlending, uniforms: { life: { value: 0 }, tint: { value: new THREE.Color() }, waves: { value: 1 } }, fragmentShader: `
				uniform float life, waves; uniform vec3 tint; varying vec2 vAt;
				float wave(float r, float from, float thin) { float k = clamp((life - from) / (1.0 - from), 0.0, 1.0), at = 1.0 - pow(1.0 - k, 3.0), d = r - at * 0.94; return step(0.001, k) * (1.0 - k) * (exp(-d * d * thin) + 0.3 * step(d, 0.0) * exp(d * 7.0)); }
				void main() {
					float r = length(vAt); if (r > 1.0) discard;
					float flash = exp(-r * r * 5.0) * pow(max(0.0, 1.0 - life * 4.5), 2.0) * 1.6;
					float ring = waves * (wave(r, 0.0, 700.0) + 0.65 * wave(r, 0.14, 1500.0) + 0.4 * wave(r, 0.3, 2600.0));
					gl_FragColor = vec4(mix(tint, vec3(1.0), 0.35 * step(0.01, tint.r)) * (ring + flash) * (1.0 - smoothstep(0.9, 1.0, r)), 1.0);
				}` }));
			// (a ring of trembling air above it: it only marks the picture, the pass of the heat haze bends it there)
			const air = new THREE.Mesh(this.plane, new THREE.ShaderMaterial({ ...WAVE, transparent: true, depthWrite: false, depthTest: true, uniforms: { life: { value: 0 } }, blending: THREE.CustomBlending, blendSrc: THREE.ZeroFactor, blendDst: THREE.OneFactor, blendEquationAlpha: THREE.MinEquation, blendSrcAlpha: THREE.OneFactor, blendDstAlpha: THREE.OneFactor, fragmentShader: `
				uniform float life; varying vec2 vAt;
				void main() { float r = length(vAt), d = r - (1.0 - pow(1.0 - life, 3.0)) * 0.88; gl_FragColor = vec4(0.0, 0.0, 0.0, 1.0 - clamp(exp(-d * d * 60.0) * (1.0 - life) * (1.0 - smoothstep(0.85, 1.0, r)), 0.0, 1.0)); }` }));
			for (const m of [floor, air]) { m.rotation.x = -Math.PI / 2; m.visible = false; m.frustumCulled = false; m.raycast = () => {}; }
			floor.renderOrder = 3; air.renderOrder = 1001; this.all.push({ floor, air, at: -1e9 }); this.group.add(floor);
		}
		this.points.frustumCulled = false; this.points.raycast = () => {}; this.points.visible = false; this.group.add(this.points);
	}
	/** `r`: how many cells far it does harm. When: as in frame, in ms */
	go(at: { x: number; y: number }, up: number, r: number, kind: Bang, when: number) {
		if (kind === "flesh" && !this.blood) return;
		const n = this.next++ % MOST, o = this.all[n], small = kind === "small" || kind === "flesh", reach = small ? 0.55 : r + 0.5, wide = 2 * (small ? 0.8 : r + 1.3);
		for (let i = n * BITS; i < (n + 1) * BITS; i++) { this.at.setXYZ(i, at.x, up + 0.15, at.y); this.how.setXYZ(i, reach, kind === "flesh" && i % 2 ? -1e6 : when / 1000 % 3600, ["fire", "emp", "small", "flesh"].indexOf(kind)); }
		this.at.needsUpdate = this.how.needsUpdate = true; this.until = Math.max(this.until, when + LASTS); o.at = when;
		o.floor.position.set(at.x, up + 0.06, at.y); o.air.position.set(at.x, up + 0.5, at.y); o.floor.scale.set(wide, wide, 1); o.air.scale.set(wide, wide, 1);
		o.floor.material.uniforms.waves.value = small ? 0 : 1; o.air.userData.on = !small; (o.floor.material.uniforms.tint.value as THREE.Color).set(kind === "emp" ? "#3aa0ff" : kind === "flesh" ? "#000000" : "#ff8a30");
	}
	/** The rings of air that run now. */
	get air(): THREE.Object3D[] { return this.all.filter(o => o.air.visible).map(o => o.air); }
	frame(now: number, cell: number) {
		this.points.visible = now < this.until; this.material.uniforms.time.value = now / 1000 % 3600; this.material.uniforms.cell.value = cell;
		for (const o of this.all) { const k = (now - o.at) / 620, on = k >= 0 && k < 1; o.floor.visible = on; o.air.visible = on && !!o.air.userData.on; if (on) o.floor.material.uniforms.life.value = o.air.material.uniforms.life.value = k; }
	}
	dispose() { this.points.geometry.dispose(); this.material.dispose(); this.plane.dispose(); for (const o of this.all) { o.air.removeFromParent(); o.floor.material.dispose(); o.air.material.dispose(); } }
}

const HOT = 24;
/** The air over what burns trembles. The engine has a pass that bends the picture where its group of sheets marks it (heatHaze.ts there): these sheets hang in the same group, beside those of the deck itself. */
export class Heat {
	private plane = new THREE.PlaneGeometry(1, 1).translate(0, 0.5, 0);
	private sheets: THREE.Mesh<THREE.PlaneGeometry, THREE.ShaderMaterial>[] = [];
	private n = 0;
	private own: Set<THREE.Object3D>;
	private group: THREE.Group | null = null;
	private until = 0;
	/** switched on in the settings */
	on = true;
	constructor() {
		for (let i = 0; i < HOT; i++) {
			const m = new THREE.Mesh(this.plane, new THREE.ShaderMaterial({ transparent: true, depthWrite: false, side: THREE.DoubleSide, uniforms: { time: { value: 0 }, strength: { value: 1 } }, blending: THREE.CustomBlending, blendSrc: THREE.ZeroFactor, blendDst: THREE.OneFactor, blendEquationAlpha: THREE.MinEquation, blendSrcAlpha: THREE.OneFactor, blendDstAlpha: THREE.OneFactor,
				vertexShader: "varying vec2 vAt; void main() { vAt = vec2(position.x * 2.0, position.y); gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0); }",
				fragmentShader: `
					uniform float time, strength; varying vec2 vAt;
					void main() {
						float soft = (1.0 - smoothstep(0.3, 1.0, abs(vAt.x))) * smoothstep(0.0, 0.15, vAt.y) * (1.0 - smoothstep(0.4, 1.0, vAt.y)), rise = vAt.y * 11.0 - time * 9.0;
						gl_FragColor = vec4(0.0, 0.0, 0.0, 1.0 - clamp(soft * (0.7 + 0.3 * sin(rise + vAt.x * 3.0) * sin(rise * 0.57 - vAt.x * 5.0)) * strength, 0.0, 1.0));
					}` }));
			// (it leans back, as the view looks down on it)
			m.rotation.x = -0.6; m.frustumCulled = false; m.raycast = () => {}; m.renderOrder = 1000; this.sheets.push(m);
		}
		this.own = new Set(this.sheets);
	}
	set(all: { x: number; y: number; up: number; size: number }[]) {
		this.n = Math.min(HOT, all.length);
		for (let i = 0; i < this.n; i++) { const q = all[i], m = this.sheets[i]; m.position.set(q.x, q.up + 0.15, q.y - 0.1); m.scale.set(1.3 * q.size, 1.5 * q.size, 1); m.material.uniforms.strength.value = Math.min(0.75, 0.6 * q.size); }
	}
	/** `waves`: what else trembles now. */
	frame(scene: THREE.Scene, now: number, waves: THREE.Object3D[]) {
		const group = scene.userData.heatHaze as THREE.Group | undefined; if (!group) return;
		// (the engine empties the group when the deck is built anew, and counts what it puts there itself)
		// (nothing of the deck's own is in it but one speck, see level.ts. The pass takes a third of the time of a picture: so it runs only
		// while something is hot, and for a moment on each new deck, that all is made ready for it and nothing stops when the first shot goes off)
		if (group !== this.group || group.userData.count !== group.userData.withOurs) { this.group = group; this.until = now + 1500; group.userData.fine = 2.6; }
		const own = (o: THREE.Object3D) => this.own.has(o) || o.userData.on !== undefined;
		const want = this.on ? [...this.sheets.slice(0, this.n), ...waves] : [];
		for (const o of group.children.filter(o => own(o) && !want.includes(o))) group.remove(o);
		for (const o of want) if (o.parent !== group) group.add(o);
		for (let i = 0; i < this.n; i++) this.sheets[i].material.uniforms.time.value = now / 1000 % 3600;
		group.userData.count = group.userData.withOurs = want.length || +(this.on && now < this.until);
	}
	dispose() { for (const m of this.sheets) { m.removeFromParent(); m.material.dispose(); } this.plane.dispose(); }
}
