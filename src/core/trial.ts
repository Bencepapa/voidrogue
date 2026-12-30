import { makeLevel, makeRng, party } from "./gen.ts";
import { enterDeck, holds, newGame } from "./game.ts";
import { near, SLOTS, type DeckPlan } from "./station.ts";
import type { Game, Level, WorksKind } from "./types.ts";
import { WORKS } from "./works.ts";

/** For trying things out (`?test`): one deck with every room that does something itself, a kitchen where the ball turns, a cold one, tanks and loose gratings. */
const DECK = 4;
export function trialLevel(seed = 1): Level {
	const kinds = Object.keys(WORKS) as WorksKind[];
	for (let n = seed; ; n++) {
		const rng = makeRng(n * 7919), slots = [...Array(SLOTS).keys()], root = 0, order = rng.shuffle(slots.filter(s => s !== root)), works = new Map(kinds.map((k, i) => [order[i], k]));
		const names = slots.map(s => s === root ? "Sample Store" : works.has(s) ? WORKS[works.get(s)!].name : s === order[kinds.length] ? "Canteen" : "Cold Store");
		const plan: DeckPlan = { deck: DECK, danger: 2, root, slots, up: DECK - 1, edges: slots.flatMap(a => near(a).filter(b => b > a).map(b => ({ a, b, lock: null }))), lifts: [], pod: null, vault: null, cards: [], special: [root], order: new Map(slots.map(s => [s, 0])) };
		const l = makeLevel(rng, plan, names, [], { story: [], more: [] }, false, { works, ducts: true, hard: 1 });
		party([l], 1);
		if (kinds.every(k => l.works?.some(w => w.kind === k)) && l.disco !== undefined && l.items.length) return l;
		if (n > seed + 200) return l;
	}
}
/** Strong, with everything in his hands, and the whole deck on the map. */
export function trialGame(): Game {
	const g = newGame(7, 1), level = trialLevel(); g.decks[DECK] = { level, explored: new Array(level.w * level.h).fill(1) }; g.msgs = [];
	enterDeck(g, DECK);
	const p = g.p; p.hp = p.maxHp = 500; p.wares = ["aegis", "surge"]; p.grenades = { frag: 30, emp: 30, smoke: 30, napalm: 30 };
	p.weapons = [{ id: "pistol", mk: 3, ammo: 0 }, { id: "shotgun", mk: 2, ammo: 0 }, { id: "laser", mk: 2, ammo: 0 }]; for (const w of p.weapons) w.ammo = w.id === "shotgun" ? 99 : holds(w);
	g.msgs.push({ turn: g.turn, text: "Test deck: every special room is here, and nothing is saved.", tone: "good" });
	return g;
}
