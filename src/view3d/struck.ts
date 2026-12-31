import * as THREE from "three";
import type { Game } from "../core/types.ts";
import { gameClock } from "@engine/game/clock";

const LASTS = 420, BLOOD = 1, SHIELD = 0;
interface One { at: number; kind: number; color: string }
/** What stopped the shot: the shield lights up round the hero in its own colour, or he himself goes red for a moment. A second picture of him, right before the engine's. */
export class Struck {
	private readonly scene: THREE.Scene;
	private readonly id: number;
	private hero: THREE.Mesh | null = null;
	private mesh: THREE.Mesh<THREE.BufferGeometry, THREE.ShaderMaterial>;
	private seen: unknown = null;
	private all: One[] = [];
	private none = new THREE.BufferGeometry();
	constructor(scene: THREE.Scene, id: number) {
		this.scene = scene; this.id = id;
		this.mesh = new THREE.Mesh(this.none, new THREE.ShaderMaterial({
			transparent: true, depthWrite: false, toneMapped: false, side: THREE.DoubleSide, polygonOffset: true, polygonOffsetFactor: -2, polygonOffsetUnits: -8,
			uniforms: { map: { value: null }, texel: { value: new THREE.Vector2(1, 1) }, color: { value: new THREE.Color() }, blood: { value: 0 }, k: { value: 0 } },
			vertexShader: "varying vec2 vAt; void main() { vAt = uv; gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0); }",
			fragmentShader: `uniform sampler2D map; uniform vec2 texel; uniform vec3 color; uniform float blood, k; varying vec2 vAt;
				float on(vec2 d) { return step(0.5, texture2D(map, vAt + d * texel).a); }
				void main() {
					float in0 = on(vec2(0.0)), near = 0.0, far = 0.0;
					for (int i = 0; i < 8; i++) { float a = float(i) * 0.7854; vec2 d = vec2(cos(a), sin(a)); near = max(near, on(d * 3.0)); far = max(far, on(d * 7.0)); }
					float rim = (1.0 - in0) * (near + 0.45 * (far - near)), a = blood > 0.5 ? in0 * 0.78 : rim + in0 * 0.22;
					gl_FragColor = vec4(color, a * k); if (gl_FragColor.a < 0.01) discard;
				}` }));
		this.mesh.renderOrder = 7; this.mesh.frustumCulled = false; this.mesh.raycast = () => {}; this.mesh.visible = false;
	}
	sync(g: Game) {
		if (g.events === this.seen) return;
		const first = this.seen === null; this.seen = g.events; if (first) return;
		const p = g.p, now = gameClock.now();
		for (const e of g.events) if (e.type === "float" && e.at.x === p.x && e.at.y === p.y && /^-\d/.test(e.text)) {
			if (e.tone === "shield") this.all.push({ at: now + e.delay, kind: SHIELD, color: p.on.includes("aegis") ? "#8ab8ff" : p.shield > p.maxShield ? "#d6fbff" : "#5fe3f2" });
			else if (e.tone === "hurt") this.all.push({ at: now + e.delay, kind: BLOOD, color: "#ff2a2a" });
		}
	}
	frame() {
		const now = gameClock.now(); this.all = this.all.filter(q => now < q.at + LASTS);
		const q = this.all.filter(q => now >= q.at).at(-1), o = this.mesh; o.visible = false;
		if (!q) return;
		if (!this.hero?.parent) { this.hero = null; this.scene.traverse(c => { if (c.userData.actorId === this.id && (c as THREE.Mesh).isMesh) this.hero = c as THREE.Mesh; }); }
		const hero = this.hero, m = hero?.material as THREE.MeshStandardMaterial | undefined, image = m?.map?.image as { width: number; height: number } | undefined;
		if (!hero || !image?.width) return;
		if (o.parent !== hero) hero.add(o);
		const u = o.material.uniforms, t = (now - q.at) / LASTS;
		o.geometry = hero.geometry; u.map.value = m!.map; u.texel.value.set(1 / image.width, 1 / image.height); u.color.value.set(q.color); u.blood.value = q.kind; u.k.value = Math.min(1, t * 12) * (1 - t) ** 1.3; o.visible = true;
	}
	dispose() { this.mesh.removeFromParent(); this.mesh.material.dispose(); this.none.dispose(); }
}
