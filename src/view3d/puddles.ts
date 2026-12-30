import * as THREE from "three";
import { idx, sees } from "../core/grid.ts";
import type { Game, Level, Pos } from "../core/types.ts";
import { deckLights, puddles, type Lamp, type Puddle } from "./air.ts";

/** Puddles that mirror the lamps near them. The engine's own mirror the ceiling, which from above is black. */

const VERTEX = `
varying vec3 vAt; varying vec2 vSpot;
void main() { vSpot = uv * 2.0 - 1.0; vec4 w = modelMatrix * vec4(position, 1.0); vAt = w.xyz; gl_Position = projectionMatrix * viewMatrix * w; }`;
const FRAGMENT = `
uniform float uTime, uSeed, uShown;
uniform vec3 uLampAt[2], uLamp[2], uTint;
varying vec3 vAt; varying vec2 vSpot;
void main() {
	// an uneven outline
	float a = atan(vSpot.y, vSpot.x), edge = 0.72 + 0.13 * sin(a * 2.0 + uSeed) + 0.09 * sin(a * 3.0 + uSeed * 2.3) + 0.05 * sin(a * 7.0 + uSeed * 4.1), d = length(vSpot) / edge;
	if (d > 1.0) discard;
	vec2 q = vAt.xz * 7.0;
	vec3 n = normalize(vec3(sin(q.x + uTime * 0.9 + sin(q.y * 0.7)) * 0.018 + sin(q.y * 2.1 - uTime * 1.3) * 0.012, 1.0, cos(q.y * 1.1 - uTime * 0.8 + sin(q.x)) * 0.018));
	vec3 look = normalize(vAt - cameraPosition), r = reflect(look, n), light = vec3(0.0);
	for (int i = 0; i < 2; i++) { float s = max(0.0, dot(r, normalize(uLampAt[i] - vAt))); light += uLamp[i] * (1.6 * pow(s, 260.0) + 0.5 * pow(s, 28.0) + 0.012); }
	// the wall behind it, upside down
	light += uTint * 0.03 * smoothstep(0.1, 0.9, 1.0 - r.y);
	float rim = smoothstep(0.86, 0.95, d) * (1.0 - smoothstep(0.95, 1.0, d));
	gl_FragColor = vec4((vec3(0.012, 0.018, 0.024) + light + uTint * rim * 0.10) * uShown, 0.55 * (1.0 - smoothstep(0.93, 1.0, d)) + min(0.36, light.g));
	#include <colorspace_fragment>
}`;

export class Puddles {
	readonly root = new THREE.Group();
	private sheet = new THREE.PlaneGeometry(1, 1).rotateX(-Math.PI / 2);
	private made: { p: Puddle; m: THREE.ShaderMaterial }[] = [];
	private level: number[] | null = null;
	private wet: unknown = null;

	sync(g: Game) {
		if (this.level !== g.level.tiles || this.wet !== g.level.wet) this.build(g.level, g.deck);
		this.made.forEach(({ p, m }, i) => { const k = idx(g.level, p.x, p.y); this.root.children[i].visible = !!g.explored[k]; m.uniforms.uShown.value = g.vis[k] ? 1 : 0.3; });
	}
	private build(l: Level, deck: number) {
		this.clear(); this.level = l.tiles; this.wet = l.wet;
		const lights = deckLights(l, deck);
		for (const p of puddles(l, deck)) {
			const near = lights.filter(q => Math.hypot(q.x - p.x, q.y - p.y) < 5 && sees(l, p, q as Pos)).sort((a, b) => Math.hypot(a.x - p.x, a.y + 1 - p.y) - Math.hypot(b.x - p.x, b.y + 1 - p.y)).slice(0, 2), get = (k: number): Lamp | undefined => near[k];
			const m = new THREE.ShaderMaterial({ vertexShader: VERTEX, fragmentShader: FRAGMENT, transparent: true, depthWrite: false, toneMapped: false, uniforms: {
				uTime: { value: 0 }, uSeed: { value: p.seed }, uShown: { value: 1 }, uTint: { value: new THREE.Color(near[0]?.color ?? "#8899aa") },
				uLampAt: { value: [0, 1].map(k => { const q = get(k); return new THREE.Vector3((q?.x ?? 0) + (q?.pos?.[0] ?? 0), q?.pos?.[1] ?? 0.9, (q?.y ?? 0) + (q?.pos?.[2] ?? 0)); }) },
				uLamp: { value: [0, 1].map(k => new THREE.Color(get(k)?.color ?? "#000000")) },
			} });
			const o = new THREE.Mesh(this.sheet, m);
			o.position.set(p.x, 0.03, p.y); o.scale.set(p.size, 1, p.size * 0.8);
			this.root.add(o); this.made.push({ p, m });
		}
	}
	frame(now: number) { for (const { m } of this.made) m.uniforms.uTime.value = now / 1000 % 1000; }
	private clear() { for (const { m } of this.made) m.dispose(); this.made = []; this.root.clear(); }
	dispose() { this.clear(); this.sheet.dispose(); }
}
