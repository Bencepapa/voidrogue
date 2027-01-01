import type { ActorKind, GrenadeId, RemainsKind, WareId, WeaponId } from "./types.ts";

export const DECKS = ["Quarantine", "Concourse", "Hydroponics", "Cargo Hold", "Laboratories", "Reactor", "Signal Deck", "Ship Bay"];
/** Only from Nightmare on, below the Cargo Hold: a second way to the end. It has a plan of its own (shipbay.ts), not one of the station's (station.ts). */
export const SHIP_BAY = 7, CARGO = 3;
export const ROOMS = [
	["Ward A", "Ward B", "Scan Room", "Dispensary", "Cold Store", "Nurse Post", "Theatre 2", "Laundry", "Waiting Hall", "Records", "Isolation", "Staff Mess"],
	["Arrivals", "Ticket Hall", "Promenade", "Tea House", "Lost Property", "Chapel", "Barber", "Security Desk", "Baggage", "Fountain Court", "Small Bank", "Night Kiosk"],
	["Seed Vault", "Mist Hall", "Pump Room", "Orchard", "Compost", "Lamp Bay", "Tool Crib", "Apiary", "Water Lab", "Canteen", "Drying Loft", "Potting Room"],
	["Bay 1", "Bay 2", "Bay 3", "Crane Pit", "Customs", "Weighing Room", "Pallet Store", "Loader Garage", "Foreman's Box", "Cold Freight", "Strapping Room", "Lost Freight"],
	["Assay Room", "Clean Room", "Tissue Bank", "Optics", "Animal House", "Implant Shop", "Autoclave", "Sample Store", "Seminar Room", "Fume Hall", "Centrifuge", "Dr. Halloran's Office"],
	["Control Room", "Turbine Hall", "Coolant Pumps", "Rod Store", "Decontamination", "Heat Exchange", "Switchgear", "Shift Lockers", "Shield Works", "Steam Trap", "Battery Vault", "Waste Lock"],
	["Relay Hall", "Echo Lab", "Server Nave", "Array Control", "Crew Lounge", "Battery Room", "Tape Archive", "Workshop", "Overseer's Office", "Listening Post", "Cable Loft", "Guard Post"],
];
export const WEAPONS: Record<WeaponId, { name: string; dmg: number; range: number; noise: number; max: number; /** when you pick it up */ pick: string; /** when you ask about it. What is left out is in secrets.ts */ help: string }> = {
	hands: { name: "Bare hands", dmg: 8, range: 1, noise: 1, max: 0, pick: "", help: "Your weapons are in the box." },
	pistol: { name: "Pistol", dmg: 10, range: 9, noise: 9, max: 8, pick: "One accurate shot. Its rounds come back by themselves.", help: "One accurate shot, nine cells far. Eight rounds, two more with each Mk. One comes back in every turn in which you do not fire." },
	shotgun: { name: "Shotgun", dmg: 26, range: 5, noise: 13, max: 12, pick: "Hits everything in a cone. Best from close by.", help: "26 damage to everything in a cone, five cells far, much weaker with distance. Twelve shells. Very loud." },
	laser: { name: "Laser", dmg: 25, range: 30, noise: 4, max: 2, pick: "Burns through everything in line, and cover does not help. It charges by itself.", help: "25 damage to everything in line, cover or not. Two charges, two more with each Mk. It charges from your energy: 9 for each, in 3 turns, and more slowly when that runs out or wetware needs it." },
};
export const GRENADES: Record<GrenadeId, { name: string; noise: number; pick: string; help: string }> = {
	frag: { name: "Frag", noise: 13, pick: "A big blast. Keep three cells away.", help: "75 damage in the middle, 20 less with each cell outward, two cells far. Cover halves it. It hurts you as well." },
	emp: { name: "EMP", noise: 5, pick: "Stops machines for a while. Your flight implant, which makes your shield, is one too.", help: "7 by 7 cells, through walls. Machines, sentries and cameras stand still for 6 turns. In it, you lose your shield and your energy." },
	smoke: { name: "Smoke", noise: 3, pick: "Nobody sees through it, you neither.", help: "3 by 3 cells for 8 turns. Nobody sees farther than one step into it, out of it or through it." },
	napalm: { name: "Napalm", noise: 6, pick: "The floor burns for a while. Do not stand beside it.", help: "3 by 3 cells burn for 6 turns. 15 damage a turn to all that lives, you as well, and much less to machines. Beside the fire, a third of that." },
};
export const TRAP_HELP = "At your feet it is a trap. It sleeps while you stand beside it. Step away, and it goes off when an enemy comes beside it. You never set it off by walking, but the blast hurts you too.";
export const WARES: Record<WareId, { name: string; drain: number; pick: string; help: string }> = {
	aegis: { name: "Aegis", drain: 1, pick: "Your shield holds twice as long. It switches itself on.", help: "Hits drain only half as much shield. Uses 1 energy a turn. It switches itself on at the first hit, and off after the fight." },
	surge: { name: "Surge", drain: 3, pick: "You act twice each turn, as long as your energy lasts.", help: "You act twice each turn. Uses 3 energy a turn." },
};
export interface Foe {
	name: string; /** what a stronger one is called */ elite: string; hp: number; dmg: number; shots: number;
	/** melee: from the next cell · shot: cover helps · area: a marked cell or blast, cover does not help · none: it does harm in other ways */
	reach: "melee" | "shot" | "area" | "none";
	/** opens doors; moves only every second turn; menders repair it */
	opens?: true; slow?: true; machine?: true; help: string;
}
export const ELITE = { hp: 1.7, dmg: 1.35 };
export const ENEMIES: Record<ActorKind, Foe> = {
	crawler: { name: "Crawler", elite: "Brood crawler", hp: 8, dmg: 5, shots: 1, reach: "melee", help: "Weak alone, but they come five at a time. Cannot open doors. Fight them in a doorway, or use the shotgun." },
	skitter: { name: "Skitter", elite: "Alpha skitter", hp: 16, dmg: 11, shots: 1, reach: "melee", help: "Fast claws: one leap, and it bites. You cannot walk away from it. It cannot open doors: let one shut between you." },
	stalker: { name: "Stalker", elite: "Specimen Six", hp: 42, dmg: 20, shots: 1, reach: "melee", help: "Crouches for one turn, then leaps at the marked cell, over cover too. Step off that cell and it misses." },
	spitter: { name: "Spitter", elite: "Old spitter", hp: 22, dmg: 14, shots: 1, reach: "area", help: "Marks your cell, spits a turn later. Cover does not help: step aside. The acid stays on the floor for a while." },
	trooper: { name: "Husk trooper", elite: "Husk sergeant", hp: 30, dmg: 15, shots: 1, reach: "shot", opens: true, help: "A crew member the implant kept walking. Aims for one turn, then shoots. Uses cover and opens doors." },
	rewired: { name: "Rewired husk", elite: "Rewired warden", hp: 26, dmg: 13, shots: 1, reach: "melee", opens: true, help: "Dead already, and still walking. You are not the first to have shot it. One more bullet for the body on the floor is never wasted." },
	diver: { name: "Suited husk", elite: "Suited foreman", hp: 48, dmg: 22, shots: 1, reach: "melee", opens: true, slow: true, help: "Dead in its space suit, and still at work, with a cutting torch. Slow: it takes a step every second turn. The magnets in its boots hold it to the floor, whatever door you open." },
	revenant: { name: "Marr", elite: "Marr", hp: 999, dmg: 18, shots: 1, reach: "melee", slow: true, help: "What is left of him walks because the implant wants to. He does not say anything any more." },
	queen: { name: "Queen", elite: "Old queen", hp: 75, dmg: 17, shots: 1, reach: "melee", slow: true, help: "Slow: a step every second turn. From afar she spits, and not a little. When she sees you, every egg within 5 cells of her begins to hatch. Break the eggs first, or fight her away from them." },
	egg: { name: "Egg", elite: "Egg", hp: 6, dmg: 0, shots: 0, reach: "none", help: "Harmless, until a queen within 5 cells calls. Then a crawler comes out of it." },
	cantor: { name: "Jammer", elite: "Heavy jammer", hp: 24, dmg: 0, shots: 0, reach: "none", opens: true, machine: true, help: "A machine with an antenna on its back. While it sees you it jams your flight implant: your energy drains, your shield does not come back, and the others near know where you are. Shoot it first." },
	overseer: { name: "Overseer Marr", elite: "Overseer Marr", hp: 120, dmg: 24, shots: 1, reach: "area", opens: true, help: "He marks your cell and the four beside it, and a turn later the signal burns there: step off diagonally. Then he gathers himself for a turn, but not on Nightmare. When he sees you he gives the alarm, and he keeps sending the lift for more. His shield comes back once nothing has hit him for four turns; an EMP takes it off. Grenades do only half to him. The white card is bound to him. When he falls, every husk on the deck falls with him." },
	brute: { name: "Loader brute", elite: "Siege loader", hp: 70, dmg: 50, shots: 1, reach: "melee", opens: true, slow: true, machine: true, help: "Charges like a bull: for one turn it shows the line, then it runs up to ten cells and flattens all in its way, its own side too. Step off the line, then shoot while it gathers itself. It never gets out of a pit." },
	controller: { name: "Controller", elite: "Prime controller", hp: 28, dmg: 0, shots: 0, reach: "none", opens: true, machine: true, help: "Unarmed, but it thinks for the others: robots within 5 cells of it fire without a pause, sentries cool a turn less, and robots in store start up, one a turn. The blue lines show whom it leads. Shoot it first." },
	robot: { name: "Security robot", elite: "Riot robot", hp: 40, dmg: 9, shots: 2, reach: "shot", opens: true, slow: true, machine: true, help: "Aims, fires twice, then cools for a turn. Slow, and does not look for cover." },
	bomb: { name: "Rolling charge", elite: "Heavy charge", hp: 8, dmg: 24, shots: 1, reach: "area", machine: true, help: "Rolls up to you, beeps for a turn, then blows up. Step away when it beeps, or shoot it early: the blast hurts the others too." },
	mender: { name: "Repair drone", elite: "Master drone", hp: 14, dmg: 0, shots: 0, reach: "none", opens: true, help: "Harmless. It mends damaged machines with parts of its own, starts robots in store and switches sentries on again. From Hard on it even puts together a robot that was shot, in three turns. Shoot it first." },
	cleaner: { name: "Cleaning robot", elite: "Cleaning robot", hp: 12, dmg: 0, shots: 0, reach: "none", opens: true, slow: true, machine: true, help: "Harmless. It mops up fuel and acid, one cell after the other, and minds nobody. Walk into it and it makes room. Shot while it stands in fuel, its sparks set fire to it." },
	turret: { name: "Sentry turret", elite: "Sentry turret", hp: 60, dmg: 12, shots: 3, reach: "shot", help: "Sees only what is in its red cone. Aims for a turn, turning after you, and fires three shots. Then it cools for two turns and cannot turn. The only safe place is behind it: its front armour halves shots, its back takes double. The console of the deck burns all of them out." },
	camera: { name: "Camera", elite: "Camera", hp: 5, dmg: 0, shots: 0, reach: "none", help: "Sweeps the floor. Two turns in its light raise the alarm: everybody on the deck and a patrol come to that place, so do not stay there. From Hard on it takes more than one shot, and somebody comes to look when its picture goes dead: the console burns all of them out quietly." },
};
/** What is different about them from a difficulty on (2 hard, 4 the choir), in place of the help above. */
export const FIERCER: Partial<Record<ActorKind, [from: number, help: string]>> = {
	crawler: [2, "Goes two cells a turn, or one and then bites: two cells away is not safe. Weak alone, but they come five at a time. Cannot open doors. Shoot them before they are there, best with the shotgun."],
	spitter: [2, "Spits as soon as it sees you, then keeps its distance for two turns. Cover does not help. Step out of the acid, and catch it before it spits again."],
	stalker: [2, "Crouches for one turn, then leaps at you, over cover too. One step aside is not enough: shoot it, shut a door, or be two steps away."],
	trooper: [4, "A crew member the implant kept walking. Shoots as soon as it sees you. Uses cover and opens doors."],
	turret: [4, "Sees only what is in its red cone, and fires three shots at once. Then it cools for two turns and cannot turn. The only safe place is behind it: its front armour halves shots, its back takes double. The console of the deck burns all of them out."],
	camera: [4, "Sweeps the floor, and raises the alarm as soon as its light falls on you. It takes more than one shot, and somebody comes to look when its picture goes dead: the console burns all of them out quietly."],
};
export const many = (kind: ActorKind, n: number): ActorKind[] => new Array(n).fill(kind);
/** The first deck (counted from 0) that each of them is met on, so that a deck has only a few that you do not know yet. In a nightmare one from farther down may stray up. */
export const SINCE: Partial<Record<ActorKind, number>> = { trooper: 0, skitter: 0, crawler: 1, rewired: 1, cleaner: 1, spitter: 2, queen: 2, egg: 2, bomb: 3, robot: 3, brute: 3, stalker: 4, mender: 4, controller: 5, cantor: 6, overseer: 6 };
/** Who lives on each deck: how often, and in what company. The first is what the deck is known for: there is always one. */
export const PACKS: [number, ActorKind[]][][] = [
	/* Quarantine */ [[3, ["trooper"]], [3, ["skitter"]], [2, ["skitter", "skitter"]], [1.5, ["trooper", "skitter"]], [3, []]],
	/* Concourse */ [[2, many("crawler", 4)], [2, ["trooper"]], [1.5, ["skitter", "skitter"]], [1.5, ["trooper", "skitter"]], [2, ["rewired", "rewired"]], [1.5, []]],
	/* Hydroponics */ [[2.5, ["spitter"]], [3, many("crawler", 5)], [1.5, ["spitter", ...many("crawler", 3)]], [1.5, ["skitter", "skitter"]], [1, ["trooper"]], [1, []]],
	/* Cargo Hold */ [[2, many("bomb", 3)], [2.5, ["brute"]], [1.5, ["robot", "robot"]], [1.5, ["trooper", "trooper"]], [1, many("crawler", 4)], [1, ["robot", "bomb", "bomb"]], [1, []]],
	/* Laboratories */ [[2.5, ["stalker"]], [2, many("crawler", 5)], [1.5, many("skitter", 3)], [1, ["spitter"]], [1.5, ["trooper", "trooper"]], [1.5, ["rewired", "rewired"]], [1, []]],
	/* Reactor */ [[3, ["robot", "mender"]], [2, ["robot", "robot"]], [1.5, ["brute", "mender"]], [1.5, many("bomb", 3)], [2, ["controller", "robot", "robot"]], [1, many("crawler", 4)], [1, []]],
	/* Signal Deck */ [[3, ["trooper", "cantor", "trooper"]], [1.5, many("trooper", 3)], [1.5, ["controller", "robot", "robot"]], [2, ["cantor", "rewired", "rewired"]], [1, ["stalker"]], [1.5, many("crawler", 5)], [1, ["brute"]], [1, []]],
	/* Ship Bay */ [[2, ["trooper", "trooper"]], [2, ["diver", "trooper"]], [1.5, ["rewired", "rewired"]], [1.5, ["robot", "robot"]], [1, many("skitter", 3)]],
];
/** What a welded door stands, and what each of them does to it in a turn. Those who cannot open doors leave it alone. (Most take ten turns, a loader about five.) */
export const WELD = 60, WELD_RANGE = 4;
export const POUNDS: Partial<Record<ActorKind, number>> = { trooper: 6, rewired: 6, robot: 12, diver: 24, overseer: 12, brute: 24 };
/** Who goes round to another door when the way is full of his own, instead of waiting behind them. */
export const FLANKERS: ReadonlySet<ActorKind> = new Set(["skitter", "stalker", "trooper"]);
/** Who comes up in the lifts when a camera raises the alarm. */
export const PATROL: ActorKind[][] = [["trooper", "skitter"], ["trooper", "skitter"], ["trooper", "skitter"], ["robot", "bomb"], ["trooper", "skitter"], ["robot", "bomb"], ["trooper", "robot"], ["trooper", "diver"]];

