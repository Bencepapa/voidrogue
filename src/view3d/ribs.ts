import * as THREE from "three";
import type { Level } from "../core/types.ts";
import type { Post } from "./decals.ts";
import { floorAt, heights, LOW, pillars, slants } from "./level.ts";

/**
 * Pillars let into a wall: the engine builds whole ones, and seen from above the half in the wall stood out into the dark
 * behind it. So once a pillar is there, all of it that lies behind the face of the wall is cut off.
 */
export class Ribs {
	private done = new WeakSet<THREE.Object3D>();
	private made = new Map<string, THREE.BufferGeometry>();
	private where = new Map<string, [number, number]>();
	/** the pillars of a deck */
	set(posts: Post[]) { this.where = new Map(posts.flatMap(p => p.cut && p.offset ? [[at(p.x + p.offset[0], p.y + p.offset[1]), p.cut] as const] : [])); }
	cut(o: THREE.Object3D) {
		if (this.done.has(o) || !(o.userData.propKey as string | undefined)?.startsWith("rib_")) return;
		const sides = this.where.get(at(o.position.x, o.position.z));
		if (!sides || !o.children.length) return;
		this.done.add(o);
		o.updateMatrixWorld(true);
		const back = o.matrixWorld.clone().invert(), to = new THREE.Matrix4();
		o.traverse(q => {
			const m = q as THREE.Mesh;
			if (!m.isMesh) return;
			to.multiplyMatrices(back, m.matrixWorld);
			const key = `${m.geometry.uuid}|${sides}|${to.elements.map(v => v.toFixed(3))}`;
			let g = this.made.get(key);
			if (!g) this.made.set(key, g = slice(m.geometry, to, sides));
			m.geometry = g;
		});
	}
	dispose() { for (const g of this.made.values()) g.dispose(); this.made.clear(); }
}
const at = (x: number, y: number) => `${Math.round(x * 4)},${Math.round(y * 4)}`;

/** What of a shape lies on this side of the wall. `to`: from the shape into the pillar, whose middle is on the face of the wall. */
export function slice(shape: THREE.BufferGeometry, to: THREE.Matrix4, [sx, sz]: [number, number]): THREE.BufferGeometry {
	const g = shape.clone(), pos = g.getAttribute("position"), back = to.clone().invert(), v = new THREE.Vector3(), out = new Uint8Array(pos.count);
	for (let i = 0; i < pos.count; i++) {
		v.fromBufferAttribute(pos, i).applyMatrix4(to);
		// (bit by bit: which of the walls it lies behind)
		if (sx && v.x * sx > -1e-4) { v.x = 0; out[i] |= 1; }
		if (sz && v.z * sz > -1e-4) { v.z = 0; out[i] |= 2; }
		if (out[i]) { v.applyMatrix4(back); pos.setXYZ(i, v.x, v.y, v.z); }
	}
	// what is all behind a wall goes, the materials of the rest stay
	const old = g.index, n = old ? old.count : pos.count, of = (i: number) => old ? old.getX(i) : i, index: number[] = [], groups = g.groups.length ? g.groups : [{ start: 0, count: n, materialIndex: 0 }], parts: typeof groups = [];
	for (const p of groups) {
		const start = index.length;
		for (let i = p.start; i + 2 < Math.min(n, p.start + p.count); i += 3) { const [a, b, c] = [of(i), of(i + 1), of(i + 2)]; if (!(out[a] & out[b] & out[c])) index.push(a, b, c); }
		parts.push({ start, count: index.length - start, materialIndex: p.materialIndex });
	}
	g.setIndex(index);
	if (g.groups.length) { g.clearGroups(); for (const p of parts) g.addGroup(p.start, p.count, p.materialIndex); }
	pos.needsUpdate = true;
	return g;
}

/** Half of how wide the head of a pillar is (postTypes in decals.ts), with its relief; how much of a cell a slanted wall cuts off. */
const HEAD: Record<string, number> = { post: 0.275, rib: 0.235 }, SLANT = 0.5, OVER = 0.035;
/** Black tops: over the pillars, and over the corner that a slanted wall cuts off, or one looks at the straight walls behind it. */
export function caps(l: Level, posts: Post[]): THREE.Mesh {
	const high = heights(l), pos: number[] = [], up = (x: number, y: number) => (high[l.roomAt[y * l.w + x]] ?? 1) + OVER;
	const shape = (y: number, ...at: [number, number][]) => { for (let i = 2; i < at.length; i++) for (const [x, z] of [at[0], at[i - 1], at[i]]) pos.push(x, y, z); };
	for (const p of posts) {
		const r = HEAD[p.prop], x = p.x + (p.offset?.[0] ?? 0), z = p.y + (p.offset?.[1] ?? 0), [sx, sz] = p.cut ?? [0, 0], x0 = x - (sx < 0 ? 0 : r), x1 = x + (sx > 0 ? 0 : r), z0 = z - (sz < 0 ? 0 : r), z1 = z + (sz > 0 ? 0 : r);
		shape(up(p.x, p.y) + floorAt(l, p), [x0, z0], [x1, z0], [x1, z1], [x0, z1]);
	}
	for (const c of slants(l)) { const s = c.at === "NE" ? 1 : -1, x = c.x + s * 0.5, z = c.y - 0.5; shape(up(c.x, c.y), [x, z], [x - s * SLANT, z], [x, z + SLANT]); }
	// (the low walls inside a room: to the engine they are raised floor, with a plate on top)
	for (const c of pillars(l)) shape(LOW + 0.012, [c.x - 0.5, c.y - 0.5], [c.x + 0.5, c.y - 0.5], [c.x + 0.5, c.y + 0.5], [c.x - 0.5, c.y + 0.5]);
	const g = new THREE.BufferGeometry(); g.setAttribute("position", new THREE.Float32BufferAttribute(pos, 3));
	const o = new THREE.Mesh(g, new THREE.MeshBasicMaterial({ color: "#000000", side: THREE.DoubleSide })); o.frustumCulled = false; o.raycast = () => {};
	return o;
}
