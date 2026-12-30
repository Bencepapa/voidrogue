import * as THREE from "three";
import { sees, tile } from "../core/grid.ts";
import { DIRS, WALL, type Game, type Pos } from "../core/types.ts";
import { floorAt } from "./level.ts";

/** How far the light of a screen reaches over the floor, in cells. */
const REACH = 1.75, UP = 0.05;
/** The weak light of the screens on desks and of the console: it falls forward, spreads a little, and none of it goes back. */
export class Screens {
	readonly root = new THREE.Group();
	private key = "";
	private geometry = new THREE.BufferGeometry();
	private materials: THREE.ShaderMaterial[];
	constructor() {
		// (twice: once it brings out the floor that is there, and once it lies on it as a glow, for dark decks)
		this.materials = ([[1.7, THREE.DstColorFactor], [0.17, THREE.OneFactor]] as const).map(([much, by]) => new THREE.ShaderMaterial({
			transparent: true, depthWrite: false, toneMapped: false, blending: THREE.CustomBlending, blendSrc: by, blendDst: THREE.OneFactor, uniforms: { much: { value: much } },
			vertexShader: "attribute vec4 from; attribute vec3 hue; varying vec2 vWay; varying vec3 vHue; void main() { vec2 q = position.xz - from.xy; vWay = vec2(dot(q, from.zw), dot(q, vec2(-from.w, from.z))); vHue = hue; gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0); }",
			fragmentShader: `uniform float much; varying vec2 vWay; varying vec3 vHue;
				void main() {
					float far = vWay.x - 0.22, side = abs(vWay.y) / (0.3 + 0.55 * max(far, 0.0));
					float lit = smoothstep(0.0, 0.14, far) * pow(max(0.0, 1.0 - far / ${REACH.toFixed(2)}), 1.6) * (1.0 - smoothstep(0.45, 1.35, side));
					gl_FragColor = vec4(vHue * lit * much, 1.0);
				}` }));
		for (const m of this.materials) { const o = new THREE.Mesh(this.geometry, m); o.frustumCulled = false; o.renderOrder = 1; o.raycast = () => {}; this.root.add(o); }
	}
	sync(g: Game) {
		const l = g.level, all: { at: Pos; dir: number; color: string }[] = l.cover.filter(c => c.kind === "desk" && !c.burnt && c.hp > c.max / 2).map(c => ({ at: c, dir: c.dir ?? 4, color: "#5aa6ff" }));
		if (!l.terminal.used) all.push({ at: l.terminal, dir: 4, color: "#4fe08a" });
		const on = all.filter(q => g.vis[q.at.y * l.w + q.at.x]), cells = on.map(q => { const [dx, dy] = DIRS[q.dir], out: Pos[] = []; for (let y = q.at.y - 2; y <= q.at.y + 2; y++) for (let x = q.at.x - 2; x <= q.at.x + 2; x++) if (tile(l, x, y) !== WALL && g.explored[y * l.w + x] && l.roomAt[y * l.w + x] === l.roomAt[q.at.y * l.w + q.at.x] && (x - q.at.x) * dx + (y - q.at.y) * dy >= 0 && sees(l, q.at, { x, y })) out.push({ x, y }); return out; });
		const key = `${g.deck}|${on.map((q, i) => `${q.at.x},${q.at.y},${q.dir}:${cells[i].map(c => c.y * l.w + c.x)}`).join(";")}`;
		if (key === this.key) return;
		this.key = key;
		const pos: number[] = [], from: number[] = [], hue: number[] = [], c = new THREE.Color();
		for (const [i, { at, dir, color }] of on.entries()) {
			const [dx, dy] = DIRS[dir], n = Math.hypot(dx, dy); c.set(color);
			// (cell by cell, so that it ends at the walls and where you have not looked yet)
			for (const { x, y } of cells[i]) {
				for (const [u, v] of [[-0.5, 0.5], [0.5, 0.5], [0.5, -0.5], [-0.5, 0.5], [0.5, -0.5], [-0.5, -0.5]]) { pos.push(x + u, UP + floorAt(l, { x, y }), y + v); from.push(at.x, at.y, dx / n, dy / n); hue.push(c.r, c.g, c.b); }
			}
		}
		for (const [name, data, size] of [["position", pos, 3], ["from", from, 4], ["hue", hue, 3]] as const) this.geometry.setAttribute(name, new THREE.Float32BufferAttribute(data, size));
		this.root.visible = pos.length > 0;
	}
	dispose() { this.geometry.dispose(); for (const m of this.materials) m.dispose(); }
}
