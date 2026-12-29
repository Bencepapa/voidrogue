import * as THREE from "three";
import { tile } from "../core/grid.ts";
import { WALL, type Game } from "../core/types.ts";
import { floorAt, heights } from "./level.ts";

/** Saturday night in a kitchen (gen.ts puts it there, seldom): a ball of mirrors turns, throws small lights over floor and walls, and three big ones wander through all colours. */
const BALL = 1.25, ROUND = 0.3, SPEED = 0.22;
const COLOURS = "vec3 rainbow(float h) { return clamp(abs(fract(h + vec3(0.0, 0.667, 0.333)) * 6.0 - 3.0) - 1.0, 0.0, 1.0); } float dice(vec2 p) { return fract(sin(dot(p, vec2(12.99, 78.23))) * 43758.5); }";
export class Disco {
	readonly root = new THREE.Group();
	private vis: number[] | null = null;
	private lit: THREE.Mesh<THREE.BufferGeometry, THREE.ShaderMaterial>;
	private ball: THREE.Mesh<THREE.SphereGeometry, THREE.ShaderMaterial>;
	constructor() {
		const time = { value: 0 }, at = { value: new THREE.Vector3() }, wide = { value: new THREE.Vector2(1, 1) };
		this.lit = new THREE.Mesh(new THREE.BufferGeometry(), new THREE.ShaderMaterial({
			transparent: true, depthWrite: false, toneMapped: false, blending: THREE.AdditiveBlending, side: THREE.DoubleSide, uniforms: { time, at, wide },
			vertexShader: "attribute float seen; varying vec3 vAt; varying float vSeen; void main() { vAt = position; vSeen = seen; gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0); }",
			fragmentShader: `uniform float time; uniform vec3 at; uniform vec2 wide; varying vec3 vAt; varying float vSeen; ${COLOURS}
				void main() {
					vec3 way = vAt - at; float far = length(way); way /= far;
					// what the mirrors throw: a grid on a ball that turns, each patch in the colour of the lamp it caught
					float ring = asin(clamp(way.y, -1.0, 1.0)) * 9.0, row = floor(ring), many = max(3.0, floor(30.0 * cos((row + 0.5) / 9.0)));
					float turn = (atan(way.z, way.x) / 6.28318 + 0.5) * many + time * ${SPEED.toFixed(2)} * many / 6.28318 + row * 0.37, col = floor(turn);
					vec2 in01 = abs(vec2(fract(turn), fract(ring)) - 0.5); float id = dice(vec2(mod(col, many), row));
					float patch1 = (1.0 - smoothstep(0.17, 0.3, max(in01.x, in01.y))) * step(0.35, id) * (0.35 + 0.65 * id) / (0.6 + 0.25 * far);
					vec3 sum = rainbow(id * 5.0 + time * 0.02) * patch1 * 0.6;
					// three big ones that swim about and change colour, never two in the same
					for (int i = 0; i < 3; i++) {
						float k = float(i), t = time * (0.19 + 0.035 * k) + k * 2.1;
						vec2 q = vAt.xz - at.xz - vec2(cos(t), sin(t * 1.3 + k)) * wide; float d = dot(q, q) + vAt.y * vAt.y * 0.35;
						sum += rainbow(time * 0.035 + k / 3.0) * exp(-d / 1.1) * 0.5;
					}
					gl_FragColor = vec4(sum * vSeen, 1.0);
				}` }));
		this.ball = new THREE.Mesh(new THREE.SphereGeometry(ROUND, 28, 18), new THREE.ShaderMaterial({
			toneMapped: false, uniforms: { time },
			vertexShader: "varying vec3 vN; void main() { vN = normalize(position); gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0); }",
			fragmentShader: `uniform float time; varying vec3 vN; ${COLOURS}
				void main() {
					float ring = asin(clamp(vN.y, -1.0, 1.0)) * 5.5, row = floor(ring), many = max(4.0, floor(34.0 * cos((row + 0.5) / 5.5)));
					float turn = (atan(vN.z, vN.x) / 6.28318 + 0.5) * many - time * ${SPEED.toFixed(2)} * many / 6.28318, col = floor(turn);
					vec2 in01 = abs(vec2(fract(turn), fract(ring)) - 0.5); float gap = 1.0 - smoothstep(0.38, 0.48, max(in01.x, in01.y));
					// (each small mirror flashes when it has turned to a lamp)
					float id = dice(vec2(mod(col, many), row)), flash = pow(0.5 + 0.5 * sin(time * (0.7 + id) + id * 40.0), 10.0);
					vec3 metal = mix(vec3(0.1, 0.11, 0.14), vec3(0.62, 0.66, 0.74), clamp(0.35 + 0.5 * vN.y + 0.35 * vN.z, 0.0, 1.0)) * (0.55 + 0.45 * id);
					gl_FragColor = vec4((metal + (rainbow(id * 3.0 + time * 0.05) * 0.75 + 0.35) * flash) * (0.25 + 0.75 * gap), 1.0);
				}` }));
		const cord = new THREE.Mesh(new THREE.CylinderGeometry(0.008, 0.008, 0.6, 5), new THREE.MeshBasicMaterial({ color: "#11151b" })); cord.position.y = 0.5; this.ball.add(cord);
		for (const o of [this.lit, this.ball]) { o.raycast = () => {}; this.root.add(o); }
		this.lit.frustumCulled = false; this.lit.renderOrder = 2; this.root.visible = false;
	}
	sync(g: Game) {
		const l = g.level, room = l.disco === undefined ? undefined : l.rooms[l.disco];
		if (g.vis === this.vis) return;
		this.vis = g.vis;
		if (!room) { this.root.visible = false; return; }
		const pos: number[] = [], seen: number[] = [], high = heights(l)[room.id] ?? 1, cx = room.x + (room.w - 1) / 2, cy = room.y + (room.h - 1) / 2;
		for (let y = room.y; y < room.y + room.h; y++) for (let x = room.x; x < room.x + room.w; x++) {
			const i = y * l.w + x; if (l.roomAt[i] !== room.id || tile(l, x, y) === WALL || !g.explored[i]) continue;
			const low = floorAt(l, { x, y }), face = (...q: [number, number, number][]) => { for (const k of [0, 1, 2, 0, 2, 3]) { pos.push(...q[k]); seen.push(g.vis[i] ? 1 : 0.2); } };
			face([x - 0.5, low + 0.048, y + 0.5], [x + 0.5, low + 0.048, y + 0.5], [x + 0.5, low + 0.048, y - 0.5], [x - 0.5, low + 0.048, y - 0.5]);
			for (const [dx, dy] of [[0, -1], [-1, 0], [1, 0]]) if (tile(l, x + dx, y + dy) === WALL) { const a = x + dx * 0.45, b = y + dy * 0.45, u = dy ? 0.5 : 0, v = dx ? 0.5 : 0; face([a - u, low, b - v], [a + u, low, b + v], [a + u, high, b + v], [a - u, high, b - v]); }
		}
		const o = this.lit.geometry; o.setAttribute("position", new THREE.Float32BufferAttribute(pos, 3)); o.setAttribute("seen", new THREE.Float32BufferAttribute(seen, 1));
		const u = this.lit.material.uniforms; u.at.value.set(cx, BALL, cy); u.wide.value.set(room.w * 0.36, room.h * 0.36);
		this.ball.position.set(cx, BALL, cy); this.ball.visible = !!g.vis[Math.round(cy) * l.w + Math.round(cx)]; this.root.visible = pos.length > 0;
	}
	frame(now: number) { if (this.root.visible) this.lit.material.uniforms.time.value = now / 1000 % 3600; }
	dispose() { this.lit.geometry.dispose(); this.lit.material.dispose(); this.ball.geometry.dispose(); this.ball.material.dispose(); }
}
