import * as THREE from "three";
import type { Pos } from "../core/types.ts";

/**
 * The guide lines as old floor paint. A thin sheet lies over the floor, and each of its pixels looks up (in the floor's
 * own depth map) where the line of sight really meets the floor under it: the paint is there, so it follows the plates
 * and does not hover. Deep gaps and the holes of a grate get none, raised edges and trodden patches have lost theirs.
 */
export interface Stroke { a: Pos; b: Pos; arrow: boolean; color: string }

/** The engine's floors stand out this far (its FLOOR_BASE_DEPTH), and the sheet lies just above. */
const DEPTH = 0.04, SHEET = DEPTH + 0.004;
export const LINE = 0.13;
/** Below the first there is a gap and no paint, above the second all of it. (The tread plate lies lower than the other floors.) */
const GAP: Record<string, [number, number]> = { floor2: [0.17, 0.25] };
const PAD = 0.08;

const VERTEX_HEAD = `
attribute vec4 aEnds;
attribute vec4 aPaint;
varying vec4 vEnds;
varying vec4 vPaint;
varying vec3 vSheet;`;
const VERTEX = `
vec2 along = aEnds.zw - aEnds.xy;
float len = max(length(along), 1e-4);
along /= len;
vec2 spot = (aEnds.xy + aEnds.zw) * 0.5 + along * position.x * (len + ${(LINE + 2 * PAD).toFixed(3)}) + vec2(-along.y, along.x) * position.z * ${(LINE + 2 * PAD).toFixed(3)};
vec3 transformed = vec3(spot.x, ${SHEET.toFixed(4)}, spot.y);
vEnds = aEnds; vPaint = aPaint; vSheet = transformed;`;

const FRAGMENT_HEAD = `
uniform sampler2D uFloorDepth, uFloorNormal;
uniform vec2 uGap; uniform float uBumps;
varying vec4 vEnds;
varying vec4 vPaint;
varying vec3 vSheet;
float hash21(vec2 p) { p = fract(p * vec2(123.34, 456.21)); p += dot(p, p + 45.32); return fract(p.x * p.y); }
float patches(vec2 p) {
	vec2 i = floor(p), f = fract(p); f = f * f * (3.0 - 2.0 * f);
	return mix(mix(hash21(i), hash21(i + vec2(1.0, 0.0)), f.x), mix(hash21(i + vec2(0.0, 1.0)), hash21(i + vec2(1.0, 1.0)), f.x), f.y);
}
// (each cell shows the whole picture, its top to the north)
vec2 floorUv(vec2 p) { return vec2(p.x + 0.5, 0.5 - p.y); }`;
const FRAGMENT = `#include <map_fragment>
vec2 fpQ = vSheet.xz;
vec3 fpSight = normalize(vSheet - cameraPosition);
vec2 fpSlide = fpSight.xz / max(0.12, -fpSight.y);
float fpHigh = 0.0;
for (int i = 0; i < 3; i++) {
	fpHigh = texture2D(uFloorDepth, floorUv(fpQ)).r;
	fpQ = vSheet.xz + fpSlide * (${SHEET.toFixed(4)} - fpHigh * uBumps);
}
vec2 fpFloorAt = floorUv(fpQ);
float fpAround = textureLod(uFloorDepth, fpFloorAt, 4.0).r;
// (the floor is pixel art of 256 to a cell: close up the paint's edges and wear keep to its pixels, far off they blend)
float fpPixel = max(length(fwidth(vSheet.xz)), 1e-5), fpSoft = max(fpPixel, 0.003);
vec2 fpS = fpPixel < 1.0 / 256.0 ? (floor(fpQ * 256.0) + 0.5) / 256.0 : fpQ;
vec2 fpRun = vEnds.zw - vEnds.xy;
float fpRuns = max(length(fpRun), 1e-4);
fpRun /= fpRuns;
float fpFar = dot(fpS - vEnds.xy, fpRun), fpSide = dot(fpS - vEnds.xy, vec2(-fpRun.y, fpRun.x));
// how far inside the stroke: its ends are round, so bends have no corners sticking out
float fpInner = ${(LINE / 2).toFixed(4)} - length(vec2(max(0.0, max(-fpFar, fpFar - fpRuns)), fpSide));
float fpSign = 0.0;
if (vPaint.w > 0.5) {
	// the gap shaped like ">"
	float fpG = fpFar - fpRuns * 0.5 - (0.06 - abs(fpSide) * ${(0.15 / (LINE / 2)).toFixed(4)});
	fpInner = min(fpInner, max(-fpG, fpG - 0.26) * 0.4);
	fpSign = 1.0 - smoothstep(0.22, 0.38, abs(fpG - 0.13));
}
float fpBroad = patches(fpS * 2.3 + 7.0), fpMid = patches(fpS * 9.0), fpFine = patches(fpS * 46.0);
// chipped edges, here and there deeper
fpInner -= 0.013 * smoothstep(0.45, 0.9, fpMid) + 0.007 * fpFine;
float fpPaint = smoothstep(-fpSoft, fpSoft, fpInner);
// none in the gaps between the plates, nor through a grate
fpPaint *= smoothstep(uGap.x, uGap.y, fpHigh);
// rubbed off what stands out: rims, bolt heads
fpPaint *= 1.0 - 0.8 * smoothstep(0.1, 0.26, fpHigh - fpAround) * smoothstep(0.15, 0.55, fpFine + 0.3 * fpMid);
// trodden patches, thin at first and then gone
float fpWorn = 0.6 * fpBroad + 0.28 * fpMid + 0.12 * fpFine;
// (less about the ">": it must not be taken for one more bare patch)
fpPaint *= 1.0 - 0.8 * (1.0 - 0.8 * fpSign) * smoothstep(0.62, 0.78, fpWorn);
fpPaint *= 1.0 - 0.75 * step(0.93, hash21(floor(fpS * 128.0))) * smoothstep(0.35, 0.6, fpWorn) * smoothstep(1.0 / 60.0, 1.0 / 200.0, fpPixel);
if (fpPaint < 0.01) discard;
diffuseColor = vec4(vPaint.rgb * (0.6 + 0.22 * fpMid), 0.95 * fpPaint);
// (a little light of its own: the way has to be readable in a dark room too)
totalEmissiveRadiance = vPaint.rgb * 0.22;`;
// the floor's own bumps, so lamps glint on the paint as they do beside it
const NORMAL = `vec3 fpBump = texture2D(uFloorNormal, fpFloorAt).xyz * 2.0 - 1.0;
normal = normalize(mat3(viewMatrix) * vec3(fpBump.x, fpBump.z, -fpBump.y));`;

