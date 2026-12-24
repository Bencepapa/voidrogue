import * as THREE from "three";
import { CAMERA_ARC, CAMERA_RANGE, TURRET_ARC, TURRET_RANGE, visible } from "../core/game.ts";
import { COLOR_HEX } from "../core/gen.ts";
import { idx, inCone, inside, opaque, same, sees } from "../core/grid.ts";
import { DIRS, type Actor, type Cover, type Dir, type Game, type Item, type Pos } from "../core/types.ts";
import { item, lift, type Overlay } from "../render.ts";
import { REMEMBERED } from "./level.ts";

/** What the engine does not have: the marks on the floor, pickups, turrets, cameras, barriers, the console and the lifts. */

export type Light = (material: THREE.Material, normalStrength: number, normalMap: THREE.Texture) => void;
const UP = 0.03, MAX_CELLS = 1600, MAX_LINES = 900;
const yawOf = (dir: Dir) => Math.atan2(-DIRS[dir][0], -DIRS[dir][1]);

function picture(size: number, paint: (c: CanvasRenderingContext2D) => void) {
	const canvas = document.createElement("canvas");
	canvas.width = canvas.height = size;
	const c = canvas.getContext("2d")!;
	c.translate(size / 2, size / 2); c.scale(size / 1.3, size / 1.3); c.lineCap = c.lineJoin = "round";
	paint(c);
	const t = new THREE.CanvasTexture(canvas);
	t.colorSpace = THREE.SRGBColorSpace;
	return t;
}

export class Things {
	private root = new THREE.Group();
	private built = new THREE.Group();
	private flat: THREE.Texture;
	private kinds = new Map<string, THREE.Material>();
	private lit = new Map<string, THREE.Material>();
	private pulse: THREE.Object3D[] = [];
	private turning: { o: THREE.Object3D; yaw: number }[] = [];
	private yaws = new Map<number, number>();
	private cells: THREE.InstancedMesh;
	private lines: THREE.InstancedMesh;
	private arrows: THREE.InstancedMesh;
	private rings: THREE.InstancedMesh;
	private box = new THREE.BoxGeometry(1, 1, 1);
	private can = new THREE.CylinderGeometry(0.5, 0.5, 1, 16);
	private pad = new THREE.PlaneGeometry(1, 1).rotateX(-Math.PI / 2);

	private scene: THREE.Scene;
	private light: Light;

	constructor(scene: THREE.Scene, light: Light) {
		this.scene = scene; this.light = light;
		this.flat = new THREE.DataTexture(Uint8Array.from([128, 128, 255, 255]), 1, 1);
		this.flat.needsUpdate = true;
		const mark = (geometry: THREE.BufferGeometry, n: number, more: THREE.MeshBasicMaterialParameters) => {
			const m = new THREE.InstancedMesh(geometry, new THREE.MeshBasicMaterial({ transparent: true, depthWrite: false, fog: false, toneMapped: false, ...more }), n);
			m.frustumCulled = false; m.count = 0;
			this.root.add(m);
			return m;
		};
		// (added light: a cell's colour is also how strong it is)
		this.cells = mark(this.pad, MAX_CELLS, { blending: THREE.AdditiveBlending });
		this.lines = mark(this.pad, MAX_LINES, { opacity: 0.7 });
		const tip = new THREE.BufferGeometry();
		tip.setAttribute("position", new THREE.Float32BufferAttribute([0.2, 0, 0, -0.12, 0, -0.17, -0.12, 0, 0.17], 3));
		tip.setIndex([0, 1, 2]);
		this.arrows = mark(tip, MAX_LINES, { side: THREE.DoubleSide });
		this.rings = mark(new THREE.RingGeometry(0.36, 0.45, 28).rotateX(-Math.PI / 2), 64, {});
		this.root.add(this.built);
		scene.add(this.root);
	}

