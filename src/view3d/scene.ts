import * as THREE from "three";
import { armed, CAMERA_ARC, danger, faceOf, rangeOf, TURRET_ARC, visible } from "../core/game.ts";
import { COLOR_HEX } from "../core/gen.ts";
import { pitsOf, idx, inCone, inside, low, opaque, same, sees, tile } from "../core/grid.ts";
import { DIRS, WALL, type Actor, type Cover, type Dir, type Game, type Item, type Level, type Pos } from "../core/types.ts";
import { cellsIn, jets } from "../core/works.ts";
import { WELD } from "../core/text.ts";
import { item, lift, type Overlay } from "../render.ts";
import { Cone } from "./cone.ts";
import { Blasts, Heat } from "./blast.ts";
import { Dust, Fire } from "./fire.ts";
import { Fumes, type MakeSmoke } from "./fumes.ts";
import { glints, redLamps, mood } from "./air.ts";
import { floorAt, floorOf, glassOf, guide, openingOf, pillars, SILL, starOf, windows, wreck, type Window } from "./level.ts";
import { getStarfield } from "@engine/render/space";
import { gameClock } from "@engine/game/clock";
import { lightLevel } from "@engine/game/lightEffects";
import { Furniture } from "./furniture.ts";
import { artMaterial, Sheet, standing, seenFrom, turnTo, type Eye } from "./art.ts";
import { Rain, Water } from "./water.ts";
import { whenDrawn } from "../sheet.ts";
import { Puddles } from "./puddles.ts";
import { Spills } from "./spills.ts";
import { Haze } from "./haze.ts";
import { FloorPaint, type Stroke } from "./paint.ts";
import { posts } from "./decals.ts";
import { caps, Ribs } from "./ribs.ts";
import { Disco } from "./disco.ts";
import { Screens } from "./screens.ts";
import { sheetFor } from "./actors.ts";
import { shutter } from "../core/bay.ts";
import { BayDoors } from "./bay.ts";
import { Luggage, suitcase } from "./luggage.ts";
import { Ships } from "./ships.ts";
import { DoorLamps } from "./doorlamps.ts";
import { Shades } from "./shades.ts";
import { Struck } from "./struck.ts";
import { Necks } from "./necks.ts";
import { Marks } from "./marks.ts";
import { Spray } from "./spray.ts";
import { Tiles } from "./tiles.ts";
import { Crane } from "./crane.ts";

/** What the engine does not have: the marks on the floor, pickups, turrets, cameras, barriers, the console and the lifts. */

export type Light = (material: THREE.Material, normalStrength: number, normalMap: THREE.Texture) => void;
/** the props of the engine that stand for furniture of the game */
const OURS = /^(crate1|kitchen1|shelf1|table1|medbed1|crewbed1)\|/;
const CRATE = { light: 5, relief: 0.5 };
const LEAN = -0.6;
const UP = 0.036, MAX_CELLS = 1600;
/** Round the front of a pipe, from below it to behind its top, with a picture on it as wide as it is high. */
function band(): THREE.BufferGeometry {
	const N = 10, R = 0.125, FROM = -0.95, TO = 2.5, half = R * (TO - FROM) * 256 / 236 / 2, pos: number[] = [], normal: number[] = [], uv: number[] = [], index: number[] = [];
	for (let i = 0; i <= N; i++) { const a = FROM + (TO - FROM) * i / N, y = Math.sin(a), z = Math.cos(a); for (const s of [-1, 1]) { pos.push(s * half, y * R, z * R); normal.push(0, y, z); uv.push((s + 1) / 2, i / N); } if (i) { const b = 2 * i; index.push(b - 2, b - 1, b + 1, b - 2, b + 1, b); } }
	const g = new THREE.BufferGeometry(); for (const [name, data, n] of [["position", pos, 3], ["normal", normal, 3], ["uv", uv, 2]] as const) g.setAttribute(name, new THREE.Float32BufferAttribute(data, n)); g.setIndex(index); return g;
}
const yawOf = (dir: Dir) => Math.atan2(-DIRS[dir][0], -DIRS[dir][1]);
/** The felt around puffballs, cell by cell, so that it ends at the walls. */
function threads(l: Level, all: readonly Pos[], room: number): THREE.BufferGeometry {
	const pos: number[] = [], uv: number[] = [], normal: number[] = [], index: number[] = [];
	all.forEach((q, n) => {
		const r = 0.86 + 0.06 * ((q.x * 5 + q.y * 3) % 5), quarter = (q.x * 7 + q.y * 13) % 4, up = 0.047 + 0.0006 * n;
		for (let dy = -1; dy <= 1; dy++) for (let dx = -1; dx <= 1; dx++) {
			const x = q.x + dx, y = q.y + dy; if (tile(l, x, y) === WALL || l.roomAt[y * l.w + x] !== room) continue;
			const x0 = Math.max(-r, dx - 0.5), x1 = Math.min(r, dx + 0.5), y0 = Math.max(-r, dy - 0.5), y1 = Math.min(r, dy + 0.5), k = pos.length / 3;
			for (const [u, v] of [[x0, y1], [x1, y1], [x1, y0], [x0, y0]]) { pos.push(q.x + u, up + floorAt(l, q), q.y + v); normal.push(0, 1, 0); let [a, b] = [u, v]; for (let i = 0; i < quarter; i++) [a, b] = [-b, a]; uv.push(0.5 + a / r / 2, 0.5 + b / r / 2); }
			index.push(k, k + 1, k + 2, k, k + 2, k + 3);
		}
	});
	const o = new THREE.BufferGeometry(); o.setAttribute("position", new THREE.Float32BufferAttribute(pos, 3)); o.setAttribute("normal", new THREE.Float32BufferAttribute(normal, 3)); o.setAttribute("uv", new THREE.Float32BufferAttribute(uv, 2)); o.setIndex(index);
	return o;
}
/** The nearest of the eight ways, and which view of a sheet shows it (front, half front, side, half back, back). */
const facing = (yaw: number) => ((Math.round(-yaw / (Math.PI / 4)) % 8 + 8) % 8) as Dir, VIEW = [4, 3, 2, 1, 0, 1, 2, 3];

/** The same, but only its outline and a breath of what is in it: how a thing shows through what hides it. */
const outline = (size: number, paint: (c: CanvasRenderingContext2D) => void) => picture(size, c => {
	paint(c); const all = c.getImageData(0, 0, size, size), d = all.data, solid = new Uint8Array(size * size), wide = 2;
	// (not its halo)
	for (let i = 0; i < solid.length; i++) solid[i] = Number(d[i * 4 + 3] > 200);
	for (let y = 0; y < size; y++) for (let x = 0; x < size; x++) {
		const i = y * size + x; let edge = false;
		if (!solid[i]) for (let v = -wide; v <= wide && !edge; v++) for (let u = -wide; u <= wide; u++) if (x + u >= 0 && x + u < size && y + v >= 0 && y + v < size && solid[i + v * size + u]) { edge = true; break; }
		if (edge) d.set([190, 234, 255, 255], i * 4); else d[i * 4 + 3] = solid[i] ? 45 : 0;
	}
	c.putImageData(all, 0, 0);
});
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

/** From line to line. The middle of a cell lies between two of them: most floors have a gap there, which takes no paint. */
const LANE = 0.2;

