/** Lets the test player play whole games: `node test/playing.ts [hardness 0-3, 4 the choir] [last game] [first] [every] [deep] [ahead]` */
import { act, newGame } from "../src/core/game.ts";
import { makePlayer, SKILL } from "./player.ts";

const [hard = 2, games = 10, first = 1, every = 1, deep = SKILL.deep, ahead = SKILL.ahead] = process.argv.slice(2).map(Number);
const ends: Record<string, number> = { won: 0, dead: 0, stuck: 0 }, decks: Record<string, number> = {}, killers: Record<string, number> = {}, slips: Record<string, number> = {};
for (let i = first; i <= games; i += every) {
	const seed = i * 31, g = newGame(seed, Math.min(3, hard) as 0 | 1 | 2 | 3, new Set(), hard > 3), play = makePlayer({ ...SKILL, deep, ahead }), t = performance.now();
	let n = 0; for (; n < 14000 && g.turn < 7000 && !g.over; n++) { act(g, play(g)); if (process.env.LOUD && n % 300 === 0) console.log(n, g.turn, g.level.name, g.p.hp, play.searches, play.after, Math.round((performance.now() - t) / 1000)); }
	const end = g.over || "stuck"; ends[end]++; if (end !== "won") decks[g.level.name] = (decks[g.level.name] ?? 0) + 1; if (end === "dead") killers[g.killer] = (killers[g.killer] ?? 0) + 1;
	for (const [k, v] of Object.entries(play.slips)) slips[k] = (slips[k] ?? 0) + v;
	console.log(JSON.stringify({ seed, hard, end, deck: g.level.name, turn: g.turn, kills: g.kills, hp: g.p.hp, by: g.killer || undefined, has: [...g.p.weapons.map(w => w.id + w.mk), ...g.p.wares].join(" "), cards: g.p.cards.join(), searches: play.searches, s: Math.round((performance.now() - t) / 1000) }));
}
console.log(JSON.stringify({ hard, ends, decks, killers, slips }));
