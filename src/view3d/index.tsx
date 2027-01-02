import { paintedAt } from "./named.ts";
import { TEXTURE_SETS } from "@engine/render/textureSets";
import { RIM_LIGHT } from "@engine/render/rimLight";
import { setTextureTuning } from "@engine/render/textureTuning";
import { ShaderChunk } from "three";
import { PROP_TYPES } from "@engine/game/props";
import { postTypes } from "./decals.ts";
import { DEFAULT_SETTINGS, GameViewport, type CellReveal, type ExternalView } from "@engine/components/GameViewport";
import { parseMap } from "@engine/game/mapFormat";
import { installBundledDoors } from "@engine/editor/sharedDoorTypes";
import { bundledDefinitions } from "@engine/game/sharedBuiltins";
import { registerMapWorld, setActiveWorld } from "@engine/game/worlds";
import { Component, type ReactNode } from "react";
import { createRoot } from "react-dom/client";
import * as THREE from "three";
import { cameraLens, pickPoint, shownPoint } from "@engine/render/lens";
import { drawnAt, entrance, visible } from "../core/game.ts";
import { coverAt, doorAt, low, path } from "../core/grid.ts";
import type { Game, Level, Pos } from "../core/types.ts";
import type { Overlay, View } from "../render.ts";
import type { Settings } from "../settings.ts";
import { Figures, PLAYER, sheetsOf, type Figure } from "./actors.ts";
import { mood } from "./air.ts";
import { Cut, Gaze } from "./cut.ts";
import { drawLabels } from "./labels.ts";
import { deepOf, doorTypes, floorAt, floorOf, openDoors, revealOf, toMapFile } from "./level.ts";
import { Things } from "./scene.ts";
import { shakeOf, shakeOffset } from "./shake.ts";
// the polished walls of the mirror room: a set of this game's own (public/textures), all metal and hardly rough
{ const at = `${import.meta.env?.BASE_URL ?? "/"}textures/mirror1/`; TEXTURE_SETS.mirror1 ??= { kind: "wall", label: "Mirror", diffuse: at + "diffuse.png", normal: at + "normal.png", depth: at + "depth.png", surface: at + "surface.png", pixelArt: false }; setTextureTuning("mirror1", { roomReflection: true, relief: 0 }); }

// the walls and floors of the greenhouses and the laboratories (art/WALLS.md, tools/walls.sh)
for (const [name, label] of [["hydrowall1", "Greenhouse wall"], ["hydrofloor1", "Drain plates"], ["labwall1", "Laboratory wall"], ["labfloor1", "Hexagon tiles"]]) {
	const at = `${import.meta.env?.BASE_URL ?? "/"}textures/${name}/`, wall = name.includes("wall");
	TEXTURE_SETS[name] ??= { kind: wall ? "wall" : "floor", label, diffuse: at + "diffuse.png", normal: at + "normal.png", depth: at + "depth.png", surface: at + "surface.png", ...(wall ? { glow: at + "glow.png" } : {}), pixelArt: true };
}

/** A picture that does not come is asked for again: on a phone a request gets lost now and then, and the engine asks only once. Who was drawn with it stayed a shadow. */
{ const load = THREE.ImageLoader.prototype.load; THREE.ImageLoader.prototype.load = function (this: THREE.ImageLoader, url, onLoad, onProgress, onError) {
	let left = 7; const go = (): HTMLImageElement => load.call(this, url, onLoad, onProgress, e => { if (left--) setTimeout(go, 600 * 2 ** (6 - left)); else onError?.(e); });
	return go();
}; }

/**
 * The engine keeps its compiled shaders from deck to deck (keepPrograms.ts), but three knows a hand-written shader by a number that it
 * forgets with the last material that has it, and then compiles it again. So one material of each that was drawn is never let go.
 */
{ const held = new Set<string>(), free = THREE.Material.prototype.dispose; THREE.ShaderMaterial.prototype.dispose = function (this: THREE.ShaderMaterial) {
	const code = this.vertexShader + this.fragmentShader;
	if (!held.has(code) && held.size < 300 && (this as unknown as { _listeners?: { dispose?: unknown[] } })._listeners?.dispose?.length) { held.add(code); return; }
	free.call(this);
}; }

