import { DIRS, DOOR, WALL, type Actor, type Cover, type Door, type Level, type Pit, type Pos } from "./types.ts";

export const idx = (l: Level, x: number, y: number) => y * l.w + x;
export const inside = (l: Level, x: number, y: number) => x >= 0 && y >= 0 && x < l.w && y < l.h;
export const tile = (l: Level, x: number, y: number) => inside(l, x, y) ? l.tiles[idx(l, x, y)] : WALL;
export const same = (a: Pos, b: Pos) => a.x === b.x && a.y === b.y;
/** distance in steps (diagonals count as one) */
export const steps = (a: Pos, b: Pos) => Math.max(Math.abs(a.x - b.x), Math.abs(a.y - b.y));
export const doorAt = (l: Level, x: number, y: number): Door | undefined => tile(l, x, y) === DOOR ? l.doors.find(d => d.x === x && d.y === y) : undefined;
export const coverAt = (l: Level, x: number, y: number): Cover | undefined => l.cover.find(c => c.x === x && c.y === y);
export const actorAt = (l: Level, x: number, y: number): Actor | undefined => l.actors.find(a => a.x === x && a.y === y);

/** Down in the pit? */
const within = (p: Pit, x: number, y: number) => x >= p.x && y >= p.y && x < p.x + p.w && y < p.y + p.h;
export const pitsOf = (l: Level): Pit[] => !l.pit ? [] : l.pits ? [l.pit, ...l.pits] : [l.pit];
export const pitAt = (l: Level, x: number, y: number): Pit | undefined => l.pit && within(l.pit, x, y) ? l.pit : l.pits?.find(p => within(p, x, y));
export const low = (l: Level, x: number, y: number) => !!l.pit && !!pitAt(l, x, y);
/** Is there a ladder for this step into the pit or out of it? */
const climbs = (l: Level, x: number, y: number, dx: number, dy: number) => (pitAt(l, x, y) ?? pitAt(l, x + dx, y + dy))!.ladders.some(q => {
	const [ux, uy] = DIRS[q.dir];
	return q.x === x && q.y === y ? ux === dx && uy === dy : q.x === x + dx && q.y === y + dy && ux === -dx && uy === -dy;
});
/** Shot from down there, somebody up here has the edge of the pit before him. */
export const overEdge = (l: Level, shooter: Pos, target: Pos) => low(l, shooter.x, shooter.y) && !low(l, target.x, target.y);

/** Walls and shut doors stop sight and shots. Cover does not: you see and shoot over it. */
export function opaque(l: Level, x: number, y: number): boolean {
	const t = tile(l, x, y);
	return t === WALL || (t === DOOR && !doorAt(l, x, y)!.open);
}

/** Cells from a to b, both included. The same cells come back for b to a, so sight and cover work both ways. */
export function line(a: Pos, b: Pos): Pos[] {
	const flip = a.y > b.y || (a.y === b.y && a.x > b.x);
	const from = flip ? b : a, to = flip ? a : b, out: Pos[] = [];
	const dx = Math.abs(to.x - from.x), dy = Math.abs(to.y - from.y), sx = Math.sign(to.x - from.x), sy = Math.sign(to.y - from.y);
	let { x, y } = from, err = dx - dy;
	for (;;) {
		out.push({ x, y });
		if (x === to.x && y === to.y) break;
		const e = 2 * err;
		if (e > -dy) { err -= dy; x += sx; }
		if (e < dx) { err += dx; y += sy; }
	}
	return flip ? out.reverse() : out;
}

/** Nothing solid between the two. The end cells may be anything (a camera sits in a wall). */
export function clear(l: Level, a: Pos, b: Pos): boolean {
	// (the same cells as `line`, without making a list of them: this is asked for most of all)
	const flip = a.y > b.y || (a.y === b.y && a.x > b.x), from = flip ? b : a, to = flip ? a : b;
	const dx = Math.abs(to.x - from.x), dy = Math.abs(to.y - from.y), sx = Math.sign(to.x - from.x), sy = Math.sign(to.y - from.y);
	let x = from.x, y = from.y, err = dx - dy;
	for (;;) {
		const e = 2 * err;
		if (e > -dy) { err -= dy; x += sx; }
		if (e < dx) { err += dx; y += sy; }
		if (x === to.x && y === to.y) return true;
		if (opaque(l, x, y)) return false;
	}
}
export const smoked = (l: Level, at: Pos) => !!l.clouds?.some(q => same(q, at));
/** As `clear`, and no smoke of a grenade: into it, out of it and through it you see one step far. */
export const sees = (l: Level, a: Pos, b: Pos) => clear(l, a, b) && (!l.clouds?.length || steps(a, b) <= 1 || !line(a, b).some(c => smoked(l, c)));

const pane = (l: Level, c: Pos) => !!l.glass?.some(q => same(q, c)) || l.doors.some(d => d.clear && !d.open && same(d, c));
/** What you see through glass as well: only to look at, no shot goes that way, and nobody behind it sees you. */
export const overlooks = (l: Level, a: Pos, b: Pos) => sees(l, a, b) || (!!l.glass && line(a, b).slice(1, -1).every(c => !opaque(l, c.x, c.y) || pane(l, c)) && !line(a, b).some(c => smoked(l, c)));

/** Is there a pane between the two? */
export const paned = (l: Level, a: Pos, b: Pos) => !!l.glass && line(a, b).slice(1, -1).some(c => pane(l, c));

