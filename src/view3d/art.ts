import * as THREE from "three";
import type { Light } from "./scene.ts";
import { AT, MODEL, SIZE, type Part } from "./atlas.ts";

/** The drawn pictures (public/art, put together by tools/atlas.py), and how a piece of furniture is folded out of its three views. */
const files = new Map<string, THREE.Texture>();
function file(name: string): THREE.Texture {
	let t = files.get(name);
	if (!t) { files.set(name, t = new THREE.TextureLoader().load(`${import.meta.env.BASE_URL}art/${name}.png`)); t.magFilter = THREE.NearestFilter; t.anisotropy = 4; if (name === "color" || name === "glow") t.colorSpace = THREE.SRGBColorSpace; }
	return t;
}
export function artMaterial(light: Light, more: { color?: string; own?: number; shines?: boolean } = {}): THREE.MeshStandardMaterial {
	const { color = "#ffffff", own = 0, shines = true } = more;
	// (`own`: a little light of its own for what must be seen; else only its lamps and screens shine)
	const m = new THREE.MeshStandardMaterial({ map: file("color"), color, vertexColors: true, roughness: 0.8, metalness: 1, roughnessMap: file("surface"), metalnessMap: file("surface"), emissive: shines ? color : "#000000", emissiveMap: file(own ? "color" : "glow"), emissiveIntensity: own || 1.1, alphaTest: 0.5, side: THREE.DoubleSide });
	light(m, 1.7, file("normal"));
	return m;
}
/** Tiles in a pixel of the atlas, for what is no furniture. */
const STANDS: Record<string, number> = { swivel: 0.0083, stool: 0.0066, wheelchair: 0.0103, barrel: 0.0074, lantern: 0.0046, seedlings: 0.0044, egg: 0.0076, turret: 0.0104 };
/** How big each lies on the floor, in tiles. */
export const LIES: Record<string, number> = { bones_pile: 0.75, bones_human: 1, bones_alien: 0.8, glass_shards: 0.75, glass_tank: 0.85, debris_metal: 0.85, debris_robot: 0.8, papers: 0.8, clipboard: 0.42, casings: 0.6, bottle: 0.42, rifle: 0.8, blood_a: 1.05, blood_b: 1.05, trash: 0.65, implant: 0.32 };

