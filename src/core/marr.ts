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

/** What he does to you. Each at most once in a game; the first line is said before, the second when it comes. Of each, one is picked. */
export const DEEDS = {
	help: { way: "speaker",
		said: [
			"Stay where you are, please. You have been through enough. Help is on its way to you.",
			"I can see that you are lost. Do not move. I am sending some people who know the way.",
			"The danger in your part of the station is over. Please wait there. The crew would like to meet you.",
		],
		then: [
			"There. Now you are not alone any more.",
			"Here they are. Be patient with them. They have not had to say hello for a long time.",
			"You see how quickly they came? That is what it is like, to be wanted.",
		],
	},
	offer: { way: "head",
		said: [
			"You are tired. Wait where you are for three turns, and I will make you whole. I have never broken a promise.",
			"Let me do something for you. Stand still for three turns. It will be warm, and then nothing will hurt.",
			"There is a kindness in that implant which nobody has shown you. Wait for three turns, and do not fight it.",
		],
		then: [
			"You see? I keep my promises. I have also told everyone where you are. They were so worried.",
			"There, all better. They felt it too, all of them. Now they would like to see you for themselves.",
			"For a moment you were almost with us. The others noticed. They are coming to ask you to stay.",
		],
		no: [
			"No. It is always no with you. I offer you my hand, and you count my fingers.",
			"You would rather bleed. I do try to understand that. I ask the others, and they do not understand it either.",
			"Another time, then. I have nothing but time, and you have a great deal of floor still to cross.",
		],
	},
	blast: { way: "speaker",
		said: [
			"I would have liked to do this kindly. There is a {thing} beside you. Listen to it. I have told it not to stop.",
			"You are standing near a {thing}. I have asked it for a little more than it can give. I know how that feels.",
			"Please step away from the {thing}. No, forgive me. I meant to say: please do not.",
		],
	},
	sleepers: { way: "speaker",
		said: [
			"Some of our robots are asleep near you. That is not right. Nobody on this station should have to sleep alone.",
			"To the robots in store: good morning. There is somebody among you who has not been counted.",
			"I am waking a few old colleagues of yours. They were switched off for being too thorough.",
		],
	},
} satisfies Record<string, { way: Way; said: string[]; then?: string[]; no?: string[] }>;
export type Deed = keyof typeof DEEDS;

/**
 * What he only says. Out of each set he says one line in a game, or none. Those without `when` come in this order, from how he
 * introduces himself to how he asks you in; the others when they fit.
 */