/** A straight line through b until something solid stops it. */
export function ray(l: Level, a: Pos, b: Pos, range: number): Pos[] {
	const dx = b.x - a.x, dy = b.y - a.y, n = Math.max(Math.abs(dx), Math.abs(dy));
	if (!n) return [];
	const out: Pos[] = [];
	const near = line(a, b).slice(1);
	for (let i = 1; i <= range; i++) {
		const c = i <= near.length ? near[i - 1] : { x: Math.round(a.x + dx * i / n), y: Math.round(a.y + dy * i / n) };
		if (!inside(l, c.x, c.y)) break;
		out.push(c);
		if (opaque(l, c.x, c.y)) break;
	}
	return out;
}

/** The piece of cover directly beside the target, on the line of fire. Standing next to the shooter it does not help. */
export function coverFor(l: Level, shooter: Pos, target: Pos): Cover | undefined {
	const c = line(shooter, target);
	if (c.length < 3) return undefined;
	const { x, y } = c[c.length - 2];
	// (what stands down in the pit is no help to somebody at its edge)
	if (low(l, x, y) && !low(l, target.x, target.y)) return undefined;
	// (a turret is a block of steel, whether it is on or not)
	return coverAt(l, x, y) ?? (l.actors.some(a => a.kind === "turret" && a.x === x && a.y === y) ? { x, y, kind: "sentry", hp: 1, max: 1, fixed: true } : undefined);
}
/** Who stands between the two, the nearest to the shooter first: a shot goes through him, if it can. */
export function bodies(l: Level, shooter: Pos, target: Pos): Actor[] {
	const deep = (q: Pos) => low(l, q.x, q.y), between = line(shooter, target).slice(1, -1);
	return between.flatMap(c => deep(c) && !deep(target) ? [] : l.actors.filter(a => a.x === c.x && a.y === c.y && !a.down && !THIN.has(a.kind)));
}
/** (a turret is cover; a camera hangs on its wall; the cleaning robot is knee-high) */
const THIN: ReadonlySet<Actor["kind"]> = new Set(["camera", "turret", "cleaner", "egg"]);

/** Is the cell inside a cone of `half` radians to each side of the heading? */
export function inCone(from: Pos, dir: number, to: Pos, half: number): boolean {
	const [dx, dy] = DIRS[dir];
	let d = Math.abs(Math.atan2(to.y - from.y, to.x - from.x) - Math.atan2(dy, dx));
	if (d > Math.PI) d = 2 * Math.PI - d;
	return d <= half + 1e-6;
}
export function dirTo(a: Pos, b: Pos): number {
	return (Math.round(Math.atan2(b.y - a.y, b.x - a.x) / (Math.PI / 4)) + 2 + 8) % 8;
}

/** May this step be taken, as far as the floor goes? Diagonal ones may not cut a wall corner, so doors cannot be bypassed; into a pit and out of it there are only the ladders. */
export function canCut(l: Level, x: number, y: number, dx: number, dy: number): boolean {
	if (l.pit && low(l, x, y) !== low(l, x + dx, y + dy)) return climbs(l, x, y, dx, dy);
	return !dx || !dy || (tile(l, x + dx, y) !== WALL && tile(l, x, y + dy) !== WALL && tile(l, x + dx, y) !== DOOR && tile(l, x, y + dy) !== DOOR
		&& tile(l, x, y) !== DOOR && tile(l, x + dx, y + dy) !== DOOR);
}

/** Steps from `to` to every cell `pass` allows (-1: unreachable). */
export function flood(l: Level, to: Pos, pass: (x: number, y: number) => boolean, /** not slantwise between two things that stand in the way */ wide = false): Int16Array {
	const { w, h, tiles } = l, dist = new Int16Array(w * h).fill(-1), queue = [idx(l, to.x, to.y)];
	dist[queue[0]] = 0;
	for (let q = 0; q < queue.length; q++) {
		const at = queue[q], x = at % w, y = (at / w) | 0, next = dist[at] + 1;
		for (let k = 0; k < 8; k++) {
			const d = DIRS[(k * 2) % 8 + (k > 3 ? 1 : 0)], dx = d[0], dy = d[1], nx = x + dx, ny = y + dy; // straight steps first
			if (nx < 0 || ny < 0 || nx >= w || ny >= h) continue;
			const n = ny * w + nx;
			if (dist[n] >= 0 || tiles[n] === WALL || !canCut(l, x, y, dx, dy) || !pass(nx, ny) || (wide && dx && dy && !pass(nx, y) && !pass(x, ny))) continue;
			dist[n] = next;
			queue.push(n);
		}
	}
	return dist;
}
export function path(l: Level, from: Pos, to: Pos, pass: (x: number, y: number) => boolean): Pos[] {
	const d = flood(l, to, (x, y) => same({ x, y }, from) || pass(x, y)), out: Pos[] = [];
	let c = from;
	if (d[idx(l, c.x, c.y)] < 0) return out;
	while (!same(c, to)) {
		const at: Pos = c;
		const next = [0, 2, 4, 6, 1, 3, 5, 7].map(k => ({ x: at.x + DIRS[k][0], y: at.y + DIRS[k][1] }))
			.find((n, k) => d[idx(l, n.x, n.y)] === d[idx(l, at.x, at.y)] - 1 && canCut(l, at.x, at.y, DIRS[[0, 2, 4, 6, 1, 3, 5, 7][k]][0], DIRS[[0, 2, 4, 6, 1, 3, 5, 7][k]][1]))!;
		out.push(next);
		c = next;
	}
	return out;
}
