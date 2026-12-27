import * as THREE from "three";
import type { ChairKind, CoverKind, Dir, Game, Level, Pos, RemainsKind } from "../core/types.ts";
import { idx } from "../core/grid.ts";
import { DIRS } from "../core/types.ts";
import { pillars } from "./level.ts";
import type { Light } from "./scene.ts";
import { floorAt } from "./level.ts";

/**
 * The furniture, put together from boxes, cans and cones. A deck has a thousand such parts, so they are not objects of
 * their own: all that has one material goes into one mesh, made again only when something new is seen or falls apart.
 */
type V = [number, number, number];
type Kind = CoverKind | ChairKind | RemainsKind | "pipe" | "pipe_end" | "pipe_hole" | "pipe_jet";
const FUEL = "#e2ae1c";
/** size, where its middle is, colour; a shine of its own; turned about x, y, z */
type Add = (shape: "box" | "can" | "cone" | "ball", size: V, at: V, color: string, glow?: boolean, turn?: V) => void;

const STEEL = "#aeb9c5", DARK = "#2b323b", WHITE = "#dfe6ec", TEAL = "#2c9488";
/** A number that belongs to the cell, so no two benches are alike and each stays as it is. */
const chance = (x: number, y: number, k: number) => ((((x * 73856093) ^ (y * 19349663) ^ (k * 83492791)) >>> 0) % 997) / 997;

