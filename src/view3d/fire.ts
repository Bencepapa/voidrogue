import * as THREE from "three";

/** Fire as it looks from above: soft glowing specks that rise, shrink and cool, and a few sparks. One draw for all that burns. */
const EACH = 34, MAX = 48;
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
			transparent: true, depthWrite: false, blending: THREE.AdditiveBlending, toneMapped: false, uniforms: { time: { value: 0 }, cell: { value: 40 } },
			vertexShader: `
				attribute vec4 seed; attribute float size; uniform float time, cell; varying vec4 vTint;
				void main() {
					vec4 at = vec4(position, 1.0);
					float spark = seed.w, life = fract(time * mix(0.75 + 0.5 * seed.z, 0.45 + 0.4 * seed.z, spark) + seed.x);
					float turn = seed.y * 6.283 + life * mix(1.2, 3.0, spark) + sin(time * 2.1 + seed.x * 9.0) * 0.3, off = sqrt(seed.z) * mix(0.3 * (1.0 - 0.75 * life), 0.16 + 0.3 * life, spark);
					at.x += cos(turn) * off * size; at.z += sin(turn) * off * size * 0.8;
					at.y += life * mix(0.6 + 0.5 * seed.y, 1.4, spark) * size;
					gl_Position = projectionMatrix * modelViewMatrix * at;
					gl_PointSize = max(1.0, cell * size * mix(0.56 * pow(1.0 - life, 0.7), 0.055, spark));
					vec3 hot = mix(vec3(1.0, 0.46, 0.09), vec3(1.0, 0.2, 0.02), smoothstep(0.0, 0.35, life));
					vTint = vec4(mix(hot, vec3(0.5, 0.06, 0.02), smoothstep(0.4, 1.0, life)), smoothstep(0.0, 0.12, life) * (1.0 - life) * mix(0.55, 1.7, spark));
				}`,
			fragmentShader: `
				varying vec4 vTint;
				void main() {
					float d = 1.0 - length(gl_PointCoord - 0.5) * 2.0;
					if (d <= 0.0) discard;
					gl_FragColor = vec4(vTint.rgb, vTint.a * d * d * (3.0 - 2.0 * d));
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
