import * as THREE from "three";
import { idx, inside, tile } from "../core/grid.ts";
import { WALL, type Game } from "../core/types.ts";
import { COLOR_HEX } from "../core/gen.ts";
import { floorAt, floorOf, REMEMBERED } from "./level.ts";

/** A door that opens to you, and one the deck has shut. (A locked one has the colour of its card: so this is neither the green nor the blue of one.) */
const FREE = "#2fe6cf", SHUT = "#ff4632";
/** How far the light falls, how far before the door its middle is, how high the lamp hangs, and how far out from the leaf. */
const REACH = 0.58, BEFORE = 0.25, HIGH = 0.84, OUT = 0.13;

/**
 * Where the lamps of the deck are out, each door keeps a small one of its own over both its sides, and a little of it falls on
 * the leaf and the floor. Drawn and not lit: the engine has light for the eight nearest lamps only, and the red ones need them.
 */
export class DoorLamps {
	readonly group = new THREE.Group();
	private lamps = new THREE.InstancedMesh(new THREE.BoxGeometry(1, 1, 1), new THREE.MeshBasicMaterial({ fog: false }), 1);
	private light: THREE.Mesh<THREE.InstancedBufferGeometry, THREE.ShaderMaterial>;
	private set = "";
	constructor() {
		const g = new THREE.InstancedBufferGeometry();
		g.setAttribute("position", new THREE.Float32BufferAttribute([-1, 0, -1, 1, 0, -1, 1, 0, 1, -1, 0, 1, -1, 1, 0, 1, 1, 0, 1, 2, 0, -1, 2, 0], 3)); g.setIndex([0, 2, 1, 0, 3, 2, 4, 5, 6, 4, 6, 7]); g.instanceCount = 0;
		this.light = new THREE.Mesh(g, new THREE.ShaderMaterial({
			transparent: true, depthWrite: false, blending: THREE.AdditiveBlending, side: THREE.DoubleSide, uniforms: { uFloor: { value: null } },
			// (it stops at the door: the other side has a lamp of its own)
			vertexShader: `attribute vec4 aAt; attribute vec3 aColor; attribute vec4 aEnds; varying vec4 vEnds; varying vec2 vFrom, vWorld; varying vec3 vColor; varying float vUp;
				void main() { vec2 out1 = vec2(aAt.w > 1.5 ? 0.0 : aAt.w, aAt.w > 1.5 ? aAt.w - 3.0 : 0.0), side = vec2(-out1.y, out1.x); vFrom = vec2(position.x * ${REACH}, max(0.0, ${BEFORE} + position.z * ${REACH}));
					vWorld = aAt.xz + side * vFrom.x + out1 * vFrom.y; vColor = aColor; vUp = -1.0; vEnds = aEnds; float up = 0.0; if (position.y > 0.5) { vUp = position.y - 1.0; up = vUp * ${HIGH}; vFrom = vec2(position.x * 0.4, 0.0); vWorld = aAt.xz + side * vFrom.x + out1 * ${OUT - 0.01}; } gl_Position = projectionMatrix * viewMatrix * vec4(vWorld.x, aAt.y + up, vWorld.y, 1.0); }`,
			fragmentShader: `uniform sampler2D uFloor; varying vec4 vEnds; varying vec2 vFrom, vWorld; varying vec3 vColor; varying float vUp;
				void main() { if (vUp > -0.5) { float far = length(vec2(vFrom.x * 1.6, 1.0 - vUp)); gl_FragColor = vec4(vColor * 0.05 * vEnds.w * pow(max(0.0, 1.0 - far), 1.5), 1.0); return; }
					// (on the floor only: not beyond the walls beside it)
					if (vFrom.y > vEnds.z || vFrom.x < (vFrom.y < 0.5 ? -0.5 : vEnds.x) || vFrom.x > (vFrom.y < 0.5 ? 0.5 : vEnds.y)) discard;
					float k = max(0.0, 1.0 - length(vFrom - vec2(0.0, ${BEFORE})) / ${REACH}); vec3 c = texture2D(uFloor, vec2(vWorld.x + 0.5, 0.5 - vWorld.y)).rgb;
					gl_FragColor = vec4(vColor * (c * 0.95 + 0.009) * k * k * (3.0 - 2.0 * k), 1.0); }` }));
		this.light.renderOrder = -1; this.light.frustumCulled = this.lamps.frustumCulled = false; this.light.raycast = this.lamps.raycast = () => {};
		this.group.add(this.light);
	}
	sync(g: Game) {
		const l = g.level; this.group.visible = !!l.dark; if (!l.dark) return;
		const floor = floorOf(g.deck);
		if (floor !== this.set) {
			this.set = floor; const t = new THREE.TextureLoader().load(`${import.meta.env.BASE_URL}textures/${floor}/diffuse.png`), u = this.light.material.uniforms.uFloor;
			t.wrapS = t.wrapT = THREE.RepeatWrapping; t.colorSpace = THREE.SRGBColorSpace; t.anisotropy = 4; u.value?.dispose(); u.value = t;
		}
		const at: number[] = [], ends: number[] = [], colors: number[] = [], c = new THREE.Color(), m = new THREE.Matrix4(), boxes: [THREE.Matrix4, THREE.Color][] = [];
		for (const d of l.doors) {
			const across = !(tile(l, d.x - 1, d.y) === WALL && tile(l, d.x + 1, d.y) === WALL), i = idx(l, d.x, d.y);
			if (!g.explored[i]) continue;
			for (const s of [-1, 1]) {
				const x = d.x + (across ? s : 0), y = d.y + (across ? 0 : s);
				// (nothing on the side you have not seen yet)
				if (!inside(l, x, y) || !g.explored[idx(l, x, y)]) continue;
				c.set(d.sealed ? SHUT : d.lock ? COLOR_HEX[d.lock] : FREE).multiplyScalar(g.vis[i] || g.vis[idx(l, x, y)] ? 1 : REMEMBERED / 255);
				at.push(d.x, floorAt(l, d) + 0.046, d.y, across ? s : 3 + s); colors.push(c.r, c.g, c.b);
				// (the shader's own sides: "side" there is the way out turned a quarter)
				const [ox, oy] = across ? [s, 0] : [0, s], lit = (q: number, f: number) => { const X = d.x - oy * q + ox * f, Y = d.y + ox * q + oy * f; return inside(l, X, Y) && tile(l, X, Y) !== WALL && !!g.explored[idx(l, X, Y)]; };
				ends.push(lit(-1, 1) ? -2 : -0.5, lit(1, 1) ? 2 : 0.5, lit(0, 2) ? 3 : 1.5, +!d.open);
				boxes.push([m.clone().makeScale(across ? 0.03 : 0.2, 0.045, across ? 0.2 : 0.03).setPosition(d.x + (across ? s * OUT : 0), floorAt(l, d) + HIGH, d.y + (across ? 0 : s * OUT)), c.clone()]);
			}
		}
		const f = this.light.geometry; f.dispose(); f.setAttribute("aAt", new THREE.InstancedBufferAttribute(new Float32Array(at), 4)); f.setAttribute("aColor", new THREE.InstancedBufferAttribute(new Float32Array(colors), 3)); f.setAttribute("aEnds", new THREE.InstancedBufferAttribute(new Float32Array(ends), 4)); f.instanceCount = boxes.length; this.light.visible = boxes.length > 0;
		if (this.lamps.instanceMatrix.count < boxes.length || !this.lamps.parent) {
			const old = this.lamps; this.lamps = new THREE.InstancedMesh(old.geometry, old.material, l.doors.length * 2); this.lamps.frustumCulled = false; this.lamps.raycast = () => {}; old.removeFromParent(); old.dispose(); this.group.add(this.lamps);
		}
		boxes.forEach(([at, color], i) => { this.lamps.setMatrixAt(i, at); this.lamps.setColorAt(i, color); });
		this.lamps.count = boxes.length; this.lamps.instanceMatrix.needsUpdate = true; if (this.lamps.instanceColor) this.lamps.instanceColor.needsUpdate = true;
	}
	dispose() { this.light.material.uniforms.uFloor.value?.dispose(); this.light.geometry.dispose(); this.light.material.dispose(); this.lamps.geometry.dispose(); (this.lamps.material as THREE.Material).dispose(); this.lamps.dispose(); }
}
