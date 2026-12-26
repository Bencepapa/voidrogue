import * as THREE from "three";
import { CAMERA_ARC, CAMERA_RANGE } from "../core/game.ts";
import { idx, inside, sees } from "../core/grid.ts";
import type { Actor, Level } from "../core/types.ts";

/**
 * A security camera's light in the dusty air. Marched along each pixel's line of sight like the engine's own shafts
 * (sunBeams.ts there), but a wide fan that turns, and that stops at walls: it only fills the cells the lens can see.
 */

const STEPS = 18, TOP = 0.9, REACH = CAMERA_RANGE + 0.5, MOTES = 160;
const SHARED = `
uniform vec3 uLens;
uniform float uYaw, uTime;
uniform sampler2D uCells;
uniform vec2 uDeck;
// how much light is at a spot: inside the fan, under the lens, in a cell it sees
float lightAt(vec3 p) {
	vec2 to = p.xz - uLens.xz;
	float r = length(to);
	float a = atan(to.x, -to.y) - uYaw;
	a = abs(mod(a + 3.14159265, 6.2831853) - 3.14159265);
	// (the edge softer near the lens, where the angle is small in space)
	float fan = 1.0 - smoothstep(${(CAMERA_ARC - 0.1).toFixed(4)}, ${(CAMERA_ARC + 0.02).toFixed(4)}, a);
	float top = mix(uLens.y, 0.34, min(1.0, r / ${REACH.toFixed(2)})) + 0.03, low = max(0.0, uLens.y - 0.04 - r * 1.1);
	float high = smoothstep(top + 0.02, top - 0.16, p.y) * smoothstep(low - 0.06, low + 0.04, p.y);
	float open = smoothstep(0.45, 0.9, texture2D(uCells, (p.xz + 0.5) / uDeck).r);
	return fan * high * open * smoothstep(${REACH.toFixed(2)}, ${(REACH - 0.7).toFixed(2)}, r) * mix(1.5, 0.75, min(1.0, r / 5.0)) * smoothstep(0.02, 0.2, r);
}`;

const VERTEX = `
varying vec3 vWorld;
void main() { vWorld = (modelMatrix * vec4(position, 1.0)).xyz; gl_Position = projectionMatrix * viewMatrix * vec4(vWorld, 1.0); }`;
const FRAGMENT = `${SHARED}
uniform highp sampler3D uNoise;
uniform vec3 uColor;
uniform float uStrength;
varying vec3 vWorld;
void main() {
	vec3 ray = normalize(vWorld - cameraPosition);
	// the slab of air between the floor and just over the lens (the viewer is above it)
	float t0 = (${TOP.toFixed(2)} - cameraPosition.y) / ray.y, t1 = -cameraPosition.y / ray.y;
	if (ray.y > -0.02 || t0 < 0.0) discard;
	float dt = (t1 - t0) / float(${STEPS}), sum = 0.0;
	// (each pixel starts a little elsewhere: a fine grain instead of steps)
	float grain = fract(52.9829189 * fract(dot(gl_FragCoord.xy, vec2(0.06711056, 0.00583715))));
	for (int i = 0; i < ${STEPS}; i++) {
		vec3 p = cameraPosition + ray * (t0 + (float(i) + grain) * dt);
		float light = lightAt(p);
		if (light < 0.004) continue;
		float bend = texture(uNoise, p * 0.4 + vec3(uTime * 0.013, -uTime * 0.02, uTime * 0.009)).r;
		float curl = texture(uNoise, p * 0.95 + vec3(bend * 0.5) - vec3(uTime * 0.022, uTime * 0.008, -uTime * 0.016)).r;
		sum += light * (0.35 + 1.5 * smoothstep(0.3, 0.8, curl)) * dt;
	}
	gl_FragColor = vec4(uColor * sum * uStrength, 1.0);
}`;
// specks that hang in the air and glint; those outside the light are not seen
const MOTE_VERTEX = `${SHARED}
attribute vec4 aSeed;
uniform float uSize;
varying float vShine;
void main() {
	float r = sqrt(aSeed.x) * ${REACH.toFixed(2)}, a = uYaw + (aSeed.y - 0.5) * 2.0 * ${CAMERA_ARC.toFixed(4)};
	vec3 p = vec3(uLens.x + sin(a) * r, 0.06 + aSeed.z * 0.75, uLens.z - cos(a) * r);
	p += 0.08 * vec3(sin(uTime * (0.2 + aSeed.w * 0.3) + aSeed.x * 40.0), sin(uTime * 0.23 + aSeed.y * 50.0), sin(uTime * (0.2 + aSeed.z * 0.2) + aSeed.w * 60.0));
	float glint = pow(0.5 + 0.5 * sin(uTime * (0.6 + aSeed.y * 1.6) + aSeed.w * 80.0), 16.0);
	vShine = lightAt(p) * (0.25 + glint);
	gl_Position = projectionMatrix * viewMatrix * vec4(p, 1.0);
	gl_PointSize = max(1.0, uSize * 0.4 * (0.7 + 0.8 * aSeed.w));
}`;
const MOTE_FRAGMENT = `
uniform vec3 uColor;
varying float vShine;
void main() { vec2 q = gl_PointCoord * 2.0 - 1.0; float a = max(0.0, 1.0 - dot(q, q)) * vShine; if (a < 0.01) discard; gl_FragColor = vec4(mix(uColor, vec3(1.0), 0.5) * a, 1.0); }`;

