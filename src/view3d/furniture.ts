import * as THREE from "three";
import type { ChairKind, CoverKind, Dir, Game, Level, Pos, RemainsKind } from "../core/types.ts";
import { idx } from "../core/grid.ts";
import { DIRS } from "../core/types.ts";
import { pillars } from "./level.ts";
import type { Light } from "./scene.ts";
import { floorAt } from "./level.ts";
import { artMaterial, Sheet, seenFrom, turnTo, type Eye } from "./art.ts";
import { MODEL } from "./atlas.ts";

/**
 * The furniture, put together from boxes, cans and cones. A deck has a thousand such parts, so they are not objects of
 * their own: all that has one material goes into one mesh, made again only when something new is seen or falls apart.
 */
type V = [number, number, number];
type Kind = CoverKind | ChairKind | RemainsKind | "pipe" | "pipe_end" | "pipe_hole" | "pipe_band" | "fuse" | "fuse_out";
const FUEL = "#e2ae1c";
/** size, where its middle is, colour; a shine of its own; turned about x, y, z */
type Add = (shape: "box" | "can" | "cone" | "ball" | "ring", size: V, at: V, color: string, glow?: boolean, turn?: V) => void;

const STEEL = "#aeb9c5", DARK = "#2b323b", WHITE = "#dfe6ec", TEAL = "#2c9488";
/** A number that belongs to the cell, so no two benches are alike and each stays as it is. */
const chance = (x: number, y: number, k: number) => ((((x * 73856093) ^ (y * 19349663) ^ (k * 83492791)) >>> 0) % 997) / 997;

