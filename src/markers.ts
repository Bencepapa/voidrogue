import type { Pos } from "./core/types.ts";

/** Points to foes in sight that the picture does not show, and to those just noticed. In CSS pixels. */

export interface Mark { id: number; at: Pos; /** which way the foe is, radians */ turn: number }
export interface Free { left: number; top: number; right: number; bottom: number }

/** Where on the edge of the free part of the screen an arrow to `p` stands; null: p is on screen. */
export function edgeOf(p: Pos, free: Free, inset = 22): { at: Pos; turn: number } | null {
	if (p.x >= free.left && p.x <= free.right && p.y >= free.top && p.y <= free.bottom) return null;
	const cx = (free.left + free.right) / 2, cy = (free.top + free.bottom) / 2, dx = p.x - cx, dy = p.y - cy;
	const w = (free.right - free.left) / 2 - inset, h = (free.bottom - free.top) / 2 - inset, k = Math.min(w / Math.max(1e-6, Math.abs(dx)), h / Math.max(1e-6, Math.abs(dy)));
	return { at: { x: cx + dx * k, y: cy + dy * k }, turn: Math.atan2(dy, dx) };
}

export interface Foe { id: number; name: string; far: number; at: Pos; color: string; /** ms since it was noticed */ since: number }
const NEW = 2600;

/** Draws them and says where the arrows are, so that they can be tapped. */
export function drawMarkers(c: CanvasRenderingContext2D, ratio: number, foes: Foe[], free: Free, now: number): Mark[] {
	const out: Mark[] = [];
	c.save();
	c.setTransform(ratio, 0, 0, ratio, 0, 0); c.globalAlpha = 1; c.lineJoin = "round"; c.textAlign = "center"; c.textBaseline = "middle";
	for (const f of foes) {
		const edge = edgeOf(f.at, free), fresh = f.since < NEW, beat = fresh ? 1 + 0.18 * Math.sin(now / 90) : 1;
		if (!edge) {
			if (!fresh) continue;
			c.globalAlpha = Math.min(1, (NEW - f.since) / 500); c.font = `800 ${Math.round(26 * beat)}px system-ui, sans-serif`;
			c.lineWidth = 5; c.strokeStyle = "#05070b"; c.strokeText("!", f.at.x, f.at.y - 34); c.fillStyle = f.color; c.fillText("!", f.at.x, f.at.y - 34); c.globalAlpha = 1;
			continue;
		}
		// (two in the same direction: one beside the other)
		let { at } = edge;
		for (let n = 0; n < 6 && out.some(m => Math.hypot(m.at.x - at.x, m.at.y - at.y) < 34); n++) at = Math.abs(at.x - free.left) < 30 || Math.abs(at.x - free.right) < 30 ? { x: at.x, y: at.y + (at.y > (free.top + free.bottom) / 2 ? -36 : 36) } : { x: at.x + (at.x > (free.left + free.right) / 2 ? -36 : 36), y: at.y };
		out.push({ id: f.id, at, turn: edge.turn });
		c.save(); c.translate(at.x, at.y); c.scale(beat, beat);
		c.fillStyle = "rgb(8 11 17 / .85)"; c.strokeStyle = f.color; c.lineWidth = 2; c.beginPath(); c.arc(0, 0, 15, 0, 7); c.fill(); c.stroke();
		c.rotate(edge.turn); c.fillStyle = f.color; c.beginPath(); c.moveTo(24, 0); c.lineTo(13, -9); c.lineTo(13, 9); c.fill(); c.rotate(-edge.turn);
		c.font = "700 13px system-ui, sans-serif"; c.fillText(String(f.far), 0, 0.5); c.restore();
		if (!fresh) continue;
		c.font = "700 12px system-ui, sans-serif"; const half = c.measureText(f.name).width / 2 + 4, x = Math.max(free.left + half, Math.min(free.right - half, at.x)), y = at.y + (at.y > (free.top + free.bottom) / 2 ? -28 : 28);
		c.lineWidth = 4; c.strokeStyle = "#05070b"; c.strokeText(f.name, x, y); c.fillStyle = f.color; c.fillText(f.name, x, y);
	}
	c.restore();
	return out;
}
