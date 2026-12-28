import * as THREE from "three";
import { visible } from "../core/game.ts";
import { idx } from "../core/grid.ts";
import type { Game, Level, Pos } from "../core/types.ts";
import { cellsIn, dropZone } from "../core/works.ts";

/** How high the container hangs, how fast it goes up, how fast the crane runs, and how hard it falls. */
const HIGH = 1.3, WINCH = 1.6, RUN = 7, FALL = 22, RAIL = 2.55;
type Paint = (color: string) => THREE.Material;

/** The crane of a loading hall: a rail across the room, a trolley on it, and a container on a rope. It moves between the turns. */
export class Crane {
	readonly root = new THREE.Group();
	private box = new THREE.BoxGeometry(1, 1, 1);
	private load = new THREE.Group(); private rail = new THREE.Group(); private trolley = new THREE.Group();
	private rope: THREE.Mesh | null = null; private shadow: THREE.Mesh | null = null;
	private own: THREE.Material[] = [];
	private level: Level["tiles"] | null = null;
	private home: Pos = { x: 0, y: 0 }; private goal: Pos = { x: 0, y: 0 };
	private at = { x: 0, y: HIGH, z: 0 }; private speed = 0; private falling = false; private down = false; private seen = -1; private last = 0; private landed = -1e9;
	private paint: Paint; private make: Paint;
	/** `make` gives a material of its own, which can be let fade. */
	constructor(paint: Paint, make: Paint) { this.paint = paint; this.make = make; this.root.visible = false; }

	private part(to: THREE.Object3D, m: THREE.Material, size: [number, number, number], at: [number, number, number]) { const o = new THREE.Mesh(this.box, m); o.scale.set(...size); o.position.set(...at); to.add(o); return o; }
	private build(width: number) {
		for (const g of [this.load, this.rail, this.trolley]) g.clear(); this.root.clear(); this.root.add(this.load, this.rail, this.trolley);
		if (!this.own.length) this.own = ["#b4512c", "#8f3d20", "#5d6673", "#d9b04a"].map(c => { const m = this.make(c); m.transparent = true; return m; });
		const [body, rib, steel, mark] = this.own, W = 0.92, H = 0.86;
		this.part(this.load, body, [W, H, W], [0, H / 2, 0]);
		for (let i = 0; i < 6; i++) { const k = -0.36 + i * 0.144; for (const s of [-1, 1]) { this.part(this.load, rib, [0.06, H * 0.8, 0.03], [k, H / 2, s * W / 2]); this.part(this.load, rib, [0.03, H * 0.8, 0.06], [s * W / 2, H / 2, k]); } this.part(this.load, rib, [W * 0.86, 0.02, 0.05], [0, H, k]); }
		for (const x of [-1, 1]) for (const z of [-1, 1]) { this.part(this.load, steel, [0.09, H + 0.03, 0.09], [x * W / 2, H / 2, z * W / 2]); this.part(this.load, mark, [0.12, 0.09, 0.12], [x * W / 2, H, z * W / 2]); this.part(this.load, steel, [0.03, 0.36, 0.03], [x * 0.22, H + 0.16, z * 0.22]).rotation.set(z * 0.62, 0, -x * 0.62); }
		this.part(this.rail, this.paint("#c99a2c"), [width, 0.09, 0.09], [0, RAIL, -0.13]); this.part(this.rail, this.paint("#c99a2c"), [width, 0.09, 0.09], [0, RAIL, 0.13]);
		this.part(this.trolley, this.paint("#3a424e"), [0.42, 0.16, 0.42], [0, RAIL + 0.08, 0]);
		this.rope = this.part(this.trolley, this.paint("#20252c"), [0.035, 1, 0.035], [0, 0, 0]);
		const disc = new THREE.MeshBasicMaterial({ color: "#000000", transparent: true, opacity: 0.6, depthWrite: false, fog: false }); this.own.push(disc);
		this.shadow = this.part(this.root, disc, [0.9, 0.002, 0.9], [0, 0.05, 0]); this.shadow.renderOrder = 5;
	}
	sync(g: Game) {
		const l = g.level, w = l.works?.find(w => w.kind === "crane"), r = w && l.rooms[w.room], cells = w && cellsIn(l, r!);
		this.root.visible = !!cells?.some(c => g.explored[idx(l, c.x, c.y)]) && cells.some(c => visible(g, c));
		if (!w || !r) return;
		this.home = { x: r.x + (r.w >> 1), y: r.y }; this.goal = w.state === "idle" || w.state === "rest" ? this.home : w.mark ?? this.home; this.down = !!w.load;
		if (this.level !== l.tiles) {
			for (const m of this.own.splice(4)) m.dispose(); this.build(r.w); this.level = l.tiles; this.seen = g.turn; this.falling = false; this.rail.position.x = r.x + (r.w - 1) / 2;
			this.at = { x: this.goal.x, y: this.down ? 0 : HIGH, z: this.goal.y }; return;
		}
		if (w.now && w.mark && this.seen !== g.turn) { this.seen = g.turn; this.falling = true; this.speed = 0; this.at.x = w.mark.x; this.at.z = w.mark.y; }
		this.shadow!.userData.on = w.state === "warn" && dropZone(l, w).some(c => visible(g, c));
	}
	frame(now: number) {
		const dt = Math.min(0.05, (now - this.last) / 1000); this.last = now;
		if (!this.root.visible || !this.shadow) return;
		const p = this.at, up = this.down ? 0 : HIGH;
		if (this.falling) { this.speed += FALL * dt; p.y -= this.speed * dt; if (p.y <= 0) { p.y = 0; this.falling = false; this.landed = now; } }
		else {
			if (p.y < up) p.y = Math.min(up, p.y + WINCH * dt); else p.y = up;
			// (it does not run before the load is off the floor)
			if (p.y > HIGH * 0.8) { const dx = this.goal.x - p.x, dz = this.goal.y - p.z, n = Math.hypot(dx, dz), k = n ? Math.min(1, Math.min(RUN, 1 + n * 5) * dt / n) : 0; p.x += dx * k; p.z += dz * k; }
		}
		const t = now - this.landed, shake = t < 300 ? 0.03 * Math.exp(-t / 90) * Math.sin(t / 11) : 0;
		this.load.position.set(p.x + shake, p.y + 0.03, p.z); this.rail.position.z = p.z; this.trolley.position.set(p.x, 0, p.z);
		const top = p.y + 1.16; this.rope!.scale.y = Math.max(0.01, RAIL - top); this.rope!.position.y = (RAIL + top) / 2;
		// (over the room you see through it, or it would hide what it is about to hit)
		const away = Math.hypot(p.x - this.home.x, p.z - this.home.y), clear = Math.min(1, away) * Math.min(1, p.y / HIGH);
		for (const m of this.own.slice(0, 4)) { m.opacity = 1 - 0.55 * clear; m.depthWrite = clear < 0.5; }
		this.shadow.visible = !!this.shadow.userData.on; this.shadow.position.set(p.x, 0.05, p.z);
	}
	dispose() { this.box.dispose(); for (const m of this.own.slice(4)) m.dispose(); }
}
