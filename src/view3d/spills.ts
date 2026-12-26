import * as THREE from "three";
import type { Game } from "../core/types.ts";
import { idx } from "../core/grid.ts";
import { floorAt } from "./level.ts";

/** Fuel on the floor: one dark sheet with a rainbow on it, whose edge runs round the cells it lies on. */
export class Spills {
	readonly root = new THREE.Group();
	private map: THREE.DataTexture | null = null;
	private mesh: THREE.Mesh<THREE.BufferGeometry, THREE.ShaderMaterial>;
	private key = "";
	constructor() {
		this.mesh = new THREE.Mesh(new THREE.BufferGeometry(), new THREE.ShaderMaterial({
			transparent: true, depthWrite: false, toneMapped: false, uniforms: { time: { value: 0 }, wet: { value: null }, deck: { value: new THREE.Vector2(1, 1) } },
			vertexShader: `attribute float shown; varying vec2 vAt; varying float vShown; void main() { vAt = position.xz; vShown = shown; gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0); }`,
			fragmentShader: `
				uniform sampler2D wet; uniform vec2 deck; uniform float time; varying vec2 vAt; varying float vShown;
				float wave(vec2 p) { return sin(p.x * 2.3 + sin(p.y * 3.1)) * 0.5 + sin(p.y * 4.7 + p.x * 1.9 + 1.3) * 0.3 + sin(p.x * 9.0 - p.y * 7.0) * 0.12; }
				void main() {
					float d = texture2D(wet, (vAt + 0.5) / deck).r + wave(vAt) * 0.07 - 0.4;
					if (d < 0.0) discard;
					float edge = smoothstep(0.0, 0.05, d), film = wave(vAt * 1.4 + 0.12 * sin(time * 0.3)) * 2.6 + d * 7.0 + time * 0.12;
					vec3 rainbow = 0.5 + 0.5 * cos(film + vec3(0.0, 2.1, 4.2));
					float glint = smoothstep(0.86, 1.0, sin(vAt.x * 3.0 + vAt.y * 5.0 + wave(vAt * 2.0) * 3.0 + time * 0.25));
					vec3 c = vec3(0.006, 0.005, 0.009) + rainbow * vec3(0.05, 0.032, 0.062) * (1.0 - smoothstep(0.05, 0.6, d) * 0.6) + glint * vec3(0.16, 0.14, 0.13) + (1.0 - edge) * vec3(0.1, 0.06, 0.03);
					gl_FragColor = vec4(c * vShown, 0.84 * edge + 0.1);
					#include <colorspace_fragment>
				}`,
		}));
		this.mesh.frustumCulled = false; this.mesh.renderOrder = 1; this.mesh.raycast = () => {}; this.root.add(this.mesh);
	}
	sync(g: Game) {
		const l = g.level, all = l.spills ?? [], key = `${g.deck}|` + all.map(q => `${q.x},${q.y}`).join(";") + "|" + all.map(q => g.vis[idx(l, q.x, q.y)] ? 2 : g.explored[idx(l, q.x, q.y)] ? 1 : 0).join("");
		if (key === this.key) return;
		this.key = key; this.mesh.visible = all.length > 0;
		if (!all.length) return;
		const data = new Uint8Array(l.w * l.h), cells = new Map<number, number>();
		for (const q of all) {
			data[idx(l, q.x, q.y)] = 255;
			const shown = g.vis[idx(l, q.x, q.y)] ? 1 : g.explored[idx(l, q.x, q.y)] ? 0.3 : 0;
			if (shown) for (let dy = -1; dy <= 1; dy++) for (let dx = -1; dx <= 1; dx++) { const k = idx(l, q.x + dx, q.y + dy); if (l.tiles[k]) cells.set(k, Math.max(cells.get(k) ?? 0, shown)); }
		}
		this.map?.dispose();
		this.map = new THREE.DataTexture(data, l.w, l.h, THREE.RedFormat); this.map.magFilter = this.map.minFilter = THREE.LinearFilter; this.map.unpackAlignment = 1; this.map.needsUpdate = true;
		const at: number[] = [], shown: number[] = [];
		for (const [k, v] of cells) { const x = k % l.w, y = Math.floor(k / l.w), up = 0.035 + floorAt(l, { x, y }); for (const [dx, dy] of [[-0.5, -0.5], [-0.5, 0.5], [0.5, 0.5], [-0.5, -0.5], [0.5, 0.5], [0.5, -0.5]]) { at.push(x + dx, up, y + dy); shown.push(v); } }
		this.mesh.geometry.dispose(); this.mesh.geometry = new THREE.BufferGeometry();
		this.mesh.geometry.setAttribute("position", new THREE.Float32BufferAttribute(at, 3)); this.mesh.geometry.setAttribute("shown", new THREE.Float32BufferAttribute(shown, 1));
		this.mesh.material.uniforms.wet.value = this.map; this.mesh.material.uniforms.deck.value.set(l.w, l.h);
	}
	frame(now: number) { this.mesh.material.uniforms.time.value = now / 1000 % 3600; }
	dispose() { this.map?.dispose(); this.mesh.geometry.dispose(); this.mesh.material.dispose(); }
}