	/** A plain painted metal the deck's lamps shine on. */
	private paint(color: string): THREE.Material {
		let m = this.lit.get(color);
		if (!m) {
			this.lit.set(color, m = new THREE.MeshStandardMaterial({ color, roughness: 0.7, metalness: 0.1 }));
			this.light(m, 0, this.flat);
		}
		return m;
	}
	private glow(color: string): THREE.Material {
		let m = this.kinds.get(color);
		if (!m) this.kinds.set(color, m = new THREE.MeshBasicMaterial({ color, fog: false }));
		return m;
	}
	private part(to: THREE.Object3D, geometry: THREE.BufferGeometry, m: THREE.Material, size: [number, number, number], at: [number, number, number]) {
		const o = new THREE.Mesh(geometry, m);
		o.scale.set(...size); o.position.set(...at);
		to.add(o);
		return o;
	}
	private at(p: Pos, y = 0) { const o = new THREE.Group(); o.position.set(p.x, y, p.y); this.built.add(o); return o; }
	/** Turns on the spot from where it stood last. */
	private turn(id: number, o: THREE.Object3D, dir: Dir) { o.rotation.y = this.yaws.get(id) ?? yawOf(dir); this.turning.push({ o, yaw: yawOf(dir) }); this.yaws.set(id, o.rotation.y); o.userData.id = id; }

	private turret(a: Actor, now: boolean) {
		const base = this.at(a), head = new THREE.Group();
		this.part(base, this.can, this.paint("#4a5564"), [0.72, 0.16, 0.72], [0, 0.08, 0]);
		this.part(base, this.can, this.paint("#2c3440"), [0.3, 0.24, 0.3], [0, 0.26, 0]);
		base.add(head);
		// armour in front, the open back glowing: that is where to shoot it
		this.part(head, this.box, this.paint("#8b98aa"), [0.56, 0.32, 0.14], [0, 0.5, -0.2]);
		this.part(head, this.box, this.paint("#5c6878"), [0.4, 0.28, 0.4], [0, 0.5, 0.04]);
		for (const x of [-0.12, 0.12]) this.part(head, this.box, this.paint("#1d232c"), [0.07, 0.07, 0.42], [x, 0.5, -0.42]);
		this.part(head, this.box, now && a.state !== "off" ? this.glow("#ffb03c") : this.paint("#6b4a1c"), [0.3, 0.2, 0.04], [0, 0.5, 0.26]);
		this.part(head, this.box, now ? this.glow({ aim: "#ff2a1a", cool: "#4a9cff" }[a.state as string] ?? "#ff8a5c") : this.paint("#33211c"), [0.12, 0.06, 0.12], [0, 0.69, 0]);
		this.turn(a.id, head, a.dir);
	}
	private camera(a: Actor, now: boolean) {
		const [dx, dy] = DIRS[a.home], hold = this.at({ x: a.x + dx * 0.62, y: a.y + dy * 0.62 }, 0.85), head = new THREE.Group();
		hold.add(head);
		this.part(head, this.box, this.paint("#aab6c6"), [0.16, 0.14, 0.3], [0, 0, 0]);
		this.part(head, this.box, a.state === "off" || !now ? this.paint("#222831") : this.glow("#ffdc5a"), [0.1, 0.1, 0.05], [0, 0, -0.17]);
		this.turn(a.id, head, a.dir);
	}
	private block(c: Cover) {
		const o = this.at(c), left = c.hp / c.max;
		if (c.kind === "barrel") {
			this.part(o, this.can, this.paint("#8a6430"), [0.5, 0.62, 0.5], [0, 0.31, 0]);
			this.part(o, this.can, this.paint("#ffb52e"), [0.52, 0.16, 0.52], [0, 0.34, 0]);
			this.part(o, this.can, this.paint("#3a2a14"), [0.4, 0.02, 0.4], [0, 0.63, 0]);
		} else {
			this.part(o, this.box, this.paint(left > 0.5 ? "#8fa0b4" : "#6d6a66"), [0.88, 0.5 * (0.6 + 0.4 * left), 0.3], [0, 0.25 * (0.6 + 0.4 * left), 0]);
			this.part(o, this.box, this.paint("#4d5a6b"), [0.94, 0.12, 0.5], [0, 0.06, 0]);
		}
	}
	private sprite(key: string, p: Pos, y: number, size: number, dim: boolean, draw: (c: CanvasRenderingContext2D) => void) {
		let m = this.kinds.get(key) as THREE.SpriteMaterial | undefined;
		if (!m) this.kinds.set(key, m = new THREE.SpriteMaterial({ map: picture(128, draw), fog: false, toneMapped: false, color: dim ? "#666666" : "#ffffff" }));
		const s = new THREE.Sprite(m);
		s.scale.setScalar(size); s.position.set(p.x, y, p.y);
		this.built.add(s);
		return s;
	}
	private disc(key: string, p: Pos, dim: boolean, draw: (c: CanvasRenderingContext2D) => void) {
		let m = this.kinds.get(key);
		if (!m) this.kinds.set(key, m = new THREE.MeshBasicMaterial({ map: picture(128, draw), transparent: true, depthWrite: false, fog: false, color: dim ? "#666666" : "#ffffff" }));
		const o = new THREE.Mesh(this.pad, m);
		o.scale.setScalar(1.3); o.position.set(p.x, UP + 0.005, p.y);
		this.built.add(o);
	}

