import type { Game } from "./types.ts";

/**
 * What nobody tells you: it stands in no description and not in the help. Once it has happened to you, it is added to what you can read
 * about the thing, for this game and all later ones (see `found` in Game, and main.ts).
 */
export const SECRETS = {
	"shotgun.cover": "It does double damage to cover.",
	"shotgun.push": "It throws whoever stands beside you back a step, and he loses his turn. Not the big ones.",
	"laser.weld": "Aimed at a door within four cells, it welds it shut, or cuts it open again.",
	"laser.tank": "It blows up fuel tanks instead of making a hole in them.",
	"laser.mirror": "Polished walls throw it back.",
	"frag.adds": "Several at once add up.",
	"frag.pipe": "It tears fuel pipes open, and they burn.",
	"frag.door": "It beats welded doors down.",
	"emp.locks": "It opens sealed doors and vaults, for good.",
	"emp.husks": "Husks have a machine in them as well: they stop for two turns.",
	"emp.down": "A husk on the floor never gets up again after it.",
	"emp.gate": "It kills a security gate.",
	"smoke.eyes": "Cameras and sentries do not see through it either.",
	"napalm.fuel": "It sets fire to fuel and furniture, and those go on burning by themselves.",
	"napalm.vent": "Before an open duct, it burns whatever comes out.",
	"trap.shot": "A shot sets it off, from as far as you like.",
	"trap.chain": "Whatever blows up near it sets it off as well.",
	"trap.adds": "Several beside each other add up.",
	"surge.move": "With Surge on, moving halves what hits you. Without it, it takes off a quarter.",
	"turret.back": "One strike from behind pulls its cable, and it is off for good.",
	"robot.cell": "One in store has a cell you can pull from beside it. It never wakes up again.",
	"furniture.search": "It may hold something, and then it glints. Walk into it, or break it.",
	"override.siren": "The siren of a sentry you have turned calls everything on the deck to it.",
} as const;
export type Secret = keyof typeof SECRETS;
export const knows = (g: Game, id: Secret) => !!g.found?.includes(id);
/** What you have found out about a thing: "emp", "laser", "trap" and so on. */
export const foundOf = (g: Game, of: string): string[] => (Object.keys(SECRETS) as Secret[]).filter(id => id.startsWith(of + ".") && knows(g, id)).map(id => SECRETS[id]);
/** It has happened before your eyes. */
export function discover(g: Game, id: Secret) {
	if (knows(g, id)) return;
	(g.found ??= []).push(id); g.msgs.push({ turn: g.turn, text: `Discovered: ${SECRETS[id]}`, tone: "good" });
}
/** Pages that point at one of them, without saying it outright. Hardly one in three stations has one. */
export const HINTS: [who: string, text: string, /** the secret, if it is one of those above */ of: Secret | ""][] = [
	["Quartermaster Lund", "Last night all the lights went out for a second, and when they came back the vault stood open. Nobody had touched the lock. Okoro says that it only stays shut as long as it has power. He asked me not to write that down.", "emp.locks"],
	["Nurse Edda", "One of the rewired lay in the corridor, and the light at its neck was still on. Then somebody set off one of those blue grenades two rooms away, and the light went out. I sat beside it until morning. It did not get up.", "emp.down"],
	["Rigger Tove", "The welding set is gone, so we shut the pantry door with the cutting laser instead. It held for nine days, with four of them beating on it. They were nine good days.", "laser.weld"],
	["Guard Ruiz", "When somebody comes at you with a shotgun, do not get behind a desk. I did. After the second shot there was no desk.", "shotgun.cover"],
	["Porter Anselm", "They come out of the duct one after the other, and always through the same hole. So I stopped waiting beside it with a pipe. I set fire to the floor in front of it, and went to bed.", "napalm.vent"],
	["Night watch Pell", "On Tuesday a steam pipe burst right in front of the camera. Eleven people walked past it, and the alarm stayed quiet. I counted them again on their way back.", "smoke.eyes"],
	["Porter Anselm", "There was a puddle in front of the boiler, and then the oil beside it caught fire. For half a minute I could not see my own hands. The camera could not see them either, and they had two crates of peaches in them.", ""],
	["Guard Lomax", "Every sergeant was issued one grenade, and they still know what it is for. They do not throw it while you run. They wait until you have made yourself comfortable, count to three, and roll it round the corner.", ""],
	["Welder Sanna", "I tried the cutting laser on the shiny wall, to see how clean it cuts. It does not cut it at all. I have half an eyebrow left, and a new respect for polish.", "laser.mirror"],
	["Stoker Reyes", "A bullet makes a hole in a fuel tank, and you can stand there and watch it run out. Then somebody tried it with a laser. We do not have that tank any more, or that wall.", "laser.tank"],
	["Guard Ferreira", "It stood so close that I could smell it. So I did not aim, I just fired the shotgun. It sat down two steps away and looked surprised. That second is the reason why I can write this. The big ones do not sit down.", "shotgun.push"],
	["Sapper Idris", "One grenade scratches a loader. Two at two different times scratch it twice. Three on the same spot at the same moment, and I was asked to find a new word for what was left.", "frag.adds"],
	["Rigger Tove", "We welded the door at both ends of the corridor and felt very safe. Then Ruiz dropped a grenade. The door at his end was open again. So we know now what a weld is worth.", "frag.door"],
	["Night watch Pell", "Somebody let off a blue grenade in the corridor, for the robots. The robots stopped. So did the colleagues, all of them, in the middle of a step, for about two breaths. I have been thinking about those two breaths ever since.", "emp.husks"],
	["Guard Lomax", "The gate at the checkpoint finds every pistol. Last night there was a blue flash next to it, and since then it has not found anything. I let people through and say beep.", "emp.gate"],
	["Cleaner Odile", "I know now how to sweep up a grenade that lies there and waits. You stand at the far end of the room, and you shoot at it. It is not what I was trained for, but the floor is clean.", "trap.shot"],
	["Sapper Idris", "Never leave two of them in one room, if you want to keep one for later. When the first goes, it takes the others with it, whether anybody is standing there or not.", "trap.chain"],
	["Technician Roe", "Tests with the Surge wetware, day three. Standing still, the subject gets hit like anybody else. Walking, he takes about half. He asks if he may sit down now. I have written: no.", "surge.move"],
	["Stoker Reyes", "One thing about the boxes. When a sentry changes sides, it is so proud of it that it tells the whole deck. Put the box in, and then be somewhere else, behind it if you can.", "override.siren"],
	["Assistant Edda", "The tanks in the store are for dead specimens. That is what it says on the list. I tapped on the glass of number eleven, and number eleven tapped back. I have changed the list.", ""],
	["Orderly Vance", "The one in the corridor had been dead since noon. At two he was back on his feet and holding the door open for me. I said thank you. It is hard to get out of the habit.", ""],
	["Stoker Reyes", "A sentry has a cable at the back of its neck, and no eyes there. Walk round it, slowly, and pull. It is the only thing on this station that goes quietly.", "turret.back"],
];

