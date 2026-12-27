import type { ChairKind, CoverKind } from "./types.ts";

/**
 * Groups of furniture that belong together, drawn in letters. gen.ts lays them down before anything else, as near to the
 * middle of the room as they fit, upright or turned; what would close something off is left out.
 *
 * In a plan "." is floor that must be there and stays free, a blank is anything, and a letter is looked up in KEY: what
 * stands there, and how likely it is.
 */
export interface Layout {
	id: string;
	/** by the names of the rooms, or by decks: in one bigger room of each */
	rooms?: string[]; decks?: number[];
	/** how likely, and how often in the same room */
	odds: number; times?: number;
	/** one of these; of a list of sizes, the first that fits */
	plans: string[][]; pick: "any" | "first";
	/** the floor under all of it is hatched */
	pad?: true;
}
export const KEY: Record<string, { what: CoverKind | ChairKind; odds: number }> = {
	T: { what: "table", odds: 1 },
	s: { what: "stool", odds: 0.85 },
	F: { what: "fueltank", odds: 1 },
};
export const LAYOUTS: Layout[] = [
	// a mess: tables pushed together, people on both sides
	{ id: "long table", rooms: ["Canteen", "Staff Mess", "Crew Lounge"], odds: 1, times: 2, pick: "first", plans: [
		["sssss", "TTTTT", "sssss"],
		["ssss", "TTTT", "ssss"],
		["sss", "TTT", "sss"],
	] },
	// where they keep the fuel: one, two or four tanks on a hatched square
	{ id: "fuel store", decks: [3, 5], odds: 1, pick: "any", pad: true, plans: [
		["...", ".F.", "..."],
		["....", ".FF.", "...."],
		["....", ".FF.", ".FF.", "...."],
	] },
	{ id: "fuel store", decks: [1], odds: 0.35, pick: "any", pad: true, plans: [["...", ".F.", "..."], ["....", ".FF.", "...."]] },
];
