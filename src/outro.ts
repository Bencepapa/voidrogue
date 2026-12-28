import * as THREE from "three";

/** What you see when you got out: the lifeboat leaves the station, and behind it the lights go out, deck by deck, up to the last one. About sixteen seconds; then it only drifts. */
const DECKS = 7, TALL = 1.5, WIDE = [3.2, 5.6, 7, 8.2, 6.6, 4.6, 2.6];
export const OUTRO = 15;
const ease = (x: number) => { x = Math.min(1, Math.max(0, x)); return x * x * (3 - 2 * x); };

export class Outro {
	private canvas: HTMLCanvasElement; private r: THREE.WebGLRenderer; private scene = new THREE.Scene(); private cam = new THREE.PerspectiveCamera(52, 1, 0.1, 900);
	private boat = new THREE.Group(); private flame: THREE.Mesh; private glow: THREE.Sprite; private last: THREE.Sprite; private station = new THREE.Group(); private lights: THREE.MeshBasicMaterial[] = []; private beacon: THREE.Mesh;
	private raf = 0; private began = 0; private skip = 0; private still = matchMedia("(prefers-reduced-motion: reduce)").matches;
	constructor(canvas: HTMLCanvasElement) {
		this.canvas = canvas; this.r = new THREE.WebGLRenderer({ canvas, antialias: true }); this.r.setPixelRatio(Math.min(devicePixelRatio || 1, 2)); this.scene.background = new THREE.Color("#03050a");
		const chance = (i: number) => { const v = Math.sin(i * 127.1 + 3.7) * 43758.5453; return v - Math.floor(v); };
		const sun = new THREE.DirectionalLight("#ffe2bd", 2.6); sun.position.set(34, 20, 30); this.scene.add(sun, new THREE.HemisphereLight("#5f86b8", "#0b1626", 0.75));
		// stars all round
		const at: number[] = [], tint: number[] = []; for (let i = 0; i < 1400; i++) { const a = chance(i) * 6.283, h = chance(i + 0.3) * 2 - 1, q = Math.sqrt(1 - h * h), k = 0.35 + 0.65 * chance(i + 0.6); at.push(Math.cos(a) * q * 600, h * 600, Math.sin(a) * q * 600); tint.push(k, k * (i % 7 ? 1 : 0.85), k * (i % 7 ? 1 : 0.65)); }
		const g = new THREE.BufferGeometry(); g.setAttribute("position", new THREE.Float32BufferAttribute(at, 3)); g.setAttribute("color", new THREE.Float32BufferAttribute(tint, 3));
		this.scene.add(new THREE.Points(g, new THREE.PointsMaterial({ size: 1.9, sizeAttenuation: false, vertexColors: true })));
		// the planet that has only a number
		const planet = new THREE.Mesh(new THREE.SphereGeometry(150, 64, 40), new THREE.ShaderMaterial({
			uniforms: { sun: { value: sun.position.clone().normalize() } },
			vertexShader: "varying vec3 vN, vP; void main() { vN = normalize(mat3(modelMatrix) * normal); vec4 p = modelMatrix * vec4(position, 1.0); vP = p.xyz; gl_Position = projectionMatrix * viewMatrix * p; }",
			fragmentShader: `uniform vec3 sun; varying vec3 vN, vP;
				float n(vec3 p) { return fract(sin(dot(floor(p), vec3(12.99, 78.23, 37.7))) * 43758.5); }
				float s(vec3 p) { vec3 i = floor(p), f = fract(p); f = f * f * (3.0 - 2.0 * f); return mix(mix(mix(n(i), n(i + vec3(1,0,0)), f.x), mix(n(i + vec3(0,1,0)), n(i + vec3(1,1,0)), f.x), f.y), mix(mix(n(i + vec3(0,0,1)), n(i + vec3(1,0,1)), f.x), mix(n(i + vec3(0,1,1)), n(i + vec3(1,1,1)), f.x), f.y), f.z); }
				void main() { vec3 q = vN * vec3(5.0, 13.0, 5.0); float c = s(q + s(q * 1.7) * 1.6) * 0.65 + s(q * 3.1) * 0.35, day = max(0.0, dot(vN, sun)), rim = pow(1.0 - max(0.0, dot(vN, normalize(cameraPosition - vP))), 3.0);
				gl_FragColor = vec4(mix(vec3(0.05, 0.16, 0.26), vec3(0.34, 0.5, 0.58), smoothstep(0.35, 0.8, c)) * (0.03 + day) + vec3(0.25, 0.55, 0.9) * rim * (0.12 + day), 1.0);
				#include <colorspace_fragment>
				}` }));
		planet.position.set(-150, -165, -60); this.scene.add(planet);
		// the station
		const hull = [new THREE.MeshStandardMaterial({ color: "#59677a", roughness: 0.6, metalness: 0.45, flatShading: true }), new THREE.MeshStandardMaterial({ color: "#414e60", roughness: 0.7, metalness: 0.4, flatShading: true })], pane = new THREE.BoxGeometry(0.16, 0.2, 0.05), m = new THREE.Matrix4(), turn = new THREE.Quaternion(), one = new THREE.Vector3(1, 1, 1);
		for (let d = 0; d < DECKS; d++) {
			const w = WIDE[d], y = (d - 3) * TALL, body = new THREE.Mesh(new THREE.CylinderGeometry(w * 0.94, w, TALL * 0.84, 14), hull[d % 2]); body.position.y = y; this.station.add(body);
			const neck = new THREE.Mesh(new THREE.CylinderGeometry(w * 0.62, w * 0.62, TALL, 14), hull[1]); neck.position.y = y + TALL * 0.4; this.station.add(neck);
			for (let k = 0; k < 4; k++) { const a = k * 1.571 + d * 0.7, box = new THREE.Mesh(new THREE.BoxGeometry(1 + chance(d * 9 + k), TALL * 0.5, 0.9), hull[(d + 1) % 2]); box.position.set(Math.cos(a) * w, y, Math.sin(a) * w); box.rotation.y = -a; this.station.add(box); }
			const light = new THREE.MeshBasicMaterial({ color: d === 6 ? "#c78bff" : "#ffd9a0" }); this.lights.push(light);
			const n = Math.round(w * 11), rows = new THREE.InstancedMesh(pane, light, n); let used = 0;
			for (let i = 0; i < n; i++) { if (chance(d * 71 + i) < 0.42) continue; const a = i / n * 6.283; turn.setFromAxisAngle(new THREE.Vector3(0, 1, 0), Math.PI / 2 - a); m.compose(new THREE.Vector3(Math.cos(a) * (w * 0.975), y + (i % 2 ? 0.17 : -0.17), Math.sin(a) * (w * 0.975)), turn, one); rows.setMatrixAt(used++, m); }
			rows.count = used; this.station.add(rows);
		}
		const mast = new THREE.Mesh(new THREE.CylinderGeometry(0.05, 0.12, 5, 6), hull[0]); mast.position.y = 7.2; const dish = new THREE.Mesh(new THREE.SphereGeometry(1.5, 20, 8, 0, 6.283, 0, 1), new THREE.MeshStandardMaterial({ color: "#8793a5", roughness: 0.5, metalness: 0.4, side: THREE.DoubleSide })); dish.position.set(0.3, 6.6, 0); dish.rotation.set(0.5, 0, 2.5);
		this.beacon = new THREE.Mesh(new THREE.SphereGeometry(0.13, 8, 6), new THREE.MeshBasicMaterial({ color: "#ff3a2c" })); this.beacon.position.y = 9.75; this.station.add(mast, dish, this.beacon); this.scene.add(this.station);
		// the boat: a stub of a thing, with one window
		const white = new THREE.MeshStandardMaterial({ color: "#d8dde4", roughness: 0.45, metalness: 0.3 }), dark = new THREE.MeshStandardMaterial({ color: "#2c343f", roughness: 0.6, metalness: 0.5 }), red = new THREE.MeshStandardMaterial({ color: "#c5482f", roughness: 0.5, metalness: 0.2 });
		const part = (o: THREE.BufferGeometry, mat: THREE.Material, x: number, y = 0, z = 0, turned = true) => { const p = new THREE.Mesh(o, mat); if (turned) p.rotation.z = -Math.PI / 2; p.position.set(x, y, z); this.boat.add(p); return p; };
		part(new THREE.CylinderGeometry(0.34, 0.34, 1, 16), white, 0); part(new THREE.CylinderGeometry(0.16, 0.34, 0.42, 16), white, 0.71); part(new THREE.CylinderGeometry(0.352, 0.352, 0.16, 16), red, 0.28); part(new THREE.CylinderGeometry(0.26, 0.32, 0.24, 16), dark, -0.6);
		part(new THREE.SphereGeometry(0.17, 14, 10), new THREE.MeshBasicMaterial({ color: "#ffcf86" }), 0.62, 0.17, 0, false); for (const a of [0, 1, 2]) { const f = part(new THREE.BoxGeometry(0.42, 0.34, 0.04), red, -0.42, 0, 0, false); f.rotation.x = a * 2.094; f.position.y = Math.cos(a * 2.094) * 0.42; f.position.z = Math.sin(a * 2.094) * 0.42; }
		this.flame = part(new THREE.ConeGeometry(0.2, 1.3, 14, 1, true), new THREE.MeshBasicMaterial({ color: "#9fd4ff", transparent: true, opacity: 0.75, blending: THREE.AdditiveBlending, depthWrite: false, side: THREE.DoubleSide }), -1.3); this.flame.rotation.z = Math.PI / 2;
		const o = document.createElement("canvas"); o.width = o.height = 64; const c = o.getContext("2d")!, h = c.createRadialGradient(32, 32, 0, 32, 32, 32); h.addColorStop(0, "#fff"); h.addColorStop(0.25, "rgb(150 205 255 / .7)"); h.addColorStop(1, "transparent"); c.fillStyle = h; c.fillRect(0, 0, 64, 64);
		this.glow = new THREE.Sprite(new THREE.SpriteMaterial({ map: new THREE.CanvasTexture(o), blending: THREE.AdditiveBlending, depthWrite: false })); this.glow.position.x = -0.85;
		// (on top somebody is still there)
		this.last = new THREE.Sprite(new THREE.SpriteMaterial({ map: this.glow.material.map, color: "#b45cff", blending: THREE.AdditiveBlending, depthWrite: false, depthTest: false })); this.last.position.y = 3 * TALL; this.station.add(this.last); this.boat.add(this.glow); this.scene.add(this.boat);
	}
	run() { this.began = performance.now(); const go = () => { this.raf = requestAnimationFrame(go); this.draw((performance.now() - this.began) / 1000 + this.skip); }; go(); }
	/** To where the words come. */
	end() { this.skip = Math.max(this.skip, OUTRO - (performance.now() - this.began) / 1000); }
	/** The time for the name. */
	get late() { return (performance.now() - this.began) / 1000 + this.skip >= 10; }
	get over() { return (performance.now() - this.began) / 1000 + this.skip >= OUTRO; }
	private draw(t: number) {
		const w = innerWidth, h = innerHeight; if (this.canvas.width !== Math.round(w * this.r.getPixelRatio()) || this.canvas.height !== Math.round(h * this.r.getPixelRatio())) { this.r.setSize(w, h, false); this.cam.aspect = w / h; this.cam.fov = w < h ? 70 : 50; this.cam.updateProjectionMatrix(); }
		if (this.still) t = Math.max(t, OUTRO);
		// off the second deck, a little drop, then the engine
		const burn = ease((t - 1.6) / 1.2), out = 6.6 + 0.55 * Math.min(t, 2.2) + 1.35 * Math.max(0, t - 1.8) ** 1.22, side = 0.3 * Math.max(0, t - 2) ** 1.1;
		this.boat.position.set(out, -3 + 0.16 * Math.max(0, t - 2) ** 1.15, side); this.boat.rotation.set(0.5 * Math.sin(t * 0.35), -0.22 * ease((t - 2) / 3), 0.13 * ease((t - 2) / 3));
		this.flame.scale.set(burn, burn * (0.85 + 0.2 * Math.sin(t * 47)), burn); this.glow.scale.setScalar(0.02 + burn * (1.7 + 0.25 * Math.sin(t * 31)));
		this.station.rotation.y = t * 0.012; (this.beacon.material as THREE.MeshBasicMaterial).color.set(Math.sin(t * 3.4) > 0.3 ? "#ff3a2c" : "#2a0805");
		// first beside the gate, then the boat goes past, and at last from behind it, back to the station
		const p = this.boat.position, one = ease((t - 2.2) / 3.4), two = ease((t - 6) / 5), near = new THREE.Vector3(13.5, -1.6, 7.5), along = new THREE.Vector3(p.x + 3.4, p.y + 0.9, p.z + 3.8), tall = w < h, behind = new THREE.Vector3(p.x + (tall ? 8 : 6.4), p.y + 2.1, p.z + (tall ? 1.2 : 2.6));
		this.cam.position.copy(near).lerp(along, one).lerp(behind, two);
		const look = new THREE.Vector3(p.x - 1.6 * (1 - one), p.y, p.z).lerp(new THREE.Vector3(p.x * 0.35, p.y * 0.35 - (tall ? 8.5 : 3.2), p.z * (tall ? 0.72 : 0.35)), two); this.cam.lookAt(look);
		// the lights go out from below. The last one stays, and beats
		for (let d = 0; d < DECKS; d++) { const gone = ease((t - 8.2 - d * 0.75) / 0.5), k = d === 6 ? 0.55 + 0.45 * Math.sin(t * 2.4) ** 2 : (1 - gone) * (gone > 0.1 && gone < 0.9 && Math.sin(t * 60) > 0 ? 0.3 : 1) + gone * 0.05; this.lights[d].color.set(d === 6 ? "#c78bff" : "#ffd9a0").multiplyScalar(k); }
		{ const k = ease((t - 9) / 3); this.last.scale.set(0.01 + k * (6 + 2.5 * Math.sin(t * 2.4) ** 2), 0.01 + k * (3.6 + 1.5 * Math.sin(t * 2.4) ** 2), 1); }
		this.r.render(this.scene, this.cam);
	}
	stop() { cancelAnimationFrame(this.raf); this.scene.traverse(o => { const q = o as THREE.Mesh; q.geometry?.dispose(); for (const x of [q.material].flat()) (x as THREE.Material | undefined)?.dispose(); }); this.r.dispose(); this.r.forceContextLoss(); }
}
