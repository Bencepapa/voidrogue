import { backOf, CAMERA_ARC, danger, leaderOf, rangeOf, TURRET_ARC, threats, visible, type Shot } from "./core/game.ts";
import { COLOR_HEX } from "./core/gen.ts";
import { ENEMIES } from "./core/text.ts";
import { coverFor, idx, inCone, inside, low, opaque, same, sees, tile } from "./core/grid.ts";
import { DIRS, DOOR, LIFT, WALL, type Actor, type Color, type Cover, type Ev, type Game, type Item, type Pos, type Remains } from "./core/types.ts";

/**
 * Everything the player sees comes from here. The rules in core/ know nothing about it, so a 3D view
 * (such as the Void Crew engine from above) can take this file's place.
 * Layers, dark to bright: floor and walls, dull scenery, glowing items, red-rimmed enemies.
 */
const DECKS = [
	{ floor: ["#2a3849", "#2d3c4e", "#273444"], wall: "#46607d", face: "#33475d", edge: "#6d8fb3" },
	{ floor: ["#3a352c", "#3e392f", "#363128"], wall: "#74664c", face: "#544a38", edge: "#a8946c" },
	{ floor: ["#263c36", "#294039", "#233732"], wall: "#477060", face: "#335246", edge: "#6fa58f" },
	{ floor: ["#33353a", "#37393f", "#2f3136"], wall: "#5d626c", face: "#43474f", edge: "#8d94a2" },
	{ floor: ["#273a42", "#2a3e47", "#24363d"], wall: "#42707c", face: "#31525b", edge: "#6aa9b8" },
	{ floor: ["#3b2d2a", "#40312d", "#362926"], wall: "#7a5146", face: "#583b33", edge: "#b57a69" },
	{ floor: ["#373249", "#3b364f", "#322e43"], wall: "#625785", face: "#473f61", edge: "#9284bf" },
];
export const FLOATS = { hurt: "#ff5a6a", shield: "#62c4ff", block: "#ffffff", hit: "#ffe08a", info: "#ffffff" };
export const SHOTS = { pistol: "#fff0b0", shotgun: "#ffd27a", laser: "#ff5cf0", enemy: "#ff6a4a", acid: "#a8f04a" };
const ENEMY = "#ff5a3c", GLOW = "#ffe9a8";
export interface View { zoom: number; pan: Pos; left: number; right: number; top: number; bottom: number; /** where names may stand, in pixels down the screen: clear of the panels */ names?: [number, number] }
export interface Overlay { shot: Shot | null; at: Pos | null; route: Pos[]; aiming: boolean }
interface Live { ev: Ev; start: number }
const cam = { x: 0, y: 0, set: false };
let live: Live[] = [];
const hash = (x: number, y: number) => ((x * 73856093) ^ (y * 19349663)) >>> 0;

export function addEvents(events: Ev[], now: number) {
	for (const ev of events) { if (ev.type === "deck") { cam.set = false; live = []; } else if (ev.type !== "alarm" && ev.type !== "cue") live.push({ ev, start: now + ev.delay }); }
}
export const busy = () => live.length > 0;
/** The shots, bangs and numbers to show now, with their age in ms. */
export function liveEvents(now: number): { ev: Ev; t: number }[] {
	live = live.filter(({ ev, start }) => now - start < (ev.type === "float" ? ev.hold ?? 1000 : ev.type === "boom" ? 380 : 170));
	return live.map(({ ev, start }) => ({ ev, t: now - start })).filter(e => e.t >= 0);
}

export function toCell(v: View, w: number, h: number, px: number, py: number): Pos {
	const [ox, oy] = origin(v, w, h);
	return { x: Math.floor((px - ox) / v.zoom), y: Math.floor((py - oy) / v.zoom) };
}
/** The middle of a cell on screen. */
export function toScreen(v: View, w: number, h: number, p: Pos): Pos {
	const [ox, oy] = origin(v, w, h);
	return { x: ox + (p.x + 0.5) * v.zoom, y: oy + (p.y + 0.5) * v.zoom };
}
function origin(v: View, w: number, h: number): [number, number] {
	return [Math.round(v.left + (w - v.left - v.right) / 2 - (cam.x + 0.5) * v.zoom + v.pan.x), Math.round(v.top + (h - v.top - v.bottom) / 2 - (cam.y + 0.5) * v.zoom + v.pan.y)];
}

