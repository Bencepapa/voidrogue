// The parts of the Void Crew engine (the `engine` submodule) this game uses. Its sources are written for other compiler
// settings, so they are bundled but not type-checked here: these few shapes are all that is relied on.
declare module "@engine/components/GameViewport" {
	import type { ComponentType } from "react";
	import type { Material, PerspectiveCamera, Scene, Texture } from "three";
	export interface ExternalView {
		attach(scene: Scene, light: (material: Material, normalStrength: number, normalMap: Texture) => void): () => void;
		apply(camera: PerspectiveCamera, dt: number, wallHeight: number): { fx: number; fz: number };
	}
	export interface CellReveal { width: number; height: number; levels: Uint8Array }
	export const DEFAULT_SETTINGS: Record<string, unknown>;
	export const GameViewport: ComponentType<{
		map: object; pos: { x: number; y: number }; dir: "N" | "E" | "S" | "W"; elevation: number; openDoors: ReadonlySet<string>;
		actors: readonly object[]; externalView: ExternalView; cellReveal: CellReveal; noLoot: boolean; spriteLean: number; actorShadow: { opacity: number; size: number }; actorGlow: { alive: number; fallen: number }; settings: Record<string, unknown>; onReady: (mapId: string) => void; onStats?: (stats: object) => void;
	}>;
}
declare module "@engine/game/mapFormat" { export function parseMap(id: string, file: object): { cells: string[][]; doors?: unknown[]; props?: unknown[]; lights?: unknown[] } }
declare module "@engine/game/worlds" { export function registerMapWorld(id: string, world: "scifi" | "fantasy"): void; export function setActiveWorld(world: "scifi" | "fantasy"): void }
declare module "@engine/game/clock" { export const gameClock: { now(): number } }
declare module "@engine/game/sharedBuiltins" { export const bundledDefinitions: { door: Record<string, { rev: number; definition: unknown }> } }
declare module "@engine/editor/sharedDoorTypes" { export function installBundledDoors(): void }
declare module "@engine/render/space" { export function getStarfield(): import("three").CubeTexture }
declare module "@engine/game/props" { export const PROP_TYPES: Record<string, object> }
declare module "@engine/game/actors" { export const ACTOR_TYPES: Record<string, Record<string, unknown>> }
declare module "@engine/render/lens" { import type { PerspectiveCamera } from "three"; export function cameraLens(c: PerspectiveCamera): number; export function pickPoint<P extends { x: number; y: number }>(c: PerspectiveCamera, p: P): P; export function shownPoint<P extends { x: number; y: number }>(c: PerspectiveCamera, p: P): P }
