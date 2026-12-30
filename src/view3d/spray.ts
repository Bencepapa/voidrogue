import * as THREE from "three";

const JETS = 4, DROPS = 260;
export interface Leak { /** the hole */ x: number; y: number; z: number; /** where it sprays to, a unit vector on the floor */ dx: number; dz: number; /** how high the floor lies */ floor: number }
/** Fuel that sprays out of a hole in a pipe: a stream that breaks up into drops, falls to the floor and splashes there. Worked out from the time, like the fountains (water.ts). */
export class Spray {
	readonly points: THREE.Points;
	private at = new THREE.BufferAttribute(new Float32Array(JETS * DROPS * 3), 3);
	private way = new THREE.BufferAttribute(new Float32Array(JETS * DROPS * 3), 3);
	private material: THREE.ShaderMaterial;
	private key = "";
	constructor() {
		const geometry = new THREE.BufferGeometry(), chance = (i: number) => { const v = Math.sin(i * 91.733) * 43758.5453; return v - Math.floor(v); }, seeds = new Float32Array(JETS * DROPS * 4);
		// (part: 0 the stream, 1 what splashes up where it lands)
		for (let i = 0; i < JETS * DROPS; i++) { const n = i % DROPS; seeds.set([n / DROPS + 0.004 * chance(i), chance(i + 0.3), chance(i + 0.6), n % 4 === 3 ? 1 : 0], i * 4); }
		geometry.setAttribute("position", this.at); geometry.setAttribute("way", this.way); geometry.setAttribute("seed", new THREE.BufferAttribute(seeds, 4));
		this.material = new THREE.ShaderMaterial({
			transparent: true, depthWrite: false, toneMapped: false, uniforms: { time: { value: 0 }, cell: { value: 40 }, light: { value: 1 } },
			vertexShader: `
				attribute vec4 seed; attribute vec3 way; uniform float time, cell, light; varying vec4 vTint;
				const float FAR = 2.15, FALLS = 0.62;
				void main() {
					vec3 on = vec3(way.x, 0.0, way.y), across = vec3(-way.y, 0.0, way.x), at = position; float up = position.y - way.z, size, thick; vec3 tint;
					// (it comes in beats, as the pressure falls and rises)
					float beat = 0.93 + 0.07 * sin(time * 9.0 + seed.y * 1.5);
					if (seed.w < 0.5) {
						float k = fract(seed.x * 1.3334 + time / FALLS);
						vec2 off = (seed.yz - 0.5) * (0.03 + 0.26 * k * k);
						at += on * FAR * k * beat + across * off.x + vec3(0.0, up * (0.34 * k - 1.34 * k * k) + off.y * (1.0 - k), 0.0);
						size = mix(0.085, 0.045, k) * (0.7 + 0.6 * seed.z); thick = mix(0.95, 0.6, k);
						tint = mix(vec3(0.42, 0.24, 0.05), vec3(1.0, 0.74, 0.26), step(0.72, seed.y) * 0.9 + 0.18 * seed.z);
					} else {
						float k = fract(seed.x * 7.0 + time * (1.6 + seed.y)), turn = seed.y * 6.283, r = (0.06 + 0.3 * seed.z) * k;
						at += on * FAR * beat + vec3(cos(turn) * r, 0.0, sin(turn) * r); at.y = way.z + 0.03 + 0.5 * k * (1.0 - k) * (0.25 + seed.z);
						size = 0.04; thick = 0.8 * (1.0 - k); tint = mix(vec3(0.5, 0.3, 0.07), vec3(1.0, 0.8, 0.36), seed.z);
					}
					at.y = max(at.y, way.z + 0.02);
					gl_Position = projectionMatrix * modelViewMatrix * vec4(at, 1.0); gl_PointSize = max(1.5, cell * size); vTint = vec4(tint * light, thick);
				}`,
			fragmentShader: "varying vec4 vTint; void main() { vec2 q = gl_PointCoord * 2.0 - 1.0; if (dot(q, q) > 1.0) discard; gl_FragColor = vTint;\n#include <colorspace_fragment>\n}",
		});
		geometry.setDrawRange(0, 0);
		this.points = new THREE.Points(geometry, this.material); this.points.frustumCulled = false; this.points.raycast = () => {}; this.points.renderOrder = 4; this.points.visible = false;
	}
	set(all: Leak[], light: number) {
		const n = Math.min(JETS, all.length), key = JSON.stringify(all.slice(0, n)); this.material.uniforms.light.value = light; this.points.visible = n > 0;
		if (key === this.key) return;
		this.key = key;
		for (let i = 0; i < n * DROPS; i++) { const q = all[Math.floor(i / DROPS)]; this.at.setXYZ(i, q.x, q.y, q.z); this.way.setXYZ(i, q.dx, q.dz, q.floor); }
		this.at.needsUpdate = this.way.needsUpdate = true; this.points.geometry.setDrawRange(0, n * DROPS);
	}
	frame(now: number, cell: number) { this.material.uniforms.time.value = now / 1000 % 3600; this.material.uniforms.cell.value = cell; }
	dispose() { this.points.geometry.dispose(); this.material.dispose(); }
}