/** What lies about: one of these pictures. */
const LITTER: Partial<Record<Kind, string[]>> = {
	blood: ["blood_a", "blood_b"], bones: ["bones_pile", "bones_human", "bones_alien"], gun: ["rifle"], casings: ["casings"], debris: ["debris_metal", "debris_metal", "debris_robot"],
	papers: ["papers", "papers", "clipboard", "trash"], glass: ["glass_shards", "glass_tank"], bottle: ["bottle"], implant: ["implant"],
};
/** What is one picture from each side; which way the side view looks. */
const STANDING: Partial<Record<Kind, 0 | 5>> = { swivel: 5, stool: 5, wheelchair: 5, lantern: 0, barrel: 0 }, VIEW = [4, 3, 2, 1, 0, 1, 2, 3];
/** These stand with their back to the wall: so far behind the middle of the cell. */
const BACK: Partial<Record<Kind, number>> = { locker: 0.26, cabinet: 0.31, tank: 0.1 };
/** A ring that lies flat, as thick as it is high. */
const RING = new THREE.TorusGeometry(0.42, 0.08, 7, 20).rotateX(Math.PI / 2).scale(1, 6.25, 1);
const EMP = "#2f8cff", RED = "#c4262c", GREY = "#a9a696", RUBBER = "#33353a", COPPER = "#d8642a";
/** A hand wheel on its stem: from `at` up or, on its side, toward -z. */
function wheel(add: Add, [x, y, z]: V, wide: number, long: number, side = false) {
	const on = (far: number): V => side ? [x, y, z - far] : [x, y + far, z], put = (a: number, b: number): V => [a, b, a], turn: V = side ? [Math.PI / 2, 0, 0] : [0, 0, 0];
	add("can", put(wide * 0.62, 0.05), on(0.02), GREY, false, turn); add("can", put(wide * 0.2, long), on(long / 2), "#6f6a5e", false, turn);
	add("ring", put(wide, 0.042), on(long), RED, false, turn); add("can", put(wide * 0.26, 0.055), on(long), RED, false, turn);
	for (let i = 0; i < 3; i++) { const a = i * 2 * Math.PI / 3 + Math.PI / 6, u = Math.cos(a) * wide * 0.22, v = Math.sin(a) * wide * 0.22; add("box", [wide * 0.42, 0.026, 0.034], side ? [x + u, y + v, z - long] : [x + u, y + long, z - v], RED, false, side ? [0, 0, a] : [0, a, 0]); }
}
/** The sign for current, white, facing -z. */
function bolt(add: Add, [x, y, z]: V, high: number) {
	const w = high * 0.17;
	add("box", [w, high * 0.52, 0.008], [x - high * 0.05, y + high * 0.2, z], "#ffffff", false, [0, 0, 0.42]); add("box", [high * 0.42, w * 0.8, 0.008], [x, y, z], "#ffffff", false, [0, 0, -0.35]); add("box", [w, high * 0.52, 0.008], [x + high * 0.05, y - high * 0.2, z], "#ffffff", false, [0, 0, 0.42]);
}
/** On the wall behind it: blue, with the sign on its door, a pipe for its cables and a small lamp. Burnt out, the door hangs open and black. */
function fuseBox(add: Add, out: boolean) {
	add("can", [0.09, 0.3, 0.09], [0.12, 0.92, 0.45], "#59616e"); add("can", [0.06, 0.3, 0.06], [-0.1, 0.92, 0.46], "#59616e");
	add("box", [0.52, 0.52, 0.12], [0, 0.52, 0.43], out ? "#30353c" : "#7f8b98");
	if (out) { add("box", [0.42, 0.42, 0.02], [0, 0.52, 0.365], "#050608"); for (let i = 0; i < 4; i++) add("box", [0.07, 0.1, 0.02], [-0.13 + i * 0.09, 0.55 - 0.05 * (i % 2), 0.352], "#2a2320"); add("box", [0.44, 0.46, 0.02], [0.4, 0.49, 0.24], "#27405e", false, [0, 0.95, 0.06]); return; }
	add("box", [0.46, 0.46, 0.02], [0, 0.52, 0.362], EMP); add("box", [0.4, 0.035, 0.022], [0, 0.71, 0.36], DARK); add("box", [0.4, 0.035, 0.022], [0, 0.33, 0.36], DARK); bolt(add, [0, 0.52, 0.348], 0.28);
	add("ball", [0.05, 0.05, 0.05], [0.19, 0.76, 0.36], "#7fd0ff", true);
}
/** Everything looks toward -z here (`dir` turns it). The floor is at 0, the ceiling at 1. */
const MODELS: Partial<Record<Kind, (add: Add, r: (k: number) => number) => void>> = {
	scorch(add, r) { for (let i = 0; i < 4; i++) add("can", [0.4 + 0.4 * r(i), 0.005, 0.3 + 0.4 * r(i + 5)], [(r(i + 10) - 0.5) * 0.3, 0.01 + i * 0.001, (r(i + 15) - 0.5) * 0.3], "#0b0c0e"); },
	pipe(add) { add("can", [0.24, 1, 0.24], [0, 0.55, 0.36], FUEL, false, [0, 0, Math.PI / 2]); add("can", [0.29, 0.07, 0.29], [0, 0.55, 0.36], DARK, false, [0, 0, Math.PI / 2]); add("box", [0.08, 0.08, 0.16], [0, 0.55, 0.46], "#59616e"); },
	// (a red band with a white flame on it: do not shoot)
	pipe_band(add) { add("can", [0.252, 0.34, 0.252], [0.24, 0.55, 0.36], RED, false, [0, 0, Math.PI / 2]); for (const s of [-1, 1]) add("can", [0.256, 0.03, 0.256], [0.24 + s * 0.17, 0.55, 0.36], WHITE, false, [0, 0, Math.PI / 2]); add("box", [0.11, 0.11, 0.01], [0.24, 0.585, 0.236], WHITE, false, [0.3, 0, Math.PI / 4]); add("cone", [0.055, 0.1, 0.012], [0.24, 0.59, 0.228], RED, false, [0.3, 0, 0]); },
	fuse(add) { fuseBox(add, false); },
	fuse_out(add) { fuseBox(add, true); },
	// (free standing: a cabinet with ribs to cool it, a blue sign in front and three insulators on top)
	transformer(add) {
		add("box", [0.8, 0.08, 0.62], [0, 0.04, 0], RUBBER); add("box", [0.74, 0.66, 0.5], [0, 0.41, 0], "#6d7986"); add("box", [0.8, 0.06, 0.58], [0, 0.77, 0], "#8894a1");
		for (let i = 0; i < 6; i++) for (const s of [-1, 1]) add("box", [0.05, 0.52, 0.03], [s * 0.395, 0.4, -0.2 + i * 0.08], "#525d69");
		add("box", [0.66, 0.1, 0.012], [0, 0.17, -0.256], EMP); for (let i = 0; i < 5; i++) add("box", [0.035, 0.12, 0.014], [-0.26 + i * 0.13, 0.17, -0.259], DARK, false, [0, 0, 0.6]);
		add("box", [0.34, 0.34, 0.012], [0, 0.47, -0.256], EMP); bolt(add, [0, 0.47, -0.266], 0.3);
		for (const x of [-0.24, 0, 0.24]) { add("can", [0.1, 0.05, 0.1], [x, 0.82, 0], "#d9d2c0"); add("can", [0.07, 0.05, 0.07], [x, 0.86, 0], "#8a5a3a"); add("can", [0.1, 0.05, 0.1], [x, 0.9, 0], "#d9d2c0"); add("ball", [0.075, 0.075, 0.075], [x, 0.95, 0], "#5cb4ff", true); }
	},
	pipe_end(add) { add("ball", [0.26, 0.26, 0.26], [0, 0.55, 0.36], FUEL); add("can", [0.24, 0.2, 0.24], [0, 0.55, 0.45], FUEL, false, [Math.PI / 2, 0, 0]); add("can", [0.34, 0.05, 0.34], [0, 0.55, 0.48], DARK, false, [Math.PI / 2, 0, 0]); },
	pipe_hole(add) { add("can", [0.13, 0.02, 0.13], [0.22, 0.56, 0.24], "#08090b", false, [Math.PI / 2, 0, 0]); for (let i = 0; i < 5; i++) add("cone", [0.05, 0.12, 0.02], [0.22 + 0.08 * Math.cos(i * 1.26), 0.56 + 0.08 * Math.sin(i * 1.26), 0.21], "#7d6020", false, [-0.6, 0, i * 1.26 - Math.PI / 2]); },
	// (the drum is drawn; it lies on this)
	fueltank(add) {
		for (const s of [-1, 1]) {
			add("box", [0.09, 0.07, 0.5], [s * 0.33, 0.1, 0], GREY); add("box", [0.66, 0.05, 0.04], [0, 0.1, s * 0.225], GREY);
			for (const t of [-1, 1]) { add("box", [0.08, 0.2, 0.05], [s * 0.33, 0.21, t * 0.225], GREY); add("box", [0.11, 0.065, 0.09], [s * 0.33, 0.032, t * 0.225], RUBBER); }
		}
		wheel(add, [0, 0.545, 0.009], 0.27, 0.15);
	},
	barrels(add) { add("box", [0.86, 0.05, 0.7], [0, 0.03, 0], "#5b4a33"); },
	// (its body is drawn: the wheel in front and the two pipes at the back)
	generator(add) {
		wheel(add, [0, 0.462, -0.44], 0.34, 0.09, true);
		for (const [x, y, s] of [[-0.09, 0.56, 1], [0.09, 0.4, -1]]) { add("box", [0.13, 0.12, 0.08], [x, y, 0.46], "#8d8b85"); add("can", [0.075, 0.09, 0.075], [x, y, 0.53], COPPER, false, [Math.PI / 2, 0, 0]); add("ball", [0.08, 0.08, 0.08], [x, y, 0.57], COPPER); add("can", [0.075, 0.12, 0.075], [x, y + s * 0.06, 0.57], COPPER); add("can", [0.095, 0.03, 0.095], [x, y + s * 0.125, 0.57], COPPER); }
	},
	// (in the wall behind it)
	vent(add) { add("box", [0.72, 0.44, 0.04], [0, 0.34, 0.47], "#93a4b6"); add("box", [0.62, 0.34, 0.02], [0, 0.34, 0.445], "#0b0e12"); for (let i = 0; i < 5; i++) add("box", [0.62, 0.03, 0.03], [0, 0.22 + i * 0.06, 0.435], "#c3cdd8", false, [0.6, 0, 0]); },
	// (a dent in the middle, the slats bent over each other)
	vent_shut(add) { add("box", [0.72, 0.44, 0.04], [0, 0.34, 0.47], "#7d8b9b"); add("box", [0.62, 0.34, 0.02], [0, 0.34, 0.445], "#14181d"); for (let i = 0; i < 5; i++) for (const s of [-1, 1]) add("box", [0.35, 0.05, 0.03], [s * 0.15, 0.24 + i * 0.05, 0.435], "#8e99a6", false, [0.3, s * 0.35, s * (i - 2) * 0.16]); add("ball", [0.1, 0.1, 0.02], [0, 0.34, 0.43], "#08090b"); },
	vent_open(add) {
		add("box", [0.72, 0.44, 0.04], [0, 0.34, 0.47], "#93a4b6"); add("box", [0.62, 0.34, 0.02], [0, 0.34, 0.445], "#000000");
		const lies = new THREE.Euler(0.12, 0.5, 0.05), turn: V = [0.12, 0.5, 0.05], on = (x: number, y: number, z: number): V => { const v = new THREE.Vector3(x, y, z).applyEuler(lies); return [0.12 + v.x, 0.06 + v.y, -0.05 + v.z]; };
		add("box", [0.68, 0.03, 0.4], on(0, 0, 0), "#93a4b6", false, turn); add("box", [0.58, 0.004, 0.3], on(0, 0.016, 0), "#10141a", false, turn); for (let i = 0; i < 4; i++) add("box", [0.58, 0.014, 0.035], on(0, 0.02, -0.105 + i * 0.07), "#b4c0cc", false, turn);
	},
	// (beds are the engine's; one that has burnt is black on top)
	bed(add) { add("box", [0.4, 0.05, 0.92], [0, 0.29, 0], "#241f1c"); add("box", [0.46, 0.3, 0.05], [0, 0.2, 0.47], "#38332f"); },
	bunk(add) { add("box", [0.46, 0.05, 0.94], [0, 0.33, 0], "#241f1c"); },
	// (only its water: the basin is drawn)
	fountain(add) { add("can", [0.86, 0.02, 0.86], [0, 0.34, 0], "#2f9fe0", true); add("can", [0.44, 0.02, 0.44], [0, 0.652, 0], "#5cc4ff", true); },
	// (the engine hangs the shelf on the wall: this is what stands below)
	shelf(add, r) { add("box", [0.86, 0.34, 0.34], [0, 0.17, 0.27], "#6f7f90"); for (let i = 0; i < 4; i++) add("box", [0.14, 0.1 + 0.1 * r(i), 0.16], [-0.3 + i * 0.2, 0.4, 0.24], ["#e9e2c8", "#d8553c", "#4aa8ff", "#7dffa0"][Math.floor(r(i + 4) * 4)]); },
	torch(add) { add("can", [0.07, 0.22, 0.07], [0, 0.05, 0.08], "#3b434d", false, [Math.PI / 2, 0, 0]); add("can", [0.11, 0.08, 0.11], [0, 0.06, -0.06], "#e0a92e", false, [Math.PI / 2, 0, 0]); add("can", [0.09, 0.02, 0.09], [0, 0.06, -0.11], "#ffffff", true, [Math.PI / 2, 0, 0]); },
};
/** How each is drawn: "lit" by the lamps in its own colours, or by its own shine. */
class Batch {
	readonly pos: number[] = []; readonly normal: number[] = []; readonly color: number[] = []; readonly index: number[] = [];
}

