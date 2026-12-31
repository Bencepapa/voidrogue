import { drawnAt, armed, threats, visible, fells } from "../core/game.ts";
import { coverFor, idx, same } from "../core/grid.ts";
import { BLASTS } from "../core/rooms.ts";
import type { Cover, Game, Pos } from "../core/types.ts";
import { ENEMIES, WELD } from "../core/text.ts";
import { floorAt } from "./level.ts";
import { FLOATS, GRENADE, liveEvents, lockMark, SHOTS, shotMs, shieldMark, sign, LEADS, links, stateOf, tag, type Overlay } from "../render.ts";

/** A place on the deck (x, height, y) to device pixels. */
export type Project = (x: number, up: number, y: number) => [number, number];

/** The words and numbers over the 3D picture, on the flat canvas in front of it. T: pixels per cell; names stay between `top` and `bottom`, clear of the panels. */
export function drawLabels(c: CanvasRenderingContext2D, T: number, [top, bottom]: number[], project: Project, g: Game, o: Overlay, now: number) {
	// (close up the words stay as large as they need to be, and no larger)
	T = Math.min(T, 52 * (c.canvas.width / innerWidth));
	const at: Project = (x, up, y) => project(x, up + floorAt(g.level, { x, y }), y);
	const l = g.level, p = g.p, w = c.canvas.width, h = c.canvas.height, known = (q: Pos) => !!g.explored[idx(l, q.x, q.y)], pulse = 0.5 + 0.5 * Math.sin(now / 330);
	c.setTransform(1, 0, 0, 1, 0, 0);
	c.clearRect(0, 0, w, h);
	c.lineCap = "round"; c.lineJoin = "round";

	c.textAlign = "center"; c.textBaseline = "middle"; c.font = `600 ${Math.round(T * 0.34)}px system-ui, sans-serif`; c.fillStyle = "rgb(255 255 255 / .5)";
	for (const r of l.rooms) if (known({ x: r.x + (r.w >> 1), y: r.y + r.h - 1 })) { const [x, y] = at(r.x + r.w / 2 - 0.5, 0, r.y + r.h - 1); if (y > top + T * 0.2 && y < bottom - T * 0.2) c.fillText(r.name, x, y); }

	// lines of fire that will hit next turn
	for (const [a, b] of links(g)) { c.strokeStyle = LEADS; c.globalAlpha = 0.4 + 0.3 * pulse; c.lineWidth = Math.max(1.5, T * 0.045); c.beginPath(); c.moveTo(...at(a.x, 0.75, a.y)); c.lineTo(...at(b.x, 0.6, b.y)); c.stroke(); c.globalAlpha = 1; }
	for (const a of threats(g)) if (a.state === "aim" && a.kind !== "bomb" && a.kind !== "egg" && !a.stun) {
		const to = a.mark ?? a.goal ?? p;
		c.strokeStyle = `rgb(255 70 50 / ${0.5 + 0.4 * pulse})`; c.lineWidth = Math.max(2, T * 0.06); c.setLineDash([T * 0.25, T * 0.16]); c.lineDashOffset = -now / 25;
		c.beginPath(); c.moveTo(...at(a.x, 0.45, a.y)); c.lineTo(...at(to.x, 0.3, to.y)); c.stroke(); c.setLineDash([]);
	}
	const bar = (q: Pos, up: number, part: number, color: string) => { const [x, y] = at(q.x, up, q.y); c.fillStyle = "#000b"; c.fillRect(x - T * 0.38, y, T * 0.76, T * 0.09); c.fillStyle = color; c.fillRect(x - T * 0.38, y, T * 0.76 * part, T * 0.09); };
	for (const a of l.actors) if (a.hp < a.max && !a.down && visible(g, a)) bar(drawnAt(a), 1.15, a.hp / a.max, "#ff5a3c");
	for (const a of l.actors) if (a.guard?.n && a.state !== "idle" && visible(g, a)) bar(drawnAt(a), 1.25, a.guard.n / a.guard.most, "#5fe3f2");
	for (const a of threats(g)) if (stateOf(a)) tag(c, ...at(a.x, 1.1, a.y), stateOf(a), a.state === "cool" || a.stun ? "#8dc8ff" : "#ff8a70", T * 0.85);
	// (the red cells round it: this is why)
	for (const q of l.cover) if (BLASTS[q.kind] && (q.lit || (q.over && q.over <= 3)) && q.leak?.length !== 0 && visible(g, q)) { const n = q.lit || q.over!; tag(c, ...at(q.x, 1.05, q.y), n > 1 ? `blows up in ${n}` : "blows up next turn", "#ff8a70", T * 0.85); }
	// (from close by you see that there is something in a drawer. Of what somebody has hidden well you only read.)
	for (const q of l.cover) if (q.loot && !q.stash && Math.max(Math.abs(q.x - p.x), Math.abs(q.y - p.y)) <= 2 && visible(g, q)) { const [x, y] = at(q.x + 0.18, 0.62, q.y), r = T * (0.1 + 0.07 * pulse); c.fillStyle = "#fff3c4"; c.beginPath(); for (let i = 0; i < 8; i++) { const a = i * Math.PI / 4 + now / 1500, k = i % 2 ? r * 0.28 : r; c.lineTo(x + k * Math.cos(a), y + k * Math.sin(a)); } c.fill(); }
	for (const m of l.live ?? []) if (known(m)) tag(c, ...at(m.x, 0.75, m.y), m.t > 1 ? `blows up in ${m.t}` : "blows up next turn", "#ff8a70", T * 0.85);
	for (const m of l.mines ?? []) if (known(m)) tag(c, ...at(m.x, 0.62, m.y), m.ids.length > 1 ? `x${m.ids.length}` : "", armed(g, m) ? "#ffc65c" : "#aab6ca", T * 0.85);
	for (const d of l.doors) if (d.weld && known(d)) bar(d, 1.08, d.weld / WELD, d.weld > WELD / 2 ? "#ffb35a" : "#ff5a3c");
	if (o.shot?.ok && o.shot.door) tag(c, ...at(o.shot.door.d.x, 1.35, o.shot.door.d.y), `-${o.shot.door.dmg}`, "#c9d3e2", T);

	// the pieces of cover that protect you from somebody you can see
	const shields = new Set<Cover>();
	for (const a of threats(g)) if (ENEMIES[a.kind].reach === "shot") { const q = coverFor(l, a, p); if (q) shields.add(q); }
	for (const q of shields) { const [x, y] = at(q.x, 0.65, q.y); c.save(); c.translate(x, y); c.scale(T, T); shieldMark(c); c.restore(); }

	if (o.shot?.ok) for (const { a, dmg, note } of o.shot.hits) if (!a.down || (o.at && same(a, o.at))) tag(c, ...at(drawnAt(a).x, 1.35, drawnAt(a).y), note ?? `-${dmg}${fells(a, dmg) ? " kill" : ""}`, "#ffdd55", T);
	// the way the laser would take between the mirrors, corner by corner
	if (o.shot?.ok && o.shot.path) {
		const all = o.shot.path; c.strokeStyle = SHOTS.laser; c.globalAlpha = 0.65 + 0.3 * pulse; c.lineWidth = Math.max(2, T * 0.06); c.setLineDash([T * 0.22, T * 0.14]); c.lineDashOffset = -now / 25;
		c.beginPath(); all.forEach(([x, y], i) => { const q = at(x, 0.45, y); if (i) c.lineTo(...q); else c.moveTo(...q); }); c.stroke(); c.setLineDash([]); c.fillStyle = "#ffe6ff";
		for (const [x, y] of all.slice(1, -1)) { c.beginPath(); c.arc(...at(x, 0.45, y), T * 0.08, 0, 7); c.fill(); }
		c.globalAlpha = 1;
	}
	if (o.shot?.ok && o.shot.self) tag(c, ...at(p.x, 1.35, p.y), o.shot.self, "#ff8a70", T);
	const hung = (q: Pos) => l.actors.find(a => a.kind === "camera" && same(a, q) && visible(g, a));
	if (o.at && hung(o.at)) {
		// (a camera: a frame round it where it hangs, not on the wall behind)
		const q = drawnAt(hung(o.at)!), [x, y] = at(q.x, 0.8, q.y), r = T * 0.36; c.strokeStyle = o.aiming ? "#ffdd55" : "rgb(255 255 255 / .5)"; c.lineWidth = Math.max(1.5, T * 0.05); c.strokeRect(x - r, y - r, 2 * r, 2 * r);
		if (o.aiming && o.shot && !o.shot.ok && o.shot.why) tag(c, x, y - r - T * 0.25, o.shot.why, "#ffc65c", T);
	} else if (o.at) {
		c.strokeStyle = o.aiming ? "#ffdd55" : "rgb(255 255 255 / .5)"; c.lineWidth = Math.max(1.5, T * 0.05); c.beginPath();
		for (const [dx, dy] of [[-0.48, -0.48], [0.48, -0.48], [0.48, 0.48], [-0.48, 0.48]]) c.lineTo(...at(o.at.x + dx, 0, o.at.y + dy));
		c.closePath(); c.stroke();
		if (o.aiming && o.shot && !o.shot.ok && o.shot.why) tag(c, ...at(o.at.x, 0.8, o.at.y), o.shot.why, "#ffc65c", T);
	}

	const S = Math.min(T, 60 * (w / innerWidth));
	const plate = (q: Pos, up: number, text: string, color: string) => { const [x, y] = at(q.x, up, q.y); if (known(q) && y > top + S * 0.3 && y < bottom - S * 0.3) sign(c, x, y, text, color, S); };
	// (a freight lift is two cells wide, and says it once)
	for (const x of l.lifts) { const two = (d: number) => l.lifts.some(q => q.y === x.y && q.x === x.x + d && q.to === x.to); if (two(-1) || same(x, p) || (two(1) && p.y === x.y && p.x === x.x + 1)) continue; const [px, py] = at(x.x + (two(1) ? 0.5 : 0), 1, x.y); if (known(x) && py > top + S * 0.3 && py < bottom - S * 0.3) sign(c, px, py, `Lift to ${x.name}`, "#ffc65c", S); }
	for (const x of l.hatches ?? []) if (!same(x, p)) plate(x, 0.4, x.ship === "marr" ? "Marr's ship" : "Board", "#8fffc1");
	if (l.pod && !l.gates) plate(l.pod, 1, "Lifeboat", "#ffffff");
	for (const d of l.doors) if (d.lock && known(d) && !(d.wide && l.doors.some(q => q.wide && q.y === d.y && q.x === d.x - 1))) lockMark(c, ...at(d.x + (d.wide ? 0.5 : 0), 0.62, d.y), d.lock, g.p.cards.includes(d.lock) ? S * (1.25 + 0.12 * Math.sin(now / 260)) : S, g.p.cards.includes(d.lock));

	if (g.alarm) { c.fillStyle = `rgb(255 30 30 / ${0.04 + 0.07 * pulse})`; c.fillRect(0, 0, w, h); }

	const rows = new Map<number, number>();
	for (const { ev, t } of liveEvents(now)) {
		if (ev.type === "shot") {
			const lens = l.actors.find(a => a.kind === "camera" && same(a, ev.to)), end = lens ? drawnAt(lens) : ev.to, dx = end.x - ev.from.x, dy = end.y - ev.from.y;
			if (ev.by === "enemy") {
				// a red streak that races to where it hits, white hot inside; the line it leaves cools slowly
				const long = shotMs(ev.by), k = Math.min(1, t / 110), tail = Math.max(0, (t - 60) / 160), fade = 1 - Math.max(0, t - 150) / (long - 150), a = at(ev.from.x, 0.45, ev.from.y), b = at(ev.to.x, 0.42, ev.to.y), on = (f: number): [number, number] => [a[0] + (b[0] - a[0]) * f, a[1] + (b[1] - a[1]) * f];
				const stroke = (from: number, to: number, color: string, width: number, alpha: number) => { c.globalAlpha = alpha; c.strokeStyle = color; c.lineWidth = Math.max(2, T * width); c.beginPath(); c.moveTo(...on(from)); c.lineTo(...on(to)); c.stroke(); };
				stroke(0, k, "#ff1020", 0.34, 0.28 * fade); stroke(0, k, SHOTS.enemy, 0.13, 0.95 * fade); if (tail < 1) stroke(Math.min(k, tail), k, "#fff0e8", 0.07, 1);
				const flash = (p: [number, number], r: number, alpha: number) => { const glow = c.createRadialGradient(...p, 0, ...p, r); glow.addColorStop(0, "#fff"); glow.addColorStop(0.3, "#ff5a48"); glow.addColorStop(1, "transparent"); c.globalAlpha = alpha; c.fillStyle = glow; c.fillRect(p[0] - r, p[1] - r, 2 * r, 2 * r); };
				if (t < 140) flash(a, T * 0.5, 1 - t / 140); if (t > 90 && t < 330) flash(b, T * 0.55, 1 - (t - 90) / 240);
				continue;
			}
			if (ev.by === "bullet" || ev.by === "ally") {
				// a round: a short bright dash that crosses the room, a flash where it leaves the barrel and sparks where it strikes
				const FLIES = 130, k = t / FLIES, far = Math.hypot(dx, dy) || 1, dash = Math.min(0.5, 1.1 / far), a = at(ev.from.x + dx / far * 0.35, 0.45, ev.from.y + dy / far * 0.35), b = at(ev.to.x, 0.42, ev.to.y), on = (f: number): [number, number] => [a[0] + (b[0] - a[0]) * f, a[1] + (b[1] - a[1]) * f], color = SHOTS[ev.by];
				c.lineCap = "round";
				if (k < 1 + dash) for (const [paint, wide, alpha] of [[color, 0.17, 0.55], ["#fff6dc", 0.075, 1]] as const) { c.globalAlpha = alpha; c.strokeStyle = paint; c.lineWidth = Math.max(2, T * wide); c.beginPath(); c.moveTo(...on(Math.max(0, k - dash))); c.lineTo(...on(Math.min(1, k))); c.stroke(); }
				// (what is left of it in the air, so that you see where it came from)
				c.globalAlpha = 0.22 * Math.max(0, 1 - t / 300); c.strokeStyle = color; c.lineWidth = Math.max(1, T * 0.035); c.beginPath(); c.moveTo(...a); c.lineTo(...on(Math.min(1, k))); c.stroke();
				const flash = (p: [number, number], r: number, alpha: number) => { const glow = c.createRadialGradient(...p, 0, ...p, r); glow.addColorStop(0, "#fff"); glow.addColorStop(0.35, ev.by === "ally" ? color : "#ffc45a"); glow.addColorStop(1, "transparent"); c.globalAlpha = alpha; c.fillStyle = glow; c.fillRect(p[0] - r, p[1] - r, 2 * r, 2 * r); };
				if (t < 70) flash(a, T * 0.36, 1 - t / 70);
				const s = (t - FLIES) / 170;
				if (s > 0 && s < 1) { flash(b, T * 0.26, 1 - s); c.globalAlpha = 1 - s; c.strokeStyle = "#ffe2a0"; c.lineWidth = Math.max(1, T * 0.03); for (let i = 0; i < 5; i++) { const w = Math.atan2(a[1] - b[1], a[0] - b[0]) + (i - 2) * 0.45 + ((ev.delay / 110) % 3) * 0.13, r = T * (0.12 + 0.36 * s); c.beginPath(); c.moveTo(b[0] + Math.cos(w) * r * 0.6, b[1] + Math.sin(w) * r * 0.6); c.lineTo(b[0] + Math.cos(w) * r, b[1] + Math.sin(w) * r); c.stroke(); } }
				c.lineCap = "butt";
				continue;
			}
			if (ev.path) {
				// (between mirrors: it runs along its whole way)
				const all = ev.path, far = all.slice(1).map((q, i) => Math.hypot(q[0] - all[i][0], q[1] - all[i][1])), sum = far.reduce((a, b) => a + b, 0); let left = sum * Math.min(1, t / 120);
				c.globalAlpha = 1 - Math.max(0, t - 120) / (shotMs(ev.by) - 120);
				for (const [color, wide] of [[SHOTS.laser, 0.2], ["#ffe6ff", 0.07]] as const) { let rest = left; c.strokeStyle = color; c.lineWidth = T * wide; c.beginPath(); c.moveTo(...at(all[0][0], 0.45, all[0][1])); for (let i = 0; i < far.length && rest > 0; i++) { const k = Math.min(1, rest / (far[i] || 1)); c.lineTo(...at(all[i][0] + (all[i + 1][0] - all[i][0]) * k, 0.45, all[i][1] + (all[i + 1][1] - all[i][1]) * k)); rest -= far[i]; } c.stroke(); }
				continue;
			}
			c.globalAlpha = 1 - t / shotMs(ev.by); c.strokeStyle = SHOTS[ev.by]; c.lineWidth = T * (ev.by === "laser" ? 0.2 : 0.09);
			for (const spread of ev.by === "shotgun" ? [-0.35, -0.12, 0.12, 0.35] : [0]) {
				c.beginPath(); c.moveTo(...at(ev.from.x, 0.45, ev.from.y));
				c.lineTo(...at(ev.from.x + dx * Math.cos(spread) - dy * Math.sin(spread), lens ? 0.8 : 0.4, ev.from.y + dx * Math.sin(spread) + dy * Math.cos(spread))); c.stroke();
			}
		} else if (ev.type === "toss") {
			const k = Math.min(1, t / 260), [x, y] = at(ev.from.x + (ev.to.x - ev.from.x) * k, 0.4 + 1.3 * Math.sin(Math.PI * k), ev.from.y + (ev.to.y - ev.from.y) * k);
			c.globalAlpha = 1; c.fillStyle = GRENADE[ev.id]; c.strokeStyle = "#05070b"; c.lineWidth = T * 0.05; c.beginPath(); c.arc(x, y, T * 0.12, 0, 7); c.fill(); c.stroke();
		} else if (ev.type === "float") {
			const cell = idx(l, ev.at.x, ev.at.y), row = rows.get(cell) ?? 0, cam = l.actors.find(a => a.kind === "camera" && same(a, ev.at)), spot = cam ? drawnAt(cam) : ev.at, [x, y] = at(spot.x, 1.1, spot.y);
			rows.set(cell, row + 1);
			c.globalAlpha = Math.min(1, ((ev.hold ?? 1000) - t) / 350);
			tag(c, x, y - T * (0.5 * row + Math.min(t, 1000) / 2200), ev.text, FLOATS[ev.tone], T * 1.1);
		}
	}
	c.globalAlpha = 1;
}
