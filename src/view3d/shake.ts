import type { Ev, Pos } from "../core/types.ts";

const IMPACTS = {
	door: { pixels: 3, duration: 180, range: 7 },
	charge: { pixels: 4, duration: 145, range: 8 },
	ram: { pixels: 9, duration: 320, range: 10 },
};

interface Shake { start: number; duration: number; pixels: number }

export function shakeOf(event: Ev, player: Pos, now: number): Shake | null {
	if (event.type !== "boom" && event.type !== "impact") return null;
	const strength = event.type === "boom" ? event.strength ?? (event.hue ? 0 : event.r) : 0;
	const profile = event.type === "impact" ? IMPACTS[event.kind] : strength >= 2 ? { pixels: 6 * strength, duration: 150 + 90 * strength, range: 6 + 3 * strength } : null;
	if (!profile) return null;
	const distance = Math.hypot(event.at.x - player.x, event.at.y - player.y);
	if (distance >= profile.range) return null;
	return { start: now + event.delay, duration: profile.duration, pixels: profile.pixels * (1 - distance / profile.range) };
}

export function shakeOffset(shakes: Shake[], now: number): Pos {
	let x = 0, y = 0;
	for (let i = shakes.length - 1; i >= 0; i--) {
		const { start, duration, pixels } = shakes[i], elapsed = now - start;
		if (elapsed < 0) continue;
		if (elapsed >= duration) { shakes.splice(i, 1); continue; }
		const amplitude = pixels * (1 - elapsed / duration) ** 2;
		x += amplitude * Math.sin(elapsed / 11);
		y += amplitude * 0.65 * Math.sin(elapsed / 15);
	}
	return { x: Math.max(-18, Math.min(18, x)), y: Math.max(-12, Math.min(12, y)) };
}