export class Furniture {
	readonly root = new THREE.Group();
	private shapes = { box: new THREE.BoxGeometry(1, 1, 1), can: new THREE.CylinderGeometry(0.5, 0.5, 1, 14), cone: new THREE.ConeGeometry(0.5, 1, 6), ball: new THREE.SphereGeometry(0.5, 10, 7), ring: RING };
	private lit: THREE.MeshStandardMaterial;
	private shine = new Map<string, THREE.MeshStandardMaterial>();
	private key = "";
	private light: Light;
	private flat: THREE.Texture;
	constructor(light: Light, flat: THREE.Texture) {
		this.light = light; this.flat = flat;
		this.lit = new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.62, metalness: 0.08 });
		light(this.lit, 0, flat);
	}
	/** A material that shines in one colour; the engine's fog of war dims it like all else. Liquid is a little see-through. */
	private glow(color: string) {
		let m = this.shine.get(color);
		if (!m) {
			this.shine.set(color, m = new THREE.MeshStandardMaterial({ color: "#000000", emissive: color, emissiveIntensity: 0.85, roughness: 1, transparent: true, opacity: 0.62, depthWrite: false }));
			this.light(m, 0, this.flat);
		}
		return m;
	}

	/** where somebody looks from on the floor; null: from above */
	eye: Eye | null = null;
	/** dry blood on the floor */
	blood = true;
	sync(g: Game) {
		const l = g.level, known = (p: Pos) => !!g.explored[idx(l, p.x, p.y)];
		const all: { kind: Kind; x: number; y: number; dir?: Dir; worn: boolean; off?: [number, number] }[] = [
			...l.cover.filter(c => (MODELS[c.kind] || MODEL[c.kind] || c.kind in STANDING) && known(c) && (c.kind !== "bed" && c.kind !== "bunk" || c.burnt)).map(c => ({ kind: c.kind, x: c.x, y: c.y, dir: c.dir, worn: c.hp <= c.max / 2 || !!c.burnt })), ...(l.chairs ?? []).filter(known).map(c => ({ ...c, worn: false })),
			...(l.remains ?? []).filter(q => q.kind !== "body" && q.kind !== "husk" && (this.blood || q.kind !== "blood") && known(q)).map(q => ({ ...q, worn: false })),
			...(l.fuses ?? []).map(q => ({ x: q.x, y: q.y + 1, dir: 4 as Dir, kind: (q.out ? "fuse_out" : "fuse") as Kind, worn: false })).filter(known),
			...(l.pipes ?? []).flatMap(q => q.cells.filter(known).flatMap(c => { const along = (n: number): [number, number] => q.side ? [0, n * 0.5] : [n * 0.5, 0], at = { ...c, dir: ((q.side + 4) % 8) as Dir, worn: false }; return [{ ...at, kind: "pipe" as Kind }, ...(q.cells.indexOf(c) % 3 === 1 && !(q.hole && q.hole.x === c.x && q.hole.y === c.y) ? [{ ...at, kind: "pipe_band" as Kind }] : []), ...(c === q.cells[0] || c === q.cells.at(-1) ? [{ ...at, kind: "pipe_end" as Kind, off: along(c === q.cells[0] ? -1 : 1) }] : []), ...(q.hole && q.hole.x === c.x && q.hole.y === c.y ? [{ ...at, kind: "pipe_hole" as Kind }] : [])]; })),
		];
		const plants = l.cover.filter(c => c.kind === "plant" && known(c));
		const eye = this.eye, key = `${g.deck}|${eye ? `${eye.x},${eye.y}` : ""}|` + plants.map(c => `${c.x},${c.y}${c.burnt ? "w" : ""}`).join(";") + "|" + all.map(c => `${c.kind}${c.x},${c.y},${c.dir}${c.worn ? "w" : ""}`).join(";");
		if (key === this.key) return;
		this.key = key;
		this.clear();
		const batches = new Map<string, Batch>(), m = new THREE.Matrix4(), part = new THREE.Matrix4(), n = new THREE.Matrix3(), v = new THREE.Vector3(), q = new THREE.Quaternion(), e = new THREE.Euler(), color = new THREE.Color(), art = new Sheet(), turned = new THREE.Matrix4();
		for (const c of all) {
			const dir = DIRS[c.dir ?? 4];
			// (worn ones stand askew and are scorched)
			m.makeRotationFromEuler(e.set(c.worn ? 0.05 : 0, Math.atan2(-dir[0], -dir[1]) + (c.worn ? 0.12 : 0), c.worn ? 0.06 : 0)).setPosition(c.x + (c.off?.[0] ?? 0), 0.02 + floorAt(l, c), c.y + (c.off?.[1] ?? 0));
			const tone = c.worn ? 0.55 : 1, litter = LITTER[c.kind], views = STANDING[c.kind];
			if (litter) { turned.makeRotationY(chance(c.x, c.y, 2) * 2 * Math.PI).setPosition(c.x, floorAt(l, c), c.y); art.lie(turned, litter[Math.floor(chance(c.x, c.y, 1) * litter.length)], c.kind === "blood" ? 0.012 : 0.02 + 0.004 * chance(c.x, c.y, 3)); }
			if (views !== undefined) { const seen = seenFrom(eye, c.x, c.y, c.dir ?? 4); turned.makeRotationY(turnTo(eye, c.x, c.y)).setPosition(c.x + (c.off?.[0] ?? 0), 0.02 + floorAt(l, c), c.y + (c.off?.[1] ?? 0)); art.stand(turned, c.kind + (views ? VIEW[seen] : ""), !!views && seen > 4, tone, 1, !!eye); }
			// (three of the drums, tied together)
			if (c.kind === "barrels") for (const [x, z] of [[0, -0.2], [-0.21, 0.08], [0.21, 0.08]]) art.stand(turned.makeRotationY(turnTo(eye, c.x + x, c.y + z)).setPosition(c.x + x, 0.02 + floorAt(l, c), c.y + z), "barrel", x > 0, tone * (x || eye ? 1 : 0.8), 0.82, !!eye);
			if (MODEL[c.kind]) {
				// (drawn with its front toward +z)
				turned.makeRotationY(Math.PI).setPosition(0, 0, BACK[c.kind] ?? 0).premultiply(m); art.model(turned, c.kind, tone);
				if (c.kind === "planter") for (const x of [-0.3, 0, 0.3]) { v.set(x, 0.38, 0.02).applyMatrix4(turned); art.stand(part.makeRotationY(turnTo(eye, v.x, v.z)).setPosition(v.x, v.y, v.z), "seedlings", chance(c.x, c.y, x * 10) < 0.5, tone, 0.85 + 0.3 * chance(c.x, c.y, 7 + x * 10), !!eye); }
			}
			MODELS[c.kind]?.((shape, size, at, hex, glow, turn) => {
				const name = glow ? hex : "", b = batches.get(name) ?? batches.set(name, new Batch()).get(name)!, s = this.shapes[shape], base = b.pos.length / 3;
				part.compose(v.set(...at), q.setFromEuler(turn ? e.set(...turn) : e.set(0, 0, 0)), new THREE.Vector3(...size)).premultiply(m);
				n.getNormalMatrix(part); color.set(hex); if (c.worn) color.multiplyScalar(0.55);
				const pos = s.attributes.position, nor = s.attributes.normal;
				for (let i = 0; i < pos.count; i++) {
					v.fromBufferAttribute(pos, i).applyMatrix4(part); b.pos.push(v.x, v.y, v.z);
					v.fromBufferAttribute(nor, i).applyMatrix3(n).normalize(); b.normal.push(v.x, v.y, v.z);
					b.color.push(color.r, color.g, color.b);
				}
				for (const i of s.index!.array) b.index.push(base + i);
			}, k => chance(c.x, c.y, k));
		}
		if (art.index.length) { const mesh = new THREE.Mesh(art.geometry(), this.art ??= artMaterial(this.light)); mesh.frustumCulled = false; this.root.add(mesh); }
		if (plants.length) {
			// the engine's potted plant: one picture that leans back to face you, as the viewer never walks round it
			const pos: number[] = [], normal: number[] = [], uv: number[] = [], tone: number[] = [], index: number[] = [];
			for (const c of plants) {
				const flip = chance(c.x, c.y, 1) < 0.5 ? -1 : 1, size = 0.85 + 0.2 * chance(c.x, c.y, 2), base = pos.length / 3, y = 0.03 + floorAt(l, c), k = c.burnt ? 0.2 : 1;
				for (const [s, h] of [[-1, 0], [1, 0], [1, 1], [-1, 1]]) { if (eye) { const a = turnTo(eye, c.x, c.y); pos.push(c.x + 0.25 * size * s * Math.cos(a), y + h * 0.93 * size, c.y - 0.25 * size * s * Math.sin(a)); normal.push(Math.sin(a), 0.3, Math.cos(a)); } else { pos.push(c.x + 0.25 * size * s, y + h * 0.82 * size, c.y + 0.16 - h * 0.44 * size); normal.push(0, 0.6, 0.8); } uv.push((s * flip + 1) / 2, h); tone.push(k, k, k); }
				index.push(base, base + 1, base + 2, base, base + 2, base + 3);
			}
			const o = new THREE.BufferGeometry();
			for (const [name, data, n] of [["position", pos, 3], ["normal", normal, 3], ["uv", uv, 2], ["color", tone, 3]] as const) o.setAttribute(name, new THREE.Float32BufferAttribute(data, n));
			o.setIndex(index); const mesh = new THREE.Mesh(o, this.leaves()); mesh.frustumCulled = false; this.root.add(mesh);
		}
		for (const [name, b] of batches) {
			const o = new THREE.BufferGeometry();
			o.setAttribute("position", new THREE.Float32BufferAttribute(b.pos, 3)); o.setAttribute("normal", new THREE.Float32BufferAttribute(b.normal, 3)); o.setAttribute("color", new THREE.Float32BufferAttribute(b.color, 3));
			// (the lit materials read their maps by these)
			o.setAttribute("uv", new THREE.Float32BufferAttribute(new Float32Array(b.pos.length / 3 * 2), 2));
			o.setIndex(b.index);
			const mesh = new THREE.Mesh(o, name ? this.glow(name) : this.lit);
			mesh.frustumCulled = false; mesh.renderOrder = name ? 1 : 0;
			this.root.add(mesh);
		}
	}
	private art: THREE.MeshStandardMaterial | null = null;
	private green: THREE.MeshStandardMaterial | null = null;
	private leaves() {
		if (this.green) return this.green;
		const [map, normal] = ["diffuse", "normal"].map(kind => { const t = new THREE.TextureLoader().load(`${import.meta.env.BASE_URL}textures/plant1/${kind}.png`); t.magFilter = THREE.NearestFilter; if (kind === "diffuse") t.colorSpace = THREE.SRGBColorSpace; return t; });
		this.green = new THREE.MeshStandardMaterial({ map, vertexColors: true, emissiveMap: map, emissive: "#ffffff", emissiveIntensity: 0.12, roughness: 0.8, alphaTest: 0.5, side: THREE.DoubleSide }); this.light(this.green, 1, normal);
		return this.green;
	}
	/** One of each material it may ever need. */
	stock(): THREE.Material[] { return [this.lit, this.art ??= artMaterial(this.light), this.leaves(), this.glow("#ffffff")]; }
	private clear() { for (const o of this.root.children) (o as THREE.Mesh).geometry.dispose(); this.root.clear(); }
	dispose() { this.clear(); this.lit.dispose(); this.art?.dispose(); this.green?.map?.dispose(); this.green?.dispose(); for (const m of this.shine.values()) m.dispose(); for (const s of Object.values(this.shapes)) s.dispose(); }
}
