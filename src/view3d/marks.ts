import * as THREE from "three";
import { idx } from "../core/grid.ts";
import { HARD } from "../core/rooms.ts";
import type { Game, Level, Mark } from "../core/types.ts";
import { floorAt } from "./level.ts";

type Sort = "soot" | "crater" | "chips";
/** What is not of metal. */
const STUFF: Record<string, string> = { tank: "#a8d8d0", plant: "#53683a", planter: "#53683a", crate: "#8a6a42", pallet: "#8a6a42", bench: "#7c6248", table: "#8a8f98", bed: "#a9adb5", bunk: "#8d929b" };
const N = 96;
/** The same number for the same place. */
const chance = (x: number, y: number, k: number) => { const v = Math.sin(x * 127.1 + y * 311.7 + k * 74.7) * 43758.5453; return v - Math.floor(v); };
function drawn(paint: (put: (x: number, y: number, grey: number, a: number) => void) => void): THREE.DataTexture {
	const data = new Uint8Array(N * N * 4); paint((x, y, grey, a) => { if (x < 0 || y < 0 || x >= N || y >= N) return; const i = (Math.floor(y) * N + Math.floor(x)) * 4; data[i] = data[i + 1] = data[i + 2] = grey; data[i + 3] = a; });
	const t = new THREE.DataTexture(data, N, N); t.colorSpace = THREE.SRGBColorSpace; t.magFilter = THREE.NearestFilter; t.minFilter = THREE.LinearFilter; t.needsUpdate = true; return t;
}
/** Black, with a torn edge that thins out in specks. */
const soot = () => drawn(put => { for (let y = 0; y < N; y++) for (let x = 0; x < N; x++) {
	const dx = (x + 0.5) / N * 2 - 1, dy = (y + 0.5) / N * 2 - 1, d = Math.hypot(dx, dy), a = Math.atan2(dy, dx), edge = 0.66 + 0.09 * Math.sin(a * 3 + 1) + 0.07 * Math.sin(a * 7 + 2.3) + 0.05 * Math.sin(a * 17), k = (edge + 0.22 - d) / 0.45 + (chance(x >> 1, y >> 1, 3) - 0.5) * 0.5;
	if (d < 1 && k > 0) put(x, y, 7 + 9 * chance(x, y, 1), Math.round(Math.min(4, Math.ceil(k * 4)) / 4 * 225));
} });
/** Splinters and flat pieces, more of them toward the middle. */
const chips = () => drawn(put => { for (let i = 0; i < 46; i++) {
	const a = chance(i, 1, 1) * 6.3, far = chance(i, 2, 1) ** 0.8 * 0.44 * N, cx = N / 2 + Math.cos(a) * far, cy = N / 2 + Math.sin(a) * far, turn = chance(i, 3, 1) * 6.3, long = 1.5 + chance(i, 4, 1) * (i < 12 ? 8 : 3.5), wide = 0.8 + chance(i, 5, 1) * (i < 12 ? 3 : 1.4), grey = 110 + 145 * chance(i, 6, 1);
	for (let y = -9; y <= 9; y++) for (let x = -9; x <= 9; x++) { const u = x * Math.cos(turn) + y * Math.sin(turn), v = -x * Math.sin(turn) + y * Math.cos(turn); if (Math.abs(u) <= long && Math.abs(v) <= wide) put(cx + x, cy + y, v < -wide + 1 ? grey : grey * 0.7, 255); else if (Math.abs(u - 1) <= long && Math.abs(v - 1) <= wide) put(cx + x, cy + y, 10, 130); }
} });