export function draw(c: CanvasRenderingContext2D, w: number, h: number, g: Game, v: View, o: Overlay, now: number) {
	const l = g.level, p = g.p, T = v.zoom, look = DECKS[g.deck], k = cam.set ? 0.25 : 1;
	cam.x += (p.x - cam.x) * k; cam.y += (p.y - cam.y) * k; cam.set = true;
	const [ox, oy] = origin(v, w, h);
	c.setTransform(1, 0, 0, 1, 0, 0); // the caller scales the canvas; cells are drawn in device pixels
	c.fillStyle = "#07090d"; c.fillRect(0, 0, w, h);
	const x0 = Math.max(0, Math.floor(-ox / T)), y0 = Math.max(0, Math.floor(-oy / T)), x1 = Math.min(l.w - 1, Math.ceil((w - ox) / T)), y1 = Math.min(l.h - 1, Math.ceil((h - oy) / T));
	const X = (x: number) => ox + x * T, Y = (y: number) => oy + y * T, known = (x: number, y: number) => inside(l, x, y) && !!g.explored[idx(l, x, y)];
	const each = (f: (x: number, y: number) => void) => { for (let y = y0; y <= y1; y++) for (let x = x0; x <= x1; x++) if (g.explored[idx(l, x, y)]) f(x, y); };
	const at = (q: Pos, f: () => void) => { c.save(); c.translate(X(q.x) + T / 2, Y(q.y) + T / 2); c.scale(T, T); f(); c.restore(); };
	c.lineCap = "round"; c.lineJoin = "round";

	each((x, y) => {
		if (tile(l, x, y) === WALL) return;
		const n = hash(x, y);
		c.fillStyle = look.floor[n % 3]; c.fillRect(X(x), Y(y), T, T);
		c.fillStyle = "rgb(0 0 0 / .22)"; c.fillRect(X(x), Y(y) + T - 1, T, 1); c.fillRect(X(x) + T - 1, Y(y), 1, T);
		if (n % 11 === 0) { c.fillStyle = "rgb(0 0 0 / .18)"; for (let i = 0; i < 3; i++) c.fillRect(X(x) + T * 0.25, Y(y) + T * (0.3 + i * 0.18), T * 0.5, Math.max(1, T * 0.05)); }
	});

	// the pit: darker, a wall at its upper side, the ladders
	if (l.pit) {
		const e = Math.max(2, T * 0.07);
		each((x, y) => {
			if (!low(l, x, y)) return;
			c.fillStyle = "rgb(0 0 0 / .42)"; c.fillRect(X(x), Y(y), T, T);
			if (!low(l, x, y - 1)) { c.fillStyle = look.face; c.fillRect(X(x), Y(y), T, T * 0.3); }
			c.fillStyle = "#d9a13a";
			for (const [dx, dy] of [[0, -1], [0, 1], [-1, 0], [1, 0]]) if (!low(l, x + dx, y + dy)) c.fillRect(X(x) + (dx > 0 ? T - e : 0), Y(y) + (dy > 0 ? T - e : 0), dx ? e : T, dy ? e : T);
		});
		for (const q of l.pit.ladders) if (known(q.x, q.y)) at(q, () => {
			c.rotate(q.dir * Math.PI / 4); c.fillStyle = "#ffcf4a";
			for (const x of [-0.22, 0.16]) c.fillRect(x, -0.66, 0.06, 0.72);
			for (let i = 0; i < 4; i++) c.fillRect(-0.22, -0.58 + i * 0.18, 0.44, 0.05);
		});
	}

	// guide lines: arrows toward the goal
	const drawn = new Set<string>(), [top, bottom] = v.names ?? [0, h];
	for (const { path: way, color, lane } of l.stripes) {
		const s = { path: way, color };
		const off = (lane - 1) * 0.17 * T;
		c.lineCap = "butt"; c.strokeStyle = c.fillStyle = s.color; c.lineWidth = Math.max(2, T * 0.075);
		for (let i = 1; i < s.path.length; i++) {
			const a = s.path[i - 1], b = s.path[i];
			if (!g.explored[a] || !g.explored[b] || drawn.has(`${lane}:${a}>${b}`)) continue;
			drawn.add(`${lane}:${a}>${b}`); // (the ways to all lifts share a lane as far as they go together)
			const ax = X(a % l.w) + T / 2 + off, ay = Y(Math.floor(a / l.w)) + T / 2 + off, bx = X(b % l.w) + T / 2 + off, by = Y(Math.floor(b / l.w)) + T / 2 + off;
			c.globalAlpha = 0.62; c.beginPath(); c.moveTo(ax, ay); c.lineTo(bx, by); c.stroke();
			if (i % 5 === (lane * 2) % 5) {
				c.save(); c.globalAlpha = 1; c.translate((ax + bx) / 2, (ay + by) / 2); c.rotate(Math.atan2(by - ay, bx - ax));
				c.beginPath(); c.moveTo(T * 0.2, 0); c.lineTo(-T * 0.12, -T * 0.17); c.lineTo(-T * 0.12, T * 0.17); c.fill(); c.restore();
			}
		}
	}
	c.globalAlpha = 1; c.lineCap = "round";

	// room names, painted on the floor
	c.textAlign = "center"; c.textBaseline = "middle"; c.font = `600 ${Math.round(T * 0.36)}px system-ui, sans-serif`;
	for (const r of l.rooms) if (known(r.x + (r.w >> 1), r.y + r.h - 1) && Y(r.y + r.h - 0.5) > top + T * 0.2 && Y(r.y + r.h - 0.5) < bottom - T * 0.2) { c.fillStyle = "rgb(255 255 255 / .42)"; c.fillText(r.name, X(r.x + r.w / 2), Y(r.y + r.h - 0.5)); }

	// what watches the floor
	for (const a of l.actors) {
		if ((a.kind !== "camera" && a.kind !== "turret") || a.state === "off" || !visible(g, a)) continue;
		const [range, arc] = [rangeOf(l, a), a.kind === "camera" ? CAMERA_ARC : TURRET_ARC];
		c.fillStyle = a.ally ? "rgb(80 200 255 / .13)" : a.kind === "camera" ? (g.suspicion ? "rgb(255 170 40 / .34)" : "rgb(255 220 90 / .17)") : a.state === "cool" ? "rgb(90 160 255 / .1)" : a.state === "aim" ? "rgb(255 60 40 / .26)" : "rgb(255 90 60 / .13)";
		for (let y = a.y - range; y <= a.y + range; y++) for (let x = a.x - range; x <= a.x + range; x++) {
			const q = { x, y };
			if (known(x, y) && !opaque(l, x, y) && !same(q, a) && Math.hypot(x - a.x, y - a.y) <= range && inCone(a, a.dir, q, arc) && sees(l, a, q)) c.fillRect(X(x), Y(y), T, T);
		}
	}

	each((x, y) => {
		const t = tile(l, x, y);
		if (t === WALL) {
			c.fillStyle = look.wall; c.fillRect(X(x), Y(y), T, T);
			if (known(x, y + 1) && tile(l, x, y + 1) !== WALL) { // the side you look at
				c.fillStyle = look.face; c.fillRect(X(x), Y(y) + T * 0.45, T, T * 0.55);
				c.fillStyle = look.edge; c.fillRect(X(x), Y(y) + T * 0.42, T, Math.max(1, T * 0.06));
			}
			c.fillStyle = look.edge;
			const e = Math.max(1, Math.round(T * 0.05));
			if (tile(l, x, y - 1) !== WALL && known(x, y - 1)) c.fillRect(X(x), Y(y), T, e);
			if (tile(l, x - 1, y) !== WALL && known(x - 1, y)) c.fillRect(X(x), Y(y), e, T);
			if (tile(l, x + 1, y) !== WALL && known(x + 1, y)) c.fillRect(X(x) + T - e, Y(y), e, T);
		} else if (t === DOOR) {
			const d = l.doors.find(d => d.x === x && d.y === y)!, across = tile(l, x - 1, y) === WALL && tile(l, x + 1, y) === WALL;
			at(d, () => {
				if (!across) c.rotate(Math.PI / 2);
				const col = d.lock ? COLOR_HEX[d.lock] : "#8ea3b8", gap = d.open ? 0.4 : 0;
				c.fillStyle = d.lock ? "#10151e" : "#46586b"; c.fillRect(-0.5, -0.2, 0.5 - gap, 0.4); c.fillRect(gap, -0.2, 0.5 - gap, 0.4);
				c.strokeStyle = col; c.lineWidth = d.lock ? 0.1 : 0.05; c.strokeRect(-0.47, -0.2, 0.47 - gap, 0.4); c.strokeRect(gap, -0.2, 0.47 - gap, 0.4);
				if (d.lock) { c.fillStyle = "#10151e"; c.beginPath(); c.arc(0, 0, 0.3, 0, 7); c.fill(); c.stroke(); mark(c, d.lock, 0.16); }
			});
		} else if (t === LIFT) at({ x, y }, () => lift(c, l.pod && same(l.pod, { x, y }) ? "#ffffff" : "#ffc65c", 1, now));
	});
	if (known(l.terminal.x, l.terminal.y)) at(l.terminal, () => {
		c.fillStyle = "#4c5c70"; round(c, -0.36, -0.3, 0.72, 0.62, 0.06); c.fill();
		c.fillStyle = l.terminal.used ? "#141a22" : "#57f0b5"; c.fillRect(-0.27, -0.21, 0.54, 0.3);
		if (!l.terminal.used) { c.fillStyle = "#0d3a2b"; c.fillRect(-0.21, -0.14, 0.3, 0.05); c.fillRect(-0.21, -0.04, 0.2, 0.05); }
	});
	for (const q of l.remains ?? []) if (known(q.x, q.y)) at(q, () => remains(c, q));
	for (const q of l.chairs ?? []) if (known(q.x, q.y)) at(q, () => { c.fillStyle = q.kind === "swivel" ? "#3a7f9e" : "#c98f4a"; c.strokeStyle = "rgb(0 0 0 / .45)"; c.lineWidth = 0.04; c.beginPath(); c.arc(0, 0, 0.2, 0, 7); c.fill(); c.stroke(); });
	for (const q of l.cover) if (known(q.x, q.y)) at(q, () => cover(c, q));
	for (const b of l.broken ?? []) if (known(b.x, b.y)) at(b, () => { // what is left of a door
		c.rotate(b.dir * Math.PI / 4); c.fillStyle = "#46586b"; c.strokeStyle = "#8ea3b8"; c.lineWidth = 0.05;
		for (const [x, y, w, turn] of [[-0.2, -0.7, 0.4, 0.5], [0.2, -1.05, 0.34, -0.7], [0.05, -0.35, 0.18, 1.2]]) { c.save(); c.translate(x, y); c.rotate(turn); c.fillRect(-w / 2, -0.09, w, 0.18); c.strokeRect(-w / 2, -0.09, w, 0.18); c.restore(); }
	});
	const pulse = 0.5 + 0.5 * Math.sin(now / 330);
	for (const i of l.items) if (known(i.x, i.y)) at(i, () => item(c, i, pulse));

	// places seen before but not now
	c.fillStyle = "rgb(4 6 10 / .56)";
	each((x, y) => { if (!g.vis[idx(l, x, y)]) c.fillRect(X(x), Y(y), T, T); });

	// aim: the cells a shot covers, then what it hits
	if (o.route.length) { c.fillStyle = "rgb(255 255 255 / .35)"; for (const q of o.route) { c.beginPath(); c.arc(X(q.x) + T / 2, Y(q.y) + T / 2, T * 0.1, 0, 7); c.fill(); } }
	if (o.shot?.ok) { c.fillStyle = "rgb(120 255 190 / .2)"; for (const q of o.shot.cells) c.fillRect(X(q.x), Y(q.y), T, T); }

	// lines of fire that will hit next turn
	for (const q of danger(g)) { if (q.fire) { at(q, () => flame(c, now + q.x * 311 + q.y * 173)); continue; } c.fillStyle = q.acid ? "rgb(168 240 74 / .4)" : `rgb(255 60 40 / ${0.35 + 0.25 * pulse})`; c.fillRect(X(q.x), Y(q.y), T, T); }
	for (const a of threats(g)) if (a.kind === "turret") { const b = backOf(a); c.fillStyle = `rgb(77 255 160 / ${a.state === "cool" ? 0.5 : 0.25})`; c.fillRect(X(b.x), Y(b.y), T, T); }
	for (const [a, b] of links(g)) { c.strokeStyle = LEADS; c.globalAlpha = 0.45 + 0.35 * pulse; c.lineWidth = Math.max(1.5, T * 0.05); c.beginPath(); c.moveTo(X(a.x) + T / 2, Y(a.y) + T / 2); c.lineTo(X(b.x) + T / 2, Y(b.y) + T / 2); c.stroke(); c.globalAlpha = 1; }
	for (const d of l.doors) if (d.sealed && known(d.x, d.y)) at(d, () => sealed(c));
	for (const a of threats(g)) if (a.state === "aim" && a.kind !== "bomb" && a.kind !== "egg") {
		c.strokeStyle = `rgb(255 70 50 / ${0.5 + 0.4 * pulse})`; c.lineWidth = Math.max(2, T * 0.06); c.setLineDash([T * 0.25, T * 0.16]); c.lineDashOffset = -now / 25;
		const goal = a.mark ?? a.goal ?? p;
		c.beginPath(); c.moveTo(X(a.x) + T / 2, Y(a.y) + T / 2); c.lineTo(X(goal.x) + T / 2, Y(goal.y) + T / 2); c.stroke(); c.setLineDash([]);
	}
	for (const a of l.actors) if (visible(g, a) || (known(a.x, a.y) && (a.kind === "turret" || a.kind === "camera"))) {
		c.globalAlpha = visible(g, a) ? 1 : 0.45;
		at(a, () => actor(c, a, now, l.h));
		if (a.hp < a.max) { c.fillStyle = "#000a"; c.fillRect(X(a.x) + T * 0.12, Y(a.y) + T * 0.02, T * 0.76, T * 0.09); c.fillStyle = ENEMY; c.fillRect(X(a.x) + T * 0.12, Y(a.y) + T * 0.02, T * 0.76 * a.hp / a.max, T * 0.09); }
		c.globalAlpha = 1;
	}
	for (const a of threats(g)) if (stateOf(a)) tag(c, X(a.x) + T / 2, Y(a.y) - T * 0.15, stateOf(a), a.state === "cool" ? "#8dc8ff" : "#ff8a70", T * 0.85);
	at(p, () => player(c, g, now));

	// the pieces of cover that protect you from somebody you can see
	const shields = new Set<Cover>();
	for (const a of threats(g)) if (ENEMIES[a.kind].reach === "shot") { const q = coverFor(l, a, p); if (q) shields.add(q); }
	for (const q of shields) at(q, () => shieldMark(c));

	if (o.shot?.ok) for (const { a, dmg } of o.shot.hits) tag(c, X(a.x) + T / 2, Y(a.y) - T * 0.2, `-${dmg}${dmg >= a.hp ? " kill" : ""}`, "#8dffc0", T);
	if (o.shot?.ok) for (const { c: q, dmg } of o.shot.covers) if (!o.shot.hits.some(h => same(h.a, q))) tag(c, X(q.x) + T / 2, Y(q.y) + T * 1.05, `-${dmg}`, "#c9d3e2", T * 0.85);
	if (o.at) {
		c.strokeStyle = o.aiming ? "#8dffc0" : "rgb(255 255 255 / .5)"; c.lineWidth = Math.max(1.5, T * 0.05); c.strokeRect(X(o.at.x) + 1, Y(o.at.y) + 1, T - 2, T - 2);
		if (o.aiming && o.shot && !o.shot.ok && o.shot.why) tag(c, X(o.at.x) + T / 2, Y(o.at.y) - T * 0.2, o.shot.why, "#ffc65c", T);
	}

	// where the lifts go, readable from far away
	const plate = (q: Pos, up: number, text: string, color: string) => { const y = Y(q.y) - T * up; if (known(q.x, q.y) && y > top + T * 0.3 && y < bottom - T * 0.3) sign(c, X(q.x) + T / 2, y, text, color, T); };
	for (const x of l.lifts) if (!same(x, p)) plate(x, 0.35, `Lift to ${x.name}`, "#ffc65c");
	if (l.pod) plate(l.pod, 0.35, "Lifeboat", "#ffffff");

	if (l.smoke) { c.fillStyle = "rgb(150 158 168 / .2)"; c.fillRect(0, 0, w, h); }
	const light = c.createRadialGradient(X(p.x) + T / 2, Y(p.y) + T / 2, T * 3, X(p.x) + T / 2, Y(p.y) + T / 2, T * 14);
	light.addColorStop(0, "rgb(4 6 10 / 0)"); light.addColorStop(1, "rgb(4 6 10 / .4)");
	c.fillStyle = light; c.fillRect(0, 0, w, h);
	if (g.alarm) { c.fillStyle = `rgb(255 30 30 / ${0.04 + 0.07 * pulse})`; c.fillRect(0, 0, w, h); }

	const rows = new Map<number, number>();
	for (const { ev, t } of liveEvents(now)) {
		if (ev.type === "shot") {
			const col = SHOTS[ev.by], ax = X(ev.from.x) + T / 2, ay = Y(ev.from.y) + T / 2, bx = X(ev.to.x) + T / 2, by = Y(ev.to.y) + T / 2;
			c.globalAlpha = 1 - t / 170; c.strokeStyle = col; c.lineWidth = T * (ev.by === "laser" ? 0.2 : 0.09);
			for (const spread of ev.by === "shotgun" ? [-0.35, -0.12, 0.12, 0.35] : [0]) {
				const dx = bx - ax, dy = by - ay;
				c.beginPath(); c.moveTo(ax, ay); c.lineTo(ax + dx * Math.cos(spread) - dy * Math.sin(spread), ay + dx * Math.sin(spread) + dy * Math.cos(spread)); c.stroke();
			}
		} else if (ev.type === "boom") {
			c.globalAlpha = 1 - t / 380; c.fillStyle = "#ff9a3c"; c.beginPath(); c.arc(X(ev.at.x) + T / 2, Y(ev.at.y) + T / 2, T * (0.35 + ev.r) * Math.min(1, t / 160), 0, 7); c.fill();
		} else if (ev.type === "float") {
			const cell = idx(l, ev.at.x, ev.at.y), row = rows.get(cell) ?? 0;
			rows.set(cell, row + 1);
			c.globalAlpha = Math.min(1, ((ev.hold ?? 1000) - t) / 350);
			tag(c, X(ev.at.x) + T / 2, Y(ev.at.y) - T * (0.1 + 0.5 * row + Math.min(t, 1000) / 2200), ev.text, FLOATS[ev.tone], T * 1.1);
		}
	}
	c.globalAlpha = 1;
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
export function lockMark(c: CanvasRenderingContext2D, x: number, y: number, color: Color, T: number) {
	c.save(); c.translate(x, y); c.scale(T, T); c.fillStyle = "#0a0e15e8"; c.strokeStyle = COLOR_HEX[color]; c.lineWidth = 0.06;
	c.beginPath(); c.arc(0, 0, 0.27, 0, 7); c.fill(); c.stroke(); mark(c, color, 0.14); c.restore();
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
function remains(c: CanvasRenderingContext2D, q: Remains) {
	const spots = (color: string, all: number[][]) => { c.fillStyle = color; for (const [x, y, r] of all) { c.beginPath(); c.arc(x, y, r, 0, 7); c.fill(); } };
	if (q.kind === "vent" || q.kind === "vent_open") { c.fillStyle = q.kind === "vent" ? "#8794a3" : "#05070b"; c.fillRect(-0.32, -0.68, 0.64, 0.3); c.fillStyle = "#1b222c"; if (q.kind === "vent") for (let i = 0; i < 3; i++) c.fillRect(-0.26, -0.64 + i * 0.09, 0.52, 0.04); return; }
	c.rotate(q.dir * Math.PI / 4);
	switch (q.kind) {
		case "body": c.fillStyle = "#6b4a36"; round(c, -0.15, -0.2, 0.3, 0.44, 0.1); c.fill(); c.fillRect(-0.32, -0.12, 0.2, 0.09); c.fillRect(0.12, -0.02, 0.22, 0.09); c.fillRect(-0.13, 0.2, 0.09, 0.25); c.fillRect(0.05, 0.2, 0.09, 0.22); spots("#d9a986", [[0, -0.3, 0.11]]); break;
		case "blood": spots("rgb(120 14 18 / .75)", [[0, 0, 0.26], [0.2, 0.14, 0.13], [-0.22, 0.1, 0.09], [0.06, -0.26, 0.08]]); break;
		case "bones": c.strokeStyle = "#d9d2bd"; c.lineWidth = 0.06; c.beginPath(); c.moveTo(-0.25, 0.1); c.lineTo(0.2, -0.1); c.moveTo(-0.1, 0.25); c.lineTo(0.15, 0.12); c.stroke(); spots("#d9d2bd", [[0.24, 0.18, 0.09]]); break;
		case "gun": c.fillStyle = "#aeb9c5"; c.fillRect(-0.26, -0.04, 0.52, 0.08); c.fillRect(-0.24, 0, 0.09, 0.16); break;
		case "casings": spots("#d9a13a", [[-0.2, 0.1, 0.035], [0.05, -0.12, 0.035], [0.2, 0.15, 0.035], [-0.05, 0.22, 0.035], [0.16, -0.2, 0.035]]); break;
		case "scorch": spots("rgb(0 0 0 / .4)", [[0, 0, 0.36], [0.1, 0.1, 0.24]]); break;
		case "papers": c.fillStyle = "#d8d3bf"; c.fillRect(-0.25, -0.1, 0.17, 0.22); c.fillRect(0.08, -0.24, 0.17, 0.22); c.fillRect(0.02, 0.1, 0.22, 0.16); break;
		case "glass": spots("#7fe9c8", [[-0.2, 0.05, 0.05], [0.1, 0.2, 0.06], [0.2, -0.15, 0.05], [-0.05, -0.2, 0.04]]); break;
		case "bottle": c.fillStyle = "#4f9a63"; c.fillRect(-0.05, -0.15, 0.1, 0.24); c.fillRect(-0.02, -0.24, 0.04, 0.1); break;
		case "lantern": case "torch": { const h = c.createRadialGradient(0, q.kind === "torch" ? -0.5 : 0, 0.05, 0, q.kind === "torch" ? -0.5 : 0, 0.8); h.addColorStop(0, q.kind === "torch" ? "rgb(220 235 255 / .5)" : "rgb(255 180 90 / .6)"); h.addColorStop(1, "transparent"); c.fillStyle = h; c.fillRect(-0.9, -1.3, 1.8, 2.1); c.fillStyle = q.kind === "torch" ? "#aeb9c5" : "#ffb45a"; if (q.kind === "torch") c.fillRect(-0.05, -0.18, 0.1, 0.36); else { c.beginPath(); c.arc(0, 0, 0.12, 0, 7); c.fill(); } break; }
		case "implant": spots("#d59bff", [[0, 0, 0.07]]); break;
		default: c.fillStyle = "#59616e"; c.fillRect(-0.24, -0.1, 0.22, 0.12); c.fillRect(0.06, 0.05, 0.16, 0.1); c.fillRect(0.02, -0.24, 0.1, 0.1);
	}
}
/** Furniture from above: its colour, a second one for what is on it, and how much of the cell it fills. */
const FURNITURE: Partial<Record<Cover["kind"], [string, string, number, number]>> = {
	bed: ["#c9d6df", "#4fb3c4", 0.62, 0.92], bunk: ["#d9d2bd", "#a8553f", 0.62, 0.92], wheelchair: ["#20252b", "#2f74c0", 0.6, 0.6], counter: ["#8fa2b3", "#7fe9ff", 1, 0.5], cabinet: ["#6f7f90", "#a9b8c7", 0.9, 0.44], locker: ["#4f7d8c", "#a7bbc1", 0.9, 0.42],
	tank: ["#3a4450", "#2fd6a0", 0.64, 0.64], bench: ["#dfe6ec", "#35d58e", 1, 0.62], desk: ["#8b6f4e", "#58c7ff", 0.96, 0.62], table: ["#8b6f4e", "#c98f4a", 0.7, 0.62], shelf: ["#6f7f90", "#e9e2c8", 0.86, 0.36], kitchen: ["#9aa8b5", "#2b323b", 0.94, 0.42], rack: ["#252c36", "#4dffa0", 0.8, 0.62],
	planter: ["#8d99a5", "#4aa845", 1, 0.62], seat: ["#b0713a", "#7d4e26", 0.98, 0.38], pallet: ["#9a7346", "#6d86a0", 0.94, 0.9], generator: ["#7c8896", "#ff9a3c", 0.84, 0.84], fountain: ["#b9bfc7", "#2f9fe0", 0.96, 0.96], plant: ["#b9623c", "#4aa845", 0.5, 0.5],
};
function furniture(c: CanvasRenderingContext2D, q: Cover, [color, top, w, h]: [string, string, number, number]) {
	c.save();
	c.rotate(((q.dir ?? 4) - 4) * Math.PI / 4);
	c.fillStyle = color; c.strokeStyle = "rgb(0 0 0 / .45)"; c.lineWidth = 0.04;
	const disc = q.kind === "tank" || q.kind === "generator" || q.kind === "fountain" || q.kind === "plant";
	if (disc) { c.beginPath(); c.arc(0, 0, w / 2, 0, 7); } else round(c, -w / 2, -h / 2, w, h, 0.05);
	c.fill(); c.stroke(); c.fillStyle = top;
	if (disc) { c.beginPath(); c.arc(0, 0, w * 0.32, 0, 7); c.fill(); }
	else if (q.kind === "bed" || q.kind === "bunk") { c.fillRect(-w / 2 + 0.04, -h * 0.15, w - 0.08, h * 0.6); c.fillStyle = "#fff"; c.fillRect(-0.2, -h / 2 + 0.06, 0.4, 0.18); }
	else if (q.kind === "rack" || q.kind === "bench" || q.kind === "planter") for (let i = 0; i < 4; i++) c.fillRect(-w / 2 + 0.1 + i * 0.21, -0.07, 0.11, 0.14);
	else c.fillRect(-w * 0.3, -h * 0.2, w * 0.6, h * 0.4);
	c.restore();
	if (!q.fixed && q.hp < q.max) { c.fillStyle = "#05070b"; c.fillRect(-0.36, 0.4, 0.72, 0.08); c.fillStyle = q.hp > q.max / 2 ? "#cfd8e6" : "#ffb03c"; c.fillRect(-0.36, 0.4, 0.72 * q.hp / q.max, 0.08); }
}
function cover(c: CanvasRenderingContext2D, q: Cover) {
	const look = FURNITURE[q.kind];
	if (look) return furniture(c, q, look);
	const left = q.hp / q.max;
	c.fillStyle = "rgb(0 0 0 / .35)"; c.fillRect(-0.4, 0.3, 0.86, 0.14);
	if (q.kind === "barrel") {
		c.fillStyle = "#7d5a2c"; round(c, -0.28, -0.38, 0.56, 0.76, 0.12); c.fill(); c.fillStyle = "#d9a13a"; c.fillRect(-0.28, -0.12, 0.56, 0.22);
		c.fillStyle = "#231a0c"; c.beginPath(); c.moveTo(0, -0.1); c.lineTo(0.1, 0.08); c.lineTo(-0.1, 0.08); c.fill();
		return;
	}
	c.fillStyle = q.kind === "crate" ? "#6b6048" : "#66717f"; round(c, -0.42, -0.36, 0.84, 0.74, 0.05); c.fill();
	c.fillStyle = q.kind === "crate" ? "#857757" : "#828f9f"; round(c, -0.42, -0.36, 0.84, 0.3, 0.05); c.fill();
	c.strokeStyle = "rgb(0 0 0 / .4)"; c.lineWidth = 0.04;
	if (q.kind === "crate") { c.strokeRect(-0.32, 0, 0.64, 0.3); } else { c.beginPath(); c.moveTo(-0.15, -0.04); c.lineTo(-0.15, 0.36); c.moveTo(0.15, -0.04); c.lineTo(0.15, 0.36); c.stroke(); }
	// cracks and a bar tell how long it will hold
	if (left < 1) {
		c.strokeStyle = "#12151b"; c.lineWidth = 0.05; c.beginPath(); c.moveTo(-0.3, -0.3); c.lineTo(-0.05, -0.02); c.lineTo(-0.18, 0.22);
		if (left <= 0.5) { c.moveTo(0.32, -0.28); c.lineTo(0.1, -0.05); c.lineTo(0.28, 0.12); c.lineTo(0.08, 0.34); }
		c.stroke();
		c.fillStyle = "#05070b"; c.fillRect(-0.36, 0.4, 0.72, 0.08); c.fillStyle = left > 0.5 ? "#cfd8e6" : "#ffb03c"; c.fillRect(-0.36, 0.4, 0.72 * left, 0.08);
	}
}
export function item(c: CanvasRenderingContext2D, i: Item, pulse: number) {
	const color = i.kind === "card" ? COLOR_HEX[i.color] : i.kind === "med" ? "#7dffa0" : i.kind === "log" ? "#c7f0ff" : i.kind === "ware" ? "#d59bff" : i.kind === "cell" ? "#62c4ff" : i.kind === "plate" ? "#ffd0c0" : i.kind === "override" ? "#7fe9ff" : GLOW;
	const halo = c.createRadialGradient(0, 0, 0.05, 0, 0, 0.62);
	halo.addColorStop(0, color); halo.addColorStop(1, "transparent");
	c.globalAlpha = 0.28 + 0.3 * pulse; c.fillStyle = halo; c.fillRect(-0.62, -0.62, 1.24, 1.24); c.globalAlpha = 1;
	c.translate(0, -0.04 * pulse); c.fillStyle = "#0c1119"; c.strokeStyle = color; c.lineWidth = 0.07;
	if (i.kind === "card") { round(c, -0.36, -0.24, 0.72, 0.48, 0.06); c.fill(); c.stroke(); mark(c, i.color, 0.14); }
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
function player(c: CanvasRenderingContext2D, g: Game, now: number) {
	const p = g.p;
	if (p.shield) { c.strokeStyle = p.on === "aegis" ? "#a9e4ff" : "#62c4ff"; c.globalAlpha = 0.25 + 0.6 * p.shield / p.maxShield; c.lineWidth = p.on === "aegis" ? 0.09 : 0.045; c.beginPath(); c.arc(0, 0, 0.49, 0, 7); c.stroke(); c.globalAlpha = 1; }
	const [dx, dy] = DIRS[p.dir];
	if (p.on === "surge") { c.fillStyle = "#d59bff"; for (let i = 1; i < 4; i++) { c.globalAlpha = 0.28 - i * 0.06; c.beginPath(); c.arc(-dx * i * 0.14, -dy * i * 0.14, 0.3, 0, 7); c.fill(); } c.globalAlpha = 1; }
	c.rotate(Math.atan2(dy, dx));
	c.fillStyle = "#cfe3ff"; c.fillRect(0.12, 0.1, 0.34, 0.1); // the gun
	c.fillStyle = "#2f8df0"; c.strokeStyle = "#dcecff"; c.lineWidth = 0.05; c.beginPath(); c.ellipse(-0.02, 0, 0.22, 0.34, 0, 0, 7); c.fill(); c.stroke();
	c.fillStyle = "#f2f7ff"; c.strokeStyle = "#123"; c.beginPath(); c.arc(0.02, 0, 0.17, 0, 7); c.fill(); c.stroke();
	c.fillStyle = `rgb(255 150 40 / ${0.7 + 0.3 * Math.sin(now / 400)})`; c.fillRect(-0.12, 0.03, 0.1, 0.06); // the implant, glowing
}
/** What is written over an enemy: what a turret or a charge is about to do. */
export const stateOf = (a: Actor): string => a.kind === "turret" ? a.state === "cool" ? `cools ${a.t}` : a.state === "aim" ? "aims" : "" : a.kind === "bomb" && a.state === "aim" ? "beeps" : a.kind === "egg" && a.state === "aim" ? `hatches ${a.t}` : "";
export const LEADS = "#4ab8ff";
/** Who is led by a controller: pairs that can both be seen. */
export const links = (g: Game): [Actor, Actor][] => g.level.actors.flatMap(a => { const by = visible(g, a) ? leaderOf(g, a) : undefined; return by && visible(g, by) && by.state !== "idle" ? [[by, a] as [Actor, Actor]] : []; });
/** Fire on the floor of a cell. */
export function flame(c: CanvasRenderingContext2D, t: number, floor = true) {
	if (floor) { c.fillStyle = "rgb(255 110 30 / .28)"; c.fillRect(-0.5, -0.5, 1, 1); }
	for (const [x, size, color, n] of [[-0.18, 0.8, "#ff6a1e", 0], [0.2, 0.7, "#ff6a1e", 2], [0, 1, "#ff8a28", 4], [0, 0.55, "#ffe07a", 1]] as const) {
		const h = size * (0.42 + 0.08 * Math.sin(t / 95 + n * 2)); c.fillStyle = color; c.beginPath(); c.moveTo(x - size * 0.2, 0.34); c.quadraticCurveTo(x - size * 0.2, 0.05, x + 0.05 * Math.sin(t / 120 + n), 0.34 - h * 1.5); c.quadraticCurveTo(x + size * 0.22, 0.05, x + size * 0.2, 0.34); c.fill();
	}
}
/** Red bars across a door the deck has shut. */
function sealed(c: CanvasRenderingContext2D) { c.strokeStyle = "#ff3b2a"; c.lineWidth = 0.12; c.beginPath(); c.moveTo(-0.36, -0.36); c.lineTo(0.36, 0.36); c.moveTo(0.36, -0.36); c.lineTo(-0.36, 0.36); c.stroke(); }
/** Shape tells the kind: spider, person, block, gun on a disc, eye, drone. The rim is red for all, gold and wider for the stronger ones. */
function actor(c: CanvasRenderingContext2D, a: Actor, now: number, height: number) {
	const [dx, dy] = DIRS[a.dir], turn = Math.atan2(dy, dx);
	if (a.elite) c.scale(1.2, 1.2);
	c.strokeStyle = a.ally ? "#7fe3ff" : a.dormant || a.down ? "#6f7a89" : a.elite ? "#ffc23c" : ENEMY; c.lineWidth = 0.075;
	if (a.down) { // on the floor, the implant still lit
		c.rotate(turn); c.fillStyle = "#4a3a30"; c.beginPath(); c.ellipse(-0.05, 0, 0.42, 0.18, 0, 0, 7); c.fill(); c.stroke(); c.fillStyle = "#c9b79b"; c.beginPath(); c.arc(0.32, 0, 0.13, 0, 7); c.fill();
		if (Math.sin(now / 160) > 0) { c.fillStyle = "#ff9628"; c.beginPath(); c.arc(0.17, 0, 0.07, 0, 7); c.fill(); }
		return;
	}
	if (a.kind === "egg") {
		const beat = a.state === "aim" ? 1.1 + 0.14 * Math.sin(now / 60) : 1; c.scale(beat, beat);
		c.lineWidth = 0.05; if (a.state !== "aim") c.strokeStyle = "#a8788c"; c.fillStyle = "#7d4a62"; c.beginPath(); c.ellipse(0, 0.02, 0.24, 0.31, 0, 0, 7); c.fill(); c.stroke(); c.fillStyle = "#d99ab4"; c.beginPath(); c.ellipse(-0.07, -0.09, 0.06, 0.1, 0.4, 0, 7); c.fill();
		return;
	}
	if (a.kind === "skitter" || a.kind === "crawler" || a.kind === "stalker" || a.kind === "spitter" || a.kind === "queen") {
		c.rotate(turn); const size = { skitter: 1, crawler: 0.68, stalker: 1.25, spitter: 1.1, queen: 1.7 }[a.kind]; c.scale(size, size);
		c.lineWidth = 0.07; for (const s of [-1, 1]) for (let n = -1; n < 2; n++) { c.beginPath(); c.moveTo(n * 0.12, s * 0.1); c.lineTo(n * 0.22 + 0.04 * Math.sin(now / 90 + n * 2 + s), s * 0.38); c.stroke(); }
		c.fillStyle = { skitter: "#4a1712", crawler: "#7a5a54", stalker: "#4a2a78", spitter: "#4f7a18", queen: "#8a2450" }[a.kind]; c.beginPath(); c.ellipse(0, 0, 0.26, 0.17, 0, 0, 7); c.fill(); c.stroke();
		c.fillStyle = "#ffd23c"; c.beginPath(); c.arc(0.16, 0, 0.05, 0, 7); c.fill();
	} else if (a.kind === "bomb" || a.kind === "mender") {
		const bomb = a.kind === "bomb", lit = bomb && a.state === "aim" && Math.sin(now / 60) > 0;
		c.fillStyle = bomb ? "#5a1a16" : "#c9d6df"; c.beginPath(); c.arc(0, 0, 0.3, 0, 7); c.fill(); c.stroke();
		c.rotate(turn); c.fillStyle = bomb ? lit ? "#fff" : "#ff4a30" : "#35c8e8"; c.beginPath(); c.arc(bomb ? 0 : 0.1, 0, bomb ? 0.13 : 0.1, 0, 7); c.fill();
		if (!bomb) { c.fillRect(-0.18, -0.03, 0.18, 0.06); c.fillRect(-0.12, -0.09, 0.06, 0.18); }
	} else if (a.kind === "overseer") {
		c.scale(1.35, 1.35); c.save(); c.strokeStyle = "#e6b8ff"; c.lineWidth = 0.05; for (let n = 0; n < 3; n++) { const r = (now / 1300 + n / 3) % 1; c.globalAlpha *= 1 - r; c.beginPath(); c.arc(0, 0, 0.3 + r * 0.7, 0, 7); c.stroke(); } c.restore();
		c.rotate(turn); c.fillStyle = "#f2ecff"; c.beginPath(); c.ellipse(-0.02, 0, 0.22, 0.38, 0, 0, 7); c.fill(); c.stroke(); c.fillStyle = "#d9b49a"; c.beginPath(); c.arc(0.02, 0, 0.16, 0, 7); c.fill(); c.fillStyle = "#c98aff"; c.fillRect(-0.12, -0.05, 0.1, 0.1);
	} else if (a.kind === "controller") {
		c.fillStyle = "#2b4d68"; round(c, -0.26, -0.26, 0.52, 0.52, 0.08); c.fill(); c.stroke(); c.strokeStyle = c.fillStyle = LEADS; c.lineWidth = 0.05; c.beginPath(); c.arc(0, 0, 0.13, 0, 7); c.fill(); c.globalAlpha *= 1 - (now / 1100) % 1; c.beginPath(); c.arc(0, 0, 0.2 + 0.4 * ((now / 1100) % 1), 0, 7); c.stroke();
	} else if (a.kind === "robot") {
		c.rotate(turn);
		if (a.dormant) c.globalAlpha *= 0.7;
		c.fillStyle = "#e5ebf4"; c.fillRect(0.1, -0.33, 0.38, 0.09); c.fillRect(0.1, 0.24, 0.38, 0.09);
		c.fillStyle = "#59616e"; round(c, -0.2, -0.4, 0.4, 0.8, 0.06); c.fill(); c.stroke();
		c.fillStyle = "#aab6c6"; c.fillRect(-0.1, -0.13, 0.24, 0.26); c.fillStyle = a.dormant ? "#20262f" : ENEMY; c.fillRect(0.07, -0.1, 0.07, 0.2);
	} else if (a.kind === "trooper" || a.kind === "cantor" || a.kind === "rewired") {
		c.rotate(turn);
		if (a.kind === "cantor") { c.save(); c.strokeStyle = "#b98aff"; c.lineWidth = 0.04; for (let n = 0; n < 2; n++) { const r = (now / 900 + n / 2) % 1; c.globalAlpha *= 1 - r; c.beginPath(); c.arc(0, 0, 0.3 + r * 0.6, 0, 7); c.stroke(); } c.restore(); }
		else if (a.kind === "rewired") { c.fillStyle = "#ffb09a"; for (const s of [-0.3, 0.2]) c.fillRect(0.06, s, 0.34, 0.1); }
		else { c.fillStyle = "#ffb09a"; c.fillRect(0.1, 0.12, 0.38, 0.09); }
		c.fillStyle = a.kind === "cantor" ? "#4a2f78" : a.kind === "rewired" ? "#5a5a34" : "#5b2a26"; c.beginPath(); c.ellipse(-0.02, 0, 0.23, 0.38, 0, 0, 7); c.fill(); c.stroke();
		c.fillStyle = "#c9a79b"; c.beginPath(); c.arc(0.02, 0, 0.16, 0, 7); c.fill(); c.fillStyle = ENEMY; c.fillRect(0.06, -0.12, 0.07, 0.24);
	} else if (a.kind === "brute") {
		c.rotate(turn);
		c.lineWidth = 0.09; c.fillStyle = "#63271d"; round(c, -0.42, -0.44, 0.74, 0.88, 0.1); c.fill(); c.stroke();
		c.fillStyle = "#d8a02e"; c.fillRect(0.3, -0.42, 0.17, 0.2); c.fillRect(0.3, 0.22, 0.17, 0.2); c.fillRect(-0.28, -0.12, 0.3, 0.24);
	} else if (a.kind === "turret") {
		c.fillStyle = a.state === "off" ? "#2a2f38" : a.ally ? "#1d4254" : "#3b2320"; c.beginPath(); c.arc(0, 0, 0.42, 0, 7); c.fill(); c.stroke();
		c.rotate(turn);
		c.fillStyle = "#b9c3d1"; c.fillRect(-0.08, -0.3, 0.34, 0.6); // the armoured front
		c.fillStyle = "#e5ebf4"; c.fillRect(0.1, -0.15, 0.45, 0.09); c.fillRect(0.1, 0.06, 0.45, 0.09);
		c.fillStyle = "#ff3b2a"; c.fillRect(-0.36, -0.09, 0.14, 0.18); // the open back
		if (a.state === "aim" || a.state === "cool") { c.rotate(-turn); c.fillStyle = a.state === "aim" ? "#ff4a30" : "#62c4ff"; c.beginPath(); c.arc(0, 0, 0.13, 0, 7); c.fill(); }
	} else {
		const up = a.y < height / 2 && a.home === 4 ? 0.18 : a.home === 4 ? 0.18 : -0.18;
		c.translate(0, up); c.rotate(turn);
		c.fillStyle = a.state === "off" ? "#2a2f38" : "#40211d"; round(c, -0.26, -0.18, 0.42, 0.36, 0.06); c.fill(); c.strokeStyle = a.state === "off" ? "#5c6675" : ENEMY; c.stroke();
		c.fillStyle = a.state === "off" ? "#11151c" : "#ffd34d"; c.beginPath(); c.arc(0.18, 0, 0.13, 0, 7); c.fill();
	}
}

/** The whole deck, small: rooms, locks, cards seen, lift. */
export function drawMini(canvas: HTMLCanvasElement, g: Game) {
	const l = g.level, s = 5, c = canvas.getContext("2d")!, look = DECKS[g.deck];
	canvas.width = l.w * s; canvas.height = l.h * s;
	for (let y = 0; y < l.h; y++) for (let x = 0; x < l.w; x++) if (g.explored[idx(l, x, y)] && tile(l, x, y) !== WALL) { c.fillStyle = g.vis[idx(l, x, y)] ? "#5b7391" : look.edge; c.globalAlpha = g.vis[idx(l, x, y)] ? 1 : 0.55; c.fillRect(x * s, y * s, s, s); }
	c.globalAlpha = 1;
	const dot = (p: Pos, color: string, r: number) => { if (g.explored[idx(l, p.x, p.y)]) { c.fillStyle = "#05070b"; c.fillRect(p.x * s - r - 1, p.y * s - r - 1, s + 2 * r + 2, s + 2 * r + 2); c.fillStyle = color; c.fillRect(p.x * s - r, p.y * s - r, s + 2 * r, s + 2 * r); } };
	for (const i of l.items) if (i.kind === "card") dot(i, COLOR_HEX[i.color], 1); else dot(i, "#d9d2a0", -1);
	for (const d of l.doors) if (d.lock) dot(d, COLOR_HEX[d.lock], 2);
	for (const x of l.lifts) dot(x, "#ffc65c", 2);
	if (l.pod) dot(l.pod, "#ffffff", 2);
	c.fillStyle = "#fff"; c.beginPath(); c.arc((g.p.x + 0.5) * s, (g.p.y + 0.5) * s, 5, 0, 7); c.fill();
}
