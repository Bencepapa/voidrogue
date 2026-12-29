import * as THREE from "three";

/**
 * The engine draws each tile of the floor and each panel of a wall by itself: with the whole deck in sight that is
 * hundreds of calls for two triangles each. Here all flat ones of the same material are drawn at once. Just before the
 * scene is drawn those that the engine wants to show are hidden and their corners go into one list for each material;
 * after it they are as they were. So what is in sight, and how it is lit, stays the engine's business.
 */
const NAMES = ["position", "normal", "uv", "uv1"] as const, SIZE = { position: 3, normal: 3, uv: 2, uv1: 2 };
const plain = THREE.Object3D.prototype.onBeforeRender;
type Tile = THREE.Mesh<THREE.BufferGeometry, THREE.Material>;
interface One { o: Tile; from: number; index: number[] }
export class Tiles {
	private readonly scene: THREE.Scene;
	private readonly root = new THREE.Group();
	private all: One[] = [];
	private group: THREE.Object3D | null = null;
	private count = -1;
	private corners: Partial<Record<(typeof NAMES)[number], THREE.BufferAttribute>> = {};
	private batches = new Map<THREE.Material, { mesh: Tile; key: number; list: One[] }>();
	private hidden: Tile[] = [];
	private before: THREE.Scene["onBeforeRender"];
	private after: THREE.Scene["onAfterRender"];
	constructor(scene: THREE.Scene) {
		this.scene = scene; this.root.matrixAutoUpdate = false; scene.add(this.root);
		this.before = scene.onBeforeRender; this.after = scene.onAfterRender;
		scene.onBeforeRender = (...a) => { this.before.apply(scene, a); if (!scene.overrideMaterial) this.gather(); };
		scene.onAfterRender = (...a) => { for (const o of this.hidden) o.visible = true; this.hidden.length = 0; for (const b of this.batches.values()) b.mesh.visible = false; this.after.apply(scene, a); };
	}
	/** Which ones there are: again whenever the engine has built something. */
	private find() {
		const from = this.scene.children.find(c => c !== this.root && c.children.some(o => o.userData.facing && o.userData.cullCell !== undefined)) ?? null;
		if (from === this.group && (from?.children.length ?? 0) === this.count && this.all.every(q => q.o.parent === from)) return;
		this.group = from; this.count = from?.children.length ?? 0; this.all = []; this.clear();
		const data: Record<string, number[]> = { position: [], normal: [], uv: [], uv1: [] }, v = new THREE.Vector3(), turn = new THREE.Matrix3();
		for (const c of from?.children ?? []) {
			const o = c as Tile, g = o.geometry;
			if (!o.userData.facing || !o.isMesh || o.children.length || o.onBeforeRender !== plain || !g.attributes.normal || !g.attributes.uv || g.attributes.position.count > 8 || Object.keys(g.attributes).some(k => !(k in SIZE)) || o.renderOrder || o.castShadow) continue;
			const n = g.attributes.position.count, at = data.position.length / 3; turn.getNormalMatrix(o.matrixWorld);
			for (let i = 0; i < n; i++) {
				v.fromBufferAttribute(g.attributes.position, i).applyMatrix4(o.matrixWorld); data.position.push(v.x, v.y, v.z);
				v.fromBufferAttribute(g.attributes.normal, i).applyMatrix3(turn).normalize(); data.normal.push(v.x, v.y, v.z);
				data.uv.push(g.attributes.uv.getX(i), g.attributes.uv.getY(i)); const more = g.attributes.uv1 ?? g.attributes.uv; data.uv1.push(more.getX(i), more.getY(i));
			}
			this.all.push({ o, from: at, index: g.index ? Array.from(g.index.array, k => k + at) : Array.from({ length: n }, (_, k) => k + at) });
		}
		for (const k of NAMES) this.corners[k] = new THREE.Float32BufferAttribute(data[k], SIZE[k]);
	}
	private gather() {
		this.find();
		const now = new Map<THREE.Material, One[]>();
		for (const q of this.all) {
			const { o } = q, m = o.material;
			if (!o.visible || Array.isArray(m) || m.transparent || !m.visible) continue;
			const list = now.get(m); if (list) list.push(q); else now.set(m, [q]);
			o.visible = false; this.hidden.push(o);
		}
		for (const [m, b] of this.batches) if (!now.has(m)) b.mesh.visible = false;
		for (const [m, list] of now) {
			let b = this.batches.get(m);
			if (!b) {
				const g = new THREE.BufferGeometry(); for (const k of NAMES) g.setAttribute(k, this.corners[k]!);
				const mesh = new THREE.Mesh(g, m); mesh.frustumCulled = false; mesh.matrixAutoUpdate = false; mesh.raycast = () => {}; mesh.receiveShadow = list[0].o.receiveShadow; this.root.add(mesh);
				this.batches.set(m, b = { mesh, key: 0, list: [] });
			}
			b.mesh.visible = true;
			if (b.list.length === list.length && b.list.every((q, i) => q === list[i])) continue;
			b.list = list; b.mesh.geometry.setIndex(list.flatMap(q => q.index));
		}
	}
	private clear() { for (const b of this.batches.values()) { b.mesh.removeFromParent(); b.mesh.geometry.dispose(); } this.batches.clear(); }
	dispose() { this.clear(); this.scene.onBeforeRender = this.before; this.scene.onAfterRender = this.after; this.root.removeFromParent(); }
}
