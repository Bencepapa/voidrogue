import * as THREE from "three";
import { inside } from "../core/grid.ts";
import type { Game, Level } from "../core/types.ts";
import { deckLights, haze } from "./air.ts";
import { floorAt } from "./level.ts";

/** Heights of the sheets the smoke is made of. */
const SHEETS = [0.16, 0.38, 0.62, 0.88], ONE = 2;
/** A soft cloudy picture that repeats: three sizes of lumps. */
function clouds(): THREE.DataTexture {
	const N = 64, data = new Uint8Array(N * N), at = (x: number, y: number, k: number) => { const v = Math.sin((x % k) * 127.1 + (y % k) * 311.7 + k * 17.3) * 43758.5453; return v - Math.floor(v); }, ease = (t: number) => t * t * (3 - 2 * t);
	for (let y = 0; y < N; y++) for (let x = 0; x < N; x++) {
		let v = 0;
		for (const [k, w] of [[4, 0.5], [8, 0.32], [16, 0.18]]) { const u = x / N * k, r = y / N * k, i = Math.floor(u), j = Math.floor(r), a = ease(u - i), b = ease(r - j); v += w * ((at(i, j, k) * (1 - a) + at(i + 1, j, k) * a) * (1 - b) + (at(i, j + 1, k) * (1 - a) + at(i + 1, j + 1, k) * a) * b); }
		data[y * N + x] = Math.round(v * 255);
	}
	const t = new THREE.DataTexture(data, N, N, THREE.RedFormat);
	t.wrapS = t.wrapT = THREE.RepeatWrapping; t.magFilter = THREE.LinearFilter; t.minFilter = THREE.LinearMipmapLinearFilter; t.generateMipmaps = true; t.unpackAlignment = 1; t.needsUpdate = true;
	return t;
}

/**
 * Smoke over a whole deck and mist in a room: four sheets with clouds that drift in them. (The engine's fog is made of puffs that
 * each cover several cells and lie over each other by the dozen: seen from above, a deck full of them is too much for a phone.)
 */