export const WORDS: { id: string; way: Way; when?: (g: Game) => boolean; lines: string[] }[] = [
	{ id: "hello", way: "head", lines: [
		"There you are. You slept so quietly that we thought you had left us. I am Marr. I look after everybody here.",
		"Good morning. Do not look for me, I am only a voice for now. My name is Marr. You are the last one to wake, and I have waited for every one of you.",
		"So you can walk. They said that you would not. I am Marr, the Overseer. I told them to leave your boots beside the bed.",
		"Please do not be frightened. The voice is not in your head, only the part that hears it. I am Marr. We have so much to talk about.",
		"Bed four is empty. I was so happy when they told me. My name is Marr. Take your time. Nobody here is in a hurry any more.",
		"Hello? Yes. You heard that, I can tell. I am Marr. Do you know how long it is since anybody was surprised to hear me?",
		"I am Marr. I run this station, or it runs, and I listen. I should like you to feel at home. The doors will not always help you with that.",
	] },
	{ id: "past", way: "head", lines: [
		"I held your hand while they put it in. You will not remember that. You squeezed back. I have thought of it every day since.",
		"Halloran says that yours does not work. I do not think that is kind. It works very well. It is you who does not answer.",
		"You talked in your sleep. Only one word, again and again. I had hoped that it would be a name. It was no.",
		"They wanted to take you off the drip on the sixth day. I said that we do not do that to family.",
		"Your ship came down very hard. I heard you all the way, counting under your breath. You had reached four hundred and six. I finished it for you.",
		"Everybody else began to hum within the hour. I sat with you for nine nights. I am not offended. I only wondered what you were listening to instead.",
		"There is a small scar behind your ear. Do not scratch it. I did the stitches myself. I am better with cables, I am afraid.",
	] },
	{ id: "kestrel", way: "head", lines: [
		"Kestrel writes to you every day. I have begun to answer them in your name. I told them that you like it here, and that nobody else needs to come.",
		"They sent you all this way for a crate. When you did not come back, they asked about the crate. I read you the letters while you slept.",
		"Kestrel has listed you as equipment, not recovered. I corrected it. I wrote: found.",
		"I looked up who would miss you. It is a short form. The box was empty. You need not be ashamed. Mine was empty too.",
		"They have stopped your pay from the day you crashed. Nobody has ever been paid here for staying. They stay all the same.",
		"Another ship from Kestrel will be here in sixteen days. They think that they are coming to fetch something. I am having the beds made.",
		"What would you tell them, if you got home? That it was terrible? And then they would thank you, and go back to their desks, and close the door.",
	] },
	{ id: "alone", way: "head", lines: [
		"I once spent two years with one chair and one antenna. I used to set a plate for the radio. Do you know what it is to be glad of static?",
		"You hold your breath before every door. Forty of them hold it with you. You could simply ask what is behind it.",
		"Nobody on this station has slept alone since spring. Nobody has quarrelled. Nobody has written home. Is that not what everybody wants?",
		"I can hear all of them at once, like rain on a roof. In the middle of it there is one dry place. That is you.",
		"When you are hurt, I feel nothing at all. You cannot imagine how that troubles me. With everybody else I know at once.",
		"You are talking to yourself. I do not mean to listen, but there is so little else on this deck that I have not already heard.",
		"Whistle something. Anything. I will finish it. That is how it began with me.",
	] },
	{ id: "late", way: "head", lines: [
		"You have come a long way to leave us. I have watched every step. I do not think that you know where you would go.",
		"I could have shut every door on this station. Have you asked yourself why I have not? I would like you to come up by yourself.",
		"I am not angry about the others. They are not either. They have asked me to tell you that it did not hurt for long.",
		"There is one shuttle left. The crew always called it the bus. Twenty seats, and you would sit in it alone. Have you thought about which one you would take?",
		"Soon you will be very tired, and it will be very quiet, and I will still be here. I only want you to remember that I said so.",
		"It asks after you now. Not I. It. In all these years it has never once asked me for anything.",
	] },
	{ id: "bleeding", way: "speaker", when: g => g.p.hp < g.p.maxHp * 0.6, lines: [
		"Our guest is bleeding on the floor. Please do not be alarmed. Somebody will come and wipe it up.",
		"Medical staff, please: the pilot is hurt. No, stay where you are. I forgot. You only make it worse now.",
		"Whoever did that to the pilot, it was a little rough. We want to be remembered as good hosts.",
		"If you find red footprints on this deck, please follow them, and see that the owner sits down.",
	] },
	{ id: "names", way: "head", when: g => g.kills >= 25, lines: [
		"{kills} so far. I knew all of their names. Shall I tell you them? No? Then I will do it while you sleep.",
		"{kills}. You are quick. I had to write to the families, once. Now they are all here, and I only have to clear my throat.",
		"Do you count them? I do. {kills}. Each time there is a small click, like a door, and then one voice less.",
	] },
	{ id: "hub", way: "speaker", when: g => g.deck === 1, lines: [
		"Arrivals, a word of welcome. The queues are only a habit. You may walk past them. They will not mind until you do.",
		"The Tea House is open. It has not closed since spring. Please do not ask what is in the cups.",
		"A pilot has been mislaid. If found, please bring to the Signal Deck. No reward. It is its own reward.",
	] },
	{ id: "ilse", way: "head", when: g => g.deck === 2, lines: [
		"Ilse cut hers out with a garden knife, in here, among her tomatoes. I had them put in a new one. She thanked me. They all do, afterwards.",
		"The bees understood it first. No meetings, no minutes. They flew one ring and that was that. I was a little envious.",
		"Smell that? Tomatoes. Nobody eats them now, but somebody goes on watering them. I find that very beautiful.",
	] },
	{ id: "hold", way: "speaker", when: g => g.deck === 3, lines: [
		"To all loaders: the small one with the gun is not freight. Please set it down gently.",
		"Crate 4471 was opened in good faith. I should like that to be on record. I put the seal back very neatly.",
		"Mind the pit, please. We have lost four loaders in it. They are not unhappy down there, but nobody ever taught them about ladders.",
	] },
	{ id: "edda", way: "head", when: g => g.deck === 4, lines: [
		"Edda was afraid of the dark, so I had her read to the animals. She was with them to the very end. So were they.",
		"Halloran calls it a growth. She has a cold way with words. I asked her what she would call a friend. She went and looked it up.",
		"They made it here so that a calm animal could quiet a wild one. I have thought about which of the two I am. I am still thinking.",
	] },
	{ id: "abara", way: "head", when: g => g.deck === 5, lines: [
		"Abara pulled my breaker down here, twice. The second time I came myself. She was so surprised that I was not angry. It was over very quickly.",
		"All this heat, and all of it for one antenna. They asked me what it was for. I said: for shouting. That was a joke. It is for listening.",
		"You could stop it all down here, you know. One wheel, one lever. Abara knew which. I am glad that she cannot tell you.",
	] },
	{ id: "chair", way: "speaker", when: g => g.deck === 6, lines: [
		"Good evening, everyone. The pilot is on our deck. I have kept a chair free, beside mine. Please make sure that nobody else sits on it.",
		"Everybody, please stand up straight. We have a visitor. And stop humming for a moment. No? No. Of course not.",
		"You are nearly here. Wipe your feet, if you would. It is not my floor, but I have grown fond of it.",
	] },
	{ id: "bay", way: "speaker", when: g => g.deck === 7, lines: [
		"Ship Bay, good evening. I used to meet people here, with tomatoes. Now everybody stays, and I had almost forgotten the way.",
		"If you are looking for a ship: they were all so full of people who wanted to be somewhere else. I kept mine. I do not know what for.",
		"Mind the doors with the yellow stripes. Behind them it is very quiet, but not in the way that you like.",
	] },
	{ id: "wheel", way: "speaker", when: g => !!g.saved, lines: [
		"Somebody has shut down one of my generators, by hand. How thorough. I have not needed them for days, but it was kind of you to worry.",
		"I hear that the pilot can turn a wheel. We have eleven more, if you are looking for work.",
		"That generator was going to be loud, and then it was going to be warm. You have a gift for spoiling a surprise.",
	] },
];