/** The game seen from above, drawn by the Void Crew engine. The rules stay in core/: this only shows a Game. */
export interface View3D {
	/** the deck this game is on is built and on screen */
	ready(g: Game): boolean;
	show(on: boolean): void;
	/** the film at a lift is on: no input, a key or a tap skips it */
	readonly playing: boolean;
	skip(): void;
	/** a look at a cell through the hero's eyes, until a tap: `up` is how high its middle is, `size` how high it is */
	gaze(g: Game, at: Pos, name: string, up: number, size: number): void;
	/** how long the next steps take, in ms */
	pace(ms: number): void;
	update(g: Game, v: View): void;
	/** what the player has set about the picture */
	look(s: Pick<Settings, "tilt" | "rings" | "outlines" | "fisheye" | "glow" | "heat" | "sharp" | "fog" | "blood" | "mirror" | "relief" | "rim">): void;
	toCell(g: Game, px: number, py: number): Pos;
	/** where somebody in a cell is seen */
	toScreen(p: Pos): Pos;
	/** what is painted, hung or let in there, by name */
	painted(g: Game, at: Pos): string[];
	/** frames a second, draw calls and so on, for the console */
	readonly stats: object;
	draw(c: CanvasRenderingContext2D, ratio: number, g: Game, o: Overlay, now: number): void;
}

/**
 * The engine lights the metal of a room with one picture of it, taken in its middle. In a room of an odd shape every cell shows
 * that same picture as it is: taken right beside a lamp, it made the whole floor glare. So no reflection is brighter than this.
 */
const BRIGHTEST = 0.75;
ShaderChunk.envmap_physical_pars_fragment = ShaderChunk.envmap_physical_pars_fragment.replace("return envMapColor.rgb * envMapIntensity;", `
			vec3 shown = envMapColor.rgb * envMapIntensity; float most = max(shown.r, max(shown.g, shown.b));
			return most > 0.0 ? shown * (${BRIGHTEST.toFixed(2)} * (1.0 - exp(-most / ${BRIGHTEST.toFixed(2)})) / most) : shown;`);
