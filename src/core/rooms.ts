import type { ChairKind, CoverKind, FurnitureKind } from "./types.ts";

/**
 * What makes one room unlike another: its outline and what stands in it. An outline is cut out of the room's rectangle.
 * It always keeps the middle, reaches all four sides, and is one piece, whatever the size.
 * (Many of the outlines come from looking at TraumaRL's vaults; the furniture list does too.)
 */
export type Shape = "full" | "cut" | "rhomb" | "plus" | "ell" | "tee" | "pillars" | "comb" | "bay" | "ring" | "long";

/** Is cell i, j of a w × h room floor? `turn` 0 to 3 is which way an uneven one lies. */
export function inShape(shape: Shape, w: number, h: number, i: number, j: number, turn: number): boolean {
	const cx = w >> 1, cy = h >> 1, dx = Math.abs(i - cx), dy = Math.abs(j - cy), ei = Math.min(i, w - 1 - i), ej = Math.min(j, h - 1 - j);
	switch (shape) {
		case "cut": return ei + ej >= 2;
		case "rhomb": return dx + dy <= Math.max(cx, cy) + (cx === cy ? 1 : 0);
		case "plus": return ei >= w >> 2 || ej >= 2;
		case "ell": return (turn & 1 ? i <= cx : i >= cx) || (turn & 2 ? j <= cy : j >= cy);
		case "tee": return (turn & 1 ? j <= cy : j >= cy) || ei >= Math.floor(w / 3);
		case "pillars": return !(ei >= 2 && (i - 2) % 3 === 0 && (h > 6 ? j === 2 || j === h - 3 : j === 1 || j === h - 2));
		case "comb": return !(ej === 0 && ei >= 2 && i % 2 === 0);
		case "bay": return j !== cy || dx <= 1;
		case "ring": return !(dx <= 2 && dy <= 2 && dx + dy >= 3);
		default: return true;
	}
}
/** The sizes an outline works with. */
export const SHAPE_SIZE: Partial<Record<Shape, readonly [w: number, h: number][]>> = {
	cut: [[8, 7], [9, 7], [7, 7], [9, 8]], rhomb: [[9, 7], [7, 7], [9, 7]], plus: [[9, 7], [10, 8], [8, 7]], ell: [[9, 7], [10, 8], [8, 8]], tee: [[9, 7], [10, 8]],
	pillars: [[10, 8], [10, 7], [10, 6]], comb: [[9, 6], [9, 7], [9, 5]], bay: [[9, 7], [8, 7], [10, 7]], ring: [[9, 7], [9, 8]], long: [[10, 3], [10, 4], [3, 8], [4, 8]],
};
/** The outlines of each deck besides plain rectangles, and how often two rooms are thrown into one. */
export const BUILD: { shapes: Shape[]; odd: number; open: number }[] = [
	/* Quarantine */ { shapes: ["bay", "ell", "long", "cut"], odd: 0.55, open: 0.2 },
	/* Concourse */ { shapes: ["pillars", "cut", "plus", "pillars", "long"], odd: 0.7, open: 0.65 },
	/* Hydroponics */ { shapes: ["long", "tee", "cut", "ell"], odd: 0.55, open: 0.5 },
	/* Cargo Hold */ { shapes: ["pillars", "ell", "tee", "long"], odd: 0.6, open: 0.65 },
	/* Laboratories */ { shapes: ["rhomb", "comb", "cut", "bay", "plus"], odd: 0.75, open: 0.2 },
	/* Reactor */ { shapes: ["ring", "rhomb", "cut", "pillars", "ring"], odd: 0.75, open: 0.3 },
	/* Signal Deck */ { shapes: ["rhomb", "plus", "comb", "pillars", "ell"], odd: 0.7, open: 0.35 },
];

