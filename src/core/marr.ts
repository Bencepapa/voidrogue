import type { Game } from "./types.ts";

/** By which way he speaks: through your implant, over the loudspeakers, or to your face. */
export type Way = "head" | "speaker" | "face";
/** What stands over his words. */
export const WAYS: Record<Way, string> = {
	head: "The hum in your implant swells, until Marr's voice drowns it out",
	speaker: "The loudspeakers crackle",
	face: "Overseer Marr",
};
export const MARR = "Overseer Marr";

/** What he does to you. Each at most once in a game; the first line is said before, the second when it comes. */
export const DEEDS = {
	help: { way: "speaker", said: "Stay where you are, please. You have been through enough. Help is on its way to you.", then: "There. Now you are not alone any more." },
	offer: { way: "head", said: "You are tired. Wait where you are for three turns, and I will make you whole. I have never broken a promise.", then: "You see? I keep my promises. I have also told everyone where you are. They were so worried.", no: "No. It is always no with you. I offer you my hand, and you count my fingers." },
	blast: { way: "speaker", said: "I would have liked to do this kindly. There is a {thing} beside you. Listen to it. I have told it not to stop.", then: "" },
	sleepers: { way: "speaker", said: "Some of our robots are asleep near you. That is not right. Nobody on this station should have to sleep alone.", then: "" },
} as const satisfies Record<string, { way: Way; said: string; then: string; no?: string }>;
export type Deed = keyof typeof DEEDS;

/** What he only says, and when it fits. The first is always the first. */
export const WORDS: { id: string; way: Way; text: string; when?: (g: Game) => boolean }[] = [
	{ id: "hello", way: "head", text: "There you are. You slept so quietly that we thought you had left us. I am Marr. I look after everybody here." },
	{ id: "hand", way: "head", text: "I held your hand while they put it in. You will not remember that. You squeezed back. I have thought of it every day since." },
	{ id: "letters", way: "head", text: "Kestrel writes to you every day. I have begun to answer them in your name. I told them that you like it here, and that nobody else needs to come." },
	{ id: "counted", way: "head", text: "They sent you all this way for a crate. When you did not come back, they asked about the crate. I read you the letters while you slept." },
	{ id: "bleeding", way: "speaker", text: "Our guest is bleeding on the floor. Please do not be alarmed. Somebody will come and wipe it up.", when: g => g.p.hp < g.p.maxHp * 0.6 },
	{ id: "names", way: "head", text: "{kills} so far. I knew all of their names. Shall I tell you them? No? Then I will do it while you sleep.", when: g => g.kills >= 25 },
	{ id: "abara", way: "head", text: "Abara pulled my breaker down here, twice. The second time I came myself. She was so surprised that I was not angry. It was over very quickly.", when: g => g.deck === 5 },
	{ id: "ilse", way: "head", text: "Ilse cut hers out with a garden knife, in here, among her tomatoes. I had them put in a new one. She thanked me. They all do, afterwards.", when: g => g.deck === 2 },
	{ id: "edda", way: "head", text: "Edda was afraid of the dark, so I had her read to the animals. She was with them to the very end. So were they.", when: g => g.deck === 4 },
	{ id: "wheel", way: "speaker", text: "Somebody has shut down one of my generators, by hand. How thorough. I have not needed them for days, but it was kind of you to worry.", when: g => !!g.saved },
	{ id: "chair", way: "speaker", text: "Good evening, everyone. The pilot is on our deck. I have kept a chair free, beside mine. Please make sure that nobody else sits on it.", when: g => g.deck === 6 },
];

/** Now and then he sends them himself: heard three turns before the lift is there. */
export const ORDERS = [
	"The pilot is on {deck}. One unit to {room}, please, and look behind things.",
	"{deck}, one unit. Comb {room}, quietly. Bring the pilot back in one piece, if it is no trouble.",
	"Colleagues, the pilot was last seen in {room}. Be polite. Hold on to the arms.",
	"One unit to {room}, please. Leave the lights as they are. The pilot cannot see you any better than you can.",
];
/** The hum you carry with you, deck by deck, the first time you come there. */
export const HUMS = [
	"", "The hum behind your eyes is still there. You had hoped that it belonged to the ward.",
	"The hum is a little louder here. The leaves tremble with it.",
	"The hum has found the crates. You feel it in your teeth.",
	"The hum pauses when you stop to think. It is waiting for an answer.",
	"Down here the reactor and the hum behind your eyes keep the same time.",
	"The hum is no longer behind your eyes. It is the whole room.",
];
/** What he says when you meet. */
export const MEETING = "There you are. You said no all the way here. You are the only one of us who is still alone. Let me help.";
/** Without him the signal is still there. */
export const AFTER = "For the first time since you woke it is quiet. Then somebody behind your eyes whistles the first half of a tune, and stops, as if it were a question. It is not Marr.";
