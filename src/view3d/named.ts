import { redLamps, windows } from "../core/lamps.ts";
import { DIRS, type Level, type Pos } from "../core/types.ts";
import { decals, posts } from "./decals.ts";

/** What the things are called that only the picture knows of: signs, stains, gratings, lamps, windows. */
const NAMES: [start: string, name: string][] = [
	["vent_grate", "Grating in the floor"], ["vent_grille_broken", "Broken air vent"], ["vent_grille", "Air vent"], ["oil", "Oil stain"], ["scorch", "Scorch mark"], ["bullet_holes", "Bullet holes"], ["claw_marks", "Claw marks"],
	["hazard_stripes", "Painted stripes"], ["patch_plate", "Patched wall"], ["poster", "Poster"], ["notice_board", "Notice board"], ["polaroids", "Photographs"], ["vr_deck", "Number of the deck"], ["vr_pad", "Marked floor: fuel is kept here"], ["vr_burner", "Marked floor: a burner"],
	...["listen", "hums", "nine", "smile", "wake", "nobody", "back", "home", "days"].map((s): [string, string] => ["vr_" + s, "Writing on the wall"]),
];
const nameOf = (decal: string) => NAMES.find(([start]) => decal.startsWith(start))?.[1] ?? "Sign";
export function paintedAt(l: Level, deck: number, at: Pos): string[] {
	const out: string[] = [], is = (x: number, y: number) => x === at.x && y === at.y;
	for (const d of decals(l, deck) as { decal: string; x: number; y: number; surface: string }[]) if (d.surface === "floor" ? is(d.x, d.y) : is(d.x + (d.surface === "E" ? 1 : d.surface === "W" ? -1 : 0), d.y - (d.surface === "N" ? 1 : 0))) out.push(nameOf(d.decal));
	if (redLamps(l).some(q => is(q.x, q.y - 1))) out.push("Emergency lamp");
	if (windows(l).some(w => w.cells.some(c => is(c.x + DIRS[w.side][0], c.y + DIRS[w.side][1])))) out.push("Window");
	if (posts(l, deck).some(p => p.prop === "rib" && is(Math.round(p.x + (p.offset?.[0] ?? 0) * 1.01), Math.round(p.y + (p.offset?.[1] ?? 0) * 1.01)))) out.push("Pillar in the wall");
	return [...new Set(out)];
}
