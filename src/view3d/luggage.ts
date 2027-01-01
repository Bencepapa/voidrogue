import * as THREE from "three";
import type { Game, Level, Pos } from "../core/types.ts";
import { floorAt } from "./level.ts";

const CLOTH = ["#6d4a2c", "#23262c", "#7b2f2a", "#8a6238", "#2b5a60", "#1b1d22", "#54402f"], box = new THREE.BoxGeometry(1, 1, 1);
const lot = (q: Pos, k: number) => ((((q.x * 73856093) ^ (q.y * 19349663) ^ (k * 83492791)) >>> 0) % 997) / 997;
/** A suitcase, as it stands on the floor: a block of cloth or leather, two straps and a white handle. Which one, its place says. */
export function suitcase(q: Pos, paint: (color: string) => THREE.Material): THREE.Group {
	const o = new THREE.Group(), w = 0.3 + 0.12 * lot(q, 1), h = 0.22 + 0.12 * lot(q, 2), d = 0.13 + 0.05 * lot(q, 3);
	const add = (color: string, size: [number, number, number], at: [number, number, number]) => { const m = new THREE.Mesh(box, paint(color)); m.scale.set(...size); m.position.set(...at); o.add(m); };
	add(CLOTH[Math.abs(q.x + q.y * 3) % CLOTH.length], [w, h, d], [0, h / 2 + 0.01, 0]); for (const s of [-1, 1]) add("#15171a", [0.025, h + 0.01, d + 0.012], [s * w * 0.3, h / 2 + 0.01, 0]);
	for (const s of [-1, 1]) add("#e6e8ea", [0.022, 0.05, 0.03], [s * 0.06, h + 0.03, 0]); add("#e6e8ea", [0.142, 0.022, 0.03], [0, h + 0.062, 0]);
	return o;
}
/** The suitcases of a deck. They stand beside who has packed them, so a little off the middle of the cell. */
export class Luggage {
	readonly root = new THREE.Group(); private key = ""; private tiles: Level["tiles"] | null = null; private paint: (color: string) => THREE.Material;
	constructor(paint: (color: string) => THREE.Material) { this.paint = paint; }
	sync(g: Game) {
		const l = g.level, all = (l.remains ?? []).filter(q => q.kind === "case" && g.explored[q.y * l.w + q.x]), key = all.map(q => `${q.x},${q.y}`).join(";"); if (key === this.key && l.tiles === this.tiles) return;
		this.key = key; this.tiles = l.tiles; this.root.clear();
		for (const q of all) { const o = suitcase(q, this.paint); o.position.set(q.x + 0.06 * (lot(q, 4) - 0.5), floorAt(l, q), q.y + 0.34); o.rotation.y = (lot(q, 5) - 0.5) * 0.7; this.root.add(o); }
	}
}