const RAD = Math.PI / 180;
/** How far the figures lean back toward the camera, of its tilt: fully, they would stick into the wall behind them. */
const LEAN = 0.5;
/** The engine's shadows are made for eyes near the floor: from above a hint is enough. */
const SHADOW = { opacity: 0.4, size: 0.75 };
/** A little light of their own, so dark figures stand out from a dark floor; those that fell need more of it. */
const GLOW = { alive: 0.9, fallen: 1.5 };
const GLOW_BLACK = { alive: 0.45, fallen: 0.5 };
const FOV = 30;
/** Where his eyes are when he looks at something: over a crate that he stands behind. */
const EYES = 0.76;
const SETTINGS = {
	...DEFAULT_SETTINGS, fisheye: 0, bobEnabled: false, viewDistance: 120, viewDistanceCap: 120, fogStart: 110, wallBacking: false, brightness: 2.6, ambientIntensity: 1.8, enemyScanner: true, decalsEnabled: true, playerSunBeams: false, sunBeams: false, roomMaterialReflections: true,
};
// (the black sheet behind the walls would hide half a cell of floor from above; near the ground it closes their seams)
const EYE_SETTINGS = { ...SETTINGS, wallBacking: true };
/** The tread plate swallows light: decks with that floor get more. */
const BRIGHTER = { brightness: 3.9, ambientIntensity: 2.6 }, DARK_FLOOR = { ...SETTINGS, ...BRIGHTER }, DARK_FLOOR_EYES = { ...EYE_SETTINGS, ...BRIGHTER };
/** With the lamps out: a faint blue glow around the hero, and hardly anything else that is not lit by a lamp of its own. */
// (no reflections: a room would take on the colour of the one lamp its picture was taken beside, all of its floor red)
const DARK = { roomMaterialReflections: false, headlamp: true, headlampColor: "#7ea6ff", pointLightIntensity: 1.1, ambientIntensity: 0.55 }, NIGHT = { ...SETTINGS, ...DARK }, NIGHT_EYES = { ...EYE_SETTINGS, ...DARK }, NIGHT_PLATE = { ...NIGHT, brightness: BRIGHTER.brightness }, NIGHT_PLATE_EYES = { ...NIGHT_EYES, brightness: BRIGHTER.brightness };
const settingsFor = ({ dark }: Level, deck: number, eyes: boolean) => dark ? floorOf(deck) === "floor2" ? eyes ? NIGHT_PLATE_EYES : NIGHT_PLATE : eyes ? NIGHT_EYES : NIGHT : floorOf(deck) === "floor2" ? eyes ? DARK_FLOOR_EYES : DARK_FLOOR : eyes ? EYE_SETTINGS : SETTINGS;
/** The same as the player wants it. (One object for each, or the engine would start over.) */
const made = new Map<string, Record<string, unknown>>();
function wanted(l: Level, deck: number, eyes: boolean, outlines: boolean, fisheye: number, glow: boolean, nightmare: boolean, sharp: number, mirror: boolean, relief: boolean) {
	const shine = glow && !!l.dark, black = nightmare && !!l.dark, key = [black, !!l.dark, floorOf(deck), eyes, outlines, fisheye, shine, sharp, mirror, relief].join();
	return made.get(key) ?? made.set(key, { ...settingsFor(l, deck, eyes), enemyScanner: outlines, fisheye: eyes ? 0 : fisheye * 0.12, ...(sharp < 3 ? { pixelRatioCap: [0.75, 1][sharp - 1] } : {}), ...(mirror ? {} : { roomMaterialReflections: false, reflectionMode: "off" as const }), ...(relief ? {} : FLAT), ...(black ? { ambientIntensity: 0.2, headlampColor: "#8fb0ff" } : {}), ...(shine ? { bloom: true, deviceBloom: true, playerBloom: 1, glowStrength: 0.9, glowThreshold: 0.75 } : {}) }).get(key)!;
}
/** Walls and floors without bumps of their own, thousands of triangles each: from above their shading alone shows the same. */
const FLAT = { wallProfile: "flat" as const, displacementScale: 0, normalMaps: 1 };
const NO_OVERLAY: Overlay = { shot: null, at: null, route: [], aiming: false };

class Guard extends Component<{ failed: () => void; children: ReactNode }> {
	state = { broken: false };
	static getDerivedStateFromError() { return { broken: true }; }
	componentDidCatch(e: unknown) { console.error("3D view:", e); this.props.failed(); }
	render() { return this.state.broken ? null : this.props.children; }
}

