import type { WareId, WeaponId } from "./types.ts";

export const DECKS = ["Quarantine", "Concourse", "Hydroponics", "Cargo Hold", "Laboratories", "Reactor", "Signal Deck"];
export const ROOMS = [
	["Ward A", "Ward B", "Scan Room", "Dispensary", "Cold Store", "Nurse Post", "Theatre 2", "Laundry", "Waiting Hall", "Records", "Isolation", "Staff Mess"],
	["Arrivals", "Ticket Hall", "Promenade", "Tea House", "Lost Property", "Chapel", "Barber", "Security Desk", "Baggage", "Fountain Court", "Small Bank", "Night Kiosk"],
	["Seed Vault", "Mist Hall", "Pump Room", "Orchard", "Compost", "Lamp Bay", "Tool Crib", "Apiary", "Water Lab", "Canteen", "Drying Loft", "Potting Room"],
	["Bay 1", "Bay 2", "Bay 3", "Crane Pit", "Customs", "Weighing Room", "Pallet Store", "Loader Garage", "Foreman's Box", "Cold Freight", "Strapping Room", "Lost Freight"],
	["Assay Room", "Clean Room", "Tissue Bank", "Optics", "Animal House", "Implant Shop", "Autoclave", "Sample Store", "Seminar Room", "Fume Hall", "Centrifuge", "Dr. Halloran's Office"],
	["Control Room", "Turbine Hall", "Coolant Pumps", "Rod Store", "Decontamination", "Heat Exchange", "Switchgear", "Shift Lockers", "Shield Works", "Steam Trap", "Battery Vault", "Waste Lock"],
	["Relay Hall", "Echo Lab", "Server Nave", "Array Control", "Crew Lounge", "Battery Room", "Tape Archive", "Workshop", "Overseer's Office", "Listening Post", "Cable Loft", "Guard Post"],
];
export const WEAPONS: Record<WeaponId, { name: string; dmg: number; range: number; noise: number; max: number; help: string }> = {
	pistol: { name: "Pistol", dmg: 10, range: 9, noise: 9, max: 0, help: "One accurate shot. Never runs dry." },
	shotgun: { name: "Shotgun", dmg: 26, range: 5, noise: 13, max: 6, help: "Hits everything in a cone, weaker with distance. Double damage to cover." },
	laser: { name: "Laser", dmg: 25, range: 30, noise: 4, max: 2, help: "Burns through everything in line and ignores cover. Two charges, one returns every 12 turns." },
};
export const WARES: Record<WareId, { name: string; drain: number; help: string }> = {
	aegis: { name: "Aegis", drain: 1, help: "Hits drain only half as much shield. Uses 1 energy a turn." },
	surge: { name: "Surge", drain: 2, help: "You act twice each turn, and moving halves the damage you take (normally -25%). Uses 2 energy a turn." },
};
export const ENEMIES = {
	skitter: { name: "Skitter", hp: 16, dmg: 11, help: "Fast claws, only bites next to you. Cannot open doors: let one shut between you." },
	trooper: { name: "Husk trooper", hp: 30, dmg: 15, help: "A crew member the implant kept walking. Aims for one turn, then shoots. Uses cover and opens doors." },
	brute: { name: "Loader brute", hp: 70, dmg: 24, help: "Slow. Smashes cover and doors. Keep your distance." },
	turret: { name: "Sentry turret", hp: 60, dmg: 12, help: "Aims, fires three shots, then cools for two turns. Armoured in front (half damage), open at the back (double damage)." },
	camera: { name: "Camera", hp: 5, dmg: 0, help: "Sweeps the floor. Two turns in its light raise the alarm and bring a patrol." },
} as const;

/** {card} and {door} are places, {c} the colour. Each one becomes a card in the crew log. */
export const CLUE_LOGS: [string, string][] = [
	["Orderly Vance", "They sealed {door} with the {c} lock again. Fine. My {c} card is in {card}, and I am not going back in there to get it."],
	["Tech Okoro", "If anyone still reads these: the {c} card is in {card}. It opens the lock at {door}. Go quietly. The cameras tell them everything."],
	["Quartermaster Lund", "Found one {c} card, left in {card}, against regulations. The lock at {door} stays shut until someone apologises."],
	["Guard Ferreira", "We drew lots. I carried the {c} card as far as {card}. If I don't come back, {door} is the way out."],
	["Porter Anselm", "To whoever has the night shift: {door} is locked, {c}. The card for it was signed out to {card}. Nobody signed it back in."],
	["Surveyor Pike", "I hid the {c} card in {card}. They all walk past {door} now, very slowly, and try the handle."],
];
/** For the two locks that matter most, and for the vaults. */
export const WHITE_LOG: [string, string] = ["Pilot Sorensen", "One lifeboat left, on the Concourse, behind the white lock at {door}. The Overseer keeps the white card in {card}. I have seen the boat from the promenade every day. It is the only thing up here that does not hum."];
export const ORANGE_LOG: [string, string] = ["Armourer Tull", "All the vaults on this station take the same orange card. Very practical, they said. It is in {card}, if the loaders have not eaten it. The nearest vault is {door}."];
export const STORY_LOGS: [string, string][][] = [
	[["Dr. Halloran", "Batch nine of the implants came with no maker's name. The Overseer signed for them in person. Nineteen crew fitted this week, all of them volunteers. All of them smiling."],
		["Orderly Vance", "The patients in Ward B hum at night. The same note, all of them. When I asked why, they stopped, all at the same moment, and looked at me."]],
	[["Porter Anselm", "Eleven people stood in the Concourse this morning facing the same wall. I asked if they were waiting for something. They said yes."],
		["Guard Ferreira", "The Overseer had every lock on the station changed in one night. Five colours. One for each day, he said. It has been much longer than five days."]],
	[["Gardener Ilse", "The bees went first. They flew in a perfect ring for an hour, then dropped. Now the loaders walk the rows in the same ring."],
		["Gardener Ilse", "I took mine out myself, with the grafting knife. It is very quiet now. I can hear the pumps again. I can hear them coming, too."]],
	[["Quartermaster Lund", "Crate 4471, no sender. Forty kilos on the way in, thirty-one on the way out. Nobody has opened it. Nobody will tell me what it weighed yesterday."],
		["Loader Bram", "The machines do not need us to drive them any more. Mine came back from its shift with somebody's shoe in the grab."]],
	[["Dr. Halloran", "Under the lens the lattice in batch nine is not circuitry. It is grown. It is still growing."],
		["Dr. Halloran", "Specimen six has been dead for four days. This morning it asked me what I was writing."]],
	[["Shift Lead Abara", "Output is up nine percent and nothing we run needs it. All of it goes to the Signal Deck. I pulled the breaker. Somebody very calm came down and put it back."],
		["Tech Okoro", "It is not a virus. It is a broadcast. Everyone with a batch nine implant hears it. The sick ones are only the ones who listen."]],
	[["Overseer Marr", "I asked it for one thing: that nobody on this station would ever be alone again. It has kept its side."],
		["Dr. Halloran", "We put one in the pilot from the wreck, before we knew. No reaction. The implant works, but nobody seems to be home. If the pilot ever wakes, tell them it can hear them too."]],
];