/** Everything looks toward -z here (`dir` turns it). The floor is at 0, the ceiling at 1. */
const MODELS: Partial<Record<Kind, (add: Add, r: (k: number) => number) => void>> = {
	blood(add, r) { for (let i = 0; i < 5; i++) add("can", [0.18 + 0.36 * r(i), 0.006, 0.14 + 0.32 * r(i + 5)], [(r(i + 10) - 0.5) * 0.5, 0.012 + i * 0.001, (r(i + 15) - 0.5) * 0.5], "#6e0d12"); },
	scorch(add, r) { for (let i = 0; i < 4; i++) add("can", [0.4 + 0.4 * r(i), 0.005, 0.3 + 0.4 * r(i + 5)], [(r(i + 10) - 0.5) * 0.3, 0.01 + i * 0.001, (r(i + 15) - 0.5) * 0.3], "#0b0c0e"); },
	bones(add, r) {
		add("ball", [0.17, 0.15, 0.19], [0.2, 0.08, 0.16], "#e6dec6"); add("box", [0.06, 0.03, 0.04], [0.2, 0.07, 0.07], "#2a2620");
		for (let i = 0; i < 4; i++) add("can", [0.04, 0.32, 0.04], [-0.16 + i * 0.09, 0.05, -0.05 + 0.05 * r(i)], "#e6dec6", false, [Math.PI / 2, r(i + 4) * 0.7 - 0.35, 0]);
		add("can", [0.045, 0.42, 0.045], [-0.05, 0.04, 0.26], "#d6ccb0", false, [0, r(9), Math.PI / 2]);
	},
	gun(add) { add("box", [0.07, 0.06, 0.56], [0, 0.05, 0], "#3b434d"); add("box", [0.09, 0.07, 0.2], [0, 0.05, 0.08], "#aeb9c5"); add("box", [0.06, 0.05, 0.16], [0.07, 0.04, 0.24], "#7a5230"); add("box", [0.03, 0.015, 0.08], [0, 0.09, 0.05], "#ffc65c"); },
	casings(add, r) { for (let i = 0; i < 9; i++) add("can", [0.035, 0.09, 0.035], [(r(i) - 0.5) * 0.8, 0.03, (r(i + 9) - 0.5) * 0.8], i % 3 ? "#e0a92e" : "#c23b2e", false, [Math.PI / 2, 0, r(i + 18) * 3]); },
	debris(add, r) { for (let i = 0; i < 8; i++) add("box", [0.08 + 0.2 * r(i), 0.04 + 0.08 * r(i + 8), 0.06 + 0.14 * r(i + 16)], [(r(i + 24) - 0.5) * 0.8, 0.05, (r(i + 32) - 0.5) * 0.8], ["#59616e", "#8794a3", "#2b323b", "#b5803c"][i % 4], false, [0.2 * r(i + 3), r(i + 40) * 3, 0.3 * r(i + 5)]); },
	papers(add, r) { for (let i = 0; i < 5; i++) add("box", [0.17, 0.006, 0.23], [(r(i) - 0.5) * 0.7, 0.016 + i * 0.004, (r(i + 5) - 0.5) * 0.7], i % 3 ? "#efe9d4" : "#cfe0ea", false, [0, r(i + 10) * 3, 0]); },
	glass(add, r) { add("can", [0.7, 0.008, 0.6], [0, 0.012, 0], "#2f8f6a"); for (let i = 0; i < 9; i++) add("cone", [0.1, 0.1 + 0.12 * r(i), 0.03], [(r(i + 9) - 0.5) * 0.75, 0.05, (r(i + 18) - 0.5) * 0.75], "#8ff0d0", true, [r(i) * 2, r(i + 3) * 3, 0]); },
	bottle(add) { add("can", [0.1, 0.24, 0.1], [0, 0.07, 0], "#3f8a55", false, [Math.PI / 2, 0, 0.4]); add("can", [0.04, 0.1, 0.04], [0.06, 0.07, -0.15], "#3f8a55", false, [Math.PI / 2, 0, 0.4]); },
	implant(add) { add("box", [0.12, 0.04, 0.16], [0, 0.04, 0], "#c8d0d8"); add("ball", [0.07, 0.05, 0.07], [0, 0.07, 0], "#4d8dff", true); for (const x of [-0.08, 0.08]) add("box", [0.09, 0.01, 0.02], [x, 0.03, 0.03], "#e0a92e"); },
	// (lying on its side in a cradle, yellow: a barrel stands and is red)
	fueltank(add) {
		add("can", [0.52, 0.74, 0.52], [0, 0.36, 0], FUEL, false, [0, 0, Math.PI / 2]); for (const x of [-0.37, 0.37]) add("ball", [0.2, 0.52, 0.52], [x, 0.36, 0], FUEL);
		for (const x of [-0.24, 0.24]) { add("can", [0.545, 0.07, 0.545], [x, 0.36, 0], DARK, false, [0, 0, Math.PI / 2]); add("box", [0.1, 0.16, 0.5], [x, 0.08, 0], "#59616e"); }
		add("can", [0.14, 0.09, 0.14], [0.05, 0.65, 0], "#59616e"); add("can", [0.2, 0.03, 0.2], [0.05, 0.7, 0], "#c23b2e"); add("box", [0.2, 0.14, 0.02], [0, 0.4, -0.262], "#c23b2e"); add("cone", [0.09, 0.09, 0.02], [0, 0.4, -0.275], "#ffe9a8");
	},
	pipe(add) { add("can", [0.24, 1, 0.24], [0, 0.55, 0.36], FUEL, false, [0, 0, Math.PI / 2]); add("can", [0.29, 0.07, 0.29], [0, 0.55, 0.36], DARK, false, [0, 0, Math.PI / 2]); add("box", [0.08, 0.08, 0.16], [0, 0.55, 0.46], "#59616e"); },
	pipe_end(add) { add("ball", [0.26, 0.26, 0.26], [0, 0.55, 0.36], FUEL); add("can", [0.24, 0.2, 0.24], [0, 0.55, 0.45], FUEL, false, [Math.PI / 2, 0, 0]); add("can", [0.34, 0.05, 0.34], [0, 0.55, 0.48], DARK, false, [Math.PI / 2, 0, 0]); },
	pipe_hole(add) { add("can", [0.13, 0.02, 0.13], [0.22, 0.56, 0.24], "#08090b", false, [Math.PI / 2, 0, 0]); for (let i = 0; i < 5; i++) add("cone", [0.05, 0.12, 0.02], [0.22 + 0.08 * Math.cos(i * 1.26), 0.56 + 0.08 * Math.sin(i * 1.26), 0.21], "#7d6020", false, [-0.6, 0, i * 1.26 - Math.PI / 2]); },
	pipe_jet(add) { for (let i = 0; i < 15; i++) { const t = i / 14, z = 0.2 - 2.1 * t; add("ball", [0.07 + 0.09 * t, 0.06 + 0.05 * t, 0.34], [0.22 * (1 - t), 0.56 + 0.16 * t - 0.7 * t * t, z], "#8f6424", true, [0.9 * t, 0, 0]); } },
	// (in the wall behind it)
	vent(add) { add("box", [0.72, 0.44, 0.04], [0, 0.34, 0.47], "#93a4b6"); add("box", [0.62, 0.34, 0.02], [0, 0.34, 0.445], "#0b0e12"); for (let i = 0; i < 5; i++) add("box", [0.62, 0.03, 0.03], [0, 0.22 + i * 0.06, 0.435], "#c3cdd8", false, [0.6, 0, 0]); },
	vent_open(add) {
		add("box", [0.72, 0.44, 0.04], [0, 0.34, 0.47], "#93a4b6"); add("box", [0.62, 0.34, 0.02], [0, 0.34, 0.445], "#000000");
		add("box", [0.68, 0.03, 0.4], [0.12, 0.05, -0.05], "#93a4b6", false, [0.12, 0.5, 0.05]); for (let i = 0; i < 4; i++) add("box", [0.56, 0.035, 0.03], [0.12, 0.075, -0.17 + i * 0.08], "#2b323b", false, [0.12, 0.5, 0.05]);
	},
	// (beds are the engine's; one that has burnt is black on top)
	bed(add) { add("box", [0.4, 0.05, 0.92], [0, 0.29, 0], "#241f1c"); add("box", [0.46, 0.3, 0.05], [0, 0.2, 0.47], "#38332f"); },
	bunk(add) { add("box", [0.46, 0.05, 0.94], [0, 0.33, 0], "#241f1c"); },
	wheelchair(add) {
		for (const s of [-1, 1]) {
			add("can", [0.52, 0.04, 0.52], [s * 0.25, 0.28, 0.06], "#20252b", false, [0, 0, Math.PI / 2]);
			add("can", [0.4, 0.05, 0.4], [s * 0.25, 0.28, 0.06], STEEL, false, [0, 0, Math.PI / 2]);
			add("can", [0.13, 0.04, 0.13], [s * 0.18, 0.08, -0.26], "#20252b", false, [0, 0, Math.PI / 2]);
			add("box", [0.05, 0.05, 0.34], [s * 0.25, 0.56, 0.0], DARK);
			add("box", [0.03, 0.03, 0.14], [s * 0.18, 0.8, 0.27], DARK);
			add("box", [0.14, 0.03, 0.12], [s * 0.09, 0.09, -0.36], STEEL);
		}
		add("box", [0.42, 0.06, 0.4], [0, 0.34, 0], "#2f74c0");
		add("box", [0.42, 0.42, 0.05], [0, 0.58, 0.2], "#2f74c0");
	},
	counter(add, r) {
		add("box", [1, 0.44, 0.36], [0, 0.22, 0.02], WHITE);
		add("box", [1, 0.05, 0.52], [0, 0.47, 0], "#8fa2b3");
		add("box", [1, 0.09, 0.02], [0, 0.3, -0.17], TEAL);
		add("box", [1, 0.02, 0.02], [0, 0.42, -0.18], "#7fe9ff", true);
		if (r(1) < 0.5) { add("box", [0.3, 0.22, 0.03], [0.1, 0.62, 0.02], DARK); add("box", [0.26, 0.18, 0.01], [0.1, 0.62, 0.042], "#58c7ff", true); }
		else { add("box", [0.2, 0.03, 0.26], [-0.2, 0.51, 0], "#f4f1e4"); add("can", [0.07, 0.1, 0.07], [0.25, 0.54, 0.05], "#d8553c"); }
	},
	cabinet(add, r) {
		add("box", [0.9, 0.7, 0.42], [0, 0.35, 0.22], "#6f7f90");
		for (const x of [-0.22, 0.22]) for (let i = 0; i < 3; i++) {
			const out = r(i + (x > 0 ? 3 : 0)) > 0.86 ? 0.16 : 0;
			add("box", [0.4, 0.2, 0.03 + out], [x, 0.13 + i * 0.22, 0.005 - out / 2], "#93a4b6");
			if (out) add("box", [0.34, 0.05, out], [x, 0.21 + i * 0.22, 0.005 - out / 2], "#f4f1e4");
			add("box", [0.14, 0.025, 0.03], [x, 0.16 + i * 0.22, -0.02 - out], DARK);
		}
		add("box", [0.86, 0.01, 0.38], [0, 0.705, 0.22], "#a9b8c7");
		if (r(9) < 0.5) add("box", [0.26, 0.06 + 0.08 * r(8), 0.2], [0.15, 0.75, 0.2], "#e9e2c8");
	},
	locker(add, r) {
		const color = ["#4f7d8c", "#7a6a4a", "#5d6f58"][Math.floor(r(1) * 3)];
		for (const x of [-0.23, 0.23]) {
			add("box", [0.44, 0.88, 0.4], [x, 0.44, 0.24], color);
			add("box", [0.38, 0.8, 0.02], [x, 0.45, 0.035], "#8fa6ad");
			for (let i = 0; i < 3; i++) add("box", [0.22, 0.02, 0.02], [x, 0.72 + i * 0.05, 0.025], DARK);
			add("box", [0.03, 0.1, 0.03], [x + 0.14, 0.44, 0.02], "#e8c25a");
		}
		add("box", [0.86, 0.01, 0.36], [0, 0.885, 0.24], "#a7bbc1");
	},
	tank(add, r) {
		const color = ["#2fd6a0", "#7fd63a", "#36b9e0"][Math.floor(r(1) * 3)];
		add("can", [0.62, 0.14, 0.62], [0, 0.07, 0.12], DARK); add("can", [0.66, 0.03, 0.66], [0, 0.14, 0.12], STEEL);
		// what floats in it, seen through what it floats in
		add("ball", [0.17, 0.2, 0.17], [0.02, 0.62, 0.1], "#d8b79a"); add("ball", [0.2, 0.32, 0.18], [0, 0.42, 0.12], "#c9a283");
		add("can", [0.5, 0.68, 0.5], [0, 0.49, 0.12], color, true);
		add("can", [0.58, 0.05, 0.58], [0, 0.85, 0.12], STEEL); add("can", [0.3, 0.06, 0.3], [0, 0.9, 0.12], DARK);
		add("can", [0.08, 0.6, 0.08], [0.33, 0.4, 0.34], "#7d8894");
	},
	bench(add, r) {
		add("box", [1, 0.05, 0.62], [0, 0.42, 0], WHITE);
		for (const x of [-0.32, 0.32]) add("box", [0.3, 0.4, 0.5], [x, 0.2, 0.02], "#7d93a6");
		const x = r(1) < 0.5 ? -0.25 : 0.22;
		// a microscope, or a rack of tubes; flasks
		if (r(2) < 0.6) {
			add("box", [0.18, 0.03, 0.22], [x, 0.46, 0], DARK); add("box", [0.05, 0.26, 0.05], [x, 0.58, 0.08], STEEL);
			add("can", [0.07, 0.24, 0.07], [x, 0.64, -0.02], "#e8edf2", false, [0.5, 0, 0]); add("box", [0.12, 0.02, 0.1], [x, 0.51, -0.02], STEEL);
		} else { add("box", [0.3, 0.05, 0.1], [x, 0.48, 0], "#b98b4e"); for (let i = 0; i < 4; i++) add("can", [0.045, 0.16, 0.045], [x - 0.11 + i * 0.075, 0.54, 0], ["#ff6d5a", "#6bff9d", "#62c4ff", "#ffd25a"][i], true); }
		add("cone", [0.17, 0.2, 0.17], [-x, 0.54, 0.1], "#35d58e", true); add("can", [0.05, 0.1, 0.05], [-x, 0.64, 0.1], WHITE);
		add("box", [0.18, 0.01, 0.22], [-x + 0.02, 0.451, -0.14], "#f4f1e4");
	},
	desk(add, r) {
		add("box", [0.96, 0.05, 0.62], [0, 0.4, 0], "#8b6f4e");
		for (const x of [-0.42, 0.42]) add("box", [0.08, 0.38, 0.54], [x, 0.19, 0], "#5d6875");
		add("box", [0.8, 0.26, 0.03], [0, 0.26, -0.25], "#5d6875");
		add("box", [0.42, 0.28, 0.04], [0.02, 0.62, -0.12], DARK); add("box", [0.37, 0.23, 0.01], [0.02, 0.625, -0.097], "#58c7ff", true); add("box", [0.06, 0.1, 0.06], [0.02, 0.46, -0.12], DARK);
		add("box", [0.34, 0.02, 0.12], [0.02, 0.435, 0.12], "#c8d0d8");
		if (r(1) < 0.7) add("box", [0.18, 0.03, 0.24], [-0.32, 0.44, 0.06], "#f4f1e4");
		if (r(2) < 0.6) add("can", [0.08, 0.1, 0.08], [0.36, 0.47, 0.14], "#d8553c");
	},
	rack(add, r) {
		add("box", [0.8, 0.92, 0.6], [0, 0.46, 0], "#252c36"); add("box", [0.7, 0.02, 0.5], [0, 0.925, 0], "#4a5563");
		for (let i = 0; i < 4; i++) {
			add("box", [0.7, 0.15, 0.02], [0, 0.16 + i * 0.2, -0.305], "#3b4553");
			for (let k = 0; k < 4; k++) if (r(i * 4 + k) < 0.75) add("box", [0.06, 0.03, 0.01], [-0.25 + k * 0.16, 0.16 + i * 0.2, -0.32], r(i + k * 5) < 0.7 ? "#4dffa0" : "#ffb03c", true);
		}
		// lights on top as well: from above that is what you see
		for (let k = 0; k < 3; k++) add("box", [0.14, 0.012, 0.04], [-0.2 + k * 0.2, 0.94, -0.2], r(k + 30) < 0.6 ? "#4dffa0" : "#58c7ff", true);
	},
	planter(add, r) {
		add("box", [1, 0.24, 0.6], [0, 0.12, 0], "#8d99a5"); add("box", [0.92, 0.03, 0.52], [0, 0.235, 0], "#3a2a1c");
		for (let i = 0; i < 7; i++) {
			const x = -0.4 + (i % 4) * 0.26 + (i > 3 ? 0.13 : 0), z = i > 3 ? 0.13 : -0.12, h = 0.2 + 0.2 * r(i), tone = ["#3f9a3e", "#5cb648", "#2f7f45"][Math.floor(r(i + 9) * 3)];
			add("cone", [0.24, h, 0.24], [x, 0.25 + h / 2, z], tone); if (r(i + 20) < 0.3) add("ball", [0.08, 0.08, 0.08], [x + 0.05, 0.3 + h * 0.5, z - 0.08], "#ff6a4a");
		}
		for (const x of [-0.47, 0.47]) add("box", [0.03, 0.6, 0.03], [x, 0.5, 0.26], STEEL);
		add("box", [0.96, 0.04, 0.06], [0, 0.8, 0.26], "#ff8ae0", true);
	},
	seat(add) {
		add("box", [0.98, 0.06, 0.34], [0, 0.26, -0.02], "#b0713a"); add("box", [0.98, 0.24, 0.05], [0, 0.42, 0.17], "#b0713a");
		for (const x of [-0.38, 0.38]) add("box", [0.06, 0.26, 0.3], [x, 0.13, 0], DARK);
	},
	pallet(add, r) {
		add("box", [0.94, 0.07, 0.9], [0, 0.035, 0], "#9a7346");
		const tone = (k: number) => ["#b08a55", "#6d86a0", "#a8553f", "#c7b489"][Math.floor(r(k) * 4)];
		add("box", [0.44, 0.34, 0.8], [-0.23, 0.24, 0], tone(1)); add("box", [0.4, 0.26, 0.4], [0.23, 0.2, -0.2], tone(2)); add("box", [0.4, 0.34, 0.36], [0.23, 0.24, 0.22], tone(3));
		if (r(4) < 0.7) add("box", [0.5, 0.26, 0.44], [-0.12, 0.54, 0.08], tone(5));
		add("box", [0.06, 0.36, 0.82], [-0.23, 0.24, 0], "#ffd25a");
	},
	generator(add, r) {
		add("can", [0.92, 0.12, 0.92], [0, 0.06, 0], DARK); add("can", [0.76, 0.5, 0.76], [0, 0.35, 0], "#7c8896");
		add("can", [0.8, 0.07, 0.8], [0, 0.36, 0], r(1) < 0.5 ? "#ff9a3c" : "#58c7ff", true); add("ball", [0.7, 0.3, 0.7], [0, 0.6, 0], "#97a4b2");
		add("can", [0.18, 0.2, 0.18], [0, 0.78, 0], DARK); for (const s of [-1, 1]) add("can", [0.12, 0.9, 0.12], [s * 0.38, 0.45, 0.34], "#b5803c");
	},
	fountain(add) {
		add("can", [1, 0.26, 1], [0, 0.13, 0], "#b9bfc7"); add("can", [0.84, 0.02, 0.84], [0, 0.26, 0], "#2f9fe0", true);
		add("can", [0.18, 0.5, 0.18], [0, 0.4, 0], "#cfd5dc"); add("can", [0.46, 0.06, 0.46], [0, 0.62, 0], "#cfd5dc"); add("can", [0.36, 0.02, 0.36], [0, 0.65, 0], "#5cc4ff", true);
	},
	// (the engine hangs the shelf on the wall: this is what stands below)
	shelf(add, r) { add("box", [0.86, 0.34, 0.34], [0, 0.17, 0.27], "#6f7f90"); for (let i = 0; i < 4; i++) add("box", [0.14, 0.1 + 0.1 * r(i), 0.16], [-0.3 + i * 0.2, 0.4, 0.24], ["#e9e2c8", "#d8553c", "#4aa8ff", "#7dffa0"][Math.floor(r(i + 4) * 4)]); },
	swivel(add) {
		add("can", [0.4, 0.03, 0.4], [0, 0.05, 0], DARK); add("can", [0.06, 0.22, 0.06], [0, 0.16, 0], STEEL);
		add("can", [0.42, 0.07, 0.42], [0, 0.29, 0], "#3a7f9e"); add("box", [0.36, 0.32, 0.06], [0, 0.52, 0.2], "#3a7f9e"); add("box", [0.06, 0.2, 0.04], [0, 0.36, 0.21], STEEL);
	},
	stool(add) { add("can", [0.3, 0.06, 0.3], [0, 0.27, 0], "#c98f4a"); add("can", [0.06, 0.24, 0.06], [0, 0.13, 0], STEEL); add("can", [0.26, 0.03, 0.26], [0, 0.05, 0], DARK); },
	lantern(add) {
		add("can", [0.2, 0.04, 0.2], [0, 0.03, 0], "#39434f"); add("can", [0.14, 0.16, 0.14], [0, 0.13, 0], "#ffb45a", true); add("can", [0.09, 0.1, 0.09], [0, 0.13, 0], "#fff0c0", true); add("cone", [0.2, 0.08, 0.2], [0, 0.25, 0], "#5c6878");
		for (const x of [-0.09, 0.09]) add("box", [0.015, 0.2, 0.015], [x, 0.13, 0], "#8794a3"); add("box", [0.14, 0.015, 0.02], [0, 0.33, 0], "#8794a3");
	},
	torch(add) { add("can", [0.07, 0.22, 0.07], [0, 0.05, 0.08], "#3b434d", false, [Math.PI / 2, 0, 0]); add("can", [0.11, 0.08, 0.11], [0, 0.06, -0.06], "#e0a92e", false, [Math.PI / 2, 0, 0]); add("can", [0.09, 0.02, 0.09], [0, 0.06, -0.11], "#ffffff", true, [Math.PI / 2, 0, 0]); },
};
/** How each is drawn: "lit" by the lamps in its own colours, or by its own shine. */
class Batch {
	readonly pos: number[] = []; readonly normal: number[] = []; readonly color: number[] = []; readonly index: number[] = [];
}