/** wall: back to a wall · row: in lines with an aisle · mid: free on all sides, with a chair · line: three side by side, somebody's place behind it · any */
export const PLACE: Record<FurnitureKind, "wall" | "row" | "mid" | "line" | "any"> = {
	bed: "wall", bunk: "wall", shelf: "wall", kitchen: "wall", cabinet: "wall", locker: "wall", tank: "wall", table: "mid", desk: "mid", generator: "mid", fountain: "mid",
	bench: "row", rack: "row", planter: "row", seat: "row", counter: "line", wheelchair: "any", pallet: "any", plant: "any",
};
/** What a hit has to get through. Those not listed are bolted down and take no harm. */
export const COVER_HP: Partial<Record<CoverKind, number>> = {
	bed: 34, bunk: 34, table: 28, crate: 30, barrier: 60, barrel: 8, barrels: 14, transformer: 8, fueltank: 24, wheelchair: 14, counter: 50, cabinet: 34, locker: 34, tank: 12, desk: 28, bench: 34, rack: 40, planter: 24, seat: 20, pallet: 44, generator: 50, kitchen: 34, plant: 6,
};
export const COVER_NAME: Partial<Record<CoverKind, string>> = {
	clamp: "docking clamp",	bunk: "crew bed", fueltank: "fuel tank", barrels: "stack of barrels", kitchen: "galley", cabinet: "filing cabinet", tank: "specimen tank", bench: "lab bench", container: "freight container", rack: "server rack", seat: "bench", pallet: "stack of freight", plant: "potted plant",
};
/** What does not just fall apart when it is broken: how hard it hits them, how hard you, and what it says in the panel. */
export const BLASTS: Partial<Record<CoverKind, { foes: number; you: number; fire: boolean; help: string }>> = {
	barrel: { foes: 28, you: 20, fire: true, help: "Explodes when shot: 28 damage to everything near, 20 to you. You can push it ahead of you." },
	barrels: { foes: 45, you: 32, fire: true, help: "Three of them, tied together. They go up as one: 45 damage to everything within three cells, 32 to you." },
	transformer: { foes: 30, you: 20, fire: false, help: "Cover, but one shot is enough for it, theirs as well. Then its charge goes through everything within three cells: 30 damage, 20 to you, machines stop, and you lose your shield and your energy." },
	fueltank: { foes: 40, you: 28, fire: true, help: "A pistol or a shotgun only makes a hole: 8 cells of fuel run out, 2 a turn. A second hit strikes sparks. A laser, a grenade or fire blows it up, as long as it is not empty: 40 damage to everything near, 28 to you. Their shots do the same as yours." },
	kitchen: { foes: 28, you: 20, fire: true, help: "There is gas in it. It is good cover until something breaks it or sets fire to it. Then it explodes: 28 damage to everything near, 20 to you." },
	generator: { foes: 50, you: 35, fire: true, help: "It runs quietly until something breaks it: about five pistol shots, or fire. Then it explodes: 50 damage to everything near, 35 to you. Good to shoot when they stand beside it, bad to hide behind." },
	rack: { foes: 0, you: 10, fire: false, help: "Cover. Broken, it lets off its charge: machines beside it stop for 3 turns, and it does 10 to you." },
};
/** How often a bigger room of each deck has pillars that hold its ceiling up, and how often they stand half in the walls of a room (or passage). */
export const PILLARS: { free: number; walls: number }[] = [
	/* Quarantine */ { free: 0, walls: 0.3 }, /* Concourse */ { free: 0.85, walls: 0.5 }, /* Hydroponics */ { free: 0, walls: 0 }, /* Cargo Hold */ { free: 0.7, walls: 0.9 },
	/* Laboratories */ { free: 0, walls: 0 }, /* Reactor */ { free: 0.35, walls: 1 }, /* Signal Deck */ { free: 0.6, walls: 0 }, /* Ship Bay */ { free: 0, walls: 0.9 },
];
/** What catches fire. (What has fuel or gas in it, see BLASTS, does as well, and blows up a turn later.) */
export const BURNS: ReadonlySet<CoverKind> = new Set(["crate", "pallet", "bed", "bunk", "table", "desk", "seat", "counter", "cabinet", "shelf", "planter", "plant", "bench", "rack"]);
/** What burns with so much smoke that nobody sees through it. */
export const SMOKY: ReadonlySet<CoverKind> = new Set(["bench", "rack"]);
/** Metal and stone: a hit on it strikes grey dust and sparks, on the rest splinters. */
export const HARD: ReadonlySet<CoverKind> = new Set(["pillar", "sentry", "container", "ship", "clamp", "barrier", "barrel", "barrels", "transformer", "fueltank", "locker", "cabinet", "generator", "rack", "kitchen", "fountain", "tank", "shelf"]);
/** Big pieces: a hit throws up more dust. */
export const BIG: ReadonlySet<CoverKind> = new Set(["container", "pallet", "pillar", "generator", "barrier", "counter", "kitchen", "fountain", "fueltank", "transformer", "bunk"]);
export const nameOfCover = (kind: CoverKind) => COVER_NAME[kind] ?? kind;
/** Who sits where. */
export const CHAIR: Partial<Record<FurnitureKind, ChairKind>> = { desk: "swivel", counter: "swivel", table: "stool", bench: "stool" };

type Kit = Partial<Record<FurnitureKind, number>>;
const WARD: Kit = { bed: 4, wheelchair: 2, cabinet: 1 }, OFFICE: Kit = { desk: 1, cabinet: 3, plant: 2 }, LAB: Kit = { bench: 4, tank: 3, desk: 1 }, FREIGHT: Kit = { pallet: 6 }, GREEN: Kit = { planter: 8, locker: 1 }, MACHINES: Kit = { generator: 2, locker: 2, desk: 1 }, SERVERS: Kit = { rack: 8, desk: 1 }, MESS: Kit = { kitchen: 3, table: 1, plant: 2 }, HALL: Kit = { seat: 6, plant: 3 };
/** The rooms that would be high on a real station. Only the 3D view knows. */
export const HALLS: ReadonlySet<string> = new Set(["Departures", "Loading Hall", "Echo Chamber", "Waiting Hall", "Arrivals", "Ticket Hall", "Promenade", "Chapel", "Fountain Court", "Baggage", "Mist Hall", "Orchard", "Bay 1", "Bay 2", "Bay 3", "Crane Pit", "Loader Garage", "Fume Hall", "Centrifuge", "Turbine Hall", "Coolant Pumps", "Heat Exchange", "Relay Hall", "Server Nave"]);

