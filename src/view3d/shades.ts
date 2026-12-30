import * as THREE from "three";
import { tile } from "../core/grid.ts";
import { WALL, type Level } from "../core/types.ts";
import { floorAt } from "./level.ts";

/** How dark it is at the foot of the leaf, how far that reaches to each side of it, and how long a leaf takes to be gone (the engine's DOOR_OPEN_MS). */
const DARK = 0.88, REACH = 0.62, OPENS = 400;

/** The shadow a shut door has on the floor: straight along the leaf and from post to post, softer away from it. It goes as the door opens. */
export class Shades {
	readonly mesh: THREE.Mesh<THREE.InstancedBufferGeometry, THREE.ShaderMaterial>;
	private level: Level["doors"] | null = null; private at: { key: string; k: number }[] = [];
	private last = 0;
	constructor() {
		const g = new THREE.InstancedBufferGeometry();
		g.setAttribute("position", new THREE.Float32BufferAttribute([-0.5, 0, -1, 0.5, 0, -1, 0.5, 0, 1, -0.5, 0, 1], 3)); g.setIndex([0, 2, 1, 0, 3, 2]); g.instanceCount = 0;
		this.mesh = new THREE.Mesh(g, new THREE.ShaderMaterial({
			transparent: true, depthWrite: false, toneMapped: false,
			vertexShader: `attribute vec4 aDoor; attribute float aShut; varying float vFar, vShut;
				void main() { vec2 q = vec2(position.x, position.z * ${REACH}); if (aDoor.w > 0.5) q = vec2(-q.y, q.x); vFar = position.z; vShut = aShut; gl_Position = projectionMatrix * viewMatrix * vec4(aDoor.x + q.x, aDoor.y, aDoor.z + q.y, 1.0); }`,
			fragmentShader: `varying float vFar, vShut; void main() { float a = ${DARK} * vShut * (1.0 - smoothstep(0.12, 1.0, abs(vFar))); if (a < 0.004) discard; gl_FragColor = vec4(0.0, 0.0, 0.0, a); }` }));
		// (over the painted lines and the colour of a lock, or neither would lie in it)
		this.mesh.renderOrder = 1; this.mesh.frustumCulled = false; this.mesh.raycast = () => {};
	}
	sync(l: Level) {
		const key = (d: { x: number; y: number }) => `${d.x},${d.y}`;
		if (this.level === l.doors && this.at.length === l.doors.length && l.doors.every((d, i) => this.at[i].key === key(d))) return;
		const was = new Map(this.at.map(q => [q.key, q.k])); this.level = l.doors; this.at = l.doors.map(d => ({ key: key(d), k: was.get(key(d)) ?? +!d.open }));
		const g = this.mesh.geometry, n = l.doors.length, place = new Float32Array(n * 4);
		l.doors.forEach((d, i) => place.set([d.x, floorAt(l, d) + 0.052, d.y, +!(tile(l, d.x - 1, d.y) === WALL && tile(l, d.x + 1, d.y) === WALL)], i * 4));
		// (the graphics card keeps the size it was first given)
		g.dispose(); g.setAttribute("aDoor", new THREE.InstancedBufferAttribute(place, 4)); g.setAttribute("aShut", new THREE.InstancedBufferAttribute(new Float32Array(this.at.map(q => q.k)), 1)); g.instanceCount = n;
	}
	/** `open`: the doors that stand open to the engine, the lift's own in the film too. */
	frame(now: number, open: ReadonlySet<string>) {
		const step = Math.min(50, Math.max(0, now - this.last)) / OPENS, a = this.mesh.geometry.getAttribute("aShut") as THREE.InstancedBufferAttribute | undefined; this.last = now;
		if (a) this.at.forEach((q, i) => { const to = +!open.has(q.key); if (q.k === to) return; q.k = to ? Math.min(1, q.k + step) : Math.max(0, q.k - step); a.array[i] = q.k; a.needsUpdate = true; });
	}
	dispose() { this.mesh.geometry.dispose(); this.mesh.material.dispose(); }
}
