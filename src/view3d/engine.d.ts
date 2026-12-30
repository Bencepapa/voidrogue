// The parts of the Void Crew engine (the `engine` submodule) this game uses. Its sources are written for other compiler
// settings, so they are bundled but not type-checked here: these few shapes are all that is relied on.
declare module "@engine/components/GameViewport" {
	import type { ComponentType } from "react";
	import type { Material, PerspectiveCamera, Scene, Texture } from "three";
	export interface ExternalView {
		attach(scene: Scene, light: (material: Material, normalStrength: number, normalMap: Texture) => void, picking: unknown, smoke: (emitters: import("./fumes.ts").Emitter[]) => () => void): () => void;
		square?(): boolean;
		apply(camera: PerspectiveCamera, dt: number, wallHeight: number): { fx: number; fz: number };
	}
	export interface CellReveal { width: number; height: number; levels: Uint8Array }
	export const DEFAULT_SETTINGS: Record<string, unknown>;
	export const GameViewport: ComponentType<{
		map: object; shipAccent?: number | null; pos: { x: number; y: number }; dir: "N" | "E" | "S" | "W"; elevation: number; openDoors: ReadonlySet<string>;
		actors: readonly object[]; externalView: ExternalView; cellReveal: CellReveal; noLoot: boolean; spriteLean: number; actorShadow: { opacity: number; size: number }; actorGlow: { alive: number; fallen: number }; settings: Record<string, unknown>; onReady: (mapId: string) => void; onStats?: (stats: object) => void;
	}>;
}
declare module "@engine/game/mapFormat" { export function parseMap(id: string, file: object): { cells: string[][]; doors?: unknown[]; props?: unknown[]; lights?: unknown[] } }
declare module "@engine/game/worlds" { export function registerMapWorld(id: string, world: "scifi" | "fantasy"): void; export function setActiveWorld(world: "scifi" | "fantasy"): void }
declare module "@engine/game/clock" { export const gameClock: { now(): number } }
declare module "@engine/game/sharedBuiltins" { export const bundledDefinitions: { door: Record<string, { rev: number; definition: unknown }> } }
declare module "@engine/editor/sharedDoorTypes" { export function installBundledDoors(): void }
declare module "@engine/render/textureSets" { export const TEXTURE_SETS: Record<string, object> }
declare module "@engine/render/textureTuning" { export function setTextureTuning(id: string, value: object): void }
declare module "@engine/render/extraLights" { export const EXTRA_LIGHTS: { list: { key: string; x: number; y: number; z: number; color: number; intensity: number; range: number }[] } }
declare module "@engine/render/rimLight" { export const RIM_LIGHT: { value: number } }
declare module "@engine/render/space" { export function getStarfield(): import("three").CubeTexture }
declare module "@engine/game/props" { export const PROP_TYPES: Record<string, object> }
declare module "@engine/game/actors" { export const ACTOR_TYPES: Record<string, Record<string, unknown>> }
declare module "@engine/render/lens" { import type { PerspectiveCamera } from "three"; export function cameraLens(c: PerspectiveCamera): number; export function pickPoint<P extends { x: number; y: number }>(c: PerspectiveCamera, p: P): P; export function shownPoint<P extends { x: number; y: number }>(c: PerspectiveCamera, p: P): P }
// VoidCrew's model of sound (no React, no three.js: these go into the main bundle)
declare module "@engine/game/acousticZones" { export interface Acoustics { reverb: number; decay: number; softness: number; insulation: number } export const PRESETS: Record<"corridor" | "room" | "hall" | "cave" | "outdoor", Acoustics> }
declare module "@engine/audio/rear" { export function rearFilter(behind: number, strength?: number): { cutoff: number; gain: number } }
declare module "@engine/audio/roomMix" { export function insulationFactor(insulation: number): number; export function wetSend(reverb: number, distance: number): number }
declare module "@engine/audio/stereo" { export function stereoPan(ears: { x: number; z: number; fx: number; fz: number }, x: number, z: number, input: { distance: number; level: number; portal?: boolean }): number }
declare module "@engine/audio/soundField" {
	type Blocked = (x: number, y: number) => boolean;
	type Cell = { x: number; y: number };
	export interface PathField { start: Cell; steps: Map<number, number>; from: Map<number, number> }
	export function muffle(walls: number, factor?: number): { cutoff: number; gain: number };
	export function wallsBetween(ax: number, az: number, bx: number, bz: number, blocked: Blocked): number;
	export function pathField(start: Cell, blocked: Blocked, maxSteps: number): PathField;
	export function pathTo(field: PathField, target: Cell): Cell[] | null;
	export function portalDirection(ears: { x: number; z: number }, path: readonly Cell[], blocked: Blocked): { x: number; z: number };
	export function behindness(ears: { x: number; z: number; fx: number; fz: number }, x: number, z: number): number;
}
declare module "@engine/audio/reverbBus" { export interface ReverbBus { input: AudioNode; setRoom(decay: number, softness: number): void; level(): number } export function createReverbBus(c: BaseAudioContext, to: AudioNode): ReverbBus }
declare module "@engine/game/lightEffects" { export function lightLevel(effect: "flicker" | "spark" | "pulse", seed: number, t: number): number }