/** {card} and {door} are places, {c} the colour. Each one becomes a card in the crew log. */
export const CLUE_LOGS: [string, string][] = [
	["Orderly Vance", "They sealed {door} with the {c} lock again. Fine. My {c} card is in {card}, and I am not going back in there to get it."],
	["Tech Okoro", "Quick. The {c} card is in {card}. It opens the lock at {door}. Go quietly, the cameras tell them everything. Then burn this."],
	["Quartermaster Lund", "Found property: one {c} card, left in {card}, against regulations. The lock at {door} stays shut until I have an apology. In writing."],
	["Guard Ferreira", "We drew lots. I carried the {c} card as far as {card}. If I don't come back, {door} is the way out."],
	["Porter Anselm", "To whoever has the night shift: {door} is locked, {c}. The card for it was signed out to {card}. Nobody signed it back in."],
	["Surveyor Pike", "I hid the {c} card in {card}. They all walk past {door} now, very slowly, and try the handle."],
];
/** For the two locks that matter most, and for the vaults. */
export const WHITE_LOGS: [string, string][] = [
	["Steward Sorensen", "One shuttle left, on the Concourse, behind the white lock at {door}. The Overseer keeps the white card in {card}. We call it the bus. I have seen it from the promenade every day. It is the only thing up here that does not hum."],
	["Clerk Rosalind", "The last shuttle is still in its cradle on the Concourse, and the white lock at {door} is all that keeps it there. There is one white card. The Overseer wears it round his neck like a medal, in {card}, and he takes no visitors."],
	["Rigger Tove", "I looked through the hatch. The shuttle has fuel, air, and twenty seats with nobody in them. The way in is {door}, and it wants the white card. That is up in {card}, with him. I had the tools in my hand. I went back down again."],
];
export const ORANGE_LOGS: [string, string][] = [
	["Armourer Tull", "All the vaults on this station take the same orange card. Very practical, they said. It is in {card}, if the loaders have not eaten it. The nearest vault is {door}."],
	["Quartermaster Lund", "Third reminder. One orange card, signed out to {card}, never signed back in. It opens every vault on the station, and there is one behind {door}. The finder will kindly report to Stores. Stores has been waiting for eleven weeks."],
	["Welder Sanna", "They want me to cut the vault at {door} open. It would take me a week. Somebody only has to fetch the orange card out of {card}, and then it takes a second. I have pointed this out. I start on Monday."],
	["Guard Lomax", "Ruiz had an orange card in his pocket when we carried him to {card}. Nobody thought of it until we stood before the vault at {door}, with nothing left to shoot with. Nobody wanted to go back."],
];
/** The pages of the Ship Bay, each where it belongs: by the hangar, or the place (see shipbay.ts). */
export const BAY_LOGS = {
	wreck: ["Rigger Sten", "Courier K-06, hauled in from the ice. One pilot, alive. They say weather. Weather does not make a row of holes along the back, as neat as stitching. I know one thing that cuts like that. It hangs on our own roof, and it is meant for rocks."],
	names: ["Steward Maud", "Shuttle Two, Tuesday night: thirty-one people for twenty seats, and they all went. I read out the names until nobody answered. If you are looking for somebody, the list is on the floor there. If you are looking for your own name, we called it three times. I am sorry."],
	torn: ["Dockhand Bram", "Shuttle Four didn't wait for the clamps. Just went, and took half the floor along with it. I was stood behind the glass, and I waved, like you'd wave to your mum on a ferry. I don't know. What else are you going to do."],
	gaping: ["Rigger Sten", "The shutter of five is stuck, open. I have burnt out the panel, so that nobody asks it nicely. Now only the inner door holds, and that one has a small electric brain and no other friends. My good tools are still in there. I can see them from here."],
	queue: ["Clerk Rosalind", "Seven of them, with suitcases, in line since Thursday. Shuttle Six has gone, I saw it go. I went down and told them. They nodded, all at once, and moved up one step."],
	marr: ["Secretary Linde", "I open the Overseer's letters for him. Kestrel is sending a courier for crate 4471, or for what is left of it. They knew what was in it when they sent it to us. About us there is not one word. He read it twice, folded it, and asked me on which day the courier would be in range."],
	relay: ["Overseer Marr", "Two years at Relay Four. Then a courier came, by mistake, with somebody else's post. The pilot gave me the second seat and the blanket, and talked all the way home, so that I should not have to. I never asked the name. I have asked now. It stands in the papers of K-06."],
	laser: ["Radio Officer Sunniva", "Tuesday, 04:12: the meteor laser fires, one burst. The radar has no record of a rock. At 04:14 somebody switches off the laser, the radar and the dust sweeper, from the Overseer's desk. Put your ear to the wall. That knocking is sand, and it is only sand so far."],
	leader: ["Guard Lomax", "I have watched them come through this hall in single file. One goes in front, and the others look at his back and at nothing else. The first one always dies, and the others still follow: whoever is next is the first now. Not one of them has ever asked to go last."],
	cabin: ["Radio Officer Sunniva", "Drill again this morning. Eleven of us in a glass box that was made for three, elbows in each other's ribs, and Pell counting out loud. Nobody looked at the window. We never do. The Overseer stayed at his desk, and waved."],
	lift: ["Quartermaster Lund", "Freight lift to the Ship Bay, violet lock, since Tuesday. Bills received from below: none. Complaints received from below: none. At night it goes down empty and comes back up empty after an hour. Swept. Stores has not ordered any sweeping."],
	liner: undefined,
} satisfies Record<string, [string, string] | undefined>;
export const STORY_LOGS: [string, string][][] = [
	[["Dr. Halloran", "Batch nine. Origin: Kestrel Base, crate 4471. Approved for: animals in the laboratories. Fitted this week: nineteen crew. Signed for by: the Overseer, in person. Volunteers: all of them. Smiling: all of them."],
		["Nurse Ivo", "Bed four, the pilot from the wreck. Breathing, not waking. The Overseer brought the implant down himself, and held the pilot's hand while it went in. All the others hummed within the hour. Bed four is quiet. Every pilot has an old flight implant under the collarbone, a plain machine that makes a shield. That one we left in. I have pushed it away from the others, so that they do not notice."]],
	[["Guard Ferreira", "The Overseer had every lock on the station changed in one night. Five colours. One for each day, he said. It has been much longer than five days."],
		["Clerk Rosalind", "First you hear it. You can hear it for weeks and still be yourself. Then it calls, and you say goodbye to everyone and go, and you are not even sad. After that only the habits are left. They queue. They sit down to eat. Let them, and they let you. They come only for those who fight, and for those who do not hum."]],
	[["Gardener Ilse", "The bees went first, poor loves. They flew in a ring for an hour, a perfect one, and then they dropped. Now the loaders walk the rows in the same ring. We've moved the seedlings out of their way."]],
	[["Quartermaster Lund", "Crate 4471, Kestrel Base to the laboratories. Weight on arrival: forty kilos. Weight today: thirty-one. Seal: whole. Persons on this station able to put a seal back: one. His name is known to Stores, and will not be entered here."],
		["Dockhand Bram", "Turns out they don't need us to drive the machines any more. You'd think I'd be glad, with my back. Mine came home from its shift all on its own, parked up lovely, and there's somebody's shoe in the grab."]],
	[["Assistant Edda", "We raised them here, from eggs that the first crew brought up from the planet. They bite, but they are not wicked. Last night all the cages were opened, one after the other, with a key, by somebody who then hung the key back on its hook."],
		["Dr. Halloran", "Batch nine, under the lens. One: it is grown, not built. It behaves like a nerve. Two: it was made for pairs, so that the calm animal could quiet the wild one. Three: it is still growing, and there is no second animal. Open question: who is it sharing with?"],
		["Dr. Halloran", "Correction, since people have begun to hope. One: the host dies. Two: the implant does not. Three: it grows on along the nerves, and after some days it finds out what a hand is for. The dead are not coming back. Something is trying them on."]],
	[["Shift Lead Abara", "Output is up nine percent and nothing we run needs it. All of it goes to the Signal Deck. I pulled the breaker. Somebody very calm came down and put it back."],
		["Tech Okoro", "Not a virus. A broadcast. It was here long before us, only nobody had the right sort of ear. Then Kestrel grew one. The sick ones are just the ones who listen. Burn this. Please."]],
	[["Overseer Marr", "It told me that there was a way for all of us to think together, and that it was already in our stores, in a crate meant for animals. I asked for one thing in return: that nobody on this station would ever be alone again. It has kept its side."],
		["Dr. Halloran", "The pilot. Sent by Kestrel, to take batch nine back. Fitted with it instead. It works. It does nothing. I think the pilot heard the voice all the way here, and learnt to say no. If you wake and read this: be careful. It hears you too."]],
];