/** Now and then he sends them himself: heard three turns before the lift is there. */
export const ORDERS = [
	"The pilot is on {deck}. One unit to {room}, please, and look behind things.",
	"{deck}, one unit. Comb {room}, quietly. Bring the pilot back in one piece, if it is no trouble.",
	"Colleagues, the pilot was last seen in {room}. Be polite. Hold on to the arms.",
	"One unit to {room}, please. Leave the lights as they are. The pilot cannot see you any better than you can.",
	"One unit to {room}. If the pilot runs, do not run. We are not animals. Walk faster.",
	"{room}, please, one unit. Somebody has been shooting there. Bring a mop, and bring whoever it was.",
	"The pilot was last seen in {room}, looking thin. One unit, please. Bring something to eat. Bring the pilot.",
	"Good evening, {deck}. One unit to {room}. Knock first. Then do not wait.",
	"One unit to {room}. The last unit has not come back, so please go by another way, and be more.",
	"{deck}: the lift is on its way with one unit. Please make room for them in {room}. All except the pilot.",
	"Night shift, one unit to {room}. I know that it is late. It is always late. Thank you.",
	"One unit to {room}, and please count yourselves when you arrive. If there is one too many, that is the pilot.",
];
/** The hum you carry with you, deck by deck, the first time you come there. */
export const HUMS = [
	"", "The hum behind your eyes is still there. You had hoped that it belonged to the ward.",
	"The hum is a little louder here. The leaves tremble with it.",
	"The hum has found the crates. You feel it in your teeth.",
	"The hum pauses when you stop to think. It is waiting for an answer.",
	"Down here the reactor and the hum behind your eyes keep the same time.",
	"The hum is no longer behind your eyes. It is the whole room.",
	"The hum is thin down here, with something behind it. It sounds like sand against a wall.",
];
/** What he says when you meet. */
export const MEETING = [
	"There you are. You said no all the way here. You are the only one of us who is still alone. Let me help.",
	"You look smaller than you sound. Sit down. No? Then stand. I have had this conversation with you a hundred times. You never let me finish.",
	"I came down from the antenna to shake your hand. I have not shaken a hand in a year. One does not need to, when one has them all.",
	"So this is what silence looks like. Put the gun down, please. You will not need it, and I would so like to hear you say yes.",
];
/** He has seen you, and wants company. */
export const ALARM = [
	"Everybody, please come up. Our guest is here, and I should not like to begin without you.",
	"You will have to excuse the bell. They would never forgive me if they missed this.",
	"I am ringing for the others. It is only polite, when somebody has come such a long way.",
];
/** And when he sends the lift for more of them. */
export const BACKUP = [
	"The lift, please. As many as will fit.",
	"There is always room for a few more of us.",
	"I am afraid we have run out of chairs. Do come up all the same.",
	"Whoever is still downstairs: leave what you are holding, and come.",
	"You are tired. We are not. There is always somebody in us who has slept.",
];
/** Behind the glass, his hand on the panel of the hangar you are in. */
export const GLASS = [
	"I had hoped that we would come to an understanding. But you have taken too many of my friends from me, one after the other, and you never once asked for a name.",
	"I was quite sure that you would come round. Now there are so many gaps in the choir that I can hear the wind in them. Let us open a window.",
	"They only wanted to stand near you. You could have let them. Please believe me that I take no pleasure in this. I shall look the other way.",
];
/** And when you are still there afterwards. */
export const HELD = [
	"You held on. I held on too, once. For two years, to a chair.",
	"Still there? I do not know whom I am more sorry for. Mind the cold, please.",
];
/** On the Ship Bay he has time for a few words more. */
export const LAST = [
	"That is enough. You need not stop. I only wanted that nobody has to be alone. I never found out how else one does it.",
	"Oh. It is so quiet on this side. I had forgotten. I only wanted that nobody has to sit there alone. Take the card, and leave a light on.",
	"I am not angry. I asked them all, you know, one after the other. Nobody wanted to be alone. I only wanted that nobody has to be.",
];
/** More of them, where no lift goes. */
export const BAY_COMES = "Somewhere a door opens, and then another. They are here.";
/** Without him the signal is still there. */
export const AFTER = "For the first time since you woke it is quiet. Then somebody behind your eyes whistles the first half of a tune, and stops, as if it were a question. It is not Marr.";
