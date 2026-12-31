import * as THREE from "three";
import type { Game } from "../core/types.ts";
import { idx } from "../core/grid.ts";
import { gameClock } from "@engine/game/clock";

/** Where the neck is in the frame a husk lies in, for each of the five sides it is drawn from: pixels of a cell of 128, from its top left corner. */
const NECKS: Partial<Record<string, [number, number][]>> = {
	rewired: [[66, 103], [54, 105], [42, 105], [45, 101], [64, 101]],
	trooper: [[60, 99], [50, 102], [47, 102], [46, 97], [68, 90]],
};
/** One breath of the light. */
const PULSE = 4200;

/** The light at the neck of a husk that lies on the floor and will get up again: a few pixels, that slowly come and go. Who is dead has none. */
export class Necks {
	private readonly scene: THREE.Scene;
	private all = new Map<number, THREE.Mesh<THREE.BufferGeometry, THREE.ShaderMaterial>>();
	private down: { id: number; kind: string }[] = [];
	private none = new THREE.BufferGeometry();
	constructor(scene: THREE.Scene) { this.scene = scene; }
	sync(g: Game) {
		this.down = g.level.actors.filter(a => a.down && NECKS[a.kind] && g.vis[idx(g.level, a.x, a.y)]).map(a => ({ id: a.id, kind: a.kind }));
		for (const [id, m] of this.all) if (!this.down.some(d => d.id === id)) { m.removeFromParent(); m.material.dispose(); this.all.delete(id); }
		for (const { id, kind } of this.down) if (!this.all.has(id)) this.all.set(id, this.make(kind));
	}
	private make(kind: string) {
		const m = new THREE.Mesh(this.none, new THREE.ShaderMaterial({
			transparent: true, depthWrite: false, toneMapped: false, blending: THREE.AdditiveBlending, side: THREE.DoubleSide, polygonOffset: true, polygonOffsetFactor: -2, polygonOffsetUnits: -8,
			uniforms: { necks: { value: NECKS[kind]!.map(([x, y]) => new THREE.Vector2(x, y)) }, k: { value: 0 } },
			vertexShader: "varying vec2 vAt; void main() { vAt = uv; gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0); }",
			// (only in the last row of its sheet: while it still falls there is none)
			fragmentShader: `uniform vec2 necks[5]; uniform float k; varying vec2 vAt;
				void main() {
					float col = floor(vAt.x * 5.0), row = (1.0 - vAt.y) * 10.0; if (row < 9.0) discard;
					vec2 at = floor(vec2(fract(vAt.x * 5.0), row - 9.0) * 128.0), neck = col < 0.5 ? necks[0] : col < 1.5 ? necks[1] : col < 2.5 ? necks[2] : col < 3.5 ? necks[3] : necks[4];
					float far = length(at - neck), a = far < 2.3 ? 1.0 : 0.42 * pow(max(0.0, 1.0 - far / 13.0), 2.0);
					gl_FragColor = vec4(mix(vec3(0.08, 0.85, 1.0), vec3(0.75, 1.0, 1.0), far < 1.2 ? 1.0 : 0.0) * a * k, 1.0);
				}` }));
		m.renderOrder = 7; m.frustumCulled = false; m.raycast = () => {}; return m;
	}
	frame() {
		if (!this.down.length) return;
		const now = gameClock.now();
		for (const m of this.all.values()) if (m.parent && !m.parent.parent) m.removeFromParent();
		if ([...this.all.values()].some(m => !m.parent)) this.scene.traverse(c => { const m = this.all.get(c.userData.actorId); if (m && !m.parent && (c as THREE.Mesh).isMesh && c !== m) m.userData.body = c; });
		for (const [id, m] of this.all) {
			const body = m.userData.body as THREE.Mesh | undefined; if (!body) continue;
			if (m.parent !== body) body.add(m);
			m.geometry = body.geometry; m.material.uniforms.k.value = 0.12 + 0.88 * (0.5 - 0.5 * Math.cos((now + id * 700) / PULSE * Math.PI * 2)) ** 1.5;
		}
	}
	dispose() { for (const m of this.all.values()) { m.removeFromParent(); m.material.dispose(); } this.all.clear(); this.none.dispose(); }
}