type V = [number, number, number];
/** Quads that are drawn together. */
export class Sheet {
	readonly pos: number[] = []; readonly normal: number[] = []; readonly uv: number[] = []; readonly tone: number[] = []; readonly index: number[] = [];
	private n = new THREE.Matrix3(); private v = new THREE.Vector3();
	/** corners from the lower left round; u and v are parts of the picture, v from its upper edge */
	quad(m: THREE.Matrix4, corners: V[], normal: V, name: string, [u0, u1, v0, v1]: number[], tone = 1, at?: [number, number][], round?: V[]) {
		const [x, y, w, h] = AT[name], base = this.pos.length / 3, spots = at ?? [[u0, v1], [u1, v1], [u1, v0], [u0, v0]], v = this.v;
		this.n.getNormalMatrix(m);
		corners.forEach((c, i) => { v.set(...(round?.[i] ?? normal)).applyMatrix3(this.n).normalize(); const [nx, ny, nz] = v.toArray(); v.set(...c).applyMatrix4(m); this.pos.push(v.x, v.y, v.z); this.normal.push(nx, ny, nz); this.tone.push(tone, tone, tone); this.uv.push((x + spots[i][0] * w) / SIZE[0], 1 - (y + spots[i][1] * h) / SIZE[1]); });
		for (let i = 2; i < corners.length; i++) this.index.push(base, base + i - 1, base + i);
	}
	/** One picture that stands there and leans back to face the viewer, who looks down on it. Its foot is where it stands. */
	stand(m: THREE.Matrix4, name: string, turned = false, tone = 1, size = 1, upright = false) {
		const [, , w, h] = AT[name], k = STANDS[name.replace(/\d+$/, "")] * size, x = w * k / 2, up = h * k * (upright ? 0.97 : 0.83), back = upright ? 0 : h * k * 0.5, z = upright ? 0 : 0.12 * size;
		this.quad(m, [[-x, 0, z], [x, 0, z], [x, up, z - back], [-x, up, z - back]], upright ? [0, 0.3, 0.95] : [0, 0.6, 0.8], name, turned ? [1, 0, 0, 1] : [0, 1, 0, 1], tone);
	}
	lie(m: THREE.Matrix4, name: string, up = 0.012, tone = 1, size = LIES[name]) { const [, , w, h] = AT[name], x = size / 2 * w / Math.max(w, h), z = size / 2 * h / Math.max(w, h); this.quad(m, [[-x, up, z], [x, up, z], [x, up, -z], [-x, up, -z]], [0, 1, 0], name, [0, 1, 0, 1], tone); }
	/** A piece of furniture: its front is toward +z. */
	model(m: THREE.Matrix4, name: string, tone = 1) { MODEL[name].forEach((p, i) => this.part(m, name, p, tone, name === "desk" && i === SCREEN ? PLAIN : undefined)); }
	/** A black pane over the screen of a console that has been switched off. */
	blank(m: THREE.Matrix4) {
		const slope = MODEL.console.find(p => p.shape === "slope")!, [x0, x1, y0, y1, z0, z1] = slope.box, [u0, u1, v0, v1] = slope.f, up = (v: number) => (v1 - v) / (v1 - v0);
		const at = (u: number, v: number): V => [x0 + (x1 - x0) * (u - u0) / (u1 - u0), y0 + (y1 - y0) * up(v) + 0.006, z1 + (z0 - z1) * up(v) + 0.006];
		this.quad(m, [at(0.15, 0.47), at(0.85, 0.47), at(0.85, 0.13), at(0.15, 0.13)], [0, z1 - z0, y1 - y0], "console_f", [0.45, 0.46, 0.85, 0.86], 0.04);
	}
	private part(m: THREE.Matrix4, name: string, { shape, box: [x0, x1, y0, y1, z0, z1], f, s, t }: Part, tone: number, behind?: number[]) {
		const F = name + "_f", S = name + "_s", T = name + "_t", back = [f[1], f[0], f[2], f[3]], other = [s[1], s[0], s[2], s[3]], x = (x0 + x1) / 2, z = (z0 + z1) / 2;
		const front = (at: number, uv = f, n = 1) => this.quad(m, [[x0, y0, at], [x1, y0, at], [x1, y1, at], [x0, y1, at]], [0, 0, n], F, uv, tone * (behind && n < 0 ? 0.4 : 1));
		const right = (at: number, uv = s, n = 1) => this.quad(m, [[at, y0, z1], [at, y0, z0], [at, y1, z0], [at, y1, z1]], [n, 0, 0], S, uv, tone);
		const top = () => this.quad(m, [[x0, y1, z1], [x1, y1, z1], [x1, y1, z0], [x0, y1, z0]], [0, 1, 0], T, t, tone);
		if (shape === "box" || shape === "frame") { front(z1); front(z0, behind ?? f, -1); right(x1); right(x0, s, -1); if (shape === "box") top(); }
		else if (shape === "lid") top();
		else if (shape === "front") front(z1);
		else if (shape === "sides") { right(x1); right(x0, s, -1); front(z0, back, -1); }
		else if (shape === "cardz") front(z1);
		else if (shape === "cardf") front(z);
		else if (shape === "card") { front(z); right(x, other); }
		else if (shape === "slope") this.quad(m, [[x0, y0, z1], [x1, y0, z1], [x1, y1, z0], [x0, y1, z0]], [0, z1 - z0, y1 - y0], F, f, tone);
		else {
			// round: upright (a can) or lying from left to right (a drum). Each strip shows the view it looks toward
			const N = 16, mix = (a: number, b: number, k: number) => a + (b - a) * k, lying = shape === "drum", ring = [...Array(N + 1).keys()].map(i => { const a = i * 2 * Math.PI / N; return [Math.sin(a), Math.cos(a)]; });
			for (let i = 0; i < N; i++) {
				const [a, b] = [ring[i], ring[i + 1]], n: [number, number] = [(a[0] + b[0]) / 2, (a[1] + b[1]) / 2], k = (v: number) => (v + 1) / 2;
				if (lying) {
					// a and b go round the axis: [toward the front, up]
					const c = (q: number[], x: number): V => [x, mix(y0, y1, k(q[1])), mix(z0, z1, k(q[0]))], up = n[1] > 0.5;
					const v = (q: number[]) => up ? mix(t[2], t[3], k(q[0])) : mix(f[3], f[2], k(q[1]));
					this.quad(m, [c(a, x0), c(a, x1), c(b, x1), c(b, x0)], [0, n[1], n[0]], up ? T : F, f, tone, [[f[0], v(a)], [f[1], v(a)], [f[1], v(b)], [f[0], v(b)]], [a, a, b, b].map(([z, y]): V => [0, y, z]));
				} else {
					const c = (q: number[], y: number): V => [mix(x0, x1, k(q[0])), y, mix(z0, z1, k(q[1]))], side = Math.abs(n[0]) > Math.abs(n[1]);
					const u = (q: number[]) => side ? mix(s[1], s[0], k(q[1])) : mix(f[0], f[1], k(q[0]));
					this.quad(m, [c(a, y0), c(b, y0), c(b, y1), c(a, y1)], [n[0], 0, n[1]], side ? S : F, f, tone, [[u(a), f[3]], [u(b), f[3]], [u(b), f[2]], [u(a), f[2]]], [a, b, b, a].map(([x, z]): V => [x, 0, z]));
				}
			}
			const round = ring.slice(0, N);
			if (lying) for (const at of [x0, x1]) this.quad(m, round.map(([a, b]): V => [at, mix(y0, y1, (b + 1) / 2), mix(z0, z1, (a + 1) / 2)]), [at === x1 ? 1 : -1, 0, 0], S, s, tone, round.map(([a, b]) => [mix(s[1], s[0], (a + 1) / 2), mix(s[3], s[2], (b + 1) / 2)]));
			else this.quad(m, round.map(([a, b]): V => [mix(x0, x1, (a + 1) / 2), y1, mix(z0, z1, (b + 1) / 2)]), [0, 1, 0], T, t, tone, round.map(([a, b]) => [mix(t[0], t[1], (a + 1) / 2), mix(t[2], t[3], (b + 1) / 2)]));
		}
	}
	geometry(): THREE.BufferGeometry {
		const o = new THREE.BufferGeometry();
		for (const [name, data, n] of [["position", this.pos, 3], ["normal", this.normal, 3], ["uv", this.uv, 2], ["color", this.tone, 3]] as const) o.setAttribute(name, new THREE.Float32BufferAttribute(data, n));
		o.setIndex(this.index);
		return o;
	}
}
/** Of a desk: which part is its screen, and what its back shows instead of a second picture: plain grey metal, out of the front of the desk. */
const SCREEN = 2, PLAIN = [0.3, 0.7, 0.62, 0.82];
/** Somebody who looks from the floor and not from above: pictures stand upright and turn to him, and he sees the side of a thing that is his. */
export interface Eye { x: number; y: number }
export const turnTo = (eye: Eye | null, x: number, y: number) => eye ? Math.atan2(eye.x - x, eye.y - y) : 0;
/** Which way it looks as he sees it. (From above the viewer stands in the south: 4 looks at him.) */
export const seenFrom = (eye: Eye | null, x: number, y: number, dir: number) => eye ? (((dir - Math.round(Math.atan2(eye.x - x, y - eye.y) / (Math.PI / 4)) + 4) % 8) + 8) % 8 : dir;
/** One picture that stands by itself, for what moves or changes. */
const single = new Map<string, THREE.BufferGeometry>();
export function standing(name: string, turned = false, upright = false): THREE.BufferGeometry {
	const key = name + turned + upright; let o = single.get(key);
	if (!o) { const s = new Sheet(); s.stand(new THREE.Matrix4(), name, turned, 1, 1, upright); single.set(key, o = s.geometry()); }
	return o;
}