/** Tips: one more after each game, won or lost, in another order for everybody (main.ts). */
export const TIPS: Record<string, string> = {
	sentry: "A sentry sees only what is in its red cone. It aims, fires, then cools and cannot turn. The only safe place is behind it.",
	camera: "Two turns in the light of a camera raise the alarm, and everybody comes to where you stood. Be gone by then.",
	console: "Somewhere on each deck is a console. Overload it, and the cameras and sentries burn out, all at once.",
	doors: "Beasts cannot open doors. Husks and robots can, and loaders break them.",
	gold: "A gold ring is a stronger one of its kind.",
	fuel: "Fuel on the floor burns all at once, and you with it if you stand in it.",
	search: "Furniture may hold something. From close by you see it glint. Walk into it, or break it.",
	trap: "Choose a grenade and tap yourself twice: it stays on the floor as a trap.",
	marr: "A purple frame is the Overseer. What he says may be true, a lie or a threat.",
	away: "A deck stays as you left it. But if you stay away for long, somebody new moves in.",
	orange: "The orange card opens vaults on several decks. You can get out without them, but not as well armed.",
	rest: "Hold Wait, or the space bar, to rest until your shield and energy are back. You stop as soon as something happens.",
	corner: "Do not sit in one place for long when there is a sergeant about. From Hard on he has a grenade for that.",
	both: "Aegis and Surge can run together, as long as the energy lasts. Switching them takes no turn.",
	body: "A body in a doorway keeps the door open. That works for you as well as for them.",
	barrel: "A single barrel can be pushed: walk into it.",
};
