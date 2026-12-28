import * as THREE from "three";

const FOUNTAINS = 10, DROPS = 150;
/** The water of the fountains: a jet over the bowl, curtains from its rim into the basin, and what splashes up there. All of it is worked out from the time, so nothing is kept. */
export class Water {
	readonly points: THREE.Points;
	private at = new THREE.BufferAttribute(new Float32Array(FOUNTAINS * DROPS * 3), 3);
	private light = new THREE.BufferAttribute(new Float32Array(FOUNTAINS * DROPS), 1);
	private material: THREE.ShaderMaterial;
	constructor() {
		const geometry = new THREE.BufferGeometry(), chance = (i: number) => { const v = Math.sin(i * 57.913) * 43758.5453; return v - Math.floor(v); }, seeds = new Float32Array(FOUNTAINS * DROPS * 4);
		// (part: 0 the jet, 1 the curtain, 2 the splashes)
		for (let i = 0; i < FOUNTAINS * DROPS; i++) { const n = i % DROPS / DROPS; seeds.set([chance(i + 0.1), chance(i + 0.4), chance(i + 0.7), n < 0.2 ? 0 : n < 0.78 ? 1 : 2], i * 4); }
		geometry.setAttribute("position", this.at); geometry.setAttribute("light", this.light); geometry.setAttribute("seed", new THREE.BufferAttribute(seeds, 4));
		this.material = new THREE.ShaderMaterial({
			transparent: true, depthWrite: false, toneMapped: false, uniforms: { time: { value: 0 }, cell: { value: 40 } },
			vertexShader: `
				attribute vec4 seed; attribute float light; uniform float time, cell; varying vec4 vTint;
				void main() {
					float turn = seed.x * 6.283, part = seed.w, life; vec3 at = position; vec2 way = vec2(cos(turn), sin(turn)); float size, thick;
					if (part < 0.5) { life = fract(time * 1.15 + seed.y); float out_ = life * (0.05 + 0.13 * seed.z); at += vec3(way.x * out_, 0.66 + 1.15 * life - 1.15 * life * life, way.y * out_); size = 0.05; thick = 0.9; }
					else if (part < 1.5) {
						// (in strands, as it runs over the rim)
						turn = (floor(seed.x * 18.0) + 0.35 * seed.z) / 18.0 * 6.283; way = vec2(cos(turn), sin(turn));
						life = fract(time * 1.7 + seed.y); float r = 0.285 + 0.075 * life; at += vec3(way.x * r, 0.64 - 0.30 * life * life, way.y * r); size = mix(0.055, 0.04, life); thick = 0.75;
					} else { life = fract(time * 1.9 + seed.y); float r = 0.37 + 0.05 * (seed.z - 0.3) * life; at += vec3(way.x * r, 0.35 + 0.42 * life * (1.0 - life) * (0.4 + seed.z), way.y * r); size = 0.035; thick = 0.8 * (1.0 - life); }
					gl_Position = projectionMatrix * modelViewMatrix * vec4(at, 1.0); gl_PointSize = max(1.5, cell * size);
					vTint = vec4(mix(vec3(0.36, 0.68, 0.92), vec3(0.92, 0.98, 1.0), seed.z * (part < 1.5 ? 0.8 : 1.0)) * light, thick);
				}`,
			fragmentShader: "varying vec4 vTint; void main() { gl_FragColor = vTint;\n#include <colorspace_fragment>\n}",
		});
		geometry.setDrawRange(0, 0);
		this.points = new THREE.Points(geometry, this.material); this.points.frustumCulled = false; this.points.raycast = () => {}; this.points.renderOrder = 4; this.points.visible = false;
	}
	set(all: { x: number; y: number; up: number }[], light: number) {
		const n = Math.min(FOUNTAINS, all.length);
		for (let i = 0; i < n * DROPS; i++) { const q = all[Math.floor(i / DROPS)]; this.at.setXYZ(i, q.x, q.up, q.y); this.light.setX(i, light); }
		this.at.needsUpdate = this.light.needsUpdate = true; this.points.geometry.setDrawRange(0, n * DROPS); this.points.visible = n > 0;
	}
	frame(now: number, cell: number) { this.material.uniforms.time.value = now / 1000 % 3600; this.material.uniforms.cell.value = cell; }
	dispose() { this.points.geometry.dispose(); this.material.dispose(); }
}

/** Rain in a room: short streaks that fall from the ceiling. */
export class Rain {
	readonly lines: THREE.LineSegments;
	private material: THREE.ShaderMaterial;
	private key = "";
	constructor() {
		this.material = new THREE.ShaderMaterial({
			transparent: true, depthWrite: false, toneMapped: false, uniforms: { time: { value: 0 } },
			vertexShader: "attribute vec2 fall; attribute float end; uniform float time; varying float vEnd; void main() { float k = fract(time * (1.5 + fall.y * 0.5) + fall.x); vec3 at = position; at.y += 1.35 * (1.0 - k) + end * 0.16; at.x += end * 0.012; vEnd = end; gl_Position = projectionMatrix * modelViewMatrix * vec4(at, 1.0); }",
			fragmentShader: "varying float vEnd; void main() { gl_FragColor = vec4(0.62, 0.8, 0.95, 0.42 * (1.0 - 0.7 * vEnd));\n#include <colorspace_fragment>\n}",
		});
		this.lines = new THREE.LineSegments(new THREE.BufferGeometry(), this.material); this.lines.frustumCulled = false; this.lines.raycast = () => {}; this.lines.renderOrder = 4; this.lines.visible = false;
	}
	set(cells: { x: number; y: number }[]) {
		this.lines.visible = cells.length > 0; const key = cells.map(c => c.x + "," + c.y).join(";"); if (!cells.length || key === this.key) return; this.key = key;
		const at: number[] = [], fall: number[] = [], end: number[] = [], n = 16;
		for (const c of cells) for (let i = 0; i < n; i++) { const x = c.x + Math.random() - 0.5, z = c.y + Math.random() - 0.5, a = Math.random(), b = Math.random(); for (const e of [0, 1]) { at.push(x, 0, z); fall.push(a, b); end.push(e); } }
		const g = new THREE.BufferGeometry(); g.setAttribute("position", new THREE.Float32BufferAttribute(at, 3)); g.setAttribute("fall", new THREE.Float32BufferAttribute(fall, 2)); g.setAttribute("end", new THREE.Float32BufferAttribute(end, 1));
		this.lines.geometry.dispose(); this.lines.geometry = g;
	}
	frame(now: number) { this.material.uniforms.time.value = now / 1000 % 3600; }
	dispose() { this.lines.geometry.dispose(); this.material.dispose(); }
}
