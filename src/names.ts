import { COLOR_HEX } from "./core/gen.ts";
import { DECKS, ROOMS } from "./core/text.ts";
import { WORKS } from "./core/works.ts";
import type { Color } from "./core/types.ts";

/** Who is spoken of in the logs, by the shortest name used. A title before it is part of it. */
export const PEOPLE = ["Vance", "Lomax", "Joss", "Haro", "Sorel", "Anselm", "Ilse", "Ferreira", "Lund", "Pell", "Halloran", "Edda", "Okoro", "Abara", "Marr", "Pike", "Bram", "Tomo", "Ruiz", "Anton", "Mira", "Nils", "Sanne", "Sorensen", "Tull", "Tove", "Reyes", "Amadou", "Jonas", "Rosalind", "Idris", "Imre", "Hedda", "Ottilie", "Farid", "Ivo", "Joost", "Odile", "Bo", "Biscuit", "Bohl", "Anouk", "Wim", "Sanna", "Roe", "Kata", "Sunniva", "Hesse", "Sten", "Maud", "Linde", "Milo", "Willem"];
const TITLES = ["Orderly", "Porter", "Gardener", "Guard", "Dr\\.", "Tech", "Overseer", "Surveyor", "Cook", "Barber", "Quartermaster", "Pilot", "Armourer", "Dockhand", "Shift Lead", "Rigger", "Stoker", "Beekeeper", "Night watch", "Visitor", "Clerk", "Sapper", "Student", "Tape clerk", "Listener", "Nurse", "Cleaner", "Steward", "Assistant", "Medic", "Welder", "Technician", "Secretary", "Radio Officer"];
/** Each deck has a colour of its own, and its rooms with it. */
export const DECK_HEX = ["#8fb8e6", "#e0c07f", "#83d6b4", "#b9c4dc", "#7fdcf0", "#f09a86", "#bfaef5", "#e8a6c8"];

const esc = (s: string) => s.replace(/[&<>"']/g, c => `&#${c.charCodeAt(0)};`), plain = (s: string) => s.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
const PLACES = new Map([...ROOMS.flatMap((names, d) => names.map(n => [n, DECK_HEX[d]] as const)), ...DECKS.map((n, d) => [n, DECK_HEX[d]] as const), ["Departures", DECK_HEX[1]] as const, ...["Loading Bay", "Flight Control", "Glass Cabin", "Embarkation", ...[1, 2, 3, 4, 5, 6, 7].flatMap(n => [`Hangar ${n}`, `Observation ${n}`])].map(n => [n, DECK_HEX[7]] as const), ...Object.values(WORKS).filter(w => w.decks.length).map(w => [w.name, DECK_HEX[w.decks[0]]] as const)]);
const all = () => new RegExp([
	`(${[...PLACES.keys()].sort((a, b) => b.length - a.length).map(plain).join("|")})(?![a-z])`,
	`((?:(?:${TITLES.join("|")}) )?(?:${PEOPLE.join("|")})(?![a-z])|Overseer(?![a-z]))`,
	`((?:${Object.keys(COLOR_HEX).join("|")}) (?:card|lock)s?)(?![a-z])`,
].map(p => `\\b${p}`).join("|"), "g");
let names: RegExp | null = null;
/** The text of a log as HTML: places in the colour of their deck, cards and locks in their own, people in yellow. */
export function markNames(text: string): string {
	names ??= all();
	let out = "", from = 0;
	for (const m of text.matchAll(names)) {
		const color = m[1] ? PLACES.get(m[1])! : m[2] ? "#ffd76a" : COLOR_HEX[m[3].split(" ")[0] as Color];
		out += `${esc(text.slice(from, m.index))}<b class="name" style="color:${color}">${esc(m[0])}</b>`; from = m.index + m[0].length;
	}
	return out + esc(text.slice(from));
}