let noise: THREE.Data3DTexture | null = null;
function haze() {
	if (noise) return noise;
	let seed = 12345;
	const n = 24;
	noise = new THREE.Data3DTexture(Uint8Array.from({ length: n ** 3 }, () => (seed = (seed * 1664525 + 1013904223) >>> 0) >>> 24), n, n, n);
	noise.format = THREE.RedFormat; noise.minFilter = noise.magFilter = THREE.LinearFilter; noise.wrapS = noise.wrapT = noise.wrapR = THREE.RepeatWrapping; noise.unpackAlignment = 1; noise.needsUpdate = true;
	return noise;
}

export class Cone {
	readonly root = new THREE.Group();
	private cells: THREE.DataTexture;
	private uniforms;
	private key = "";
	private level: Level;
	private a: Actor;

	constructor(level: Level, a: Actor, lens: THREE.Vector3) {
		this.level = level; this.a = a;
		this.cells = new THREE.DataTexture(new Uint8Array(level.w * level.h), level.w, level.h, THREE.RedFormat);
		this.cells.minFilter = this.cells.magFilter = THREE.LinearFilter; this.cells.unpackAlignment = 1;
		this.uniforms = {
			uLens: { value: lens }, uYaw: { value: 0 }, uTime: { value: 0 }, uCells: { value: this.cells }, uDeck: { value: new THREE.Vector2(level.w, level.h) },
			uNoise: { value: haze() }, uColor: { value: new THREE.Color() }, uStrength: { value: 0 }, uSize: { value: 3 },
		};
		const look = { uniforms: this.uniforms, transparent: true, depthWrite: false, depthTest: false, blending: THREE.AdditiveBlending };
		// (its far faces: drawn wherever the box is in the picture)
		const air = new THREE.Mesh(new THREE.BoxGeometry(2 * REACH, TOP, 2 * REACH), new THREE.ShaderMaterial({ ...look, vertexShader: VERTEX, fragmentShader: FRAGMENT, side: THREE.BackSide }));
		air.position.set(lens.x, TOP / 2, lens.z);
		const dust = new THREE.BufferGeometry(), seeds = new Float32Array(MOTES * 4);
		for (let i = 0; i < seeds.length; i++) seeds[i] = Math.random();
		dust.setAttribute("position", new THREE.BufferAttribute(new Float32Array(MOTES * 3), 3));
		dust.setAttribute("aSeed", new THREE.BufferAttribute(seeds, 4));
		const motes = new THREE.Points(dust, new THREE.ShaderMaterial({ ...look, vertexShader: MOTE_VERTEX, fragmentShader: MOTE_FRAGMENT }));
		for (const o of [air, motes]) { o.frustumCulled = false; o.raycast = () => {}; o.renderOrder = 5; this.root.add(o); }
	}

	/** After every turn: which cells the lens sees (a door may have opened), as far as you know the place. */
	look(explored: readonly number[]) {
		const l = this.level, a = this.a, data = this.cells.image.data as Uint8Array;
		let key = "";
		data.fill(0);
		for (let y = a.y - CAMERA_RANGE - 1; y <= a.y + CAMERA_RANGE + 1; y++) for (let x = a.x - CAMERA_RANGE - 1; x <= a.x + CAMERA_RANGE + 1; x++) {
			if (!inside(l, x, y) || !explored[idx(l, x, y)] || !l.tiles[idx(l, x, y)] || !sees(l, a, { x, y })) continue;
			data[idx(l, x, y)] = 255; key += idx(l, x, y) + ",";
		}
		// (the lens hangs in the wall: its own cell counts, or the light would start half a cell off)
		data[idx(l, a.x, a.y)] = 255;
		if (key !== this.key) { this.key = key; this.cells.needsUpdate = true; }
	}
	/** Every frame. `yaw`: 0 north, a quarter turn east. */
	frame(yaw: number, color: string, strength: number, now: number, size: number) {
		const u = this.uniforms;
		u.uYaw.value = yaw; u.uColor.value.set(color); u.uTime.value = (now / 1000) % 10000; u.uSize.value = size;
		u.uStrength.value += (strength - u.uStrength.value) * 0.15;
		this.root.visible = u.uStrength.value > 0.005;
	}
	dispose() {
		this.cells.dispose();
		for (const o of this.root.children as (THREE.Mesh | THREE.Points)[]) { o.geometry.dispose(); (o.material as THREE.Material).dispose(); }
	}
}