	/** After every turn: everything that stands on the deck. */
	sync(g: Game) {
		const l = g.level, known = (p: Pos) => !!g.explored[idx(l, p.x, p.y)];
		if (g.events.some(e => e.type === "deck")) this.yaws.clear();
		this.built.clear(); this.pulse = []; this.turning = [];
		for (const a of l.actors) if (known(a)) { if (a.kind === "turret") this.turret(a, visible(g, a)); else if (a.kind === "camera") this.camera(a, visible(g, a)); }
		for (const c of l.cover) if (c.kind !== "crate" && known(c)) this.block(c);
		for (const i of l.items) if (known(i)) {
			const dim = !visible(g, i), what = i.kind + ("color" in i ? i.color : "id" in i ? i.id : "") + dim;
			this.pulse.push(this.sprite(what, i, 0.42, 0.85, dim, c => item(c, i as Item, 0.6)));
		}
		if (known(l.terminal)) {
			const o = this.at(l.terminal);
			this.part(o, this.box, this.paint("#5b6c82"), [0.7, 0.5, 0.45], [0, 0.25, 0]);
			this.part(o, this.box, l.terminal.used || !visible(g, l.terminal) ? this.paint(l.terminal.used ? "#141a22" : "#1f7a5a") : this.glow("#57f0b5"), [0.54, 0.02, 0.3], [0, 0.51, 0]).rotation.x = 0.15;
		}
		if (known(l.exit)) this.disc("exit" + !visible(g, l.exit), l.exit, !visible(g, l.exit), c => lift(c, "#ffc65c", 1, 0));
		if (known(l.start)) this.disc("start" + !visible(g, l.start), l.start, !visible(g, l.start), c => lift(c, "#6d7c90", -1, 0));
		this.guides(g);
	}

	/** The lines on the floor. */
	private guides(g: Game) {
		const l = g.level, o = new THREE.Object3D(), color = new THREE.Color();
		let n = 0, tips = 0;
		l.stripes.forEach((s, lane) => {
			const off = (lane - (l.stripes.length - 1) / 2) * 0.17;
			for (let i = 1; i < s.path.length && n < MAX_LINES; i++) {
				const a = s.path[i - 1], b = s.path[i];
				if (!g.explored[a] || !g.explored[b]) continue;
				const ax = a % l.w + off, ay = Math.floor(a / l.w) + off, bx = b % l.w + off, by = Math.floor(b / l.w) + off;
				const yaw = -Math.atan2(by - ay, bx - ax);
				color.set(s.color).multiplyScalar(g.vis[a] || g.vis[b] ? 1 : REMEMBERED / 255);
				o.position.set((ax + bx) / 2, UP + 0.002 * lane, (ay + by) / 2); o.rotation.set(0, yaw, 0); o.scale.set(Math.hypot(bx - ax, by - ay) + 0.04, 1, 0.08); o.updateMatrix();
				this.lines.setMatrixAt(n, o.matrix); this.lines.setColorAt(n++, color);
				if (i % 5 !== (lane * 2) % 5) continue;
				o.position.y += 0.004; o.scale.setScalar(1); o.updateMatrix();
				this.arrows.setMatrixAt(tips, o.matrix); this.arrows.setColorAt(tips++, color);
			}
		});
		for (const [m, count] of [[this.lines, n], [this.arrows, tips]] as const) { m.count = count; m.instanceMatrix.needsUpdate = true; if (m.instanceColor) m.instanceColor.needsUpdate = true; }
	}