export class FloorPaint {
	readonly mesh: THREE.Mesh<THREE.InstancedBufferGeometry, THREE.MeshStandardMaterial>;
	private uniforms = { uFloorDepth: { value: null as THREE.Texture | null }, uFloorNormal: { value: null as THREE.Texture | null }, uGap: { value: new THREE.Vector2() }, uBumps: { value: 0 } };
	set relief(on: boolean) { this.uniforms.uBumps.value = on ? DEPTH : 0; }
	private set = "";

	constructor(light: (m: THREE.Material) => void) {
		const g = new THREE.InstancedBufferGeometry();
		g.setAttribute("position", new THREE.Float32BufferAttribute([-0.5, 0, -0.5, 0.5, 0, -0.5, 0.5, 0, 0.5, -0.5, 0, 0.5], 3));
		g.setAttribute("normal", new THREE.Float32BufferAttribute([0, 1, 0, 0, 1, 0, 0, 1, 0, 0, 1, 0], 3));
		g.setIndex([0, 2, 1, 0, 3, 2]);
		g.instanceCount = 0;
		const m = new THREE.MeshStandardMaterial({ roughness: 0.62, metalness: 0.05, transparent: true, depthWrite: false });
		m.customProgramCacheKey = () => "voidrogue-floor-paint";
		m.onBeforeCompile = shader => {
			Object.assign(shader.uniforms, this.uniforms);
			shader.vertexShader = shader.vertexShader.replace("#include <common>", "#include <common>" + VERTEX_HEAD).replace("#include <begin_vertex>", VERTEX);
			shader.fragmentShader = shader.fragmentShader.replace("#include <common>", "#include <common>" + FRAGMENT_HEAD).replace("#include <map_fragment>", FRAGMENT).replace("#include <normal_fragment_maps>", NORMAL);
		};
		light(m);
		this.mesh = new THREE.Mesh(g, m);
		this.mesh.frustumCulled = false; this.mesh.raycast = () => {};
		// (under the marks and lights that are drawn over the floor)
		this.mesh.renderOrder = -2;
	}

	/** `floor`: the engine's texture set the deck's floor has. */
	draw(strokes: readonly Stroke[], floor: string) {
		if (floor !== this.set) {
			this.set = floor;
			this.uniforms.uGap.value.set(...GAP[floor] ?? [0.32, 0.46]);
			const load = (kind: string) => {
				const t = new THREE.TextureLoader().load(`${import.meta.env.BASE_URL}textures/${floor}/${kind}.png`);
				t.wrapS = t.wrapT = THREE.RepeatWrapping; t.magFilter = THREE.NearestFilter; t.anisotropy = 4;
				return t;
			};
			this.release();
			this.uniforms.uFloorDepth.value = load("depth"); this.uniforms.uFloorNormal.value = load("normal");
		}
		const ends = new Float32Array(strokes.length * 4), paint = new Float32Array(strokes.length * 4), c = new THREE.Color();
		strokes.forEach((s, i) => { ends.set([s.a.x, s.a.y, s.b.x, s.b.y], i * 4); c.set(s.color); paint.set([c.r, c.g, c.b, s.arrow ? 1 : 0], i * 4); });
		const g = this.mesh.geometry;
		// (made anew only when there are more: the graphics card keeps the size it was first given)
		if ((g.getAttribute("aEnds")?.count ?? 0) < strokes.length) {
			g.dispose();
			for (const name of ["aEnds", "aPaint"]) g.setAttribute(name, new THREE.InstancedBufferAttribute(new Float32Array(4 * (strokes.length + 200)), 4));
		}
		if (strokes.length) for (const [name, data] of [["aEnds", ends], ["aPaint", paint]] as const) { const a = g.getAttribute(name) as THREE.InstancedBufferAttribute; (a.array as Float32Array).set(data); a.needsUpdate = true; }
		g.instanceCount = strokes.length;
		this.mesh.visible = strokes.length > 0;
	}
	private release() { this.uniforms.uFloorDepth.value?.dispose(); this.uniforms.uFloorNormal.value?.dispose(); }
	dispose() { this.release(); this.mesh.geometry.dispose(); this.mesh.material.dispose(); }
}
