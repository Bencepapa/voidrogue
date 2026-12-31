import * as THREE from "three";
import type { Game, Level } from "../core/types.ts";
import { deepOf, floorAt } from "./level.ts";

/**
 * The ships in their hangars. Of each there are two flat paintings, from above and from its left side, nose to the left. Their
 * outlines give the shape: how wide and how high the hull is at every place along it; and each piece of it shows the painting it faces.
 */
type Kind = NonNullable<Level["ships"]>[number]["kind"];
interface Cut { left: number; right: number; foot: number; top: number }
/** How many cuts along the hull, and how many corners each has; how round they are (1: an ellipse, less: a box). */
const CUTS = 56, ROUND = 28, SOFT = 0.62;
/** The liners have no paintings: their hull is made of plates that repeat, and this is their shape. (0 nose, 1 stern) */
const LINER = (t: number): Cut => { const wide = 0.15 * Math.pow(Math.sin(Math.min(1, t * 2.3 + 0.03) * Math.PI / 2), 0.75) * (t > 0.86 ? 1 - (t - 0.86) * 1.6 : 1); return { left: 0.5 - wide, right: 0.5 + wide, foot: 0.02 + 0.05 * Math.max(0, 1 - t * 5), top: 0.02 + wide * 1.7 }; };

export class Ships {
	readonly root = new THREE.Group();
	private light: (m: THREE.MeshStandardMaterial, relief: THREE.Texture) => void; private paint: (color: string) => THREE.Material;
	private level: Level["tiles"] | null = null; private made: { o: THREE.Group; cells: number[] }[] = [];
	private maps = new Map<string, THREE.Texture>(); private skins = new Map<string, THREE.MeshStandardMaterial>(); private hulls = new Map<Kind, THREE.BufferGeometry[]>();
	constructor(light: (m: THREE.MeshStandardMaterial, relief: THREE.Texture) => void, paint: (color: string) => THREE.Material) { this.light = light; this.paint = paint; }
	private map(name: string, color: boolean) { let t = this.maps.get(name); if (!t) { t = new THREE.TextureLoader().load(`${import.meta.env.BASE_URL}${name}.png`); if (color) t.colorSpace = THREE.SRGBColorSpace; t.magFilter = THREE.NearestFilter; t.anisotropy = 4; t.wrapS = t.wrapT = THREE.RepeatWrapping; this.maps.set(name, t); } return t; }
	private skin(name: string, shine = 0.2, cut = false) { let m = this.skins.get(name); if (!m) { const map = this.map(name, true); m = new THREE.MeshStandardMaterial({ map, roughness: 0.55, metalness: shine, emissive: "#ffffff", emissiveMap: map, emissiveIntensity: 0.06, side: THREE.DoubleSide, ...(cut ? { alphaTest: 0.5 } : {}) }); this.light(m, this.map(name + "_normal", false)); this.skins.set(name, m); } return m; }
	/** Along the hull: from where to where the paintings are not empty, as parts of their width. */
	private async outline(kind: Kind): Promise<(Cut | null)[]> {
		if (kind === "liner") return Array.from({ length: CUTS + 1 }, (_, i) => LINER(i / CUTS));
		const read = async (name: string) => { const im = new Image(); im.src = `${import.meta.env.BASE_URL}props/${name}.png`; await im.decode(); const c = document.createElement("canvas"); c.width = im.width; c.height = im.height; const d = c.getContext("2d", { willReadFrequently: true })!; d.drawImage(im, 0, 0); return d.getImageData(0, 0, im.width, im.height); };
		const [above, side] = await Promise.all([read(kind + "_top"), read(kind + "_side")]);
		const span = (p: ImageData, x: number): [number, number] | null => { let a = -1, b = -1; for (let y = 0; y < p.height; y++) if (p.data[(y * p.width + x) * 4 + 3] > 128) { if (a < 0) a = y; b = y; } return a < 0 ? null : [a / p.width, (b + 1) / p.width]; };
		return Array.from({ length: CUTS + 1 }, (_, i) => { const x = Math.min(above.width - 1, Math.round(i / CUTS * (above.width - 1))), a = span(above, x), s = span(side, Math.min(side.width - 1, Math.round(x * side.width / above.width))); return a && s ? { left: a[0], right: a[1], foot: 0.25 - s[1], top: 0.25 - s[0] } : null; });
	}
	/** Three pieces, one long and with its nose to -z: what shows the painting from above, what shows its side, and the stern. */
	private async hull(kind: Kind): Promise<THREE.BufferGeometry[]> {
		const all = await this.outline(kind), have = all.flatMap((c, i) => c ? [{ ...c, t: i / CUTS }] : []), low = Math.min(...have.map(c => c.foot)), up: number[][] = [[], []], uv: number[][] = [[], []], liner = kind === "liner";
		const point = (c: Cut & { t: number }, k: number) => { const a = k / ROUND * Math.PI * 2, s = Math.sin(a), q = Math.cos(a), w = (c.right - c.left) / 2, h = (c.top - c.foot) / 2; return { x: (c.left + c.right) / 2 - (liner ? 0.5 : 0.25) + w * Math.sign(q) * Math.abs(q) ** SOFT, y: (c.top + c.foot) / 2 - low + h * Math.sign(s) * Math.abs(s) ** SOFT, z: c.t - 0.5, t: c.t }; };
		for (let i = 1; i < have.length; i++) for (let k = 0; k < ROUND; k++) {
			const q = [point(have[i - 1], k), point(have[i], k), point(have[i], k + 1), point(have[i - 1], k + 1)], ax = q[3].x - q[0].x, ay = q[3].y - q[0].y, top = Math.abs(ax) > Math.abs(ay) && (k + 0.5) / ROUND < 0.5, at = top ? 0 : 1;
			for (const j of [0, 2, 1, 0, 3, 2]) { const p = q[j]; up[at].push(p.x, p.y, p.z); uv[at].push(...liner ? [p.t * 2.4, top ? 0.7 + 0.22 * Math.min(1, Math.abs(p.x) * 5) : 0.04 + 0.66 * Math.min(1, p.y / 0.24)] : top ? [p.t, 1 - (p.x + 0.25) * 2] : [p.t, (p.y + low) * 4]); }
		}
		const last = have.at(-1)!, h = last.top - last.foot, w = last.right - last.left, stern = new THREE.PlaneGeometry(Math.max(w, h), Math.max(w, h)); stern.translate((last.left + last.right) / 2 - (liner ? 0.5 : 0.25), (last.top + last.foot) / 2 - low, last.t - 0.5 + 0.004);
		const out = up.map((p, i) => { const g = new THREE.BufferGeometry(); g.setAttribute("position", new THREE.Float32BufferAttribute(p, 3)); g.setAttribute("uv", new THREE.Float32BufferAttribute(uv[i], 2)); g.computeVertexNormals(); return g; });
		return [...out, stern];
	}
	private async build(l: Level) {
		for (const s of l.ships ?? []) {
			const o = new THREE.Group(), deep = deepOf(l), cells: number[] = [], wide = s.kind === "marr" ? 2 : 3, liner = s.kind === "liner";
			for (let v = -s.long / 2; v <= s.long / 2; v++) for (let u = -wide / 2; u <= wide / 2; u++) { const [x, y] = s.dir ? [s.x + v, s.y + u] : [s.x + u, s.y + v]; cells.push(Math.round(y) * l.w + Math.round(x)); }
			o.position.set(s.x, -deep, s.y); o.rotation.y = s.dir === 6 ? Math.PI / 2 : s.dir === 2 ? -Math.PI / 2 : 0; o.visible = false; this.root.add(o); this.made.push({ o, cells });
			let hull = this.hulls.get(s.kind); if (!hull) { hull = await this.hull(s.kind); this.hulls.set(s.kind, hull); } if (this.level !== l.tiles) return;
			const skins = liner ? [this.skin("space/boat"), this.skin("space/boat"), this.skin("props/marr_engine", 0.2, true)] : [this.skin(`props/${s.kind}_top`), this.skin(`props/${s.kind}_side`), this.skin(`props/${s.kind}_engine`, 0.2, true)];
			// (the wreck lies on its belly and to one side; the others stand on their legs)
			const body = new THREE.Group(); body.scale.setScalar(s.long); hull.forEach((g, i) => body.add(new THREE.Mesh(g, skins[i]))); body.position.y = s.kind === "wreck" ? 0.05 : 0.26; if (s.kind === "wreck") body.rotation.z = 0.09; o.add(body);
			const box = (color: string, size: [number, number, number], at: [number, number, number]) => { const m = new THREE.Mesh(this.cube, this.paint(color)); m.scale.set(...size); m.position.set(...at); o.add(m); };
			if (s.kind === "wreck") for (const side of [-1, 1]) { const m = new THREE.Mesh(this.sheet, this.skin("props/wreck_wing", 0.2, true)); m.scale.set(side < 0 ? 1.7 : 1.4, 1.3, 1); m.rotation.set(-Math.PI / 2, 0, 0); m.position.set(side * (side < 0 ? 1.45 : 1.2), 0.42, s.long * 0.2); if (side < 0) m.scale.x *= -1; o.add(m); }
			else for (const z of [-0.28, 0.3]) for (const side of [-1, 1]) { box("#59636f", [0.09, 0.4, 0.09], [side * 0.32, 0.2, z * s.long]); box("#2c333b", [0.24, 0.05, 0.3], [side * 0.34, 0.03, z * s.long]); }
			if (liner) { box("#0d1a26", [0.62, 0.16, 0.5], [0, 0.26 + s.long * 0.235, -s.long * 0.3]); box("#7fb7d9", [0.5, 0.17, 0.12], [0, 0.265 + s.long * 0.235, -s.long * 0.33]); box("#d5cfc6", [0.3, 0.12, 1.6], [0, 0.26 + s.long * 0.275, s.long * 0.12]); for (const side of [-1, 1]) box("#8b2f2b", [0.05, 0.62, 0.8], [side * 0.55, 0.95, s.long * 0.36]); }
			if (this.game) this.show();
		}
	}
	/** The places of the liners: a painted line round each, and the letter of its gate. */
	private places(l: Level) {
		for (const b of l.berths ?? []) {
			const name = "berth" + b.letter; let m = this.skins.get(name);
			if (!m) {
				const c = document.createElement("canvas"); c.width = 192; c.height = 512; const d = c.getContext("2d")!; d.strokeStyle = d.fillStyle = "#e0a92e"; d.lineWidth = 8; d.strokeRect(12, 12, 168, 488); for (let i = 0; i < 9; i++) d.fillRect(20 + i * 18, 388, 9, 14); d.textAlign = "center"; d.textBaseline = "middle"; d.font = "700 96px Oxanium, system-ui, sans-serif"; d.fillText(b.letter, 96, 452);
				const map = new THREE.CanvasTexture(c), flat = new THREE.DataTexture(Uint8Array.from([128, 128, 255, 255]), 1, 1); flat.needsUpdate = true; map.colorSpace = THREE.SRGBColorSpace; map.anisotropy = 4; this.maps.set(name, map); this.maps.set(name + "flat", flat);
				m = new THREE.MeshStandardMaterial({ map, transparent: true, opacity: 0.85, depthWrite: false, roughness: 0.8, emissive: "#ffffff", emissiveMap: map, emissiveIntensity: 0.12 }); this.light(m, flat); this.skins.set(name, m);
			}
			const o = new THREE.Group(), plate = new THREE.Mesh(this.sheet, m); plate.scale.set(3, 8.4, 1); plate.rotation.x = -Math.PI / 2; o.add(plate); o.position.set(b.x, -deepOf(l) + 0.03, b.y + 0.7); o.visible = false; this.root.add(o);
			this.made.push({ o, cells: [-3, 0, 3].flatMap(y => [Math.floor(b.x), Math.ceil(b.x)].map(x => Math.round(b.y + y) * l.w + x)) });
		}
	}
	/** What held a ship to the floor: a plate on both sides of a block of steel. */
	private clamps(l: Level) {
		for (const c of l.cover) if (c.kind === "clamp") {
			const o = new THREE.Group(); o.position.set(c.x, floorAt(l, c), c.y); o.rotation.y = c.dir === 2 || c.dir === 6 ? Math.PI / 2 : 0; o.visible = false; this.root.add(o); this.made.push({ o, cells: [c.y * l.w + c.x] });
			for (const z of [-0.17, 0.17]) { const m = new THREE.Mesh(this.sheet, this.skin("props/clamp", 0.35, true)); m.scale.set(0.95, 0.95, 1); m.position.set(0, 0.46, z); m.rotation.z = Math.PI / 2; o.add(m); }
			const add = (color: string, size: [number, number, number], at: [number, number, number]) => { const m = new THREE.Mesh(this.cube, this.paint(color)); m.scale.set(...size); m.position.set(...at); o.add(m); };
			add("#3d454f", [0.8, 0.12, 0.42], [0, 0.06, 0]); add("#59636f", [0.4, 0.34, 0.3], [0, 0.26, 0]); for (const x of [-0.28, 0.28]) add("#59636f", [0.13, 0.36, 0.3], [x, 0.7, 0]);
		}
	}
	private cube = new THREE.BoxGeometry(1, 1, 1); private sheet = new THREE.PlaneGeometry(1, 1);
	sync(g: Game) {
		const l = g.level;
		if (l.tiles !== this.level) { this.level = l.tiles; this.root.clear(); this.made = []; this.clamps(l); this.places(l); if (l.ships?.length) void this.build(l).catch(() => { /* without its paintings there is no ship: its cells still say what it is */ }); }
		this.game = g; this.show();
	}
	private game: Game | null = null;
	private show() { for (const s of this.made) s.o.visible = s.cells.some(c => this.game!.explored[c]); }
	dispose() { for (const o of [...this.maps.values(), ...this.skins.values(), ...[...this.hulls.values()].flat(), this.cube, this.sheet]) o.dispose(); }
}