let streaked: THREE.CanvasTexture | null = null;
/** A soft spot with a thin line through it, brightest in the middle. */
function streak(): THREE.CanvasTexture {
	if (streaked) return streaked;
	const o = document.createElement("canvas"); o.width = 256; o.height = 48;
	const c = o.getContext("2d")!, data = c.createImageData(256, 48);
	for (let y = 0; y < 48; y++) for (let x = 0; x < 256; x++) {
		const u = Math.abs(x - 127.5) / 128, v = Math.abs(y - 23.5) / 24, line = Math.max(0, 1 - u) ** 2.4 * Math.exp(-((v * 9) ** 2)), spot = Math.max(0, 1 - Math.hypot(u * 128 / 24, v)) ** 2, a = Math.min(1, line * 0.9 + spot * 0.8);
		data.data.set([255, 255, 255, Math.round(a * 255)], (y * 256 + x) * 4);
	}
	c.putImageData(data, 0, 0); streaked = new THREE.CanvasTexture(o); streaked.colorSpace = THREE.SRGBColorSpace;
	return streaked;
}
export class Things {
	private root = new THREE.Group();
	private built = new THREE.Group();
	private flat: THREE.Texture;
	private panes = new WeakMap<number[], Window[]>();
	private kinds = new Map<string, THREE.Material>();
	private lit = new Map<string, THREE.Material>();
	private pulse: THREE.Object3D[] = [];
	private flares: { s: THREE.Sprite; effect: "flicker" | "spark" | "pulse"; seed: number }[] = [];
	private fire = new Fire();
	private fumes: Fumes;
	private water = new Water();
	private spray = new Spray();
	private rain = new Rain();
	private crane: Crane;
	/** the lamps of a dark deck draw a streak across the picture, as in an old film about space */
	shine = true;
	private turning: { o: THREE.Object3D; yaw: number; show: (dir: Dir) => void }[] = [];
	/** sentries that fire: when each of their shots goes off */
	private desks: THREE.BufferGeometry[] = [];
	private boards: { o: THREE.Object3D; on: boolean; slow: boolean }[] = [];
	private salvos = new Map<number, number[]>();
	/** welded doors, and when each was struck last */
	private shaken: { o: THREE.Object3D; x: number; z: number; across: boolean; at: number }[] = [];
	private struck = new Map<number, number>();
	private shades = new Shades();
	private doorLamps = new DoorLamps(); private luggage: Luggage;
	private bay: BayDoors; private ships: Ships;
	private halves: THREE.BufferGeometry[] | null = null;
	private guns: { id: number; fire: (row: number) => void }[] = [];
	private level: Level | null = null;
	private cones = new Map<number, Cone>();
	private yaws = new Map<number, number>();
	private cells: THREE.InstancedMesh;
	private lines: FloorPaint;
	private furniture: Furniture;
	private puddles = new Puddles();
	private spills = new Spills("fuel");
	private acid = new Spills("acid");
	private haze = new Haze();
	private dust = new Dust();
	private blasts = new Blasts();
	/** the air over fires trembles */
	readonly heat = new Heat();
	private screens = new Screens();
	private disco = new Disco();
	/** smoke in all its layers */
	set fog(on: boolean) { this.haze.full = on; }
	/** whether the floor has bumps of its own (else only their shading) */
	set relief(on: boolean) { this.lines.relief = on; }
	set blood(on: boolean) { this.blasts.blood = this.furniture.blood = on; }
	private seenEvents: unknown = null;
	private red = new WeakMap<number[], Pos[]>();
	private rings: THREE.InstancedMesh;
	/** the rings of those behind a pillar, seen through it */
	private through: THREE.InstancedMesh;
	private shaded = new Set<number>();
	/** rings under the enemies */
	marks = true;
	private box = new THREE.BoxGeometry(1, 1, 1);
	private ball = new THREE.SphereGeometry(0.5, 14, 10);
	private can = new THREE.CylinderGeometry(0.5, 0.5, 1, 16);
	private sheet = new THREE.PlaneGeometry(1, 1);
	private pad = new THREE.PlaneGeometry(1, 1).rotateX(-Math.PI / 2);

	private scene: THREE.Scene;
	private tiles: Tiles;
	private hits: Struck; private necks: Necks; private floorMarks: Marks;
	private light: Light;