export class Furniture {
	readonly root = new THREE.Group();
	private shapes = { box: new THREE.BoxGeometry(1, 1, 1), can: new THREE.CylinderGeometry(0.5, 0.5, 1, 14), cone: new THREE.ConeGeometry(0.5, 1, 6), ball: new THREE.SphereGeometry(0.5, 10, 7) };
	private lit: THREE.MeshStandardMaterial;
	private shine = new Map<string, THREE.MeshStandardMaterial>();
	private key = "";
	private light: Light;
	private flat: THREE.Texture;
	constructor(light: Light, flat: THREE.Texture) {
		this.light = light; this.flat = flat;
		this.lit = new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.62, metalness: 0.08 });
		light(this.lit, 0, flat);
	}
	/** A material that shines in one colour; the engine's fog of war dims it like all else. Liquid is a little see-through. */
	private glow(color: string) {
		let m = this.shine.get(color);
		if (!m) {
			this.shine.set(color, m = new THREE.MeshStandardMaterial({ color: "#000000", emissive: color, emissiveIntensity: 0.85, roughness: 1, transparent: true, opacity: 0.62, depthWrite: false }));
			this.light(m, 0, this.flat);
		}
		return m;
	}

	sync(g: Game) {
		const l = g.level, known = (p: Pos) => !!g.explored[idx(l, p.x, p.y)];
		const all: { kind: Kind; x: number; y: number; dir?: Dir; worn: boolean; off?: [number, number] }[] = [
			...l.cover.filter(c => MODELS[c.kind] && known(c) && (c.kind !== "bed" && c.kind !== "bunk" || c.burnt)).map(c => ({ kind: c.kind, x: c.x, y: c.y, dir: c.dir, worn: c.hp <= c.max / 2 || !!c.burnt })), ...(l.chairs ?? []).filter(known).map(c => ({ ...c, worn: false })),
			...(l.remains ?? []).filter(q => q.kind !== "body" && q.kind !== "husk" && known(q)).map(q => ({ ...q, worn: false })),
			...(l.pipes ?? []).flatMap(q => q.cells.filter(known).flatMap(c => { const along = (n: number): [number, number] => q.side ? [0, n * 0.5] : [n * 0.5, 0], at = { ...c, dir: ((q.side + 4) % 8) as Dir, worn: false }; return [{ ...at, kind: "pipe" as Kind }, ...(c === q.cells[0] || c === q.cells.at(-1) ? [{ ...at, kind: "pipe_end" as Kind, off: along(c === q.cells[0] ? -1 : 1) }] : []), ...(q.hole && q.hole.x === c.x && q.hole.y === c.y ? [{ ...at, kind: "pipe_hole" as Kind }, ...(q.t && !q.lit ? [{ ...at, kind: "pipe_jet" as Kind }] : [])] : [])]; })),
		];
		const plants = l.cover.filter(c => c.kind === "plant" && known(c));
		const key = `${g.deck}|` + plants.map(c => `${c.x},${c.y}${c.burnt ? "w" : ""}`).join(";") + "|" + all.map(c => `${c.kind}${c.x},${c.y},${c.dir}${c.worn ? "w" : ""}`).join(";");
		if (key === this.key) return;
		this.key = key;
		this.clear();
		const batches = new Map<string, Batch>(), m = new THREE.Matrix4(), part = new THREE.Matrix4(), n = new THREE.Matrix3(), v = new THREE.Vector3(), q = new THREE.Quaternion(), e = new THREE.Euler(), color = new THREE.Color();
		for (const c of all) {
			const dir = DIRS[c.dir ?? 4];
			// (worn ones stand askew and are scorched)
			m.makeRotationFromEuler(e.set(c.worn ? 0.05 : 0, Math.atan2(-dir[0], -dir[1]) + (c.worn ? 0.12 : 0), c.worn ? 0.06 : 0)).setPosition(c.x + (c.off?.[0] ?? 0), 0.02 + floorAt(l, c), c.y + (c.off?.[1] ?? 0));
			MODELS[c.kind]!((shape, size, at, hex, glow, turn) => {
				const name = glow ? hex : "", b = batches.get(name) ?? batches.set(name, new Batch()).get(name)!, s = this.shapes[shape], base = b.pos.length / 3;
				part.compose(v.set(...at), q.setFromEuler(turn ? e.set(...turn) : e.set(0, 0, 0)), new THREE.Vector3(...size)).premultiply(m);
				n.getNormalMatrix(part); color.set(hex); if (c.worn) color.multiplyScalar(0.55);
				const pos = s.attributes.position, nor = s.attributes.normal;
				for (let i = 0; i < pos.count; i++) {
					v.fromBufferAttribute(pos, i).applyMatrix4(part); b.pos.push(v.x, v.y, v.z);
					v.fromBufferAttribute(nor, i).applyMatrix3(n).normalize(); b.normal.push(v.x, v.y, v.z);
					b.color.push(color.r, color.g, color.b);
				}
				for (const i of s.index!.array) b.index.push(base + i);
			}, k => chance(c.x, c.y, k));
		}
		if (plants.length) {
			// the engine's potted plant: one picture that leans back to face you, as the viewer never walks round it
			const pos: number[] = [], normal: number[] = [], uv: number[] = [], tone: number[] = [], index: number[] = [];
			for (const c of plants) {
				const flip = chance(c.x, c.y, 1) < 0.5 ? -1 : 1, size = 0.85 + 0.2 * chance(c.x, c.y, 2), base = pos.length / 3, y = 0.03 + floorAt(l, c), k = c.burnt ? 0.2 : 1;
				for (const [s, h] of [[-1, 0], [1, 0], [1, 1], [-1, 1]]) { pos.push(c.x + 0.25 * size * s, y + h * 0.82 * size, c.y + 0.16 - h * 0.44 * size); normal.push(0, 0.6, 0.8); uv.push((s * flip + 1) / 2, h); tone.push(k, k, k); }
				index.push(base, base + 1, base + 2, base, base + 2, base + 3);
			}
			const o = new THREE.BufferGeometry();
			for (const [name, data, n] of [["position", pos, 3], ["normal", normal, 3], ["uv", uv, 2], ["color", tone, 3]] as const) o.setAttribute(name, new THREE.Float32BufferAttribute(data, n));
			o.setIndex(index); const mesh = new THREE.Mesh(o, this.leaves()); mesh.frustumCulled = false; this.root.add(mesh);
		}
		for (const [name, b] of batches) {
			const o = new THREE.BufferGeometry();
			o.setAttribute("position", new THREE.Float32BufferAttribute(b.pos, 3)); o.setAttribute("normal", new THREE.Float32BufferAttribute(b.normal, 3)); o.setAttribute("color", new THREE.Float32BufferAttribute(b.color, 3));
			// (the lit materials read their maps by these)
			o.setAttribute("uv", new THREE.Float32BufferAttribute(new Float32Array(b.pos.length / 3 * 2), 2));
			o.setIndex(b.index);
			const mesh = new THREE.Mesh(o, name ? this.glow(name) : this.lit);
			mesh.frustumCulled = false; mesh.renderOrder = name ? 1 : 0;
			this.root.add(mesh);
		}
	}
	private green: THREE.MeshStandardMaterial | null = null;
	private leaves() {
		if (this.green) return this.green;
		const [map, normal] = ["diffuse", "normal"].map(kind => { const t = new THREE.TextureLoader().load(`${import.meta.env.BASE_URL}textures/plant1/${kind}.png`); t.magFilter = THREE.NearestFilter; if (kind === "diffuse") t.colorSpace = THREE.SRGBColorSpace; return t; });
		this.green = new THREE.MeshStandardMaterial({ map, vertexColors: true, emissiveMap: map, emissive: "#ffffff", emissiveIntensity: 0.12, roughness: 0.8, alphaTest: 0.5, side: THREE.DoubleSide }); this.light(this.green, 1, normal);
		return this.green;
	}
	private clear() { for (const o of this.root.children) (o as THREE.Mesh).geometry.dispose(); this.root.clear(); }
	dispose() { this.clear(); this.lit.dispose(); this.green?.map?.dispose(); this.green?.dispose(); for (const m of this.shine.values()) m.dispose(); for (const s of Object.values(this.shapes)) s.dispose(); }
}