export class Haze {
	readonly root = new THREE.Group();
	/** all the sheets, or for a slow device only one, and that one thicker */
	full = true;
	private built = true;
	private level: number[] | null = null;
	private map: THREE.DataTexture | null = null;
	private thick: Float32Array | null = null;
	private lamps = new Float32Array(0);
	private bytes = new Uint8Array(0);
	private vis: number[] | null = null;
	private clouds = clouds();
	private mesh: THREE.Mesh<THREE.BufferGeometry, THREE.ShaderMaterial>;
	constructor() {
		this.mesh = new THREE.Mesh(new THREE.BufferGeometry(), new THREE.ShaderMaterial({
			transparent: true, depthWrite: false, toneMapped: false, side: THREE.DoubleSide,
			uniforms: { time: { value: 0 }, dense: { value: 0 }, cells: { value: null }, clouds: { value: this.clouds }, deck: { value: new THREE.Vector2(1, 1) }, tint: { value: new THREE.Color() } },
			vertexShader: `attribute float sheet; varying vec2 vAt; varying float vSheet; void main() { vAt = position.xz; vSheet = sheet; gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0); }`,
			// cells: the light that falls there, and how thick it is as far as you see it
			fragmentShader: `
				uniform sampler2D cells, clouds; uniform vec2 deck; uniform vec3 tint; uniform float time, dense; varying vec2 vAt; varying float vSheet;
				void main() {
					vec4 here = texture2D(cells, (vAt + 0.5) / deck);
					if (here.a < 0.02) discard;
					vec2 way = vec2(sin(vSheet * 2.4), cos(vSheet * 2.4));
					float a = texture2D(clouds, vAt * 0.105 + way * time * 0.011 + vSheet * 0.31).r, b = texture2D(clouds, vAt * 0.23 - way.yx * time * 0.017 + vSheet * 0.57).r;
					float d = smoothstep(0.3, 0.78, a * 0.65 + b * 0.42) * (1.0 - 0.13 * vSheet);
					gl_FragColor = vec4(tint * (0.075 + here.rgb * 0.5) * (0.8 + 0.12 * vSheet), here.a * mix(0.18 + d * 0.62, 0.5 + d * 0.42, dense));
					#include <colorspace_fragment>
				}`,
		}));
		this.mesh.frustumCulled = false; this.mesh.renderOrder = 4; this.mesh.raycast = () => {}; this.mesh.visible = false; this.root.add(this.mesh);
	}
	sync(g: Game) {
		const l = g.level;
		if (this.level !== l.tiles || this.built !== this.full) { this.level = l.tiles; this.built = this.full; this.vis = null; this.build(l, g.deck); }
		if (!this.thick || !this.map || this.vis === g.vis) return;
		this.vis = g.vis;
		// (beyond what you see it lies as you remember it, thinner)
		// (thicker with every step from you)
		for (let i = 0; i < this.thick.length; i++) { const far = Math.hypot(i % l.w - g.p.x, Math.floor(i / l.w) - g.p.y); this.bytes[i * 4 + 3] = Math.round(255 * this.thick[i] * (g.vis[i] ? Math.min(1, 0.42 + far * 0.13) : g.explored[i] ? 0.6 : 0)); }
		this.map.needsUpdate = true;
	}
	private build(l: Level, deck: number) {
		const all = haze(l, deck);
		this.mesh.visible = !!all; this.thick = all?.at ?? null; this.map?.dispose(); this.map = null; this.mesh.geometry.dispose();
		if (!all) return;
		this.lamps = new Float32Array(l.tiles.length * 3); this.bytes = new Uint8Array(l.tiles.length * 4);
		// (one tint for the whole deck: where there is ice it is the ice's, and the light on other mists makes up for it)
		const icy = all.cold.some(v => v), ice = new THREE.Color("#b4dcff").toArray(), own = new THREE.Color(all.color).toArray(), c = new THREE.Color();
		for (const q of deckLights(l, deck)) { c.set(q.color); for (let y = Math.floor(q.y) - 5; y <= q.y + 5; y++) for (let x = Math.floor(q.x) - 5; x <= q.x + 5; x++) if (inside(l, x, y)) { const n = Math.max(0, 1 - Math.hypot(x - q.x, y - q.y) / 5) ** 2, i = (y * l.w + x) * 3; this.lamps[i] += c.r * n; this.lamps[i + 1] += c.g * n; this.lamps[i + 2] += c.b * n; } }
		for (let i = 0; i < l.tiles.length; i++) for (let k = 0; k < 3; k++) this.bytes[i * 4 + k] = all.cold[i] ? Math.min(255, Math.round(300 * Math.max(this.lamps[i * 3], this.lamps[i * 3 + 1], this.lamps[i * 3 + 2]))) : Math.min(255, Math.round(this.lamps[i * 3 + k] * 255 * (all.cold[i] || !icy ? 1 : own[k] / ice[k])));
		this.map = new THREE.DataTexture(this.bytes, l.w, l.h); this.map.magFilter = this.map.minFilter = THREE.LinearFilter;
		const at: number[] = [], sheet: number[] = [];
		SHEETS.forEach((up, n) => { if (this.full || n === ONE) for (let y = 0; y < l.h; y++) for (let x = 0; x < l.w; x++) { if (!all.at[y * l.w + x]) continue; const h = up + floorAt(l, { x, y }); for (const [dx, dy] of [[-0.5, -0.5], [-0.5, 0.5], [0.5, 0.5], [-0.5, -0.5], [0.5, 0.5], [0.5, -0.5]]) { at.push(x + dx, h, y + dy); sheet.push(n); } } });
		this.mesh.geometry = new THREE.BufferGeometry(); this.mesh.geometry.setAttribute("position", new THREE.Float32BufferAttribute(at, 3)); this.mesh.geometry.setAttribute("sheet", new THREE.Float32BufferAttribute(sheet, 1));
		const u = this.mesh.material.uniforms; u.cells.value = this.map; u.deck.value.set(l.w, l.h); u.dense.value = this.full ? 0 : 1; if (icy) u.tint.value.setRGB(...ice as [number, number, number]); else u.tint.value.set(all.color);
	}
	frame(now: number) { this.mesh.material.uniforms.time.value = now / 1000 % 3600; }
	dispose() { this.map?.dispose(); this.clouds.dispose(); this.mesh.geometry.dispose(); this.mesh.material.dispose(); }
}
