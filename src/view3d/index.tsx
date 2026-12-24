import { DEFAULT_SETTINGS, GameViewport, type CellReveal, type ExternalView } from "@engine/components/GameViewport";
import { parseMap } from "@engine/game/mapFormat";
import { registerMapWorld, setActiveWorld } from "@engine/game/worlds";
import { Component, type ReactNode } from "react";
import { createRoot } from "react-dom/client";
import * as THREE from "three";
import { visible } from "../core/game.ts";
import type { Game, Pos } from "../core/types.ts";
import type { Overlay, View } from "../render.ts";
import { Figures, type Figure } from "./actors.ts";
import { drawLabels } from "./labels.ts";
import { levelKey, openDoors, revealOf, toMapFile } from "./level.ts";
import { Things } from "./scene.ts";

/** The game seen from above, drawn by the Void Crew engine. The rules stay in core/: this only shows a Game. */
export interface View3D {
	/** the deck this game is on is built and on screen */
	ready(g: Game): boolean;
	show(on: boolean): void;
	update(g: Game, v: View): void;
	toCell(g: Game, px: number, py: number): Pos;
	/** frames a second, draw calls and so on, for the console */
	readonly stats: object;
	draw(c: CanvasRenderingContext2D, ratio: number, g: Game, o: Overlay, now: number): void;
}

/** The camera's tilt from level. Sprites made for this view should be painted from this angle. */
export const TILT = 60;
/** How far the figures lean back toward it: fully, they would stick into the wall behind them. */
const LEAN = 30 * Math.PI / 180;
const FOV = 30, SIN = Math.sin(TILT * Math.PI / 180), COS = Math.cos(TILT * Math.PI / 180);
const SETTINGS = {
	...DEFAULT_SETTINGS, fisheye: 0, bobEnabled: false, viewDistance: 120, viewDistanceCap: 120, fogStart: 110, brightness: 2.6, ambientIntensity: 1.8, enemyScanner: true, decalsEnabled: false, playerSunBeams: false, sunBeams: false, roomMaterialReflections: true,
};
const NO_OVERLAY: Overlay = { shot: null, at: null, route: [], aiming: false };

class Guard extends Component<{ failed: () => void; children: ReactNode }> {
	state = { broken: false };
	static getDerivedStateFromError() { return { broken: true }; }
	componentDidCatch(e: unknown) { console.error("3D view:", e); this.props.failed(); }
	render() { return this.state.broken ? null : this.props.children; }
}

export function mount(stage: HTMLElement, failed: () => void): View3D {
	const root = createRoot(stage), figures = new Figures(), eye = { x: 0, z: 0, set: false }, point = new THREE.Vector3();
	let stats: object = {}, game: Game | null = null, seen: number[] | null = null, onScreen = "", id = "", key = "", map: object = {}, doors: ReadonlySet<string> = new Set(), doorKey = "", actors: Figure[] = [], reveal: CellReveal;
	let view: View = { zoom: 40, pan: { x: 0, y: 0 }, left: 0, right: 0, top: 0, bottom: 0 }, overlay = NO_OVERLAY, camera: THREE.PerspectiveCamera | null = null, things: Things | null = null;
	setActiveWorld("scifi");
	const idOf = (g: Game) => `voidrogue-${g.seed}-${g.deck}`;

	const external: ExternalView = {
		attach(scene, light) {
			things = new Things(scene, light);
			if (game) things.sync(game);
			return () => { things?.dispose(); things = null; };
		},
		apply(cam, dt) {
			camera = cam;
			if (game) {
				const k = eye.set ? 1 - Math.exp(-dt * 9) : 1;
				eye.x += (game.p.x - eye.x) * k; eye.z += (game.p.y - eye.z) * k; eye.set = true;
				things?.frame(game, overlay, performance.now(), view.zoom);
			}
			// as far off as makes a cell `zoom` pixels wide in the middle; a drag moves the floor with the finger
			const w = innerWidth, h = innerHeight, far = h / (2 * view.zoom * Math.tan(FOV * Math.PI / 360));
			const x = eye.x - view.pan.x / view.zoom, z = eye.z - view.pan.y / (view.zoom * SIN);
			cam.fov = FOV; cam.aspect = w / h; cam.up.set(0, 1, 0);
			cam.position.set(x, far * SIN, z + far * COS);
			cam.lookAt(x, 0, z);
			// (the panels cover the edges: the middle of what they leave free)
			cam.setViewOffset(w, h, (view.right - view.left) / 2, (view.bottom - view.top) / 2, w, h);
			cam.updateMatrixWorld();
			return { fx: 0, fz: -1 };
		},
	};
	const render = () => root.render(
		<Guard failed={failed}>
			<GameViewport map={map} pos={{ x: game!.p.x, y: game!.p.y }} dir="N" elevation={0} openDoors={doors} actors={actors} externalView={external} cellReveal={reveal} noLoot spriteLean={LEAN} settings={SETTINGS} onReady={ready => { onScreen = ready; }} onStats={s => { stats = s; }} />
		</Guard>,
	);
	const project = (x: number, up: number, y: number, w = innerWidth, h = innerHeight): [number, number] => {
		point.set(x, up, y).project(camera!);
		return [(point.x + 1) / 2 * w, (1 - point.y) / 2 * h];
	};

	return {
		ready: g => !!camera && onScreen === idOf(g) && id === onScreen,
		get stats() { return stats; },
		show(on) { if (stage.hidden === on) stage.hidden = !on; },
		update(g, v) {
			view = v;
			// (the list of cells in sight is made anew by everything that takes a turn)
			if (g === game && g.vis === seen) return;
			if (id !== idOf(g)) eye.set = false;
			game = g; seen = g.vis;
			const nextKey = idOf(g) + levelKey(g.level);
			if (nextKey !== key) {
				key = nextKey; id = idOf(g);
				registerMapWorld(id, "scifi");
				map = parseMap(id, toMapFile(g.level, g.deck));
			}
			const open = openDoors(g.level), nextDoors = open.join(";");
			if (nextDoors !== doorKey) { doorKey = nextDoors; doors = new Set(open); }
			actors = figures.sync(g);
			reveal = revealOf(g);
			things?.sync(g);
			render();
		},
		toCell(g, px, py) {
			// somebody standing there comes before the floor behind them
			let best: Pos | null = null, near = view.zoom * 0.42;
			for (const a of g.level.actors) if (visible(g, a)) {
				const [x, y] = project(a.x, a.kind === "camera" ? 0.8 : 0.4, a.y), d = Math.hypot(x - px, (y - py) * 0.8);
				if (d < near) { near = d; best = { x: a.x, y: a.y }; }
			}
			if (best) return best;
			point.set(px / innerWidth * 2 - 1, 1 - py / innerHeight * 2, 0.5).unproject(camera!).sub(camera!.position);
			const t = -camera!.position.y / point.y;
			return { x: Math.round(camera!.position.x + point.x * t), y: Math.round(camera!.position.z + point.z * t) };
		},
		draw(c, ratio, g, o, now) {
			overlay = o;
			drawLabels(c, view.zoom * ratio, (x, up, y) => project(x, up, y, c.canvas.width, c.canvas.height), g, o, now);
		},
	};
}
