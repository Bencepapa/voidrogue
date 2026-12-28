import type { DoorType } from "./level.ts";

/** How the doors of each deck open: the clean decks have two leaves that part, the working ones a heavy one that slides into the wall. */
const PARTING = new Set([0, 1, 4, 6]);
export const doorTypeId = (deck: number) => `scifi_door_00000000-0000-4000-8000-00000000000${deck}`;
/** (the seam in the picture of a lift's door is not in its middle: it is one leaf that slides aside, on every deck) */
export const liftTypeId = (deck: number) => `scifi_door_00000000-0000-4000-8000-00000000001${deck}`;
export const doorTypeOf = (deck: number, textures: { door?: string; doorFrame?: string }, lift = false): DoorType => ({ name: `voidrogue ${lift ? "lift " : ""}${deck}`, leaf: textures.door ?? "door1", frame: textures.doorFrame ?? "doorframe1", motion: !lift && PARTING.has(deck) ? "split" : "slide", hinge: "left", swingTo: "front", angle: 90, tuck: true });