/** What a long press on it says. */
export const REMAINS_TEXT: Record<RemainsKind, [name: string, text: string]> = {
	body: ["Somebody", "Dead for days. What did it may still be here."], husk: ["A husk on the floor", "No light at its neck. This one is dead."], bones: ["Bones", "Picked clean."], blood: ["Blood", "Dry."], gun: ["Empty gun", "Every round is gone."], casings: ["Spent shells", "Somebody stood here and fired until there was nothing left."],
	debris: ["Debris", "Torn off by something strong."], scorch: ["Scorch mark", "Something blew up here."], papers: ["Papers", "Trodden on, not worth reading."], glass: ["Broken glass", "It burst from the inside."], bottle: ["Bottle", "Empty."], implant: ["Implant", "Like yours. Somebody got it out."],
	lantern: ["Storm lantern", "Still burning. Somebody wanted this place to be found."], torch: ["Flashlight", "Dropped, and still on."],
	case: ["Suitcase", "Packed with care. On the label, in neat letters: Home."],
	vent: ["Loose grating", "Something may live behind it. Or not. Shoot at it from afar, and you know."], vent_shut: ["Bent grating", "Nothing gets out of it any more."], vent_open: ["Open duct", "Whatever lived in there is out."],
};

/** They walk through fire: too simple to mind, or not made to feel it. The others go round it. */
export const HEEDLESS: ReadonlySet<ActorKind> = new Set(["crawler", "skitter", "rewired", "robot", "brute", "bomb", "cantor"]);
/** Left near fuel on the floor, on some of the decks that have any. */
export const FUEL_LOGS = [
	["Dockhand Bram", "Right, so a drum's gone over in {room} and there's fuel all over the floor. I put up a sign, and a robot walked straight through the sign. So I'm putting it here instead. Don't shoot anything in there. And don't shoot the robots in there either, they spark when they go."],
	["Shift Lead Abara", "To whoever welds near {room}: the floor is wet, and it is not water. One spark, and the whole of it burns for as long as it takes to say a prayer. A short one. Then you can walk through again."],
	["Guard Ferreira", "Six of them came at us through {room}. Ruiz waited until they all had wet feet and fired one shot at the floor. One shot. I have stopped counting bullets. I count puddles."],
	["Porter Anselm", "Fuel on the floor in {room} again. The husks walk straight through it, burning or not. The clever ones wait at the edge until it is out. I have learned to tell them apart that way."],
] as const;
export const GRATE_LOGS = [
	["Stoker Reyes", "Grated floors. The drains under them have been blocked since spring. What you spill doesn't run off, it sits underneath where you can't see it. You're walking on a lid over a pan of fuel. I've reported it four times."],
	["Shift Lead Abara", "Notice for the lower deck. The gratings do not drain. Whatever you pour out stays right under your boots, and it burns up through the holes. Whoever drops one more cigarette will be asked to go down there and look for it."],
] as const;
/** Near a generator: what happens when the Signal Deck asks for more than they can give, and what to do about it. */
export const SURGE_LOGS = [
	["Stoker Reyes", "{room}, again. It howls, then it burns, then it goes. You've got as long as it takes to lace a pair of boots. The switch is dead. Go right up to it and turn the wheel by hand, three times round. You'll burn your fingers. Do it anyway."],
	["Shift Lead Abara", "Fourth overload this week, in {room}. The Signal Deck asks for more, and the generators give it until they burst. The automatic shutdown has been taken out, by order. Whoever is nearest shuts it down by hand. Whoever is second nearest runs."],
	["Tech Okoro", "Put the safety fuse back into the generator in {room}. Gone by morning. There was a note instead. Very neat handwriting. Please do not worry. I sleep beside it now. One hand on the wheel."],
	["Night watch Pell", "A generator that hums is fine. One that howls and burns has a dozen breaths left. If you cannot get to the wheel, get three steps away, and let the ones who hum stand beside it. They never look up."],
] as const;
/** What he thinks of it, one on the Reactor deck and one on his own. */
export const GRID_LOGS = [
	["Overseer Marr", "Abara worries about the generators. Let them burn out, one by one. The head office is pleased with our figures, and everybody here is happy. My colleagues make their own current: a warm body and a little of batch nine are quite enough."],
	["Overseer Marr", "At first I needed the antenna, and the antenna needed every generator we have. Now there are so many of us that we hear it with all our heads at once. When the last lamp on this station goes out, nobody will notice but the pilot."],
] as const;
export const CLEANER_LOGS = [
	["Quartermaster Lund", "Equipment on this deck: cleaning robots, one. Removes fuel, acid and, last week, my lunch. Speed: low. Breaks taken: none. Staff who need a floor to stay dirty will have to be quicker than it is. A claim for the lunch has been filed."],
	["Tech Okoro", "The cleaning robot. Don't hit it while it's at work. It stands in fuel all day, and it sparks when it breaks. If it's the floor that bothers you, take a mop. Nobody counts the mops."],
] as const;
/** They roll: no ladder for them. (A brute does go over the edge, and stays below.) */
export const WHEELS: ReadonlySet<ActorKind> = new Set(["brute", "bomb", "mender", "cleaner"]);
/** What the seals of a deck take for alien. */
export const WILD: ReadonlySet<ActorKind> = new Set(["crawler", "skitter", "stalker", "spitter", "queen"]);
/** They stay where they are, whatever they hear. */
export const STILL: ReadonlySet<ActorKind> = new Set(["turret", "camera", "egg", "overseer"]);
/** Whom the Overseer calls when he has lost a third of his health, and another: by difficulty, the choir last. */
export const CALLS: [ActorKind[], ActorKind[]][] = [
	[["rewired", "rewired"], ["controller", "robot"]],
	[["rewired", "rewired"], ["controller", "robot"]],
	[many("rewired", 3), ["controller", "robot", "robot"]],
	[[...many("rewired", 3), "trooper"], ["controller", "robot", "robot", "trooper"]],
	[[...many("rewired", 4), "trooper"], ["controller", "robot", "robot", "robot", "trooper"]],
];
/** What he can take, in times of his health on Normal, by the same. */
export const MARR = [1, 1, 1, 1.875, 2.5];
/** What his shield holds. */
export const MARR_GUARD = [20, 30, 40, 50, 60];
/** Those with wheels wait round the pit, the others in it. */
export const PIT_PACKS: ActorKind[][] = [["brute", ...many("crawler", 3)], ["robot", "trooper"], ["trooper", "trooper"], ["robot", "robot"]];
export const PIT_ROOM = "Crane Pit";
export const PIT_LOG = ["Rigger Tove", "The crane let go at four and took the floor of the pit down with it. There are two ladders. What fell with it is still good. If a loader is after you, go down. It will come after you over the edge, and then you climb out, and it cannot. We have two of them down there now."] as const;
/** The people who left boxes for the sentries, and what is told about the rule of a deck. */
export const OVERRIDE_LOG = ["Stoker Reyes", "Five of us left, and none of us hums. The grey boxes are ours. They're for the sentries. Get behind one, pull its cable, push the box into the hole, and it works for us. One box, one sentry. If you found one, it was meant for you."] as const;
export const NEST_LOG = ["Beekeeper Amadou", "The eggs do nothing. I sat with them for nine nights and they do nothing. Then she woke and looked at me, and every egg near her turned to listen. Break them first, or call her away from them."] as const;
export const SEAL_LOG = ["Safety notice 12", "On this deck the doors of a room lock while anything alien is inside it. This holds for rooms with staff in them as well. Losses among staff are within the plan. The security console switches off this rule together with the cameras."] as const;
export const STORE_LOG = ["Night watch Pell", "Forty years of robots, standing in rows. They are only off. An alarm starts them, a repair drone starts them, and so does the tall one with the blue lines, one after the other. Stand beside one and pull its cell, and it stays off."] as const;
