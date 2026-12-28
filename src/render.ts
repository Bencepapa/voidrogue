import { drawArt } from "./sheet.ts";
import { leaderOf, levelOf, visible, type Shot } from "./core/game.ts";
import { COLOR_HEX } from "./core/gen.ts";

import { idx, tile } from "./core/grid.ts";
import { WALL, type Actor, type Color, type Ev, type Game, type GrenadeId, type Item, type Pos } from "./core/types.ts";

/** How each deck shows on the small map. */
const EDGE = ["#6d8fb3", "#a8946c", "#6fa58f", "#8d94a2", "#6aa9b8", "#b57a69", "#9284bf"];
export const FLOATS = { hurt: "#ff5a6a", shield: "#7fe6ee", block: "#ffffff", hit: "#ffe08a", info: "#ffffff" };
export const SHOTS: Record<Extract<Ev, { type: "shot" }>["by"], string> = { hands: "#ffffff", pistol: "#fff0b0", shotgun: "#ffd27a", laser: "#ff5cf0", enemy: "#ff2436", acid: "#a8f04a", ally: "#62c4ff" };
const GLOW = "#ffe9a8";
export interface View { zoom: number; pan: Pos; /** how steeply it looks down, in degrees, if not as set */ tilt?: number; left: number; right: number; top: number; bottom: number; /** where names may stand, in pixels down the screen: clear of the panels */ names?: [number, number] }
export interface Overlay { shot: Shot | null; at: Pos | null; route: Pos[]; aiming: boolean; /** show what furniture has taken, and would take */ wear?: boolean }
/** How long a shot is to be seen: theirs longer than yours, which you expect. */
export const shotMs = (by: keyof typeof SHOTS) => by === "enemy" ? 480 : by === "laser" ? 260 : by === "acid" ? 320 : 170;
interface Live { ev: Ev; start: number }
let live: Live[] = [];

export function addEvents(events: Ev[], now: number) {
	for (const ev of events) { if (ev.type === "deck") { live = []; } else if (ev.type !== "alarm" && ev.type !== "cue" && ev.type !== "dust") live.push({ ev, start: now + ev.delay }); }
}
/** The shots, bangs and numbers to show now, with their age in ms. */
export function liveEvents(now: number): { ev: Ev; t: number }[] {
	live = live.filter(({ ev, start }) => now - start < (ev.type === "float" ? ev.hold ?? 1000 : ev.type === "boom" ? 380 : ev.type === "toss" ? 260 : ev.type === "shot" ? shotMs(ev.by) : 170));
	return live.map(({ ev, start }) => ({ ev, t: now - start })).filter(e => e.t >= 0);
}