	constructor(scene: THREE.Scene, light: Light, smoke: MakeSmoke) {
		this.scene = scene; this.light = light; this.fumes = new Fumes(smoke);
		this.crane = new Crane(c => this.paint(c), (color, name) => { const m = name ? this.skin(name, 0.2).clone() : new THREE.MeshStandardMaterial({ color, roughness: 0.65, metalness: 0.15, emissive: color, emissiveIntensity: 0.12 }); this.lit.set("crane" + color + name, m); if (name) this.light(m, 1, this.skin(name, 0.2).userData.relief as THREE.Texture); else this.light(m, 0, this.flat); return m; });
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
		this.lines = new FloorPaint(m => light(m, 0, this.flat));
		this.root.add(this.lines.mesh);
		this.furniture = new Furniture(light, this.flat);
		this.root.add(this.furniture.root, this.puddles.root, this.spills.root, this.acid.root, this.haze.root, this.screens.root, this.disco.root);
		this.rings = mark(new THREE.RingGeometry(0.36, 0.45, 28).rotateX(-Math.PI / 2), 64, {});
		this.through = mark(this.rings.geometry, 64, { depthFunc: THREE.GreaterDepth, opacity: 0.75 });
		this.root.add(this.built, this.crane.root);
		// (marks and lights are for the player, not for what the walls mirror)
		this.root.userData.excludeFromReflectionCapture = true;
		this.ships = new Ships((m, relief) => this.light(m, 1, relief), c => this.paint(c));
		this.bay = new BayDoors({
			paint: c => this.paint(c), glow: c => this.glow(c), lit: (m, relief) => this.light(m, 1, relief),
			picture: e => { if (e.of === "case") { const o = new THREE.Group(); o.add(suitcase(e.at, c => this.paint(c))); return o; } const kind = e.id === 0 ? "hero_hands1" : e.id && sheetFor(e.of as Actor["kind"]); return kind ? this.thrown(kind) : null; },
		});
		this.luggage = new Luggage(c => this.paint(c)); this.root.add(this.luggage.root);
		this.root.add(this.bay.root, this.ships.root, this.doorLamps.group, this.shades.mesh, this.fire.points, this.water.points, this.spray.points, this.rain.lines, this.dust.points, this.blasts.group); scene.add(this.root); this.tiles = new Tiles(scene); this.necks = new Necks(scene); this.floorMarks = new Marks((m, relief) => this.light(m, 1, relief)); this.root.add(this.floorMarks.root); this.hits = new Struck(scene, 0);
		this.root.add(this.kit());
	}
	/**
	 * One of each kind of material, never seen. The engine has the programs of all that is in the scene made while the deck loads; what is
	 * first met in a room behind a door had to have its own made then, and the picture stood still for it.
	 */
	private kit(): THREE.Group {
		const o = new THREE.Group(), map = this.flat, basic = { fog: false, toneMapped: false }, own = (m: THREE.Material) => { this.kinds.set("kit" + this.kinds.size, m); return m; }, lit = (more: THREE.MeshStandardMaterialParameters, n: number) => { const m = new THREE.MeshStandardMaterial({ map, emissiveMap: map, emissive: "#ffffff", ...more }); this.light(m, n, this.flat); return own(m); };
		const all = [this.paint("#c3cdd8"), this.bright("#c3cdd8"), this.glow("#ffffff"), this.drawn("#ffffff", 0.3), this.picture("actors/camera1"), ...this.furniture.stock(), this.heat.sample,
			lit({}, 1), lit({ transparent: true, depthWrite: false }, 0), own(new THREE.MeshBasicMaterial({ map, transparent: true, depthWrite: false, fog: false })), own(new THREE.MeshBasicMaterial({ map, ...basic }))];
		for (const m of all) o.add(new THREE.Mesh(this.pad, m));
		for (const more of [{ depthWrite: false, ...basic }, { colorWrite: false, alphaTest: 0.5, fog: false }]) o.add(new THREE.Sprite(own(new THREE.SpriteMaterial({ map, ...more })) as THREE.SpriteMaterial));
		o.visible = false; o.traverse(q => { q.raycast = () => {}; });
		return o;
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
	/** The same with a little light of its own: for what hangs near the lamps, which they hardly reach. */
	private bright(color: string): THREE.Material {
		let m = this.lit.get("+" + color);
		if (!m) {
			this.lit.set("+" + color, m = new THREE.MeshStandardMaterial({ color, roughness: 0.7, metalness: 0.1, emissive: color, emissiveIntensity: 0.4 }));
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
	private at(p: Pos, y = 0) { const o = new THREE.Group(); o.position.set(p.x, y + floorAt(this.level!, p), p.y); this.built.add(o); return o; }
	/** Turns on the spot from where it stood last. */
	private turn(id: number, dir: Dir, show: (dir: Dir) => void) { const o = new THREE.Object3D(); o.rotation.y = this.yaws.get(id) ?? yawOf(dir); o.userData.id = id; this.turning.push({ o, yaw: yawOf(dir), show }); this.yaws.set(id, o.rotation.y); show(facing(o.rotation.y)); }

	/** where somebody looks from on the floor (the film at a lift, or a look through the hero's eyes); null: from above */
	private eye: Eye | null = null;
	/** All the pictures that lean back toward the view from above stand up and turn to him, or lean back again. */
	look(g: Game, eye: Eye | null) { if (this.eye?.x === eye?.x && this.eye?.y === eye?.y) return; this.eye = this.furniture.eye = eye; if (g.level === this.level) this.sync(g); }
	/** Idle, aiming, cooling down or dead: a row of its sheet each. */
	private turret(a: Actor, now: boolean) {
		const base = this.at(a, 0.02), row = a.state === "off" ? 3 : !now ? 0 : a.state === "aim" ? 1 : a.state === "cool" ? 2 : 0, o = new THREE.Mesh<THREE.BufferGeometry>(undefined, this.drawn(a.ally ? "#9fd4ff" : "#ffffff", row === 3 ? 0.12 : 0.4));
		o.renderOrder = 6; base.add(o);
		o.rotation.y = turnTo(this.eye, a.x, a.y);
		this.turn(a.id, a.dir, dir => { const seen = seenFrom(this.eye, a.x, a.y, dir); o.geometry = standing(`turret${row}${VIEW[seen]}`, seen > 0 && seen < 4, !!this.eye); });
		if (row === 3) return;
		// what leaves the barrels
		const [dx, dy] = DIRS[a.dir], flash = this.part(base, this.ball, this.glow("#ffe2a0"), [0.2, 0.2, 0.2], [dx * 0.4, 0.5, dy * 0.4 + 0.05]); flash.renderOrder = 7; flash.visible = false;
		this.guns.push({ id: a.id, fire: n => { flash.visible = n > 0; flash.scale.setScalar(n === 1 ? 0.24 : 0.13); } });
	}
	/** The sheet of drawn pictures (public/art), with a little light of its own where a thing must be seen. */
	private drawn(color: string, own: number): THREE.MeshStandardMaterial {
		const key = `art${color}${own}`; let m = this.lit.get(key) as THREE.MeshStandardMaterial | undefined;
		if (!m) this.lit.set(key, m = artMaterial(this.light, { color, own }));
		return m;
	}
	/** A picture of the engine's, lit by the lamps, with a little light of its own: these hang near the lamps, which hardly reach them. */
	private picture(name: string, color = "#ffffff"): THREE.MeshStandardMaterial {
		let m = this.lit.get("#" + name + color) as THREE.MeshStandardMaterial | undefined;
		if (!m) {
			const [map, normal] = ["diffuse", "normal"].map(kind => { const t = new THREE.TextureLoader().load(`${import.meta.env.BASE_URL}${name}/${kind}.png`); t.magFilter = THREE.NearestFilter; if (kind === "diffuse") t.colorSpace = THREE.SRGBColorSpace; return t; });
			this.lit.set("#" + name + color, m = new THREE.MeshStandardMaterial({ map, color, emissiveMap: map, emissive: color, emissiveIntensity: 0.42, roughness: 0.75, metalness: 0.1, transparent: true, alphaTest: 0.5, side: THREE.DoubleSide }));
			this.pictures.push(map, normal); this.light(m, 1, normal);
		}
		return m;
	}
	/** A flat piece of a thing, painted (public/props). */
	private skin(name: string, own: number): THREE.MeshStandardMaterial {
		let m = this.lit.get("skin" + name + own) as THREE.MeshStandardMaterial | undefined;
		if (!m) {
			const t = new THREE.TextureLoader().load(`${import.meta.env.BASE_URL}props/${name}.png`); t.magFilter = THREE.NearestFilter; t.anisotropy = 4; t.colorSpace = THREE.SRGBColorSpace;
			const relief = new THREE.TextureLoader().load(`${import.meta.env.BASE_URL}props/${name}_normal.png`); this.pictures.push(t, relief);
			this.lit.set("skin" + name + own, m = new THREE.MeshStandardMaterial({ map: t, color: own < 0.1 ? "#808080" : "#ffffff", emissiveMap: t, emissive: "#ffffff", emissiveIntensity: own, roughness: 0.65, metalness: 0.15 })); this.light(m, 1, relief); m.userData.relief = relief;
		}
		return m;
	}
	/** What puffballs grow in: pale threads that branch over dark, damp ground. Drawn once, coarse like all else here. */
	private felt(): THREE.MeshStandardMaterial {
		let m = this.lit.get("felt") as THREE.MeshStandardMaterial | undefined;
		if (!m) {
			const N = 80, c = document.createElement("canvas"), x = c.getContext("2d")!; c.width = c.height = N;
			let seed = 7; const any = () => { seed = (seed * 16807) % 2147483647; return seed / 2147483647; };
			for (let i = 0; i < 90; i++) { const a = any() * 7, r = N * 0.36 * Math.sqrt(any()), s = 3 + 6 * any() * (1 - r / N); x.fillStyle = ["#5d3f49", "#6e4a52", "#4a323c"][i % 3] + (r > N * 0.24 ? "55" : "aa"); x.beginPath(); x.arc(N / 2 + Math.cos(a) * r, N / 2 + Math.sin(a) * r, s, 0, 7); x.fill(); }
			const grow = (px: number, py: number, a: number, wide: number, left: number) => { while (left-- > 0) { x.fillStyle = wide > 1.2 ? "#b98d8f" : left % 3 ? "#92686f" : "#d3b2a8"; x.fillRect(Math.round(px), Math.round(py), Math.max(1, Math.round(wide)), Math.max(1, Math.round(wide))); px += Math.cos(a); py += Math.sin(a); a += (any() - 0.5) * 0.7; if (any() < 0.09) grow(px, py, a + (any() < 0.5 ? -0.9 : 0.9), wide * 0.6, left * 0.6); } };
			for (let i = 0; i < 11; i++) grow(N / 2, N / 2, i * 2 * Math.PI / 11 + any() * 0.4, 2, 22 + any() * 13);
			for (let i = 0; i < 60; i++) { const a = any() * 7, r = N * 0.42 * Math.sqrt(any()); x.fillStyle = i % 4 ? "#a77f80" : "#e4cfae"; x.fillRect(Math.round(N / 2 + Math.cos(a) * r), Math.round(N / 2 + Math.sin(a) * r), 1, 1); }
			const map = new THREE.CanvasTexture(c); map.colorSpace = THREE.SRGBColorSpace; map.magFilter = THREE.NearestFilter; this.pictures.push(map);
			this.lit.set("felt", m = new THREE.MeshStandardMaterial({ map, transparent: true, depthWrite: false, roughness: 0.7, metalness: 0, emissiveMap: map, emissive: "#ffffff", emissiveIntensity: 0.1 })); this.light(m, 0, this.flat);
		}
		return m;
	}
	private pictures: THREE.Texture[] = [];
	private views = new Map<string, THREE.PlaneGeometry>();
	/** One cell of a sheet of 5 by `rows`, hung by its upper edge, or stood on its head; the views that look right are those that look left, turned over. */
	private view(col: number, row: number, rows: number, turned: boolean, stands = false) {
		const key = `${col},${row},${rows},${turned},${stands}`; let o = this.views.get(key);
		if (!o) {
			this.views.set(key, o = new THREE.PlaneGeometry(1, 1)); o.translate(0, stands ? 0.5 : -0.5, 0);
			const uv = o.attributes.uv; for (let i = 0; i < uv.count; i++) uv.setXY(i, (col + (turned ? 1 - uv.getX(i) : uv.getX(i))) / 5, 1 - (row + 1 - uv.getY(i)) / rows);
		}
		return o;
	}
	private camera(g: Game, l: Level, a: Actor, now: boolean) {
		const [dx, dy] = DIRS[a.home], hold = this.at({ x: a.x + dx * 0.72, y: a.y + dy * 0.72 }, 0.82);
		// green: it sweeps; amber: it has seen something; red: alarm; the last row is one that was shot
		const row = a.state === "off" ? 3 : !now ? 0 : g.alarm ? 2 : g.suspicion ? 1 : 0;
		const o = new THREE.Mesh<THREE.BufferGeometry>(undefined, this.picture("actors/camera1"));
		this.turn(a.id, a.dir, dir => { const seen = seenFrom(this.eye, hold.position.x, hold.position.z, dir); o.geometry = this.view(VIEW[seen], row, 4, seen > 0 && seen < 4); });
		// (it hangs from the edge of the ceiling, and leans back so that you see its face from above)
		// (and over the glare where its light begins)
		o.renderOrder = 6; o.scale.setScalar(0.64); o.position.set(0, 0.2, this.eye ? 0 : -0.12); if (this.eye) o.rotation.y = turnTo(this.eye, hold.position.x, hold.position.z); else o.rotation.x = LEAN; hold.add(o);
		if (!this.cones.has(a.id)) { const cone = new Cone(l, a, hold.position.clone()); this.cones.set(a.id, cone); this.root.add(cone.root); }
	}
	/** The sky outside a window. It is infinitely far off: it stays where it is while the camera moves, and each pane shows its part of it. Its colour is that of the light that falls in. */
	private sky(deck: number, now: boolean, bright: boolean) {
		const key = `sky${deck}${now}${bright}`, was = this.kinds.get(key);
		if (was) return was;
		const m = new THREE.MeshBasicMaterial({ fog: false, toneMapped: false, color: starOf(deck) });
		m.onBeforeCompile = shader => {
			shader.uniforms.stars = { value: getStarfield() }; shader.uniforms.lit = { value: now ? 1 : 0.3 }; shader.uniforms.day = { value: bright ? 1 : 0 };
			shader.vertexShader = shader.vertexShader.replace("#include <common>", "#include <common>\nvarying vec3 vSeen;").replace("#include <project_vertex>", "#include <project_vertex>\nvSeen = (modelMatrix * vec4(position, 1.0)).xyz;");
			shader.fragmentShader = shader.fragmentShader.replace("#include <common>", "#include <common>\nvarying vec3 vSeen; uniform samplerCube stars; uniform float lit, day;").replace("#include <map_fragment>", `
				vec3 d = normalize(vSeen - cameraPosition);
				// (two slow waves over the sky, so that no two windows look alike)
				float haze = 0.5 + 0.3 * sin(d.x * 13.0 + d.z * 9.0) + 0.2 * sin(d.x * 29.0 - d.y * 23.0 + 2.0);
				vec3 far = mix(vec3(0.004, 0.007, 0.02), diffuseColor.rgb * diffuseColor.rgb, 0.03 + 0.3 * haze * haze);
				// (where light falls in as a shaft, there is a sun out there: the whole sky is full of its light)
				far += diffuseColor.rgb * day * (0.34 + 0.4 * haze);
				diffuseColor.rgb = (far + textureCube(stars, d).rgb * 1.3) * lit;`);
		};
		m.customProgramCacheKey = () => "sky";
		this.kinds.set(key, m);
		return m;
	}
	/** Somebody in the air: thrown back, as when he is hit, or as he lay. */
	private thrown(sheet: string, row = 7) { const o = new THREE.Mesh(this.view(0, row, 10, false), this.picture("actors/" + sheet)), hold = new THREE.Group(); o.position.y = 0.5; o.rotation.x = this.eye ? 0 : LEAN * 0.6; hold.add(o); return hold; }
	sweep(all: { sheet: string; at: Pos }[]) { this.bay.sweep(all, sheet => this.thrown(sheet, 9)); }
	/** The panes between a hangar and the room above it: hardly there, but for a frame and what glints on them. */
	private glass(g: Game) {
		const l = g.level; if (!l.glass?.length) return; const known = (q: Pos) => !!g.explored[idx(l, q.x, q.y)];
		let m = this.kinds.get("pane"); if (!m) this.kinds.set("pane", m = new THREE.MeshBasicMaterial({ color: "#9fd8ff", transparent: true, opacity: 0.1, depthWrite: false, side: THREE.DoubleSide }));
		let shine = this.kinds.get("shine"); if (!shine) this.kinds.set("shine", shine = new THREE.MeshBasicMaterial({ color: "#d8f1ff", transparent: true, opacity: 0.13, depthWrite: false, side: THREE.DoubleSide, blending: THREE.AdditiveBlending }));
		const steel = this.paint("#56616e"), top = 0.98, mine = (x: number, y: number) => l.glass!.some(q => q.x === x && q.y === y);
		for (const q of l.glass) if (known(q)) {
			const o = this.at(q), along = mine(q.x - 1, q.y) || mine(q.x + 1, q.y); if (!along) o.rotation.y = Math.PI / 2;
			// (the big window: cracks run over it, then it is a hole)
			const big = l.works?.find(w => w.kind === "pane" && shutter(w, q)); if (big && (big.done || big.state === "on" || big.state === "rest")) { this.part(o, this.box, steel, [1, 0.05, 0.09], [0, top, 0]); continue; }
			if (big?.cracks) { const c = this.part(o, this.sheet, this.cracks(big.cracks, q.x), [1, top - SILL, 1], [0, (top + SILL) / 2, 0.012]); c.renderOrder = 6; }
			const pane = this.part(o, this.sheet, m, [1, top - SILL, 1], [0, (top + SILL) / 2, 0]); pane.renderOrder = 5;
			for (const k of [0, 1]) { const s = this.part(o, this.sheet, shine, [0.05 + 0.06 * k, top - SILL, 1], [-0.22 + 0.15 * k + 0.2 * ((q.x * 7 + q.y) % 3 - 1), (top + SILL) / 2, 0.004]); s.renderOrder = 5; }
			this.part(o, this.box, steel, [1, 0.05, 0.09], [0, top, 0]); this.part(o, this.box, steel, [0.05, top - SILL, 0.07], [-0.5, (top + SILL) / 2, 0]); this.part(o, this.box, steel, [0.05, top - SILL, 0.07], [0.5, (top + SILL) / 2, 0]);
		}
	}
	/** What runs over a pane that has been hit: more, and wider, each time. */
	private cracks(n: number, x: number): THREE.Material {
		const key = `cracks${n}${x % 4}`, was = this.kinds.get(key); if (was) return was;
		const o = document.createElement("canvas"); o.width = o.height = 128; const c = o.getContext("2d")!; let s = (x % 4) * 97 + 13; const next = () => { s = (s * 16807) % 2147483647; return s / 2147483647; }; next();
		c.strokeStyle = "#eaf8ff"; c.lineCap = "round";
		// (from pane to pane at the same height, and rays from there)
		const run = (a: number, b: number, d: number, e: number, w: number) => { c.lineWidth = w; c.beginPath(); c.moveTo(a, b); for (let i = 1; i < 6; i++) c.lineTo(a + (d - a) * i / 6 + (next() - 0.5) * 16, b + (e - b) * i / 6 + (next() - 0.5) * 16); c.lineTo(d, e); c.stroke(); };
		run(0, 64, 128, 64, 2 + n); for (let i = 0; i < n * n * 2 + 1; i++) { const a = 20 + next() * 88; run(a, 60 + next() * 8, a + (next() - 0.5) * 120, next() < 0.5 ? 0 : 128, 1.5 + n * 0.5 * next()); }
		const t = new THREE.CanvasTexture(o); t.colorSpace = THREE.SRGBColorSpace; const m = new THREE.MeshBasicMaterial({ map: t, transparent: true, opacity: 0.55 + 0.15 * n, depthWrite: false, side: THREE.DoubleSide }); this.kinds.set(key, m); return m;
	}
	private outside(pane: Window, deck: number, now: boolean) {
		const { cells, side } = pane, [dx, dy] = DIRS[side], [, low, high] = glassOf(deck), m = this.sky(deck, now, mood(this.level!, deck).shafts);
		for (const [i, q] of cells.entries()) {
			// (in the opening of the wall panel, behind its frame. `off`: how far its middle lies to the right, as seen from inside)
			const [from, to] = openingOf(deck, pane, i), off = (from + to) / 2;
			const o = new THREE.Mesh(this.sheet, m);
			o.scale.set(to - from, high - low, 1); o.position.set(q.x + dx * 0.497 - dy * off, (low + high) / 2, q.y + dy * 0.497 + dx * off); o.rotation.y = side === 0 ? 0 : side === 2 ? -Math.PI / 2 : Math.PI / 2;
			this.built.add(o);
		}
	}
	/** The board over a gate: small lamps on black. */
	private board(letter: string, state: string, on: boolean): THREE.Material {
		const key = `board${letter}${state}${on}`, was = this.kinds.get(key); if (was) return was;
		const o = document.createElement("canvas"); o.width = 384; o.height = 148; const c = o.getContext("2d")!, color = state === "BOARDING" ? "#58f08c" : state === "DELAYED" ? "#ffc23c" : "#ff4a3c";
		c.fillStyle = "#07090c"; c.fillRect(0, 0, 384, 148); c.strokeStyle = "#2b333e"; c.lineWidth = 4; c.strokeRect(2, 2, 380, 144);
		c.textBaseline = "middle"; c.textAlign = "center"; c.fillStyle = "#ffe9b0"; c.font = "800 72px ui-monospace, Menlo, Consolas, monospace"; c.fillText(`GATE ${letter}`, 192, 48);
		c.font = "800 44px ui-monospace, Menlo, Consolas, monospace"; if (on) { c.shadowColor = color; c.shadowBlur = 10; c.fillStyle = color; c.fillText(state === "BOARDING" ? "ON BOARD" : state, 192, 112); }
		const t = new THREE.CanvasTexture(o); t.colorSpace = THREE.SRGBColorSpace; t.anisotropy = 4; const m = new THREE.MeshBasicMaterial({ map: t, fog: false, toneMapped: false }); this.kinds.set(key, m); return m;
	}
	/** One that hatches glows. */
	private egg(a: Actor, now: boolean) {
		const m = a.state === "aim" && now ? this.drawn("#ff8fae", 0.9) : now ? this.drawn("#ffffff", 0.3) : this.drawn("#8c8c8c", 0.2);
		const o = new THREE.Mesh(standing("egg", a.id % 2 > 0, !!this.eye), m); o.rotation.y = turnTo(this.eye, a.x, a.y); this.at(a, 0.02).add(o);
	}
	/** What is left of a door. */
	private debris(l: Level, b: Pos & { dir: Dir }, i: number) {
		wreck(l, b).forEach((p, n) => {
			const o = this.at(p, UP + 0.03);
			o.rotation.set(p.tilt, p.yaw, p.tilt / 2);
			this.part(o, this.box, this.paint(n < 2 ? "#262d36" : n % 3 ? "#1b2027" : "#c3cdd8"), [p.w, 0.06, p.d], [0, 0, 0]);
			if (n < 2) this.part(o, this.box, this.paint("#e0a92e"), [p.w * 0.94, 0.064, 0.06], [0, 0.001, p.d * 0.28]);
		});
		// a scorch where it gave way
		this.disc("scorch" + (i % 2), b, false, c => { const r = c.createRadialGradient(0, 0, 0.05, 0, 0, 0.6); r.addColorStop(0, "rgb(0 0 0 / .6)"); r.addColorStop(1, "transparent"); c.fillStyle = r; c.fillRect(-0.65, -0.65, 1.3, 1.3); });
	}
	private sprite(key: string, p: Pos, y: number, size: number, dim: boolean, draw: (c: CanvasRenderingContext2D) => void) {
		let m = this.kinds.get(key) as THREE.SpriteMaterial | undefined;
		if (!m) {
			const paint = key.endsWith("behind") ? outline : picture, made = m = new THREE.SpriteMaterial({ map: paint(128, draw), depthWrite: false, fog: false, toneMapped: false, color: dim ? "#666666" : "#ffffff" }); this.kinds.set(key, made);
			// (only the thing itself keeps smoke behind it, not the clear square round it nor its halo)
			const solid = new THREE.SpriteMaterial({ map: made.map, colorWrite: false, alphaTest: 0.5, fog: false }); this.kinds.set(key + "solid", solid);
			whenDrawn(() => { made.map?.dispose(); solid.map = made.map = paint(128, draw); made.needsUpdate = solid.needsUpdate = true; });
		}
		const s = new THREE.Sprite(m);
		s.scale.setScalar(size); s.position.set(p.x, y, p.y); s.userData.up = y + floorAt(this.level!, p);
		if (!key.endsWith("behind")) { const body = new THREE.Sprite(this.kinds.get(key + "solid") as THREE.SpriteMaterial); body.raycast = () => {}; s.add(body); }
		this.built.add(s);
		return s;
	}
	private disc(key: string, p: Pos, dim: boolean, draw: (c: CanvasRenderingContext2D) => void) {
		let m = this.kinds.get(key);
		if (!m) this.kinds.set(key, m = new THREE.MeshBasicMaterial({ map: picture(128, draw), transparent: true, depthWrite: false, fog: false, color: dim ? "#666666" : "#ffffff" }));
		const o = new THREE.Mesh(this.pad, m);
		o.scale.setScalar(1.3); o.position.set(p.x, UP + 0.005 + floorAt(this.level!, p), p.y);
		this.built.add(o);
	}

	private shell: THREE.BufferGeometry | null = null;
	/** After every turn: everything that stands on the deck. */
	sync(g: Game) {
		const l = g.level, known = (p: Pos) => !!g.explored[idx(l, p.x, p.y)];
		if (l !== this.level) { this.level = l; this.ribs.set(posts(l, g.deck)); this.root.remove(this.caps); this.caps.geometry.dispose(); this.caps = caps(l, posts(l, g.deck)); this.root.add(this.caps); this.shaded = new Set(pillars(l).filter(p => tile(l, p.x, p.y - 1) !== WALL).map(p => idx(l, p.x, p.y - 1))); for (const deep of pitsOf(l)) for (let i = 0; i < deep.w; i++) this.shaded.add(idx(l, deep.x + i, deep.y + deep.h - 1)); this.yaws.clear(); for (const cone of this.cones.values()) { this.root.remove(cone.root); cone.dispose(); } this.cones.clear(); }
		this.built.clear(); this.pulse = []; this.flares = []; this.turning = []; this.guns = [];
		for (const a of l.actors) if (known(faceOf(a))) { if (a.kind === "turret") this.turret(a, visible(g, a)); else if (a.kind === "egg") this.egg(a, visible(g, a)); else if (a.kind === "camera") this.camera(g, l, a, visible(g, a)); }
		(l.broken ?? []).forEach((b, i) => { if (known(b)) this.debris(l, b, i); });
		for (const [id, cone] of this.cones) if (l.actors.some(a => a.id === id)) cone.look(g.explored); else { this.root.remove(cone.root); cone.dispose(); this.cones.delete(id); }
		for (const o of this.props) if (o.parent) this.gone(o); else this.props.delete(o);
		this.shades.sync(l); this.doorLamps.sync(g); this.bay.sync(g); this.ships.sync(g); this.luggage.sync(g); this.glass(g); this.furniture.sync(g); this.puddles.sync(g); this.spills.sync(g); this.acid.sync(g); this.haze.sync(g); this.screens.sync(g); this.disco.sync(g); this.hits.sync(g); this.necks.sync(g); this.floorMarks.sync(g);
		if (g.events !== this.seenEvents) { this.seenEvents = g.events; this.salvos.clear(); for (const e of g.events) if (e.type === "cue" && e.what === "bang") this.struck.set(idx(l, e.at.x, e.at.y), gameClock.now()); for (const e of g.events) if (e.type === "shot" && (e.by === "bullet" || e.by === "ally")) { const a = l.actors.find(a => a.kind === "turret" && same(a, e.from)); if (a) this.salvos.set(a.id, [...this.salvos.get(a.id) ?? [], performance.now() + e.delay]); } for (const e of g.events) if (e.type === "dust" && visible(g, e.at)) this.dust.strike(e.at, e.from, floorAt(l, e.at), e.of ?? "wall", !!e.heavy, l.dark ? 0.55 : 0.9, performance.now() + e.delay); for (const e of g.events) if (e.type === "boom" && e.hue !== "smoke" && visible(g, e.at)) this.blasts.go(e.at, floorAt(l, e.at), e.r, e.hue === "flesh" ? "flesh" : e.hue ? "emp" : e.r ? "fire" : "small", performance.now() + e.delay); }
		for (const c of this.red.get(l.tiles) ?? this.red.set(l.tiles, redLamps(l)).get(l.tiles)!) if (known(c)) { const o = this.at(c); this.part(o, this.box, this.bright("#2b323b"), [0.3, 0.12, 0.05], [0, 0.84, -0.47]); this.part(o, this.box, visible(g, c) ? this.glow("#ff3826") : this.bright("#5a1812"), [0.22, 0.07, 0.06], [0, 0.84, -0.44]); }
		for (const w of this.panes.get(l.tiles) ?? this.panes.set(l.tiles, windows(l)).get(l.tiles)!) if (w.cells.some(known)) this.outside(w, g.deck, w.cells.some(c => visible(g, c)));
		if (l.dark && this.shine) for (const q of glints(l, g.deck)) if (visible(g, { x: Math.round(q.x), y: Math.round(q.y) })) {
			const key = "flare" + q.color, [dx, dy, dz] = q.pos ?? [0, 0.9, 0];
			if (!this.kinds.has(key)) this.kinds.set(key, new THREE.SpriteMaterial({ map: streak(), color: q.color, blending: THREE.AdditiveBlending, transparent: true, opacity: 1, depthWrite: false, fog: false, toneMapped: false }));
			const s = new THREE.Sprite(this.kinds.get(key) as THREE.SpriteMaterial); s.scale.set(4.2, 0.8, 1); s.position.set(q.x + dx, dy + floorAt(l, q), q.y + dz); s.raycast = () => {}; this.built.add(s);
			if (q.effect) this.flares.push({ s, effect: q.effect, seed: q.nth! * 8.13 });
		}
		for (const i of l.items) if (known(i)) {
			const dim = !visible(g, i), what = i.kind + ("color" in i ? i.color : "id" in i ? i.id : "") + dim;
			// (behind a crate it lies low, or it would look as if it lay on it. The part that this hides, or a pillar, shows through as an outline)
			const crate = l.cover.some(c => c.x === i.x && c.y === i.y + 1), up = crate ? 0.2 : 0.42;
			this.pulse.push(this.sprite(what, i, up, 0.85, dim, c => item(c, i as Item, 0.6)));
			if (!crate && !this.shaded.has(idx(l, i.x, i.y))) continue;
			const ghost = this.sprite(what + "behind", i, up, 0.85, dim, c => item(c, i as Item, 0.6)), m = ghost.material as THREE.SpriteMaterial;
			m.depthFunc = THREE.GreaterDepth; m.depthWrite = false; m.opacity = dim ? 0.45 : 0.75; this.pulse.push(ghost);
		}
		for (const pit of pitsOf(l)) {
			// a painted rim, so that the edge is seen before you stand at it; open where the ladders are
			const { x, y, w, h, ladders } = pit;
			for (const dir of [0, 2, 4, 6] as Dir[]) for (let i = 0; i < (dir % 4 ? h : w); i++) {
				const q = { x: dir === 2 ? x + w - 1 : dir === 6 ? x : x + i, y: dir === 4 ? y + h - 1 : dir === 0 ? y : y + i }, [dx, dy] = DIRS[dir];
				if (!known(q) || ladders.some(c => same(c, q) && c.dir === dir)) continue;
				const o = this.at({ x: q.x + dx, y: q.y + dy });
				this.part(o, this.box, this.paint(i % 2 ? "#e0a92e" : "#7d6020"), dx ? [0.09, 0.03, 1] : [1, 0.03, 0.09], [-dx * 0.455, UP + 0.012, -dy * 0.455]);
			}
		}
		// the painted faces of what a shot sets off: fuse boxes, transformers, and the red bands on pipes full of fuel
		{
			const own = l.dark ? 0.02 : 0.1;
			for (const q of l.fuses ?? []) if (!q.out && known({ x: q.x, y: q.y + 1 })) {
				const o = this.at({ x: q.x, y: q.y + 1 }); this.part(o, this.sheet, this.skin("fuse_box", own), [0.56, 0.52, 1], [0, 0.54, -0.362]); this.part(o, this.box, this.glow("#7fd0ff"), [0.034, 0.034, 0.01], [0.222, 0.745, -0.36]);
			}
			for (const c of l.cover) if (c.kind === "transformer" && known(c)) {
				const [dx, dy] = DIRS[c.dir ?? 4], o = this.at(c, 0.02); o.rotation.y = Math.atan2(dx, dy);
				this.part(o, this.sheet, this.skin("transformer_front", own), [0.74, 0.68, 1], [0, 0.42, 0.264]);
				for (const s of [-1, 1]) this.part(o, this.sheet, this.skin("transformer_side", own), [0.52, 0.68, 1], [s * 0.374, 0.42, 0]).rotation.y = s * Math.PI / 2;
				this.part(o, this.sheet, this.skin("transformer_top", own * 4), [0.8, 0.58, 1], [0, 0.803, 0]).rotation.x = -Math.PI / 2;
			}
			for (const pipe of l.pipes ?? []) pipe.cells.forEach((c, i) => {
				if (i % 3 !== 1 || !known(c) || pipe.hole && same(pipe.hole, c)) return;
				const [dx, dy] = DIRS[(pipe.side + 4) % 8], o = this.at(c, 0.02); o.rotation.y = Math.atan2(dx, dy);
				this.part(o, this.shell ??= band(), this.skin("pipe_band", own), [1.45, 1, 1], [0.32, 0.55, -0.36]);
			});
		}
		if (known(l.terminal)) {
			// (its screen goes out once it has been used)
			const { used } = l.terminal, desk = new Sheet(); desk.model(new THREE.Matrix4(), "console", used ? 0.6 : 1); if (used) desk.blank(new THREE.Matrix4());
			const o = new THREE.Mesh(this.desks[+used] ??= desk.geometry(), this.drawn("#ffffff", used ? 0.02 : 0));
			this.at(l.terminal, 0.02).add(o);
		}
		for (const m of l.mines ?? []) if (known(m)) m.ids.slice(0, 4).forEach((id, i, all) => { this.sprite("grenade " + id, { x: m.x + (i - (all.length - 1) / 2) * 0.24, y: m.y }, 0.24, 0.55, false, c => item(c, { kind: "grenade", id, n: 1, x: 0, y: 0 }, 0)); });
		for (const q of l.live ?? []) if (known(q)) this.sprite("grenade frag", q, 0.24, 0.55, false, c => item(c, { kind: "grenade", id: "frag", n: 1, x: 0, y: 0 }, 0));
		// what burns for a while (the fires that stay are the engine's), and doors the deck has shut
		const deep = (q: Pos) => floorAt(l, q);
		this.water.set(l.cover.filter(c => c.kind === "fountain" && visible(g, c)).map(c => ({ x: c.x, y: c.y, up: 0.02 + floorAt(l, c) })), l.dark ? 0.35 : 0.85);
		// (the hole is a little beside the middle of its cell, in front of the pipe: see furniture.ts)
		this.spray.set((l.pipes ?? []).filter(q => q.hole && q.t && !q.lit && visible(g, q.hole)).map(q => { const [wx, wy] = DIRS[q.side], h = q.hole!; return { x: h.x + wx * 0.2 - wy * -0.22, y: 0.58 + floorAt(l, h), z: h.y + wy * 0.2 - wx * 0.22, dx: -wx, dz: -wy, floor: floorAt(l, h) }; }), l.dark ? 0.4 : 0.9);
		this.fumes.sync(g); this.crane.sync(g);
		this.rain.set((l.works ?? []).filter(w => w.kind === "rain" && w.state === "on").flatMap(w => cellsIn(l, l.rooms[w.room])).filter(c => visible(g, c)));
		const burning = [...(l.pools ?? []).filter(q => q.fire).map(q => ({ ...q, up: 0.05 + deep(q), size: 0.95 })), ...(l.fires ?? []).map(q => ({ ...q, up: 0.05 + deep(q), size: 1.2 }))].concat(l.cover.filter(c => c.lit || c.over).map(c => c.lit ? { x: c.x, y: c.y, up: 0.4 + deep(c), size: 1.25 } : { x: c.x, y: c.y, up: 0.7 + deep(c), size: 0.75 + 0.5 * (1 - Math.min(14, c.over!) / 14) })).filter(q => visible(g, q));
		this.fire.set(burning); const from = (q: Pos) => Math.hypot(q.x - g.p.x, q.y - g.p.y); this.heat.set([...burning].sort((a, b) => from(a) - from(b)));
		for (const d of l.doors) if (d.sealed && known(d)) for (const up of [0.3, 0.6]) this.part(this.at(d), this.box, this.glow("#ff3b2a"), tile(l, d.x - 1, d.y) === WALL && tile(l, d.x + 1, d.y) === WALL ? [0.94, 0.07, 0.22] : [0.22, 0.07, 0.94], [0, up, 0]);
		// over each gate its board: the letter, and what has become of the flight. That part blinks
		this.boards = [];
		for (const q of l.gates ?? []) if (known({ x: q.x, y: q.y + 1 })) {
			const o = this.at({ x: q.x, y: q.y + 1 }), hold = new THREE.Group(); hold.position.set(0, 1.36, -0.12); hold.rotation.x = -0.45; o.add(hold); this.part(hold, this.box, this.paint("#262d37"), [2.5, 1.02, 0.08], [0, 0, 0]);
			for (const on of [false, true]) { const p = new THREE.Mesh(this.sheet, this.board(q.letter, q.state, on)); p.scale.set(2.4, 0.92, 1); p.position.set(0, 0, 0.046); hold.add(p); this.boards.push({ o: p, on, slow: q.state === "BOARDING" }); }
			if (q.state !== "BOARDING") this.part(o, this.box, this.glow("#7a1a14"), [0.86, 0.04, 0.04], [0, 0.95, -0.48]);
		}
		// the switches of the burner: a box on the wall, a handle, and a lamp that tells how it is with it. And the nozzles of the rooms that blow
		for (const w of l.works ?? []) {
			for (const q of w.levers) if (known({ x: q.x, y: q.y + 1 })) {
				if (w.kind === "bay") {
					// (a desk of steel under the glass, a screen that tells how it is with the door, and one big button)
					const o = this.at({ x: q.x, y: q.y + 1 }), lamp = this.glow(w.state === "idle" ? "#5dff8a" : w.state === "rest" ? "#ffb03c" : "#ff3b2a");
					const desk = new THREE.Group(), own = l.dark ? 0.04 : 0.14, half = (n: number) => { const g = new THREE.PlaneGeometry(1, 1), uv = g.attributes.uv; for (let i = 0; i < uv.count; i++) uv.setX(i, (uv.getX(i) + n) / 2); return g; };
					desk.position.set(0, 0.4, -0.3); desk.rotation.x = -0.85; o.add(desk); const [top, front] = this.halves ??= [half(0), half(1)], skin = this.skin(w.gaping ? "bay_panel_dead" : "bay_panel", own);
					this.part(o, this.box, this.paint("#2b323c"), [0.74, 0.3, 0.24], [0, 0.15, -0.36]); this.part(o, front, skin, [0.74, 0.3, 1], [0, 0.15, -0.238]); this.part(desk, this.box, this.paint("#39424e"), [0.78, 0.46, 0.04], [0, 0, 0]); this.part(desk, top, skin, [0.78, 0.46, 1], [0, 0, 0.022]);
					if (w.gaping) continue;
					// (three small lamps under its screen, and light under the button)
					for (const k of [0, 1, 2]) this.part(desk, this.ball, this.glow(w.state === "warn" ? k < w.t ? "#ff9a2e" : "#3a2410" : w.state === "on" ? "#ff3b2a" : w.state === "rest" ? "#ffb03c" : "#5dff8a"), [0.042, 0.042, 0.02], [-0.218 + k * 0.088, -0.125, 0.026]);
					this.part(desk, this.box, lamp, [0.1, 0.02, 0.012], [0.222, -0.09, 0.03]);
					continue;
				}
				if (w.kind === "crane") {
					// (a panel with a small screen and two sticks)
					// (it takes its light from the deck, so in the dark only its lamp shows: green when it can be used, red while it cannot)
					const o = this.at({ x: q.x, y: q.y + 1 }), lamp = this.glow(w.state === "idle" ? "#5dff8a" : "#ff3b2a");
					this.part(o, this.box, this.paint("#3d2a0c"), [0.7, 0.7, 0.07], [0, 0.6, -0.47]); this.part(o, this.sheet, this.skin("crane_panel", l.dark ? 0.02 : 0.12), [0.7, 0.7, 1], [0, 0.6, -0.433]);
					this.part(o, this.box, this.paint("#262b33"), [0.16, 0.1, 0.08], [0, 0.99, -0.46]); this.part(o, this.box, lamp, [0.1, 0.05, 0.09], [0, 0.99, -0.45]);
					continue;
				}
				const o = this.at({ x: q.x, y: q.y + 1 }), on = w.state === "warn" || (w.state === "rest" && w.t > 1);
				this.part(o, this.box, this.paint("#e0a92e"), [0.36, 0.5, 0.05], [0, 0.56, -0.475]); this.part(o, this.box, this.paint("#262b33"), [0.28, 0.42, 0.08], [0, 0.56, -0.46]);
				this.part(o, this.box, this.paint("#c9382a"), [0.09, 0.22, 0.09], [-0.04, on ? 0.46 : 0.62, -0.4]); this.part(o, this.box, this.paint("#8b939f"), [0.2, 0.05, 0.1], [-0.04, 0.55, -0.42]);
				this.part(o, this.box, this.glow(w.auto ? "#ff3b2a" : w.state === "idle" ? "#5dff8a" : "#ffb03c"), [0.08, 0.08, 0.05], [0.09, 0.7, -0.41]);
			}
			// (they grow in a felt of threads: around each some of it, and between two that are near each other it closes)
			const grown = [...w.caps ?? [], ...w.torn ?? []].filter(known);
			if (grown.length) this.at({ x: 0, y: 0 }).add(new THREE.Mesh(threads(l, grown, w.room), this.felt()));
			// puffballs: ripe, ready to burst when you are near, and what is left of them (art/MORE.md)
			for (const [all, torn] of [[w.caps ?? [], false], [w.torn ?? [], true]] as const) for (const q of all) if (known(q)) {
				const r = (q.x * 7 + q.y * 13) % 10, o = new THREE.Mesh(this.view(r % 5, torn ? 2 : Math.max(Math.abs(q.x - g.p.x), Math.abs(q.y - g.p.y)) <= 2 ? 1 : 0, 3, r > 4, true), this.picture("props/puffball1"));
				o.scale.setScalar(1.02 + 0.03 * (r % 4)); if (this.eye) o.rotation.y = turnTo(this.eye, q.x, q.y); else o.rotation.x = LEAN; o.renderOrder = 6; this.at({ x: q.x, y: q.y + (this.eye ? 0 : 0.24) }, 0.02).add(o);
			}
			// the gate: two posts and a bar with a row of lamps, red as long as it looks for metal
			if (w.gate && known(w.gate)) {
				const o = this.at(w.gate), on = !w.done && !l.terminal.used, lamp = this.glow(on ? "#ff4632" : "#4dffa0");
				for (const s of [-0.44, 0.44]) { this.part(o, this.box, this.paint("#5d6673"), [0.3, 1.04, 0.1], [0, 0.52, s]); this.part(o, this.box, lamp, [0.05, 0.82, 0.02], [s < 0 ? 0 : 0.151, 0.5, s < 0 ? s + 0.061 : s]); }
				this.part(o, this.box, this.paint("#737d8b"), [0.34, 0.14, 0.98], [0, 1.08, 0]); for (const k of [-0.3, -0.1, 0.1, 0.3]) this.part(o, this.box, lamp, [0.36, 0.05, 0.09], [0, 1.08, k]);
			}
			for (const j of jets(l, w)) if (j.side !== 4 && known(j)) {
				const [dx, dy] = DIRS[j.side], o = this.at(j), wide = (a: number, t: number): [number, number, number] => dx ? [t, 0.2, a] : [a, 0.2, t];
				this.part(o, this.box, this.paint(w.kind === "wash" ? "#b79a35" : "#4f7f3d"), wide(0.42, 0.05), [dx * 0.475, 0.5, dy * 0.475]);
				for (const k of [-0.12, 0, 0.12]) this.part(o, this.box, this.paint("#0c0e11"), dx ? [0.06, 0.11, 0.06] : [0.06, 0.11, 0.06], [dx * 0.462 + (dx ? 0 : k), 0.5, dy * 0.462 + (dx ? k : 0)]);
			}
		}
		// the seam of a door you welded: white hot, then red, then a rough grey bead; and two bars across that shake when something strikes the door
		this.shaken.length = 0;
		for (const d of l.doors) if (d.weld && known(d)) {
			const across = tile(l, d.x - 1, d.y) === WALL && tile(l, d.x + 1, d.y) === WALL, old = g.turn - (d.since ?? 0), o = this.at(d), bead = old < 2 ? this.glow("#fff0c0") : old < 5 ? this.glow("#ff7a24") : old < 9 ? this.glow("#a8301a") : this.paint("#97a0ab");
			const put = (m: THREE.Material, [w, h, t]: number[], [s, up]: number[]) => this.part(o, this.box, m, across ? [w, h, t] : [t, h, w], across ? [s, up, 0] : [0, up, s]);
			for (let i = 0; i < 11; i++) put(bead, [0.045, 0.075, 0.2 + 0.03 * (i % 2)], [0.012 * (i % 3 - 1), 0.06 + i * 0.083]);
			for (const s of [-1, 1]) for (let i = 0; i < 6; i++) put(bead, [0.05, 0.06, 0.2 + 0.03 * (i % 2)], [s * 0.45, 0.12 + i * 0.15]);
			for (const up of [0.28, 0.66]) { put(this.paint(d.weld < WELD / 2 ? "#6b5148" : "#66707d"), [0.8, 0.085, 0.24], [0, up]); for (const s of [-0.41, 0.41]) put(bead, [0.03, 0.1, 0.25], [s, up]); }
			this.shaken.push({ o, x: o.position.x, z: o.position.z, across, at: idx(l, d.x, d.y) });
		}
		for (const x of [...l.lifts, ...(l.pod ? [l.pod] : [])]) if (known(x)) {
			// a lit bar over the door and one down each side
			const o = this.at({ x: x.x, y: x.y + 1 }), m = this.glow(x === l.pod ? "#ffffff" : "#ffc65c");
			this.part(o, this.box, m, [0.86, 0.05, 0.05], [0, 0.97, 0.5]);
			for (const s of [-0.47, 0.47]) if (!l.lifts.some(q => q.y === x.y && q.x === x.x + Math.sign(s))) this.part(o, this.box, m, [0.035, 0.9, 0.05], [s, 0.5, 0.5]);
		}
		for (const x of l.lifts) if (known(x)) this.disc("lift" + !visible(g, x), x, !visible(g, x), c => lift(c, "#ffc65c", 1, 0));
		if (l.pod && known(l.pod)) this.disc("pod" + !visible(g, l.pod), l.pod, !visible(g, l.pod), c => lift(c, "#ffffff", 1, 0));
		for (const x of l.hatches ?? []) if (known(x)) this.disc("hatch" + !visible(g, x), x, !visible(g, x), c => lift(c, "#8fffc1", -1, 0));
		this.guides(g);
	}

	/**
	 * The engine draws its signs nearer to the eye than they are, more so from far off: at some zooms they hid the lines painted
	 * over them. So they keep out of the depth buffer and are drawn in turn instead: surfaces, then signs, then our lines.
	 */
	private signsUnder(now: number) {
		if (now < this.signsAt) return;
		this.signsAt = now + 300;
		this.scene.traverse(o => {
			this.ribs.cut(o);
			if (o.userData.propKey !== undefined && !this.props.has(o)) { this.props.add(o); this.gone(o); }
			if (o.userData.decalIndex === undefined || this.under.has(o)) return;
			this.under.add(o);
			const m = (o as THREE.Mesh).material as THREE.Material, i = Math.min(900, o.userData.decalIndex as number) / 1000;
			m.depthWrite = false; o.renderOrder = m.transparent ? i - 3 : i + 1;
		});
	}
	/** What the engine drew of the furniture. A piece that breaks is taken out of the picture; the deck need not be built again for that. */
	private props = new Set<THREE.Object3D>();
	private gone(o: THREE.Object3D) {
		if (!OURS.test(o.userData.propKey as string) || !this.level) return;
		const x = Math.round(o.position.x), y = Math.round(o.position.z), there = this.level.cover.some(c => c.x === x && c.y === y);
		for (const c of o.children) c.visible = there;
		// (the crate is nearly black, with a deep relief: beside the drawn things it looked like out of another game)
		if ((o.userData.propKey as string).startsWith("crate1")) o.traverse(q => { const m = (q as THREE.Mesh).material; for (const x of (Array.isArray(m) ? m : m ? [m] : []) as THREE.MeshStandardMaterial[]) if (x.isMeshStandardMaterial) { x.color.setScalar(CRATE.light); x.normalScale.setScalar(CRATE.relief); } });
	}
	private under = new WeakSet<THREE.Object3D>();
	private ribs = new Ribs();
	/** the black tops of pillars and slanted walls */
	private caps: THREE.Mesh = new THREE.Mesh();
	private signsAt = 0;
	/** The lines on the floor. */
	private guides(g: Game) {
		const l = g.level, strokes: Stroke[] = [], lanes = 1 + Math.max(0, ...l.stripes.map(s => s.lane)), drawn = new Set<string>();
		for (const s of l.stripes) {
			const { points, arrow } = guide(s.path, l.w, (s.lane - lanes / 2) * LANE);
			for (let i = 1; i < s.path.length; i++) {
				// (the ways to all lifts share a lane as far as they go together)
				const key = `${s.lane}:${s.path[i - 1]}>${s.path[i]}`;
				if (drawn.has(key) || !g.explored[s.path[i - 1]] || !g.explored[s.path[i]] || [s.path[i - 1], s.path[i]].some(k => low(l, k % l.w, Math.floor(k / l.w)))) continue;
				drawn.add(key);
				strokes.push({ a: points[i - 1], b: points[i], arrow: arrow[i], color: s.color });
			}
		}
		this.lines.draw(strokes, floorOf(g.deck));
	}

	/** Every frame: the cells that are watched, aimed at and walked to; what turns and bobs. */
	frame(g: Game, o: Overlay, now: number, zoom: number, film: boolean, place: (id: number, or: Pos) => Pos, open: ReadonlySet<string>) {
		this.signsUnder(now);
		// (in the film at a lift there is nothing to play: only the deck itself)
		this.cells.visible = this.rings.visible = this.through.visible = !film; this.puddles.frame(now); this.spills.frame(now);
		// (a lamp that is out for a moment does not dazzle either: the engine's own count, so both go together)
		for (const { s, effect, seed } of this.flares) { const k = Math.min(1.15, lightLevel(effect, seed, gameClock.now() / 1000)); s.visible = k > 0.12; s.scale.set(4.2 * k, 0.8 * Math.sqrt(k), 1); }
		 this.acid.frame(now); this.haze.frame(now); this.disco.frame(now); this.hits.frame(); this.necks.frame();
		const l = g.level, m = new THREE.Matrix4(), color = new THREE.Color();
		let n = 0;
		const cell = (p: Pos, hex: string, strength: number, size = 0.96) => {
			if (n >= MAX_CELLS) return;
			m.makeScale(size, 1, size).setPosition(p.x, UP + 0.01 + floorAt(l, p), p.y);
			this.cells.setMatrixAt(n, m); this.cells.setColorAt(n++, color.set(hex).multiplyScalar(strength ** 2));
		};
		for (const a of l.actors) {
			if ((a.kind !== "camera" && a.kind !== "turret") || a.state === "off" || a.stun || !visible(g, a) || (a.kind === "camera" && (g.hard ?? 1) > 1)) continue;
			const [range, arc] = [rangeOf(l, a), a.kind === "camera" ? CAMERA_ARC : TURRET_ARC];
			const [hex, strength] = a.kind === "camera" ? g.suspicion ? ["#ff9a28", 0.28] as const : ["#ffdc5a", 0.22] as const : a.ally ? ["#4ab8ff", 0.26] as const : a.state === "cool" ? ["#5aa0ff", 0.25] as const : a.state === "aim" ? ["#ff3c28", 0.36] as const : ["#ff5a3c", 0.24] as const;
			for (let y = a.y - range; y <= a.y + range; y++) for (let x = a.x - range; x <= a.x + range; x++) {
				const q = { x, y };
				if (inside(l, x, y) && g.explored[idx(l, x, y)] && !opaque(l, x, y) && !same(q, a) && Math.hypot(x - a.x, y - a.y) <= range && inCone(a, a.dir, q, arc) && sees(l, a, q)) cell(q, hex, strength);
			}
		}
		// (what burns lights the floor round it)
		for (const q of [...(l.pools ?? []).filter(q => q.fire), ...l.cover.filter(c => c.lit || c.over)]) if (visible(g, q)) for (let dy = -1; dy <= 1; dy++) for (let dx = -1; dx <= 1; dx++) if (tile(l, q.x + dx, q.y + dy) !== WALL) cell({ x: q.x + dx, y: q.y + dy }, "#ff7a24", (dx || dy ? 0.13 : 0.3) + 0.03 * Math.sin(now / 90 + q.x * 2 + q.y * 3), 1);
		// (what two of them reach is marked once, or it would shine so bright that nothing is seen under it)
		const marked = new Set<number>();
		for (const q of danger(g)) if (!q.fire && !q.acid && !marked.has(idx(l, q.x, q.y))) { marked.add(idx(l, q.x, q.y)); cell(q, "#ff3c28", 0.6 + 0.05 * Math.sin(now / 160)); }
		for (const d of l.doors) if (d.lock && g.explored[idx(l, d.x, d.y)]) cell(d, COLOR_HEX[d.lock], 0.75);
		for (const q of o.route) cell(q, "#ffffff", 0.7, 0.3);
		for (const m of l.mines ?? []) for (let y = m.y - 1; y <= m.y + 1; y++) for (let x = m.x - 1; x <= m.x + 1; x++) if (tile(l, x, y) !== WALL && g.explored[idx(l, x, y)]) cell({ x, y }, armed(g, m) ? "#ffc65c" : "#8d9ab0", 0.22);
		for (const m of l.live ?? []) if (m.t > 1) for (let y = m.y - 1; y <= m.y + 1; y++) for (let x = m.x - 1; x <= m.x + 1; x++) if (tile(l, x, y) !== WALL && g.explored[idx(l, x, y)]) cell({ x, y }, "#ff7a28", 0.4);
		if (o.shot?.ok) for (const q of o.shot.cells) cell(q, "#ffd23d", 0.4);
		// (where fuel would run)
		if (o.shot?.ok) for (const q of o.shot.wet ?? []) cell(q, "#ffa21a", 0.5, 0.8);
		if (o.at && inside(l, o.at.x, o.at.y) && !l.actors.some(a => a.kind === "camera" && same(a, o.at!) && visible(g, a))) cell(o.at, o.aiming ? "#ffdd55" : "#ffffff", 0.25);
		this.cells.count = n; this.cells.instanceMatrix.needsUpdate = true;
		if (this.cells.instanceColor) this.cells.instanceColor.needsUpdate = true;
		// who is who: a ring at the feet, red for enemies
		let r = 0, t = 0;
		const behind = (p: Pos, hex: string) => { if (t >= 64 || !this.shaded.has(idx(l, p.x, p.y))) return; m.makeTranslation(p.x, UP + 0.02 + floorAt(l, p), p.y); this.through.setMatrixAt(t, m); this.through.setColorAt(t++, color.set(hex)); };
		const ring = (p: Pos, hex: string, id: number) => { behind(p, hex); if (r >= 64) return; const at = place(id, p); m.makeTranslation(at.x, UP + 0.02 + floorAt(l, p), at.y); this.rings.setMatrixAt(r, m); this.rings.setColorAt(r++, color.set(hex)); };
		ring(g.p, "#7fe3ff", 0);
		for (const a of l.actors) if (a.kind !== "camera" && a.kind !== "egg" && !a.down && visible(g, a) && (this.marks || a.ally)) ring(a, a.ally ? "#4ab8ff" : a.kind === "cleaner" || a.still ? "#7fae8c" : a.stun ? "#8dc8ff" : a.state === "off" ? "#5c6675" : a.elite ? "#ffc23c" : a.state === "idle" && a.kind !== "turret" ? "#a8402c" : "#ff5a3c", a.id);
		this.through.count = t; this.through.instanceMatrix.needsUpdate = true; if (this.through.instanceColor) this.through.instanceColor.needsUpdate = true;
		this.rings.count = r; this.rings.instanceMatrix.needsUpdate = true; if (this.rings.instanceColor) this.rings.instanceColor.needsUpdate = true;
		this.fumes.frame(now); this.rain.frame(now); this.crane.frame(now);
		this.water.frame(now, zoom * Math.min(devicePixelRatio || 1, 2)); this.spray.frame(now, zoom * Math.min(devicePixelRatio || 1, 2));
		this.dust.frame(now, zoom * Math.min(devicePixelRatio || 1, 2));
		this.blasts.frame(now, zoom * Math.min(devicePixelRatio || 1, 2)); this.heat.frame(this.scene, now, this.blasts.air);
		this.shades.frame(now, open); this.bay.frame(now);
		this.fire.frame(now, zoom * Math.min(devicePixelRatio || 1, 2));
		for (const p of this.pulse) p.position.y = p.userData.up + 0.05 * Math.sin(now / 330);
		for (const s of this.shaken) { const t = now - (this.struck.get(s.at) ?? -1e9), k = t < 420 ? 0.06 * Math.exp(-t / 130) * Math.sin(t / 13) : 0; s.o.position.set(s.x + (s.across ? 0 : k), s.o.position.y, s.z + (s.across ? k : 0)); }
		for (const b of this.boards) b.o.visible = b.on === (now % (b.slow ? 1600 : 1000) < (b.slow ? 1200 : 640));
		for (const { id, fire } of this.guns) { const t = this.salvos.get(id)?.find(t => now >= t && now < t + 85); fire(t === undefined ? 0 : now < t + 45 ? 1 : 2); }
		for (const { o: head, yaw, show } of this.turning) {
			const d = Math.atan2(Math.sin(yaw - head.rotation.y), Math.cos(yaw - head.rotation.y));
			if (Math.abs(d) < 0.01) continue;
			head.rotation.y += d * 0.2; show(facing(head.rotation.y));
			this.yaws.set(head.userData.id as number, head.rotation.y);
		}
		for (const [id, cone] of this.cones) {
			const a = l.actors.find(a => a.id === id), on = !film && !!a && a.state !== "off" && visible(g, a);
			cone.frame(-(this.yaws.get(id) ?? 0), g.alarm ? "#ff4a30" : g.suspicion ? "#ff9a28" : "#ffd870", on ? (g.suspicion ? 0.55 : 0.5) * ((g.hard ?? 1) < 2 ? l.dark ? 0.6 : 1 : l.dark && !g.suspicion ? g.choir ? 0.07 : 0.12 : 0.28) : 0, now, Math.max(2, zoom * 0.07) * Math.min(devicePixelRatio || 1, 2));
		}
	}

	dispose() {
		this.shades.dispose(); this.doorLamps.dispose(); this.bay.dispose(); this.ships.dispose(); this.hits.dispose(); this.necks.dispose(); this.floorMarks.dispose(); this.tiles.dispose(); this.scene.remove(this.root); this.fire.dispose(); this.fumes.dispose(); this.crane.dispose(); this.water.dispose(); this.spray.dispose(); this.rain.dispose();
		this.lines.dispose(); this.furniture.dispose(); this.puddles.dispose(); this.spills.dispose(); this.acid.dispose(); this.haze.dispose(); this.screens.dispose(); this.disco.dispose(); this.dust.dispose(); this.blasts.dispose(); this.heat.dispose(); this.ribs.dispose(); this.caps.geometry.dispose();
		for (const cone of this.cones.values()) cone.dispose();
		for (const m of [...this.kinds.values(), ...this.lit.values()]) { (m as THREE.MeshBasicMaterial).map?.dispose(); m.dispose(); }
		for (const m of [this.cells, this.rings, this.through]) { (m.material as THREE.Material).dispose(); m.geometry.dispose(); m.dispose(); }
		for (const t of this.pictures) t.dispose(); for (const o of this.views.values()) o.dispose();
		this.box.dispose(); this.ball.dispose(); this.can.dispose(); this.sheet.dispose(); this.flat.dispose();
	}
}