/** `stride`: a step in the film, to be heard. */
export function mount(stage: HTMLElement, failed: () => void, stride?: () => void): View3D {
	const root = createRoot(stage), figures = new Figures(), eye = { x: 0, z: 0, set: false }, point = new THREE.Vector3();
	let tilt = 55, rings = true, outlines = true, fisheye = 0, glow = true, heat = true, sharp = 3, fog = true, mirror = true, blood = true, relief = false, rim = true;
	let stats: object = {}, game: Game | null = null, seen: number[] | null = null, onScreen = "", id = "", key = "", map: object = {}, doors: ReadonlySet<string> = new Set(), open: string[] = [], doorKey = "", actors: Figure[] = [], reveal: CellReveal;
	// what is on screen: a copy, as the rules change the game in place while the film still shows the deck it left
	let cut: Cut | null = null, last = 0, near = false;
	const quiet = matchMedia("(prefers-reduced-motion: reduce)");
	const shakes: Parameters<typeof shakeOffset>[0] = [];
	const yawTo = (dx: number, dy: number) => dx || dy ? Math.atan2(dx, -dy) : 0;
	/** Toward the nearest door, as somebody looks who has just arrived. */
	const wayOut = (g: Game) => {
		if (doorAt(g.level, g.p.x, g.p.y + 1)?.lift) return Math.PI;
		const ways = g.level.doors.map(d => path(g.level, g.p, d, (x, y) => !coverAt(g.level, x, y))).filter(w => w.length).sort((a, b) => a.length - b.length), at = ways[0]?.[Math.min(3, ways[0].length - 1)];
		return at ? yawTo(at.x - g.p.x, at.y - g.p.y) : 0;
	};
	const over = { at: new THREE.Vector3(), look: new THREE.Quaternion() }, eyes = { at: new THREE.Vector3(), look: new THREE.Quaternion() }, turn = new THREE.Euler(0, 0, 0, "YXZ");
	let view: View = { zoom: 40, pan: { x: 0, y: 0 }, left: 0, right: 0, top: 0, bottom: 0 }, overlay = NO_OVERLAY, camera: THREE.PerspectiveCamera | null = null, things: Things | null = null;
	setActiveWorld("scifi");
	// (as if they had come with the engine)
	for (const [id, definition] of Object.entries(doorTypes())) bundledDefinitions.door[id] = { rev: 1, definition };
	installBundledDoors();
	Object.assign(PROP_TYPES, postTypes());
	const idOf = (g: Game) => `voidrogue-${g.seed}-${g.deck}`;

	const external: ExternalView = {
		attach(scene, light, _picking, smoke) {
			things = new Things(scene, light, smoke); things.marks = rings; things.shine = glow; things.heat.on = heat; things.fog = fog; things.blood = blood; things.relief = relief;
			if (game) things.sync(game);
			return () => { things?.dispose(); things = null; };
		},
		// (in the lift, near the ground, they turn to your eyes)
		square: () => !near,
		apply(cam, dt) {
			camera = cam;
			const now = performance.now();
			if (game) {
				const k = eye.set ? 1 - Math.exp(-dt * 9) : 1;
				const at = cut ? cut.at ?? game.p : figures.place(PLAYER, game.p);
				eye.x += (at.x - eye.x) * k; eye.z += (at.y - eye.z) * k; eye.set = true;
				things?.frame(game, overlay, now, view.zoom, !!cut, (id, p) => figures.place(id, p), doors);
			}
			// as far off as makes a cell `zoom` pixels wide in the middle; a drag moves the floor with the finger
			const w = innerWidth, h = innerHeight, far = h / (2 * view.zoom * Math.tan(FOV * Math.PI / 360));
			const x = eye.x - view.pan.x / view.zoom, lean = view.tilt ?? tilt, SIN = Math.sin(lean * RAD), COS = Math.cos(lean * RAD), z = eye.z - view.pan.y / (view.zoom * SIN);
			cam.fov = FOV; cam.aspect = w / h; cam.up.set(0, 1, 0);
			cam.position.set(x, far * SIN, z + far * COS);
			cam.lookAt(x, 0, z);
			// (the panels cover the edges: the middle of what they leave free)
			let up = 1;
			if (cut && document.querySelector("dialog[open]") === null) { const n = cut.stride; cut.step(dt); if (cut.stride > n) stride?.(); }
			if (cut && (up = cut.height) < 1) {
				over.at.copy(cam.position); over.look.copy(cam.quaternion);
				const gaze = cut instanceof Gaze ? cut : null;
				eyes.at.set(eye.x, gaze ? EYES + floorAt(game!.level, game!.p) : 0.62 + cut.bob, eye.z); eyes.look.setFromEuler(turn.set(gaze ? gaze.pitch : -0.06, -cut.yaw - cut.look, 0));
				// (most of the way is far off, where it hardly shows: so slower and slower toward the eyes)
				cam.position.lerpVectors(eyes.at, over.at, up ** 3);
				cam.quaternion.slerpQuaternions(eyes.look, over.look, Math.min(1, up * 1.25));
				const wide = w < h ? 82 : 66;
				cam.fov = THREE.MathUtils.lerp(gaze ? THREE.MathUtils.lerp(wide, gaze.tight, gaze.stare) : wide, FOV, up);
			}
			// (the lens shows the middle larger: so the camera takes in more, and what the panels leave free is nearer its middle)
			const more = 1 + cameraLens(cam);
			if (more > 1) cam.fov = 2 * Math.atan(more * Math.tan(cam.fov * RAD / 2)) / RAD;
			if (quiet.matches || cut) shakes.length = 0;
			const shake = shakeOffset(shakes, now);
			cam.setViewOffset(w, h, ((view.right - view.left) / 2 * up + shake.x) / more, ((view.bottom - view.top) / 2 * up + shake.y) / more, w, h);
			cam.updateMatrixWorld();
			return { fx: 0, fz: -1 };
		},
	};
	const render = () => root.render(
		<Guard failed={failed}>
			<GameViewport map={map} shipAccent={mood(game!.level, game!.deck).hue} pos={{ x: game!.p.x, y: game!.p.y }} dir="N" elevation={0} openDoors={doors} actors={near ? actors.filter(a => a.id !== PLAYER) : actors} externalView={external} cellReveal={reveal} noLoot spriteLean={near ? 0 : LEAN * tilt * RAD} actorShadow={SHADOW} actorGlow={game!.level.dark && game!.hard === 3 ? GLOW_BLACK : GLOW} settings={wanted(game!.level, game!.deck, near, outlines, fisheye, glow, game!.hard === 3, sharp, mirror, relief)} onReady={ready => { onScreen = ready; }} onStats={s => { stats = s; }} />
		</Guard>,
	);
	const project = (x: number, up: number, y: number, w = innerWidth, h = innerHeight): [number, number] => {
		shownPoint(camera!, point.set(x, up, y).project(camera!));
		return [(point.x + 1) / 2 * w, (1 - point.y) / 2 * h];
	};
	/** Which doors stand open: as the rules have it, but in the film the lift's own door shuts and opens in time with it. */
	const swing = () => {
		const p = cut?.way && cut.phase !== "leave" ? cut.way.from : game!.p, own = cut && doorAt(game!.level, p.x, p.y + 1)?.lift ? `${p.x},${p.y + 1}` : "", now = own ? [...open.filter(d => d !== own), ...cut!.shut ? [] : [own]] : open, next = now.join(";");
		if (next === doorKey) return false;
		doorKey = next; doors = new Set(now);
		return true;
	};
	/** Light from behind on the figures: less of it on a lit deck, or their dark outlines would go. */
	const backlight = () => { RIM_LIGHT.value = rim ? game?.level.dark ? 1 : 0.45 : 0; };
	/** Gives the engine the game as it is now. */
	const take = (g: Game) => {
		if (id !== idOf(g)) { eye.set = false; shakes.length = 0; }
		else if (g.events !== game?.events && !cut && !quiet.matches) {
			const now = performance.now();
			for (const event of g.events) {
				const shake = shakeOf(event, g.p, now);
				if (shake) shakes.push(shake);
			}
		}
		game = { ...g, p: { ...g.p } }; seen = g.vis;
		const nextKey = idOf(g) + heat;
		if (nextKey !== key) {
			key = nextKey; id = idOf(g);
			registerMapWorld(id, "scifi");
			map = parseMap(id, toMapFile(g.level, g.deck, heat));
			for (const name of sheetsOf(g.level)) for (const kind of ["diffuse", "normal"]) new THREE.ImageLoader().load(`${import.meta.env.BASE_URL}actors/${name}/${kind}.png`);
		}
		open = openDoors(g.level); swing(); backlight();
		actors = figures.sync(game);
		reveal = revealOf(g);
		things?.sync(game); if (figures.swept.length) things?.sweep(figures.swept);
		render();
	};
	/** The hero steps into the lift; the camera turns to look back into the room. */
	const leave = (g: Game) => {
		const { p, level } = game!, alone = g.over === "won", at = alone ? level.pod ?? p : level.lifts.find(x => x.to === g.deck) ?? p, dx = at.x - p.x, dy = at.y - p.y;
		// (the whole film only for a deck you have never seen)
		cut = new Cut("leave", dx || dy ? yawTo(-dx, -dy) : wayOut(game!), alone, quiet.matches || (!alone && g.left[g.deck] >= 0));
		game = { ...game!, p: { ...p, x: at.x, y: at.y } };
		actors = figures.sync(game);
		render();
	};
	/** In front of the picture while the film is on: bars, the dark, and where the lift goes. */
	const film = (c: CanvasRenderingContext2D, g: Game) => {
		const w = c.canvas.width, h = c.canvas.height, bar = h * 0.09 * (1 - cut!.height), size = Math.round(Math.min(w, h) * 0.055);
		c.setTransform(1, 0, 0, 1, 0, 0); c.globalAlpha = 1;
		c.clearRect(0, 0, w, h);
		c.fillStyle = "#000"; c.fillRect(0, 0, w, bar); c.fillRect(0, h - bar, w, bar);
		const inLift = !!game && !cut!.way && !!doorAt(game.level, game.p.x, game.p.y + 1)?.lift;
		if (cut instanceof Gaze) {
			c.globalAlpha = 1 - cut.height; c.textAlign = "center"; c.textBaseline = "middle"; c.font = `650 ${Math.round(bar * 0.36)}px system-ui, sans-serif`; c.fillStyle = "#e8edf4"; c.fillText(cut.name, w / 2, h - bar / 2); c.globalAlpha = 1;
			return;
		}
		c.globalAlpha = Math.max(cut!.dark, inLift ? cut!.roof : 0); c.fillRect(0, 0, w, h);
		c.globalAlpha = cut!.dark;
		c.textAlign = "center"; c.textBaseline = "middle"; c.font = `650 ${size}px system-ui, sans-serif`; c.fillStyle = "#ffc65c";
		c.fillText(g.over === "won" ? "" : g.level.name, w / 2, h / 2);
		c.globalAlpha = 1;
	};
	const isReady = (g: Game) => !!camera && onScreen === idOf(g) && id === onScreen;

	return {
		ready: g => isReady(g) || (!!cut && !cut.alone && !!camera),
		get playing() { return !!cut && !!camera && (!cut.alone || onScreen === id); },
		skip() { cut?.skip(); },
		gaze(g, at, name, up, size) {
			if (cut || !game || !isReady(g)) return;
			const dx = at.x - g.p.x, dy = at.y - g.p.y, d = Math.max(0.6, Math.hypot(dx, dy)), rise = up + floorAt(g.level, at) - floorAt(g.level, g.p) - EYES;
			// (it fills a good third of the height; on a narrow screen a little less, or its sides would be cut off)
			cut = new Gaze(yawTo(dx, dy), Math.atan2(rise, d), Math.max(16, Math.min(64, 2 * Math.atan(size / (innerWidth < innerHeight ? 0.3 : 0.42) / 2 / d) / RAD)), name);
		},
		get stats() { return stats; },
		painted: (g, at) => paintedAt(g.level, g.deck, at),
		pace(ms) { figures.pace = ms; },
		look(s) {
			rim = s.rim; backlight();
			rings = s.rings; if (s.heat !== heat) { heat = s.heat; seen = null; } if (things) { things.marks = rings; things.heat.on = heat; things.fog = s.fog; } if (s.fog !== fog) { fog = s.fog; seen = null; }
			if (s.blood !== blood) { figures.blood = blood = s.blood; if (things) things.blood = blood; seen = null; }
			if (s.tilt === tilt && s.outlines === outlines && s.fisheye === fisheye && s.glow === glow && s.sharp === sharp && s.mirror === mirror && s.relief === relief) return;
			outlines = s.outlines; fisheye = s.fisheye; glow = s.glow; sharp = s.sharp; mirror = s.mirror; relief = s.relief; if (things) { things.shine = glow; things.relief = relief; }
			tilt = s.tilt;
			if (game) render();
		},
		show(on) { if (stage.hidden === on) stage.hidden = !on; },
		update(g, v) {
			view = v;
			const now = performance.now(), watched = now - last < 1000;
			last = now;
			// close to the eyes the hero's own figure would only be in the way
			const close = !!cut && cut.height < 0.65;
			const moved = !!cut && !!game && swing();
			if (close !== near || moved) { near = close; if (game) render(); }
			// (down here nothing may lean back toward a view from above. On foot out of the lift: from where he is going)
			if (game) things?.look(game, near && cut ? cut.way?.to ?? { x: game.p.x, y: game.p.y } : null);
			if (cut) {
				if (game!.seed !== g.seed) cut = null; // a new game
				else if (cut.phase === "leave") {
					if (!cut.left) return;
					if (g.over) return; // out of the last lift: it stays dark
					// (the rules have let you out of the lift already: the film shows how)
					const box = g.level.lifts.find(x => x.to === game!.deck), out = box && !(g.p.x === box.x && g.p.y === box.y);
					cut.go("load", out ? Math.PI : wayOut(g), out ? { from: { x: box.x, y: box.y }, to: { x: g.p.x, y: g.p.y }, round: entrance(g) === 2 } : null);
				} else if (cut.phase === "load" && isReady(g)) { if (cut.warmed(now)) cut.go("arrive"); }
				else if (cut.done) cut = null;
			} else if (game && watched && isReady(game) && game.seed === g.seed && !game.over) {
				if (g.deck !== game.deck) return leave(g);
				if (g.over === "won") { leave(g); game!.over = "won"; return; }
			}
			// (the list of cells in sight is made anew by everything that takes a turn)
			if (game && id === idOf(g) && g.vis === seen) return;
			if (!cut && g.turn === 0 && !g.deck && id !== idOf(g)) cut = new Cut("load", wayOut(g), true, quiet.matches);
			take(g);
		},
		toCell(g, px, py) {
			// somebody standing there comes before the floor behind them
			let best: Pos | null = null, near = view.zoom * 0.42;
			for (const a of g.level.actors) if (visible(g, a)) {
				const q = drawnAt(a), [x, y] = project(q.x, (a.kind === "camera" ? 0.8 : 0.4) + floorAt(g.level, a), q.y), d = Math.hypot(x - px, (y - py) * 0.8);
				if (d < near) { near = d; best = { x: a.x, y: a.y }; }
			}
			// (the console stands up as well: a tap on it must not mean the wall behind)
			const { terminal: t } = g.level;
			if (g.explored[t.y * g.level.w + t.x]) { const [x, y] = project(t.x, 0.45 + floorAt(g.level, t), t.y), d = Math.hypot(x - px, (y - py) * 0.8); if (d < near) best = { x: t.x, y: t.y }; }
			// (and so do lockers, desks and the like: what you see of them stands over the cell behind)
			if (!best) for (const c of g.level.cover) if (c.kind !== "pillar" && g.explored[c.y * g.level.w + c.x]) { const [x, y] = project(c.x, 0.4 + floorAt(g.level, c), c.y), d = Math.hypot(x - px, (y - py) * 0.8); if (d < near) { near = d; best = { x: c.x, y: c.y }; } }
			// (the panel of a hangar stands before its wall: a tap on it is a tap on the switch, also when he stands right there)
			for (const w of g.level.works ?? []) if (w.kind === "bay") for (const q of w.levers) if (g.explored[(q.y + 1) * g.level.w + q.x]) { const [x, y] = project(q.x, 0.4, q.y + 0.7), d = Math.hypot(x - px, y - py); if (d < near && d < view.zoom * 0.36) { near = d; best = { x: q.x, y: q.y }; } }
			if (best) return best;
			pickPoint(camera!, point.set(px / innerWidth * 2 - 1, 1 - py / innerHeight * 2, 0.5)).unproject(camera!).sub(camera!.position);
			const hit = (height: number): Pos => { const t = (height - camera!.position.y) / point.y; return { x: Math.round(camera!.position.x + point.x * t), y: Math.round(camera!.position.z + point.z * t) }; };
			// (over the pit the line goes on down to its floor, or ends at its upper wall)
			const cell = hit(0), deep = hit(-deepOf(g.level));
			return low(g.level, cell.x, cell.y) && low(g.level, deep.x, deep.y) ? deep : cell;
		},
		toScreen(p) { const q = drawnAt(p), [x, y] = project(q.x, (q === p ? 0.4 : 0.8) + (game ? floorAt(game.level, p) : 0), q.y); return { x, y }; },
		draw(c, ratio, g, o, now) {
			overlay = cut ? NO_OVERLAY : o;
			if (game && !cut && (figures.aiming !== o.aiming || (o.aiming && o.at && (figures.mark?.x !== o.at.x || figures.mark?.y !== o.at.y)))) { figures.aiming = o.aiming; figures.mark = o.at && { x: o.at.x, y: o.at.y }; actors = figures.sync(game); render(); }
			if (cut) return film(c, g);
			drawLabels(c, view.zoom * ratio, (view.names ?? [0, innerHeight]).map(y => y * ratio), (x, up, y) => project(x, up, y, c.canvas.width, c.canvas.height), g, o, now);
		},
	};
}