function round(c: CanvasRenderingContext2D, x: number, y: number, w: number, h: number, r: number) { c.beginPath(); c.roundRect(x, y, w, h, r); }
export function tag(c: CanvasRenderingContext2D, x: number, y: number, text: string, color: string, T: number) {
	c.font = `700 ${Math.max(12, Math.round(T * 0.4))}px system-ui, sans-serif`; c.textAlign = "center"; c.textBaseline = "middle";
	c.lineWidth = Math.max(3, T * 0.1); c.strokeStyle = "#05070b"; c.strokeText(text, x, y); c.fillStyle = color; c.fillText(text, x, y);
}
export function sign(c: CanvasRenderingContext2D, x: number, y: number, text: string, color: string, T: number) {
	c.font = `700 ${Math.max(11, Math.round(T * 0.32))}px system-ui, sans-serif`; c.textAlign = "center"; c.textBaseline = "middle";
	const w = c.measureText(text).width + T * 0.35, h = Math.max(16, T * 0.5);
	c.fillStyle = "#0a0e15e8"; round(c, x - w / 2, y - h / 2, w, h, 3); c.fill(); c.strokeStyle = color; c.lineWidth = 1.5; c.stroke(); c.fillStyle = color; c.fillText(text, x, y + 1);
}
/** What a lock wants, without words: a dark disc with the shape of its card. */
export function lockMark(c: CanvasRenderingContext2D, x: number, y: number, color: Color, T: number, open = false) {
	c.save(); c.translate(x, y); c.scale(T, T); c.fillStyle = "#0a0e15e8"; c.strokeStyle = COLOR_HEX[color]; c.lineWidth = 0.06;
	c.beginPath(); c.arc(0, 0, 0.27, 0, 7); c.fill(); c.stroke();
	// (you have its card: go and open it)
	if (open) { c.fillStyle = COLOR_HEX[color]; c.beginPath(); c.moveTo(-0.055, -0.18); c.lineTo(0.055, -0.18); c.lineTo(0.03, 0.05); c.lineTo(-0.03, 0.05); c.fill(); c.beginPath(); c.arc(0, 0.13, 0.045, 0, 7); c.fill(); } else mark(c, color, 0.14);
	c.restore();
}
/** Every colour has its own shape, on cards, doors and in the log (see GLYPH): colour is never the only clue. */
export const GLYPH: Record<Color, string> = { red: "\u25b2", blue: "\u25cf", green: "\u25a0", violet: "\u25c6", white: "\u2605", orange: "\u271a" };
export function mark(c: CanvasRenderingContext2D, color: Color, r: number) {
	c.fillStyle = COLOR_HEX[color]; c.beginPath();
	if (color === "red") { c.moveTo(0, -r); c.lineTo(r, r * 0.8); c.lineTo(-r, r * 0.8); }
	else if (color === "blue") c.arc(0, 0, r * 0.9, 0, 7);
	else if (color === "green") c.rect(-r * 0.8, -r * 0.8, r * 1.6, r * 1.6);
	else if (color === "violet") { c.moveTo(0, -r * 1.15); c.lineTo(r * 0.95, 0); c.lineTo(0, r * 1.15); c.lineTo(-r * 0.95, 0); }
	else if (color === "white") for (let i = 0; i < 10; i++) { const a = i * Math.PI / 5, d = i % 2 ? r * 0.5 : r * 1.2; c.lineTo(d * Math.sin(a), -d * Math.cos(a)); }
	else { c.rect(-r * 0.35, -r, r * 0.7, r * 2); c.rect(-r, -r * 0.35, r * 2, r * 0.7); }
	c.fill();
}
export function lift(c: CanvasRenderingContext2D, color: string, dir: number, now: number) {
	c.fillStyle = "#0e131b"; round(c, -0.47, -0.47, 0.94, 0.94, 0.1); c.fill(); c.strokeStyle = color; c.lineWidth = 0.07; c.stroke(); c.lineWidth = 0.09;
	for (let i = 0; i < 2; i++) { const y = (-0.12 + i * 0.24 + (now ? ((now / 1400) % 1) * 0.1 : 0)) * dir; c.beginPath(); c.moveTo(-0.22, y - 0.08 * dir); c.lineTo(0, y + 0.1 * dir); c.lineTo(0.22, y - 0.08 * dir); c.stroke(); }
}
export function item(c: CanvasRenderingContext2D, i: Item, pulse: number) {
	const color = i.kind === "grenade" ? GRENADE[i.id] : i.kind === "card" ? COLOR_HEX[i.color] : i.kind === "med" ? "#7dffa0" : i.kind === "log" ? "#c7f0ff" : i.kind === "ware" ? "#4d8dff" : i.kind === "cell" ? "#62c4ff" : i.kind === "plate" ? "#ffd0c0" : i.kind === "override" ? "#7fe9ff" : GLOW;
	const halo = c.createRadialGradient(0, 0, 0.05, 0, 0, 0.62);
	halo.addColorStop(0, color); halo.addColorStop(1, "transparent");
	c.globalAlpha = 0.28 + 0.3 * pulse; c.fillStyle = halo; c.fillRect(-0.62, -0.62, 1.24, 1.24); c.globalAlpha = 1;
	c.translate(0, -0.04 * pulse); c.fillStyle = "#0c1119"; c.strokeStyle = color; c.lineWidth = 0.07;
	if (i.kind !== "card" && drawArt(c, "id" in i ? i.id : i.kind, 0.86)) return;
	if (i.kind === "card") { round(c, -0.36, -0.24, 0.72, 0.48, 0.06); c.fill(); c.stroke(); mark(c, i.color, 0.14); }
	else if (i.kind === "grenade") {
		if (i.id === "frag") { c.beginPath(); c.ellipse(0, 0.05, 0.2, 0.25, 0, 0, 7); c.fill(); c.stroke(); c.lineWidth = 0.035; for (const y of [-0.05, 0.05, 0.15]) { c.beginPath(); c.moveTo(-0.18, y); c.lineTo(0.18, y); c.stroke(); } }
		else { round(c, -0.15, -0.16, 0.3, 0.46, 0.05); c.fill(); c.stroke(); c.fillStyle = color; if (i.id === "emp") { c.beginPath(); c.moveTo(0.06, -0.08); c.lineTo(-0.08, 0.1); c.lineTo(0, 0.1); c.lineTo(-0.06, 0.24); c.lineTo(0.08, 0.05); c.lineTo(0, 0.05); c.fill(); } else if (i.id === "napalm") { c.beginPath(); c.moveTo(0, -0.1); c.quadraticCurveTo(0.14, 0.08, 0.08, 0.2); c.quadraticCurveTo(0, 0.28, -0.08, 0.2); c.quadraticCurveTo(-0.13, 0.08, 0, -0.1); c.fill(); } else for (const y of [-0.04, 0.12]) c.fillRect(-0.15, y, 0.3, 0.06); }
		c.fillStyle = color; c.fillRect(-0.07, -0.32, 0.14, 0.12); c.fillRect(0.05, -0.32, 0.18, 0.05);
	}
	else if (i.kind === "med") { round(c, -0.28, -0.26, 0.56, 0.52, 0.06); c.fill(); c.stroke(); c.fillStyle = color; c.fillRect(-0.05, -0.17, 0.1, 0.34); c.fillRect(-0.17, -0.05, 0.34, 0.1); }
	else if (i.kind === "plate") { c.beginPath(); c.moveTo(-0.26, -0.28); c.lineTo(0.26, -0.28); c.lineTo(0.26, 0.06); c.lineTo(0, 0.32); c.lineTo(-0.26, 0.06); c.closePath(); c.fill(); c.stroke(); c.fillStyle = color; c.fillRect(-0.05, -0.18, 0.1, 0.3); c.fillRect(-0.15, -0.08, 0.3, 0.1); }
	else if (i.kind === "override") { round(c, -0.3, -0.2, 0.6, 0.42, 0.05); c.fill(); c.stroke(); c.fillStyle = color; c.fillRect(-0.2, -0.32, 0.05, 0.14); c.fillRect(0.15, -0.32, 0.05, 0.14); c.beginPath(); c.moveTo(-0.16, 0); c.lineTo(0.04, -0.12); c.lineTo(0.04, -0.04); c.lineTo(0.18, -0.04); c.lineTo(0.18, 0.05); c.lineTo(0.04, 0.05); c.lineTo(0.04, 0.12); c.closePath(); c.fill(); }
	else if (i.kind === "log") { round(c, -0.22, -0.3, 0.44, 0.6, 0.04); c.fill(); c.stroke(); c.fillStyle = color; for (let n = 0; n < 3; n++) c.fillRect(-0.13, -0.16 + n * 0.13, n === 2 ? 0.16 : 0.26, 0.05); }
	else if (i.kind === "weapon") { gun(c, i.id, color); }
	else if (i.kind === "ware") { c.beginPath(); for (let n = 0; n < 6; n++) c.lineTo(0.32 * Math.cos(n * Math.PI / 3), 0.32 * Math.sin(n * Math.PI / 3)); c.closePath(); c.fill(); c.stroke(); c.fillStyle = color; c.font = "700 .34px system-ui"; c.save(); c.scale(0.01, 0.01); c.font = "700 32px system-ui, sans-serif"; c.textAlign = "center"; c.textBaseline = "middle"; c.fillText(i.id === "aegis" ? "A" : "S", 0, 2); c.restore(); }
	else if (i.kind === "shells") { for (let n = 0; n < 3; n++) { c.fillStyle = "#c8452f"; c.fillRect(-0.25 + n * 0.18, -0.18, 0.13, 0.26); c.fillStyle = color; c.fillRect(-0.25 + n * 0.18, 0.08, 0.13, 0.1); } }
	else { round(c, -0.18, -0.26, 0.36, 0.56, 0.06); c.fill(); c.stroke(); c.fillStyle = color; c.beginPath(); c.moveTo(0.05, -0.18); c.lineTo(-0.1, 0.06); c.lineTo(0, 0.06); c.lineTo(-0.05, 0.22); c.lineTo(0.1, -0.02); c.lineTo(0, -0.02); c.fill(); }
}
function gun(c: CanvasRenderingContext2D, id: string, color: string) {
	c.strokeStyle = color; c.lineWidth = id === "laser" ? 0.16 : 0.12;
	c.beginPath(); c.moveTo(id === "pistol" ? -0.15 : -0.36, -0.04); c.lineTo(id === "pistol" ? 0.22 : 0.36, -0.04); c.stroke();
	c.lineWidth = 0.12; c.beginPath(); c.moveTo(-0.12, 0); c.lineTo(-0.18, 0.2); c.stroke();
}
export function shieldMark(c: CanvasRenderingContext2D) {
	c.beginPath(); c.moveTo(0, -0.3); c.lineTo(0.24, -0.2); c.quadraticCurveTo(0.24, 0.16, 0, 0.3); c.quadraticCurveTo(-0.24, 0.16, -0.24, -0.2); c.closePath();
	c.fillStyle = "#1e7fd0"; c.fill(); c.strokeStyle = "#fff"; c.lineWidth = 0.06; c.stroke();
}
export const GRENADE: Record<GrenadeId, string> = { frag: "#ff9a5c", emp: "#6fd0ff", smoke: "#c3cad4", napalm: "#ff5a1f" };
export const stateOf = (a: Actor): string => a.stun ? `${a.frozen ? "FROZEN" : "off"} ${a.stun}` : a.kind === "turret" ? a.state === "cool" ? `cools ${a.t}` : a.state === "aim" ? "aims" : "" : a.kind === "bomb" && a.state === "aim" ? "beeps" : a.kind === "egg" && a.state === "aim" ? `hatches ${a.t}` : "";
export const LEADS = "#4ab8ff";
/** Who is led by a controller: pairs that can both be seen. */
export const links = (g: Game): [Actor, Actor][] => g.level.actors.flatMap(a => { const by = visible(g, a) ? leaderOf(g, a) : undefined; return by && visible(g, by) && by.state !== "idle" ? [[by, a] as [Actor, Actor]] : []; });
/** The plan of a deck as far as you know it: rooms, lifts, locks, and the cards you know of. `show`: a card whose places are to stand out; `plain`: only its outline, for a small picture. */
export function drawPlan(canvas: HTMLCanvasElement, g: Game, deck: number, show: Color | null, plain = false) {
	const l = levelOf(g, deck), here = deck === g.deck, seen = here ? g.explored : g.decks[deck]!.explored, s = plain ? 2 : 10, c = canvas.getContext("2d")!, edge = EDGE[deck];
	canvas.width = l.w * s; canvas.height = l.h * s;
	for (let y = 0; y < l.h; y++) for (let x = 0; x < l.w; x++) if (seen[idx(l, x, y)] && tile(l, x, y) !== WALL) { const now = here && g.vis[idx(l, x, y)]; c.fillStyle = now ? "#5b7391" : edge; c.globalAlpha = now ? 1 : 0.55; c.fillRect(x * s, y * s, s, s); }
	c.globalAlpha = 1;
	const known = (p: Pos) => !!seen[idx(l, p.x, p.y)], dot = (p: Pos, color: string, r: number) => { if (known(p)) { c.fillStyle = "#05070b"; c.fillRect(p.x * s - r - 1, p.y * s - r - 1, s + 2 * r + 2, s + 2 * r + 2); c.fillStyle = color; c.fillRect(p.x * s - r, p.y * s - r, s + 2 * r, s + 2 * r); } };
	for (const x of l.lifts) dot(x, "#ffc65c", plain ? 1 : 3);
	if (l.pod) dot(l.pod, "#ffffff", plain ? 1 : 3);
	if (plain) { if (here) { c.fillStyle = "#fff"; c.fillRect(g.p.x * s - 3, g.p.y * s - 3, 8, 8); } return; }
	for (const i of l.items) if (i.kind !== "card") dot(i, "#d9d2a0", -2);
	// (the name of a lift's deck beside it, small)
	c.font = "600 17px system-ui, sans-serif"; c.textBaseline = "middle"; c.lineWidth = 4; c.strokeStyle = "#05070b";
	for (const x of l.lifts) if (known(x)) { const t = x.name, w = c.measureText(t).width, tx = Math.max(4, Math.min(canvas.width - w - 4, (x.x + 0.5) * s - w / 2)), ty = Math.max(10, x.y * s - 12); c.textAlign = "left"; c.strokeText(t, tx, ty); c.fillStyle = "#ffc65c"; c.fillText(t, tx, ty); }
	const ring = (x: number, y: number, color: Color) => { if (show !== color) return; c.strokeStyle = COLOR_HEX[color]; c.lineWidth = 3; c.beginPath(); c.arc(x, y, 30, 0, 7); c.stroke(); };
	for (const f of g.facts) {
		// a lock: a disc, with a keyhole if you have its card. A card you have not got: its own shape, pale, in the room where it should be
		for (const d of l.doors) if (d.lock === f.color && known(d)) { const x = (d.x + 0.5) * s, y = (d.y + 0.5) * s; lockMark(c, x, y, d.lock, 58, f.have); ring(x, y, f.color); }
		if (f.have || f.opened || f.card?.deck !== deck) continue;
		const r = l.rooms.find(r => r.name === f.card!.room); if (!r) continue;
		const x = (r.x + r.w / 2) * s, y = (r.y + r.h / 2) * s; c.save(); c.translate(x, y); c.scale(46, 46); c.setLineDash([0.12, 0.08]); c.fillStyle = "#0a0e15e8"; c.strokeStyle = COLOR_HEX[f.color]; c.lineWidth = 0.06; round(c, -0.4, -0.27, 0.8, 0.54, 0.07); c.fill(); c.stroke(); mark(c, f.color, 0.14); c.restore(); ring(x, y, f.color);
	}
	if (here) { c.fillStyle = "#05070b"; c.beginPath(); c.arc((g.p.x + 0.5) * s, (g.p.y + 0.5) * s, 12, 0, 7); c.fill(); c.fillStyle = "#fff"; c.beginPath(); c.arc((g.p.x + 0.5) * s, (g.p.y + 0.5) * s, 9, 0, 7); c.fill(); }
}