	/** Every frame: the cells that are watched, aimed at and walked to; what turns and bobs. */
	frame(g: Game, o: Overlay, now: number) {
		const l = g.level, m = new THREE.Matrix4(), color = new THREE.Color();
		let n = 0;
		const cell = (p: Pos, hex: string, strength: number, size = 0.96) => {
			if (n >= MAX_CELLS) return;
			m.makeScale(size, 1, size).setPosition(p.x, UP + 0.01, p.y);
			this.cells.setMatrixAt(n, m); this.cells.setColorAt(n++, color.set(hex).multiplyScalar(strength ** 2));
		};
		for (const a of l.actors) {
			if ((a.kind !== "camera" && a.kind !== "turret") || a.state === "off" || !visible(g, a)) continue;
			const [range, arc] = a.kind === "camera" ? [CAMERA_RANGE, CAMERA_ARC] : [TURRET_RANGE, TURRET_ARC];
			const [hex, strength] = a.kind === "camera" ? g.suspicion ? ["#ffaa28", 0.45] as const : ["#ffdc5a", 0.32] as const : a.state === "cool" ? ["#5aa0ff", 0.25] as const : a.state === "aim" ? ["#ff3c28", 0.45] as const : ["#ff5a3c", 0.3] as const;
			for (let y = a.y - range; y <= a.y + range; y++) for (let x = a.x - range; x <= a.x + range; x++) {
				const q = { x, y };
				if (inside(l, x, y) && g.explored[idx(l, x, y)] && !opaque(l, x, y) && !same(q, a) && Math.hypot(x - a.x, y - a.y) <= range && inCone(a, a.dir, q, arc) && sees(l, a, q)) cell(q, hex, strength);
			}
		}
		for (const d of l.doors) if (d.lock && g.explored[idx(l, d.x, d.y)]) cell(d, COLOR_HEX[d.lock], 0.75);
		for (const q of o.route) cell(q, "#ffffff", 0.7, 0.3);
		if (o.shot?.ok) for (const q of o.shot.cells) cell(q, "#78ffbe", 0.36);
		if (o.at && inside(l, o.at.x, o.at.y)) cell(o.at, o.aiming ? "#8dffc0" : "#ffffff", 0.25);
		this.cells.count = n; this.cells.instanceMatrix.needsUpdate = true;
		if (this.cells.instanceColor) this.cells.instanceColor.needsUpdate = true;
		// who is who: a ring at the feet, red for enemies
		let r = 0;
		const ring = (p: Pos, hex: string) => { if (r >= 64) return; m.makeTranslation(p.x, UP + 0.02, p.y); this.rings.setMatrixAt(r, m); this.rings.setColorAt(r++, color.set(hex)); };
		ring(g.p, "#7fe3ff");
		for (const a of l.actors) if (a.kind !== "camera" && visible(g, a)) ring(a, a.state === "idle" && a.kind !== "turret" ? "#a8402c" : "#ff5a3c");
		this.rings.count = r; this.rings.instanceMatrix.needsUpdate = true; if (this.rings.instanceColor) this.rings.instanceColor.needsUpdate = true;
		for (const p of this.pulse) p.position.y = 0.42 + 0.05 * Math.sin(now / 330);
		for (const { o: head, yaw } of this.turning) {
			const d = Math.atan2(Math.sin(yaw - head.rotation.y), Math.cos(yaw - head.rotation.y));
			head.rotation.y += d * 0.2;
			this.yaws.set(head.userData.id as number, head.rotation.y);
		}
	}

	dispose() {
		this.scene.remove(this.root);
		for (const m of [...this.kinds.values(), ...this.lit.values()]) { (m as THREE.MeshBasicMaterial).map?.dispose(); m.dispose(); }
		for (const m of [this.cells, this.lines, this.arrows, this.rings]) { (m.material as THREE.Material).dispose(); m.geometry.dispose(); m.dispose(); }
		this.box.dispose(); this.can.dispose(); this.flat.dispose();
	}
}
