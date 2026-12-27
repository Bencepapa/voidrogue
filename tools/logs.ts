/** Prints every log that can be found, with its place holders. Run: node tools/logs.ts */
import { DRAWER_LOGS, STASH_LOGS } from "../src/core/loot.ts";
import * as T from "../src/core/text.ts";
import { HOARD_PLAN, LORE, SCENES, SIGNATURE, TRAP_LOGS } from "../src/core/scenes.ts";
export const all: { group: string; id: string; where: string; who: string; text: string }[] = [];
const add = (group: string, id: string, where: string, [who, text]: readonly [string, string]) => all.push({ group, id, where, who, text });
T.CLUE_LOGS.forEach((q, i) => add("Cards and locks", `clue${i + 1}`, "any deck", q));
add("Cards and locks", "white", "any deck", T.WHITE_LOG); add("Cards and locks", "orange", "any deck", T.ORANGE_LOG); add("Cards and locks", "hoard-plan", "another deck than the vault", HOARD_PLAN);
T.STORY_LOGS.forEach((deck, d) => deck.forEach((q, i) => add("The main story (in every game)", `story${d + 1}${"ab"[i]}`, T.DECKS[d], q)));
for (const [id, q] of Object.entries({ pit: T.PIT_LOG, override: T.OVERRIDE_LOG, nest: T.NEST_LOG, seal: T.SEAL_LOG, store: T.STORE_LOG })) add("How something works", id, id === "pit" ? "Cargo Hold" : "where it is found", q);
T.FUEL_LOGS.forEach((q, i) => add("Fuel on the floor (some of them, where there is any)", `fuel${i + 1}`, "every deck but Quarantine and Hydroponics", q));
T.GRATE_LOGS.forEach((q, i) => add("Fuel on the floor (some of them, where there is any)", `grating${i + 1}`, "Reactor", q));
T.CLEANER_LOGS.forEach((q, i) => add("Fuel on the floor (some of them, where there is any)", `cleaner${i + 1}`, "where the robot is", q));
TRAP_LOGS.forEach((q, i) => add("Grenades as traps (one of them, in half of the games)", `trap${i + 1}`, "any deck", q));
for (const [id, s] of Object.entries(SCENES)) s.logs.forEach((q, i) => { const own = SIGNATURE.indexOf(id as never); add("Rooms with a story", s.logs.length > 1 ? `${id}${i + 1}` : id, own >= 0 ? T.DECKS[own] : s.decks ? s.decks.map(d => T.DECKS[d]).join(", ") : "any deck", q); });
STASH_LOGS.forEach((q, i) => add("Hidden stashes (one or two in each game)", `stash${i + 1}`, "a room you get to before the stash", q));
DRAWER_LOGS.forEach((q, i) => add("In furniture (seldom)", `drawer${i + 1}`, "in a desk, a locker, a crate", q));
LORE.forEach((q, i) => add("Loose logs (three in each game)", `lore${i + 1}`, "any deck", q));
if (process.argv[2] === "json") console.log(JSON.stringify(all)); else for (const q of all) console.log(`[${q.id}] ${q.who} (${q.where})\n${q.text}\n`);