/** By the name on the door: the furniture tells you where you are. */
export const KITS: Record<string, Kit> = {
	"Ward A": WARD, "Ward B": WARD, "Isolation": { bed: 2, tank: 1, wheelchair: 1 }, "Scan Room": { bed: 1, rack: 2, desk: 1 }, "Dispensary": { counter: 1, shelf: 3, cabinet: 2 }, "Cold Store": { locker: 4, tank: 2 },
	"Nurse Post": { counter: 1, cabinet: 3, desk: 1, wheelchair: 1, plant: 1 }, "Theatre 2": { bed: 1, bench: 2, tank: 1, cabinet: 1 }, "Laundry": { locker: 4, wheelchair: 2 }, "Waiting Hall": { seat: 6, plant: 2, wheelchair: 2 }, "Records": { cabinet: 7, desk: 1 }, "Staff Mess": MESS,
	"Arrivals": { counter: 1, seat: 4, plant: 2 }, "Ticket Hall": { counter: 2, plant: 2 }, "Promenade": { seat: 4, plant: 6 }, "Tea House": { table: 4, counter: 1, plant: 2 }, "Lost Property": { shelf: 4, counter: 1 }, "Chapel": { seat: 8 }, "Barber": { counter: 1, table: 1, plant: 1 },
	"Security Desk": { counter: 1, desk: 2, locker: 3 }, "Baggage": { pallet: 5, counter: 1 }, "Fountain Court": { fountain: 1, plant: 6, seat: 3 }, "Small Bank": { counter: 2, cabinet: 3 }, "Night Kiosk": { counter: 1, table: 2 },
	"Seed Vault": { locker: 6, bench: 2 }, "Mist Hall": GREEN, "Pump Room": MACHINES, "Orchard": { planter: 6, plant: 5 }, "Compost": { pallet: 3, planter: 3 }, "Lamp Bay": GREEN, "Tool Crib": { locker: 5, bench: 1 }, "Apiary": { cabinet: 4, planter: 3 }, "Water Lab": { bench: 3, tank: 4 }, "Canteen": MESS, "Drying Loft": { planter: 5, shelf: 2 }, "Potting Room": { bench: 3, plant: 5 },
	"Bay 1": FREIGHT, "Bay 2": FREIGHT, "Bay 3": FREIGHT, "Crane Pit": { pallet: 4, generator: 1 }, "Customs": { counter: 2, cabinet: 2, pallet: 1 }, "Weighing Room": { counter: 1, pallet: 2 }, "Pallet Store": { pallet: 8 }, "Loader Garage": { generator: 1, locker: 3, bench: 2 }, "Foreman's Box": OFFICE, "Cold Freight": { pallet: 4, tank: 2 }, "Strapping Room": { bench: 3, pallet: 2 }, "Lost Freight": { pallet: 6, plant: 1 },
	"Departures": { seat: 5, plant: 2 }, "Loading Hall": { pallet: 3 }, "Containment": { tank: 3 }, "Assay Room": LAB, "Clean Room": { bench: 5, locker: 1 }, "Tissue Bank": { tank: 7, desk: 1 }, "Optics": { bench: 4, rack: 1 }, "Animal House": { tank: 5, bench: 2 }, "Implant Shop": { bed: 1, bench: 3, cabinet: 2 }, "Autoclave": { locker: 3, bench: 2 }, "Sample Store": { tank: 14, cabinet: 2 }, "Seminar Room": { seat: 6, desk: 1 }, "Fume Hall": LAB, "Centrifuge": { generator: 1, bench: 3 }, "Dr. Halloran's Office": { desk: 1, cabinet: 4, tank: 1, plant: 1 },
	"Control Room": { desk: 4, rack: 3 }, "Turbine Hall": { generator: 4 }, "Coolant Pumps": MACHINES, "Rod Store": { tank: 5, locker: 2 }, "Decontamination": { locker: 4, bench: 1 }, "Heat Exchange": MACHINES, "Switchgear": { rack: 6 }, "Shift Lockers": { locker: 7, seat: 2 }, "Shield Works": { bench: 3, pallet: 2 }, "Steam Trap": { generator: 3 }, "Battery Vault": SERVERS, "Waste Lock": { tank: 3, pallet: 2 },
	"Relay Hall": SERVERS, "Echo Lab": { bench: 3, rack: 3 }, "Server Nave": { rack: 10 }, "Array Control": { desk: 4, rack: 2 }, "Crew Lounge": { bunk: 3, table: 2, plant: 1, kitchen: 1 }, "Battery Room": { rack: 5, generator: 1 }, "Tape Archive": { cabinet: 7, desk: 1 }, "Workshop": { bench: 4, locker: 3 }, "Overseer's Office": { desk: 1, cabinet: 3, plant: 3, shelf: 1 }, "Listening Post": { desk: 3, rack: 2 }, "Cable Loft": { rack: 4, pallet: 2 }, "Guard Post": { bunk: 2, locker: 3, desk: 1 },
};
