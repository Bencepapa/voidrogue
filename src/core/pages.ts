import type { Rng } from "./gen.ts";
import { LORE, MARR_LOGS, TRAP_LOGS } from "./scenes.ts";
import { HINTS } from "./secrets.ts";
import { CLEANER_LOGS, CLUE_LOGS, FUEL_LOGS, GRATE_LOGS, GRID_LOGS, BAY_LOGS, ORANGE_LOGS, OVERRIDE_LOG, STORY_LOGS, SURGE_LOGS, WHITE_LOGS } from "./text.ts";
import type { Level } from "./types.ts";

/**
 * Which pages the player has read, over all his games. One that he knows comes up less often, and in some of the places that
 * this leaves lies a word about something he has not found out yet. What he needs in this station always stays: where a card
 * is, what is hidden where, what a special room does.
 */
type Page = readonly [who: string, text: string, ...rest: unknown[]];
/** those that are left out more often once they are known */
const GENERAL: Record<string, readonly Page[]> = {
	lore: LORE, trap: TRAP_LOGS, marr: MARR_LOGS, hint: HINTS, story: STORY_LOGS.flat(), bay: Object.values(BAY_LOGS).filter(q => q !== undefined), fuel: FUEL_LOGS, mop: CLEANER_LOGS, surge: SURGE_LOGS, grate: GRATE_LOGS, grid: GRID_LOGS, box: [OVERRIDE_LOG],
};
/** those of which there is always one: rather another than the same again */
const SURE: Record<string, readonly Page[]> = { clue: CLUE_LOGS, orange: ORANGE_LOGS, white: WHITE_LOGS };
/** How often a page that he knows stays, how often a hint takes the place of one that does not, and how many at most. */
const STAYS = 0.3, HINTED = 0.06, MOST = 2;

let all: { key: string; general: boolean; is: RegExp }[] | null = null;
const table = () => all ??= [[GENERAL, true], [SURE, false]].flatMap(([lists, general]) => Object.entries(lists as typeof GENERAL).flatMap(([name, pages]) => pages.map((q, i) => ({
	key: name + i, general: general as boolean, is: new RegExp(`^${q[1].split(/\{\w+\}/).map(s => s.replace(/[.*+?^${}()|[\]\\]/g, "\\$&")).join(".+")}$`),
}))));
const known_ = new Map<string, { key: string; general: boolean } | null>();
const pageOf = (text: string) => { let p = known_.get(text); if (p === undefined) { p = table().find(q => q.is.test(text)) ?? null; known_.set(text, p); } return p; };
/** What to remember of these logs. */
export const keysOf = (texts: string[]): string[] => texts.flatMap(t => pageOf(t)?.key ?? []);

/** These pages in any order, those he has not read first. */
export const fresher = <T>(rng: Rng, pages: readonly T[], name: string, known: ReadonlySet<string>): T[] => rng.shuffle(pages.map((q, i) => ({ q, old: Number(known.has(name + i)) }))).sort((a, b) => a.old - b.old).map(o => o.q);

/** Takes away most of what he has read before. (Someone who plays for the first time gets the station as it is.) */
export function refresh(rng: Rng, levels: Level[], known: ReadonlySet<string>) {
	const lie = new Set(levels.flatMap(l => l.items.map(i => i.kind === "log" ? i.text : "")));
	const hints = rng.shuffle(HINTS.filter((q, i) => !known.has("hint" + i) && !known.has("found:" + q[2]) && !lie.has(q[1]))); let some = 0;
	for (const l of levels) l.items = l.items.flatMap(i => {
		const page = i.kind === "log" && !i.clue ? pageOf(i.text) : null;
		if (!page?.general || !known.has(page.key) || rng.next() < STAYS) return [i];
		const hint = some < MOST && rng.next() < HINTED ? hints.pop() : undefined;
		if (!hint) return [];
		some++; return [{ ...i, title: hint[0], text: hint[1] }];
	});
}
