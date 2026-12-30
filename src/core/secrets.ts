import type { Game } from "./types.ts";

/**
 * What nobody tells you: it stands in no description and not in the help. Once it has happened to you, it is added to what you can read
 * about the thing, for this game and all later ones (see `found` in Game, and main.ts).
 */
export const SECRETS = {
	"pistol.through": "It goes on through whoever it hits: Mk II through one, Mk III through two, each time for half.",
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
export const HINTS: [who: string, text: string][] = [
	["Quartermaster Lund", "Last night all the lights went out for a second, and when they came back the vault stood open. Nobody had touched the lock. Okoro says that it only stays shut as long as it has power. He asked me not to write that down."],
	["Nurse Edda", "One of the rewired lay in the corridor, and the light at its neck was still on. Then somebody set off one of those blue grenades two rooms away, and the light went out. I sat beside it until morning. It did not get up."],
	["Rigger Tove", "The welding set is gone, so we shut the pantry door with the cutting laser instead. It held for nine days, with four of them beating on it. They were nine good days."],
	["Guard Ruiz", "When somebody comes at you with a shotgun, do not get behind a desk. I did. After the second shot there was no desk."],
	["Porter Anselm", "They come out of the duct one after the other, and always through the same hole. So I stopped waiting beside it with a pipe. I set fire to the floor in front of it, and went to bed."],
	["Night watch Pell", "On Tuesday a steam pipe burst right in front of the camera. Eleven people walked past it, and the alarm stayed quiet. I counted them again on their way back."],
	["Porter Anselm", "There was a puddle in front of the boiler, and then the oil beside it caught fire. For half a minute I could not see my own hands. The camera could not see them either, and they had two crates of peaches in them."],
	["Guard Lomax", "The better pistols are not better because they are louder. I shot at the man in front, and the man behind him sat down as well. If you can wait until they stand in line, wait."],
];