/** What fire and force have left on the floor (Level.marks), lit like the floor itself. */
export class Marks {
	readonly root = new THREE.Group();
	private sorts = {} as Record<Sort, THREE.Mesh<THREE.BufferGeometry, THREE.MeshStandardMaterial>>;
	private maps: THREE.Texture[] = [];
	private key = "";
	constructor(lit: (m: THREE.Material, relief: THREE.Texture) => void) {
		const flat = new THREE.DataTexture(new Uint8Array([128, 128, 255, 255]), 1, 1); flat.needsUpdate = true;
		const load = (name: string, color: boolean) => { const t = new THREE.TextureLoader().load(`${import.meta.env.BASE_URL}decals/scorch/${name}.png`); t.magFilter = THREE.NearestFilter; if (color) t.colorSpace = THREE.SRGBColorSpace; return t; };
		([["soot", soot(), flat], ["crater", load("diffuse", true), load("normal", false)], ["chips", chips(), flat]] as [Sort, THREE.Texture, THREE.Texture][]).forEach(([sort, map, relief], i) => {
			const m = new THREE.MeshStandardMaterial({ map, vertexColors: true, transparent: true, depthWrite: false, roughness: 0.9, metalness: 0, polygonOffset: true, polygonOffsetFactor: -1, polygonOffsetUnits: -2 }); lit(m, relief);
			const o = this.sorts[sort] = new THREE.Mesh(new THREE.BufferGeometry(), m); o.renderOrder = 0.2 + i * 0.1; o.frustumCulled = false; o.raycast = () => {}; this.root.add(o); this.maps.push(map, relief);
		});
	}
	sync(g: Game) {
		const l = g.level, all: Mark[] = [...(l.marks ?? []), ...(l.remains ?? []).filter(r => r.kind === "scorch" && !l.marks?.some(m => m.x === r.x && m.y === r.y)).map(r => ({ x: r.x, y: r.y, kind: "burn" as const, size: 1.3 }))].filter(m => g.explored[idx(l, m.x, m.y)]);
		const key = `${g.deck}|` + all.map(m => `${m.x},${m.y}${m.kind}${m.size}`).join(";"); if (key === this.key) return; this.key = key;
		this.lay(l, "soot", all.filter(m => m.kind !== "chips").map(m => ({ ...m, size: m.kind === "crater" ? m.size * 1.15 : m.size })));
		this.lay(l, "crater", all.filter(m => m.kind === "crater").map(m => ({ ...m, size: m.size * 0.8 })));
		this.lay(l, "chips", all.filter(m => m.kind === "chips"));
	}
	private lay(l: Level, sort: Sort, all: Mark[]) {
		const o = this.sorts[sort], at: number[] = [], uv: number[] = [], up: number[] = [], color: number[] = [], index: number[] = [], c = new THREE.Color();
		all.forEach((m, i) => {
			const turn = chance(m.x, m.y, 5) * Math.PI * 2, y = floorAt(l, m) + 0.04, r = m.size / 2; c.set(sort !== "chips" ? "#ffffff" : STUFF[m.of ?? ""] ?? (HARD.has(m.of!) ? "#7b8490" : "#8f8a80"));
			for (const [u, v] of [[-1, -1], [1, -1], [1, 1], [-1, 1]]) { at.push(m.x + (u * Math.cos(turn) - v * Math.sin(turn)) * r, y, m.y + (u * Math.sin(turn) + v * Math.cos(turn)) * r); uv.push((u + 1) / 2, (1 - v) / 2); up.push(0, 1, 0); color.push(c.r, c.g, c.b); }
			index.push(i * 4, i * 4 + 2, i * 4 + 1, i * 4, i * 4 + 3, i * 4 + 2);
		});
		const n = new THREE.BufferGeometry(); for (const [name, data, size] of [["position", at, 3], ["uv", uv, 2], ["normal", up, 3], ["color", color, 3]] as [string, number[], number][]) n.setAttribute(name, new THREE.Float32BufferAttribute(data, size)); n.setIndex(index);
		o.geometry.dispose(); o.geometry = n; o.visible = all.length > 0;
	}
	dispose() { for (const o of Object.values(this.sorts)) { o.geometry.dispose(); o.material.dispose(); } for (const t of this.maps) t.dispose(); }
}
