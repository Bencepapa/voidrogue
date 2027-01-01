import { HOLDS } from "./core/loot.ts";
import { bodyIn, cameraSees, SHELLS, strikes, RAM, fuseAt, knowsWay, zapped, grateAt, mends, tierOf, epitaph, entrance, stepOut, craneAt, hoist, armedWith, leverAt, tally, feeds, holds, laserIn, surgeHelps, HEAT, armed, pipeAt, shieldWait, act, aim, behind, COLOR_NAME, damageOf, danger, hitOnPlayer, label, leaderOf, levelOf, nameOf, liftAt, liftTo, newGame, objective, threats, toss, unseen, visible, weaponDamage, where } from "./core/game.ts";
import { foundOf, knows, SECRETS, TIPS, type Secret } from "./core/secrets.ts";
import { shutter, WARNS } from "./core/bay.ts";
import { BEAT, CRUSH, grating } from "./core/works.ts";
import { COLOR_HEX, faceChairs } from "./core/gen.ts";
import { actorAt, canCut, coverAt, doorAt, idx, inside, low, path, pitAt, same, steps, tile } from "./core/grid.ts";
import { BLASTS, nameOfCover } from "./core/rooms.ts";
import { DECKS, ENEMIES, FIERCER, GRENADES, REMAINS_TEXT, STORY_LOGS, TRAP_HELP, WARES, WEAPONS, WELD } from "./core/text.ts";
import { DIRS, FLOOR, LIFT, WALL, type Action, type Actor, type Color, type Fact, type Game, type GrenadeId, type Hardness, type Msg, type Pos } from "./core/types.ts";
import { drawMarkers, type Mark } from "./markers.ts";
import { CREDITS, TRACKS } from "./credits.ts";
import { addEvents, drawPlan, GLYPH, type Overlay, type View } from "./render.ts";
import { readSettings, TILTS, type Settings } from "./settings.ts";
import { Speed } from "./speed.ts";
import { WAYS } from "./core/marr.ts";
import { keysOf } from "./core/pages.ts";
import { markNames } from "./names.ts";
import { iconStyle } from "./sheet.ts";
import { Sound } from "./sound.ts";
import { Title } from "./title.ts";
import { trialGame } from "./core/trial.ts";
import type { View3D } from "./view3d/index.tsx";

declare const __VERSION__: string;
const $ = <T extends HTMLElement>(id: string) => document.getElementById(id) as T;
const SAVE = "voidrogue.save.6", canvas = $<HTMLCanvasElement>("map"), ctx = canvas.getContext("2d")!;
const small = matchMedia("(max-width: 820px), (max-height: 500px)");
/** A phone on its side: all buttons stand at the right (as in style.css). */
const lying = matchMedia("(max-height: 500px) and (min-aspect-ratio: 13/10)");
const esc = (s: string) => s.replace(/[&<>"]/g, m => `&#${m.charCodeAt(0)};`);

function load(): Game | null { try { const g = JSON.parse(localStorage.getItem(SAVE) ?? "null") as Game | null; if (g && g.fired === undefined) for (const w of g.p.weapons) if (w.id === "pistol") w.ammo = holds(w); if (g && !Array.isArray(g.p.on)) g.p.on = g.p.on ? [g.p.on] : []; if (g) for (const l of [g.level, ...g.decks.map(d => d?.level)]) if (l) faceChairs(l); return g && !g.over ? { ...g, events: [], found: [...new Set([...g.found ?? [], ...kept<string[]>("voidrogue.found", [])])] } : null; } catch { return null; } }
/** A game is on: until then the title shows, and nothing is stored. */
let playing = false;
/** `?test`: a deck to try everything on. It touches nothing that is stored of real games. */
const trial = new URLSearchParams(location.search).has("test");
let unsaved = 0; addEventListener("pagehide", () => { if (unsaved) save(); }); document.addEventListener("visibilitychange", () => { if (document.hidden && unsaved) save(); });
function save() { unsaved = 0; if (!playing || trial) return; try { if (g.over) localStorage.removeItem(SAVE); else localStorage.setItem(SAVE, JSON.stringify(g)); } catch { /* private window: play on without a save */ } }
const asked = Number(new URLSearchParams(location.search).get("seed")), known = () => new Set([...kept<string[]>(KNOWN, []), ...kept<string[]>(FOUND, []).map(id => "found:" + id)]), fresh = () => trial ? trialGame(new URLSearchParams(location.search).get("test") ?? "", asked) : newGame(Math.floor(Math.random() * 1e9) + 1, Math.min(3, set.hard) as Hardness, known(), set.hard === 4);

let zoom = small.matches ? 30 : 40, pan: Pos = { x: 0, y: 0 }, hover: Pos | null = null, aiming = false, target: Pos | null = null, route: Pos[] = [], walking: Pos[] = [], timer = 0;
/** the camera is on its way back to the hero */
let home = false;
/** aiming with a grenade, not with the weapon in hand */
let throwing: GrenadeId | null = null;
/** a long press asks what something is: the panel stays until the next touch */
let asking = 0;
/** the button that was asked about, until the next touch */
let askedOf = "";
const SETTINGS = "voidrogue.settings";
const KNOWN = "voidrogue.known", FOUND = "voidrogue.found", TAUGHT = "voidrogue.taught";
function kept<T>(key: string, or: T): T { try { return JSON.parse(localStorage.getItem(key) ?? "null") as T ?? or; } catch { return or; } }
let set: Settings = (() => { const phone = matchMedia("(pointer: coarse)").matches; try { return readSettings(localStorage.getItem(SETTINGS), phone); } catch { return readSettings(null, phone); } })();
const saved = asked || trial ? null : load();
let g = asked && !trial ? newGame(asked, Math.min(3, set.hard) as Hardness, undefined, set.hard === 4) : saved ?? fresh();
let pointed: Pos | null = null;
/** asked with the right button: all of it, until the next click */
let allOfIt = false;
/** foes in sight, and since when; the arrows on the edge of the picture that point to some of them */
const noticed = new Map<number, number>();
let marks: Mark[] = [];
const sound = new Sound(set);
// The whole screen of a phone. A browser gives it only to a tap, so the first one asks for it; whoever leaves it is not asked again until the page is loaded anew.
// (the Android app has all of it already)
const phone = matchMedia("(pointer: coarse)").matches && !!document.documentElement.requestFullscreen && !navigator.userAgent.includes("VoidrogueApp");
function fill(on: boolean) { if (phone) void (on ? document.fullscreenElement ? null : document.documentElement.requestFullscreen({ navigationUI: "hide" }) : document.fullscreenElement && document.exitFullscreen())?.catch(() => { /* then it stays as it is */ }); }
$("o-full").hidden = !phone;
/** Played with fingers: then that is what the help tells about. */
const touch = matchMedia("(pointer: coarse)").matches;
document.body.classList.toggle("touch", touch);
// (it takes a pass over the whole picture: on a phone only for who asks for it)
if (touch) try { if (!localStorage.getItem(SETTINGS)?.includes('"heat"')) set = { ...set, heat: false }; } catch { set = { ...set, heat: false }; }
addEventListener("click", () => { if (set.full && !matchMedia("(display-mode: fullscreen)").matches) fill(true); }, { capture: true, once: true });
// (some older WebViews have a scheduler that cannot yield, and the engine asks it to)
{ const s = (window as unknown as { scheduler?: { yield?: () => Promise<void> } }).scheduler; if (s && !s.yield) s.yield = () => new Promise(done => setTimeout(done, 0)); }
const STORY = STORY_LOGS.flat().map(q => q[1]);
/** the deck the player is walking to, over as many lifts as it takes */
let bound: number | null = null;
/** where the Go button leads if what you want is on this deck */
let spot: Pos | null = null;

// ---------------------------------------------------------------- turns
let clockAt = performance.now();
function step(a: Action): boolean {
	const seen = new Set(threats(g).map(t => t.id)), hp = g.p.hp + g.p.shield, logs = g.logs.length, deck = g.deck, from = { x: g.p.x, y: g.p.y };
	view3d?.pace(Math.max(110, pace) + 10);
	if (g.over) return false;
	const film = shows3d(), secrets = g.found?.length ?? 0, used = act(g, a);
	// (what you have come upon you know for good)
	if (!trial && (g.found?.length ?? 0) > secrets) try { localStorage.setItem(FOUND, JSON.stringify([...new Set([...kept<string[]>(FOUND, []), ...g.found!])])); } catch { /* private window */ }
	// (a new deck: sometimes the film shows you walking out of the lift, and then that is where you are)
	if (g.deck !== deck && g.left[g.deck] < 0 && film && entrance(g) && !matchMedia("(prefers-reduced-motion: reduce)").matches) stepOut(g);
	// (a break of more than a minute is none of the game's time)
	{ const now = performance.now(); tally(g).time += Math.min(60, (now - clockAt) / 1000); clockAt = now; }
	sound.turnDone(g, g.deck === deck && !same(g.p, from));
	addEvents(g.events, performance.now());
	// the camera stays where you put it while you shoot, wait or fight; it comes back when you walk on, or walk out of the picture
	const moved = !same(g.p, from), now = threats(g);
	for (const id of noticed.keys()) if (g.deck !== deck || !now.some(t => t.id === id)) noticed.delete(id);
	for (const t of now) if (!noticed.has(t.id)) noticed.set(t.id, performance.now());
	if (g.deck !== deck) pan = { x: 0, y: 0 };
	else if (moved && (lost() || !now.some(t => t.kind !== "camera"))) home = true;
	if (aiming && !throwing && !craning && target && !(visible(g, target) && (standing(target) || coverAt(g.level, target.x, target.y)))) stopAim();
	hud();
	info();
	// (on the way somewhere not at every step: at its end, and whenever you leave the page)
	if (!walking.length || g.over || g.deck !== deck || ++unsaved > 9) save();
	if (g.over) setTimeout(end, g.over === "won" ? 2800 : 900);
	// walking stops for a foe that comes into sight (from Hard on not for a camera, which would give it away, but always when its light first falls on you), for harm, for what scratches behind a wall, and for something to read
	return used && !g.over && g.p.hp + g.p.shield >= hp && now.every(t => seen.has(t.id) || (t.kind === "camera" && (g.hard ?? 1) > 1)) && g.logs.length === logs && !g.events.some(e => e.type === "alarm" || e.type === "cue" && (e.what === "scratch" || e.what === "seen" || e.what === "beep" || e.what === "klaxon" || e.what === "pop"));
}
/** How long a step takes, in ms: a short way is walked, a longer one run, and to a lift you fly. The others move at the same pace. */
const WALK = 380, FIGHT = 240, RUN = 150, FLY = 75, SHORT = 5, HASTE = [1.6, 1.25, 1, 0.75, 0.5];
let pace = RUN;
const strides = (way: number, deck: number | null) => { pace = deck !== null ? FLY : way > SHORT ? RUN * HASTE[set.pace - 1] : (threats(g).some(t => t.kind !== "camera") ? FIGHT : WALK) * HASTE[set.pace - 1]; };
/** The hero is outside of what the panels leave free. */
function lost() { const v = view(); return Math.abs(pan.x) > (innerWidth - v.left - v.right) / 2 - zoom || Math.abs(pan.y) > (innerHeight - v.top - v.bottom) / 2 - zoom; }
/** Waits until shield, energy and laser are full again, and stops as soon as anything happens: whatever stops a walk, and any touch. */
let resting = false;
function rest(n = 0) {
	const p = g.p, laser = p.weapons.find(w => w.id === "laser"), foe = () => g.alarm > 0 || !!g.level.live || danger(g).some(q => same(q, g.p)) || threats(g).some(t => t.kind !== "camera"), full = () => p.shield >= p.maxShield && p.energy >= p.maxEnergy && (!laser || laser.ammo >= holds(laser));
	halt(); if (g.over || aiming) return;
	// (with nothing to wait for it is one turn, like a short press)
	const on = step({ type: "wait" }); if (!on || foe() || full() || n > 80) return;
	resting = true; timer = window.setTimeout(() => rest(n + 1), 90);
}
function halt() { resting = false; clearTimeout(timer); walking = []; route = []; bound = null; pace = RUN; if (unsaved) { save(); log(); } }
function walk() {
	const n = walking.shift();
	if (!n) return halt();
	route = walking;
	const deck = g.deck, goal = bound, was = { x: g.p.x, y: g.p.y }, logs = g.logs.length, health = g.p.hp + g.p.shield, on = step({ type: "move", dx: n.x - g.p.x, dy: n.y - g.p.y });
	if (on && walking.length) timer = window.setTimeout(walk, pace);
	else {
		halt();
		if (goal === null || g.over) return;
		if (g.deck !== deck) onward(goal);
		// a lock that opens or a medkit left lying is no reason to stop on a long way; a log, a foe or a hit is
		else if (!same(g.p, was) && !g.suspicion && !g.events.some(e => e.type === "alarm") && g.logs.length === logs && !threats(g).length && g.p.hp + g.p.shield >= health) { bound = goal; timer = window.setTimeout(() => travel(goal), 75); }
	}
}
/** After a ride: to the next lift, unless somebody is waiting here. */
function onward(deck: number) {
	if (g.deck === deck || g.over || threats(g).length) return;
	bound = deck;
	timer = window.setTimeout(() => filming() || !shows3d() ? onward(deck) : travel(deck), 150);
}
/** Walks to the lift that leads to a deck, and rides it. */
function travel(deck: number) {
	halt();
	const x = liftTo(g, deck);
	if (!x || g.over || filming()) return;
	document.body.classList.remove("log");
	if (same(x, g.p)) { step({ type: "lift" }); return onward(deck); }
	const to = { x: x.x, y: x.y };
	bound = deck;
	goTo(to, deck);
}
/** Whether the way to the lift for a deck is known and open. */
function canTravel(deck: number) {
	const x = liftTo(g, deck);
	return !!x && (same(x, g.p) || way(x).length > 0);
}
/** The way to a place over what you know of the deck. It goes around lifts: they would take you away. (To a lock you cannot open it leads as well: there you read what it needs.) */
function way(to: Pos): Pos[] {
	const l = g.level, blocked = (x: number, y: number) => !!coverAt(l, x, y) || same(l.terminal, { x, y }) || (!!l.mines?.some(m => m.x === x && m.y === y) && !same(to, { x, y })) || (!!(doorAt(l, x, y)?.sealed || doorAt(l, x, y)?.weld) && !same(to, { x, y })) || (visible(g, { x, y }) && !!standing({ x, y }) && standing({ x, y })!.kind !== "cleaner" && !standing({ x, y })!.still) || (tile(l, x, y) === LIFT && !same(to, { x, y }) && !same(g.p, { x, y }));
	const hot: Pos[] = [...danger(g), ...(l.works ?? []).filter(w => w.kind === "burner" && w.auto).flatMap(w => grating(l, w)).filter(q => !same(q, to) && !same(q, g.p))];
	return path(l, g.p, to, (x, y) => !hot.some(q => q.x === x && q.y === y) && !!g.explored[idx(l, x, y)] && !blocked(x, y) && !(doorAt(l, x, y)?.lock && !g.p.cards.includes(doorAt(l, x, y)!.lock!) && !same(to, { x, y })));
}
const leads = (to: Pos) => way(to).length > 0;
function goTo(to: Pos, deck: number | null = null) {
	halt();
	// (a tap on a lift's door means the lift, unless you are in it)
	if (doorAt(g.level, to.x, to.y)?.lift && !same(g.p, { x: to.x, y: to.y - 1 })) to = { x: to.x, y: to.y - 1 };
	bound = deck;
	// (to a generator that burns: up to it, and from there each tap turns the wheel)
	// (the same with a piece of furniture: from beside it a tap opens it)
	if (atPanel(to)) return startCrane();
	const thing = coverAt(g.level, to.x, to.y);
	// (a switch in the wall: up to it, and from there a tap pulls it)
	if (leverAt(g.level, to) && !same(g.p, { x: to.x, y: to.y + 1 })) to = { x: to.x, y: to.y + 1 };
	// (and with the box at a security gate. From round a corner nobody reaches into it)
	const reaches = (q: Pos) => canCut(g.level, q.x, q.y, to.x - q.x, to.y - q.y);
	if (thing && (thing.over || HOLDS.has(thing.kind) || g.level.works?.some(w => w.box && same(w.box, to))) && (steps(g.p, to) > 1 || !reaches(g.p))) { const near = DIRS.map(([dx, dy]) => ({ x: to.x + dx, y: to.y + dy })).filter(reaches).map(q => ({ q, n: way(q).length })).filter(o => o.n).sort((a, b) => a.n - b.n)[0]; if (near) to = near.q; }
	// (beside the pit's edge the way may lead round to a ladder)
	// (round a corner the next cell but one is one step off as well, and there is no cutting through the wall)
	const round = steps(g.p, to) === 1 && !canCut(g.level, g.p.x, g.p.y, to.x - g.p.x, to.y - g.p.y) && way(to).length > 0;
	if (steps(g.p, to) === 1 && !round && deck === null && low(g.level, g.p.x, g.p.y) === low(g.level, to.x, to.y)) { strides(1, null); step({ type: "move", dx: to.x - g.p.x, dy: to.y - g.p.y }); pace = RUN; return; }
	walking = way(to); if (!walking.length && !thing && !same(to, g.p)) { const text = "There is no way there from here."; if (g.msgs.at(-1)?.text !== text) g.msgs.push({ turn: g.turn, text, tone: "info" }); hud(); return; }
	strides(walking.length, tile(g.level, to.x, to.y) === LIFT ? 0 : deck);
	walk();
}
/** What a tap does with bare hands, from beside it: a sentry's back, a robot in store. */
/** Who stands there. One that lies on the floor is not shown as anything but a body. */
function standing(at: Pos) { const a = actorAt(g.level, at.x, at.y); return a && !a.down && visible(g, a) ? a : undefined; }
const byHand = (a: Actor) => steps(a, g.p) === 1 && (!!a.dormant || !!a.ally || (a.kind === "turret" && (a.state === "off" ? !!g.p.overrides : behind(a, g.p))));
/** The bare floor beside you: there is nothing to shoot at, so a tap there is a step, with the weapon up as well. */
const bare = (at: Pos) => steps(at, g.p) === 1 && canCut(g.level, g.p.x, g.p.y, at.x - g.p.x, at.y - g.p.y) && [FLOOR, LIFT].includes(tile(g.level, at.x, at.y)) && !standing(at) && !coverAt(g.level, at.x, at.y) && !actorAt(g.level, at.x, at.y)?.down && !g.level.spills?.some(q => same(q, at)) && !g.level.mines?.some(q => same(q, at));
const clear = () => { target = null; };
/** The panel of a crane, from the cell under it: you choose where the container falls. */
let craning = false;
function startCrane() {
	halt(); const w = craneAt(g); if (!w || w.state !== "idle") return;
	craning = aiming = true; throwing = null; const t = threats(g).filter(t => hoist(g, t).ok).sort((a, b) => steps(a, g.p) - steps(b, g.p))[0], r = g.level.rooms[w.room], mid = { x: r.x + (r.w - 1) / 2, y: r.y + (r.h - 1) / 2 }; target = t ? { x: t.x, y: t.y } : { x: r.x + (r.w >> 1), y: r.y + (r.h >> 1) }; info(); hud();
	// (the whole room in the picture: you stand at its edge)
	const v = view(), s = onScreen(mid); home = false; pan = { x: pan.x + (v.left + innerWidth - v.right) / 2 - s.x, y: pan.y + (v.top + innerHeight - v.bottom) / 2 - s.y };
}
const atPanel = (to: Pos) => !!craneAt(g) && same(to, { x: g.p.x, y: g.p.y - 1 });
function stopAim() { if (craning && craneAt(g)?.state === "idle") home = true; aiming = craning = false; throwing = null; clear(); info(); }
function targets() { return threats(g).filter(t => aim(g, t).ok).sort((a, b) => Number(a.kind === "camera") - Number(b.kind === "camera") || steps(a, g.p) - steps(b, g.p)); }
function startAim(at?: Pos) { halt(); aiming = true; craning = false; throwing = null; const t = at ?? targets()[0] ?? threats(g)[0] ?? g.p; target = { x: t.x, y: t.y }; info(); hud(); }
function nextTarget() { const all = targets(); if (!all.length) return; const i = all.findIndex(t => target && same(t, target)); target = { x: all[(i + 1) % all.length].x, y: all[(i + 1) % all.length].y }; info(); }
const KINDS: GrenadeId[] = ["frag", "emp", "smoke", "napalm"];
let lastThrown: GrenadeId = "frag";
/** The kinds you carry, the one used last first. */
const carried = () => { const i = KINDS.indexOf(lastThrown); return [...KINDS.slice(i), ...KINDS.slice(0, i)].filter(id => g.p.grenades?.[id]); };
/** The first press aims a grenade, each further one takes the next kind, and after the last it is put away. */
function nextGrenade() {
	const all = carried(), next = all[throwing ? all.indexOf(throwing) + 1 : 0];
	if (!next) { stopAim(); return; }
	takeGrenade(next);
}
function takeGrenade(id: GrenadeId) {
	const was = throwing; halt(); throwing = id; aiming = true; craning = false;
	// (not everybody knows them by their pictures; only the last choice stays)
	{ const last = g.msgs.at(-1), text = (id: GrenadeId) => `${GRENADES[id].name} grenade chosen.`; if (last && KINDS.some(k => last.text === text(k))) g.msgs.pop(); g.msgs.push({ turn: g.turn, text: text(id), tone: "info" }); }
	const t = (target && !same(target, g.p) || was ? target : null) ?? targetsOf(id)[0] ?? ahead(id);
	target = { x: t.x, y: t.y }; info(); hud();
}
/** Nobody to throw it at: a cell the way you look, just far enough not to reach you. (At your own feet a second tap would set it as a trap.) */
function ahead(id: GrenadeId): Pos {
	const l = g.level, p = g.p, safe = id === "emp" ? 4 : 3, [dx, dy] = DIRS[p.dir], all: Pos[] = [];
	for (let y = p.y - 7; y <= p.y + 7; y++) for (let x = p.x - 7; x <= p.x + 7; x++) if (inside(l, x, y) && !same(p, { x, y }) && tile(l, x, y) !== WALL && toss(g, id, { x, y }).ok) all.push({ x, y });
	const cost = (c: Pos) => { const d = steps(c, p), off = Math.hypot(c.x - p.x, c.y - p.y); return (d < safe ? 20 * (safe - d) : d - safe) + 3 * (1 - ((c.x - p.x) * dx + (c.y - p.y) * dy) / off / Math.hypot(dx, dy)); };
	return all.sort((a, b) => cost(a) - cost(b))[0] ?? p;
}
const targetsOf = (id: GrenadeId) => threats(g).filter(t => toss(g, id, t).ok).sort((a, b) => steps(a, g.p) - steps(b, g.p));
function shoot(at: Pos) {
	halt();
	if (craning) { if (hoist(g, at).ok) { step({ type: "crane", x: at.x, y: at.y }); stopAim(); hud(); } return; }
	if (!throwing) { step({ type: "fire", x: at.x, y: at.y }); info(); return; }
	const id = throwing, set = same(at, g.p);
	if (!toss(g, id, at).ok) return;
	step({ type: "throw", id, x: at.x, y: at.y }); lastThrown = id;
	// (several can be set on one cell: keep the next one in hand)
	if (!set || !g.p.grenades?.[id]) stopAim();
	info(); hud();
}

// ---------------------------------------------------------------- the first time
/** All the teaching there is: a line at the first foe a player ever meets, and one when it is dead. */
let taught = kept(TAUGHT, 0), teaching: "" | "aim" | "won" = "", since = 0;
const learn = (n: number) => { taught = n; try { localStorage.setItem(TAUGHT, String(n)); } catch { /* then it is told again */ } };
function lesson(): string {
	if (!playing || g.over) { teaching = ""; return ""; }
	const foes = threats(g).some(t => t.kind !== "camera");
	if (taught === 0 && !teaching && !foes && g.turn < 5) return `<div class="hint">${touch ? "Tap a place to walk there. Hold a finger on anything to read what it is." : "Click a place to walk there. Right-click anything to read what it is."}</div>`;
	if (taught === 0 && !teaching && foes) teaching = "aim";
	if (teaching === "aim" && g.kills) { teaching = "won"; since = g.turn; learn(1); }
	else if (teaching === "aim" && !foes) return "";
	if (teaching === "won" && g.turn - since > 6) { teaching = ""; learn(2); }
	return teaching === "aim" && !craning ? `<div class="hint">Nothing here moves until you do. Take all the time you want. <b>${verb()}</b> ${aiming ? "goes at the marked cell." : "picks a target."}</div>`
		: teaching === "won" ? `<div class="hint">You won this one. You will also die here, many times. Each time it is another station, and you will know a little more.</div>` : "";
}

// ---------------------------------------------------------------- panels
function hud() {
	const p = g.p, l = g.level, goal = objective(g), boss = l.actors.find(a => a.kind === "overseer" && a.state !== "idle");
	const chip = (c: Color, text = COLOR_NAME[c]) => `<span class="chip" style="--c:${COLOR_HEX[c]}"><i>${GLYPH[c]}</i>${text}</span>`, held = g.facts.filter(f => f.have && !f.opened).map(f => f.color), on = liftAt(l, p);
	$("deck").innerHTML = `<b>${esc(l.name)}</b>${g.alarm ? ` <span class="alarm">ALARM ${g.alarm}</span>` : ""}${boss ? ` <span class="alarm">MARR ${boss.hp}/${boss.max}${boss.guard?.n ? ` +${boss.guard.n}` : ""}</span>` : ""}`;
	$("goal").hidden = !set.goal; $("goal-text").textContent = goal.text; $("goal").style.color = goal.color ? COLOR_HEX[goal.color] : "#ffc65c";
	$("cards").innerHTML = (held.length ? `Cards you carry: ${held.map(c => chip(c)).join(" ")} ` : "") + (p.overrides ? `<span class="chip" style="--c:#7fe9ff"><i>&#9636;</i>Override box${p.overrides > 1 ? ` x${p.overrides}` : ""}</span>` : "");
	const go = $<HTMLButtonElement>("go"); go.dataset.deck = String(goal.deck); spot = goal.deck === g.deck && goal.at && g.explored[idx(l, goal.at.x, goal.at.y)] && leads(goal.at) ? goal.at : null;
	go.hidden = goal.deck === g.deck ? !spot : !knowsWay(g, goal.deck) || !canTravel(goal.deck);
	const bar = (name: string, v: number, max: number, color: string, note = "") => `<div class="bar" style="--v:${Math.min(100, 100 * v / max)}%;--c:${color}">${name} ${v}${note.includes("<em>") && small.matches ? "" : `/${max}`}${note}<i></i></div>`;
	$("bars").innerHTML = bar("Health", p.hp, p.maxHp, p.hp < 18 ? "#ff4d5e" : "#6fdc8c") + bar("Shield", p.shield, p.maxShield, p.shield > p.maxShield ? "#d6fbff" : "#7fe6ee", p.shield < p.maxShield && p.calm < shieldWait(g) ? ` (${shieldWait(g) - p.calm})` : "") + bar("Energy", p.energy, p.maxEnergy, "#4d8dff", mends(g) && p.energy ? " <em>shield</em>" : feeds(g) ? " <em>laser</em>" : "");
	// No shield left and less than half of your health: the edges of the picture beat red, the worse the stronger.
	const bad = !g.over && p.shield <= 0 && p.hp < p.maxHp / 2;
	$("hurt").classList.toggle("on", bad); if (bad) $("hurt").style.setProperty("--bad", (1 - 0.8 * p.hp / p.maxHp).toFixed(2));
	const n = small.matches ? 3 : 6;
	// A log just found stands here in full, over the picture, so that neither the buttons nor the picture move. A few turns later,
	// or if it is really long, there is only how it begins, and a tap opens the whole of it.
	const pages = new Map(g.logs.map((e, i) => [`${e.title}: "${e.text}"`, i])), way = (m: Msg) => g.logs[pages.get(m.text)!].way;
	// (the last page and the last thing that was said, each in full: one does not push the other out)
	// Each stands in full until something new is told in a later turn: then it folds to two lines you can see through.
	const lately = g.msgs.filter(m => pages.has(m.text) && m.turn >= g.turn - (way(m) ? 3 : 6)), kept2 = new Set([lately.findLast(m => !way(m)), lately.findLast(m => way(m))].filter(m => m)), newest = g.msgs.at(-1)?.turn ?? 0;
	const whole = new Set([...kept2].filter(m => m!.turn >= newest)), from = Math.max(g.msgs.length - n, g.msgs.findIndex(m => whole.has(m))), hint = whole.size ? "" : lesson();
	$("msgs").classList.toggle("page", kept2.size > 0 || !!hint);
	$("msgs").innerHTML = hint + g.msgs.filter((m, i) => hint ? i === g.msgs.length - 1 : kept2.has(m) || i >= from).map(m => {
		const old = m.turn < g.turn - 1 ? " old" : "", page = pages.get(m.text), now = whole.has(m);
		if (page === undefined) return `<div class="${m.tone}${old}">${esc(m.text)}</div>`;
		// (what is heard and not found has a frame of its own, and says how it reaches you)
		const { way, text } = g.logs[page];
		if (now && way) return `<div class="found voice ${way}">${way === "face" ? "" : `<small>${esc(WAYS[way])}:</small>`}<q>${markNames(text)}</q></div>`;
		if (now && m.text.length <= 430) return `<div class="found">${markNames(m.text)}</div>`;
		return `<button class="read${way ? " voice" : ""}${now ? " now" : old}" data-page="${page}"><span>${markNames(m.text)}</span><b>Read</b></button>`;
	}).join("");
	fitMsgs(g.msgs.filter(m => m.turn >= newest).length);
	document.body.classList.toggle("surging", p.on.includes("surge") && !g.over); sound.slow(p.on.includes("surge") && !g.over);
	const surge = surgeHelps(g), active = document.activeElement?.id, key = (k: string | number) => small.matches ? "" : `<kbd>${k}</kbd>`, charging = (w: { id: string }) => w.id === "laser" && !!p.calmLaser;
	// the first row: weapons left, wetware right. The second: grenades left; what to do right. The last place is Wait's, unless something better can be done here (Space and a tap on yourself wait as well)
	const last = aiming ? `<button id="wait">${key("Esc")}Cancel</button>`
		: craneAt(g) ? `<button id="crane" ${craneAt(g)!.state === "idle" ? "" : "disabled"}>${key("R")}Crane</button>` : g.level.hatches?.some(q => same(q, p)) ? `<button id="ride">${key("R")}Board</button>` : on ? `<button id="ride" title="To ${esc(on.name)}">${key("R")}Lift</button>` : `<button id="wait">${key("Space")}Wait</button>`;
	$("slots").innerHTML = p.weapons.map((w, i) => `<button id="w${i}" class="gun${holds(w) && !w.ammo ? " empty" : ""}" aria-pressed="${i === p.hand}" title="${esc(WEAPONS[w.id].help)}">${key(i + 1)}${small.matches ? label(w).replace(" Mk", "") : label(w)}<small>${holds(w) && small.matches ? "" : `${weaponDamage(w)} dmg`}${holds(w) ? `${small.matches ? "" : ", "}${w.ammo}/${holds(w)}` : ""}${charging(w) && !small.matches ? ` (+1 in ${laserIn(g)})` : ""}</small></button>`).join("")
		+ p.wares.map(id => `<button id="${id}" class="ware${id === "surge" && surge ? " now" : ""}" aria-pressed="${p.on.includes(id)}" title="${esc(WARES[id].help)}">${key(id === "aegis" ? "Q" : "E")}${WARES[id].name}<small>${p.on.includes(id) ? id === "surge" ? `<span class="pips" aria-label="${g.half ? "one action left" : "two actions left"}"><i></i><i${g.half ? ' class="gone"' : ""}></i></span>` : "on" : id === "aegis" && !p.hold ? "auto" : "off"}</small></button>`).join("")
		+ KINDS.map(id => p.grenades?.[id] ? `<button id="t-${id}" class="nade" aria-pressed="${throwing === id}" aria-label="${GRENADES[id].name}, ${p.grenades[id]}" title="${GRENADES[id].name}: ${esc(GRENADES[id].help)}"><i style="${iconStyle(id, small.matches ? 22 : 30)}"></i><b>${p.grenades[id]}</b></button>` : "").join("")
		+ `<button id="aim"${teaching === "aim" && !aiming ? ' class="show"' : aiming ? ' class="live"' : ""} aria-pressed="${aiming}">${key("F")}<span id="verb">${verb()}</span></button>${last}`;
	if (active) document.getElementById(active)?.focus();
	// (the plan beside the picture: every fourth step will do on the way)
	if (!walking.length || g.turn % 4 === 0) log();
}
/** No line is ever cut through: older ones go first, and if all that is new is still too much it stands over the picture. */
function fitMsgs(fresh: number) {
	const box = $("msgs"); if (box.classList.contains("page")) return;
	const top = box.getBoundingClientRect().top, over = () => !!box.firstElementChild && box.firstElementChild.getBoundingClientRect().top < top - 1;
	while (over() && box.children.length > Math.max(1, fresh)) box.firstElementChild!.remove();
	box.classList.toggle("page", over());
}
/** The deck whose plan is unfolded in the crew log (null: the one you are on), and the card you have asked about. */
let shown: number | null = null, told2: Color | null = null;
const factOf = (f: Fact) => `${f.card?.room}|${f.card?.deck}|${f.doors.map(d => d.room + d.deck).join()}|${f.have}|${f.opened}`;
/** Something you have not read yet about a card. */
const fresh_ = (f: Fact) => (f.card || f.doors.length || f.have) && !f.opened && g.noted?.[f.color] !== factOf(f);
/** The crew log: your cards, the plans of the decks, the pages. */
function log() {
	const known = g.facts.filter(f => f.card || f.doors.length || f.have || f.opened), news = known.some(fresh_);
	$("b-log").classList.toggle("news", news); $("b-log").innerHTML = `Log${news ? "<i>!</i>" : ""}`;
	if (small.matches && !document.body.classList.contains("log")) return;
	// bright: you have it. Pale and dashed: you only know of it. Small and grey: its lock is open
	const cardOf = (f: Fact) => `<button class="mycard ${f.opened ? "done" : f.have ? "have" : "miss"}" style="--c:${COLOR_HEX[f.color]}" data-card="${f.color}" aria-expanded="${told2 === f.color}" aria-label="${COLOR_NAME[f.color]} card, ${f.opened ? "used" : f.have ? "you have it" : "not found yet"}"><i>${GLYPH[f.color]}</i>${f.opened ? "&#10003;" : COLOR_NAME[f.color]}${fresh_(f) ? "<b>!</b>" : ""}</button>`;
	const f = known.find(f => f.color === told2), doors = (f: Fact) => f.doors.map(d => `<b>${esc(where(g, d))}</b>`).join(", "), vault = f?.color === "orange";
	$("facts").innerHTML = (known.length ? `<div class="mycards">${[...known].sort((a, b) => Number(a.opened) - Number(b.opened) || Number(b.have) - Number(a.have)).map(cardOf).join("")}</div>` : `<p class="none">No cards and no locks yet.</p>`)
		+ (f ? `<div class="fact" style="--c:${COLOR_HEX[f.color]}"><p>${f.opened ? "Its lock is open." : f.have ? "You have this card." : f.card ? `It should be in <b>${esc(where(g, f.card))}</b>.` : "You do not know where it is."}</p>${f.opened ? "" : `<p>${f.doors.length ? `${vault ? "It opens vaults" : "Its lock"}${vault ? " by" : " is by"} ${doors(f)}.` : vault ? "It opens vaults. You have not found one yet." : "You have not found its lock yet."}</p>`}</div>` : "");
	// the station from the side: who hangs under whom by a lift. Below it the plan of one deck
	const know = (d: number) => d === g.deck || g.left[d] >= 0, open = shown ?? g.deck, boxes: string[] = [];
	const used = new Set<string>(), box = (d: number, from: number, row: number, col: number) => {
		// (the Cargo Hold may have two below it)
		while (col && used.has(`${row}/${col}`)) row++; used.add(`${row}/${col}`);
		const marks = g.facts.filter(f => !f.opened).map(f => `${f.doors.some(p => p.deck === d) ? `<i class="lock${f.have ? " can" : ""}" style="--c:${COLOR_HEX[f.color]}" title="${COLOR_NAME[f.color]} lock">${GLYPH[f.color]}</i>` : ""}${!f.have && f.card?.deck === d ? `<i class="miss" style="--c:${COLOR_HEX[f.color]}" title="${COLOR_NAME[f.color]} card">${GLYPH[f.color]}</i>` : ""}`).join("");
		boxes.push(`<button data-show="${d}" class="${d === g.deck ? "here" : know(d) ? "" : "new"}" style="grid-area:${row}/${col ? col : "1/auto/span 3"}" aria-pressed="${d === open && know(d)}" ${d === g.deck ? 'aria-current="location"' : ""} ${know(d) ? "" : "disabled"}>${esc(DECKS[d])}${marks ? `<em>${marks}</em>` : ""}</button>`);
		if (!know(d)) return;
		const o = levelOf(g, d), seen = d === g.deck ? g.explored : g.decks[d]!.explored, down = o.lifts.filter((x, i, all) => x.to !== from && !x.oneway && all.findIndex(q => q.to === x.to) === i).sort((a, b) => a.x - b.x);
		down.forEach((x, i) => { if (know(x.to) || seen[idx(o, x.x, x.y)]) box(x.to, d, row + 1, d === 0 ? 0 : col || i + 1); });
	};
	box(0, -1, 1, 0);
	const u = unseen(g, open), here = open === g.deck;
	$("decks").innerHTML = `<div class="station">${boxes.join("")}</div><h2>${esc(DECKS[open])}<small>${u.rooms ? "" : "all open rooms seen"}</small></h2><canvas class="plan" data-plan="${open}"${here ? ' id="mini"' : ""} aria-label="Plan of ${esc(DECKS[open])}"></canvas>${here ? "" : `<button class="goto" data-deck="${open}" ${canTravel(open) ? "" : "disabled"}>${canTravel(open) ? `Go to ${esc(DECKS[open])}` : "No way there now"}</button>`}`;
	for (const c of $("decks").querySelectorAll<HTMLCanvasElement>("canvas")) drawPlan(c, g, Number(c.dataset.plan), told2);
	$("logs").innerHTML = pagesOf(g.logs.length - 1, true);
}
/** The star beside a page: empty, or full once you have marked it. */
const starOf = (i: number) => `<button class="star" data-star="${i}" aria-pressed="${!!g.logs[i].star}" aria-label="Mark this page">${g.logs[i].star ? "&#9733;" : "&#9734;"}</button>`;
/** All pages found, in their order; `open`: the one that is unfolded. */
function pagesOf(open = -1, stars = false) {
	// what the station's own story is told by comes in its order, then what the Overseer said, then all the rest, the last first
	const page = ({ e, i }: { e: Game["logs"][number]; i: number }) => `<div class="entry${e.way ? " voice" : ""}"><details class="log" data-page="${i}"${i === open ? " open" : ""}><summary>${markNames(e.title)}, ${markNames(e.deck)}</summary><p>${markNames(e.text)}</p></details>${stars ? starOf(i) : ""}</div>`;
	const told = g.logs.map((e, i) => ({ e, i, at: STORY.indexOf(e.text) })), part = (title: string, all: typeof told) => all.length ? `<h3>${title}</h3>${all.map(page).join("")}` : "";
	// (what you have marked stands on top as well as you open the log: not while you tap, so nothing moves under your finger)
	const marked = told.filter(q => stars && q.e.star), rest = told.filter(q => !marked.includes(q));
	return g.logs.length ? part("Marked by you", marked) + part(`The story, ${told.filter(q => q.at >= 0).length} of ${STORY.length}`, rest.filter(q => q.at >= 0).sort((a, b) => a.at - b.at)) + part("What Marr said to you", rest.filter(q => q.e.way)) + part("Other pages", rest.filter(q => q.at < 0 && !q.e.way).reverse()) : `<p style="color:var(--dim)">None yet. Look for the pale glowing pages.</p>`;
}
const SIDES8 = (at: Pos) => DIRS.map(([dx, dy]) => ({ x: at.x + dx, y: at.y + dy }));
const lies = (q: { kind: string }) => set.blood || q.kind !== "blood";
const grated = (at: Pos) => g.level.works?.find(w => w.kind === "burner" && grating(g.level, w).some(q => same(q, at)));
/** What the button does to what is aimed at. */
const verb = () => craning ? "Drop" : throwing ? target && same(target, g.p) ? "Set trap" : "Throw" : !aiming ? "Aim" : { weld: "Weld", cut: "Cut", none: "Fire" }[(target && aim(g, target).weld) || "none"];
function info() {
	const word = document.getElementById("verb"); if (word && word.textContent !== verb()) word.textContent = verb();
	const at = pointed ?? (aiming ? target : hover), l = g.level, box = $("info");
	box.hidden = true; document.body.classList.remove("asked");
	const p = (text: string, cls = "") => `<p class="${cls}">${esc(text)}</p>`;
	/** what you have found out about it yourself */
	const told3 = (of: string) => foundOf(g, of).map(t => p(`Discovered: ${t}`, "hit")).join("");
	if (askedOf) {
		const w = /^w\d$/.test(askedOf) ? g.p.weapons[Number(askedOf[1])] : undefined, of = askedOf.replace(/^t-/, "") as GrenadeId, ware = askedOf === "aegis" || askedOf === "surge" ? askedOf : undefined;
		const text = w ? `<b>${esc(label(w))}</b>${p(`${weaponDamage(w)} damage${holds(w) ? `, ${w.ammo} of ${holds(w)} left` : ""}`, "dim")}${p(WEAPONS[w.id].help)}${told3(w.id)}` : ware ? `<b>${WARES[ware].name}</b>${p(WARES[ware].help)}${told3(ware)}`
			: GRENADES[of] ? `<b>${GRENADES[of].name} grenade</b>${p(`${g.p.grenades?.[of] ?? 0} left`, "dim")}${p(GRENADES[of].help)}${told3(of)}${p(`Tap yourself to set it as a trap. ${TRAP_HELP}`, "dim")}${told3("trap")}` : "";
		if (text) { box.innerHTML = text; box.hidden = false; document.body.classList.add("asked"); return; }
	}
	if (!at || !inside(l, at.x, at.y) || !g.explored[idx(l, at.x, at.y)]) return;
	const mine = l.mines?.find(m => same(m, at));
	const who = actorAt(l, at.x, at.y), a = who && visible(g, who) ? who : undefined, c = coverAt(l, at.x, at.y), it = l.items.find(i => same(i, at)), d = doorAt(l, at.x, at.y);
	/** `more` is shown when the panel is open */
	const full = set.details || allOfIt, show = (title: string, line = "", more = "") => {
		box.innerHTML = `<b>${esc(title)}</b>${more ? `<button id="more" aria-expanded="${full}" aria-label="${full ? "Less" : "More"}">${full ? "&#9652;" : "&#9662;"}</button>` : ""}${line}${full ? more : ""}`;
		box.hidden = false; document.body.classList.add("asked");
	};
	const tube = g.explored[at.y * l.w + at.x] || visible(g, at) ? pipeAt(l, at) : undefined;
	const acid = l.pools?.find(q => !q.fire && same(q, at));
	const fire = visible(g, at) ? l.pools?.find(q => q.fire && same(q, at)) : undefined;
	if (craning && !pointed) {
		const s = hoist(g, at);
		show("Crane", s.ok ? p(s.hits.length ? `${s.hits.length} of them there now` : "Tap a cell to choose it, again to drop", "hit") + (s.self ? p(`You are in it: ${s.self}`, "in") : "") : p(s.why, "dim"), p(`The container falls next turn, after they have moved: ${CRUSH.foe} damage in the middle, ${CRUSH.near} round it. Then it lies there for a few turns, as cover for you or in their way.`));
	} else if (throwing && !pointed) {
		const s = toss(g, throwing, at), set = same(at, g.p), here = mine?.ids.filter(id => id === "frag").length ?? 0;
		show(`${GRENADES[throwing].name}, ${g.p.grenades?.[throwing] ?? 0} left`, s.ok ? p(set ? throwing === "frag" && here ? `Set another here: ${75 * (here + 1)} in the middle` : "Set it here as a trap" : s.hits.length || (s.opens && knows(g, "emp.locks")) ? [s.hits.length ? `Reaches ${s.hits.length} of them` : "", s.opens && knows(g, "emp.locks") ? `Opens ${s.opens > 1 ? `${s.opens} locks` : "the lock"}` : ""].filter(Boolean).join(". ") : "Tap a cell to throw it there, or yourself to set a trap", "hit") + (s.self ? p(`You are in it: ${s.self}`, "in") : "") : p(s.why, "dim"), p(set ? TRAP_HELP : GRENADES[throwing].help) + told3(set ? "trap" : throwing));
	} else if (a?.down) show("A husk on the floor", p("The light at its neck is still on."), p("Aim at it and fire, to make sure."));
	else if (a) {
		const def = ENEMIES[a.kind], s = aim(g, a), mine = s.hits.find(h => h.a === a), shots = def.shots > 1 ? `${def.shots}x` : "";
		const calm = ({ mender: "Looks for something to mend", cleaner: "Mops the floor and minds nobody", controller: "Leads the robots near it", cantor: "Jams your flight implant as long as it sees you" } as Partial<Record<Actor["kind"], string>>)[a.kind];
		// (what it does to you if you stand still, and if you move: that is still yours to choose)
		const hitIf = (moved: boolean) => { const was = g.p.moved; g.p.moved = moved; const h = hitOnPlayer(g, a, Math.round(damageOf(a) * (a.kind === "brute" && a.state === "aim" ? RAM : 1)), def.reach !== "shot"); g.p.moved = was; return h; };
		const hit = def.dmg && !a.ally && !a.still ? hitIf(false) : null, less = hit && def.reach !== "area" && a.kind !== "brute" && a.kind !== "stalker" ? hitIf(true).dmg : 0, state = { idle: a.still ? "Stands there, and waits for nobody" : a.kind === "cleaner" ? calm! : a.busy ? a.kind === "trooper" || a.kind === "rewired" ? "Stands over the dead, and has not noticed you" : "Feeds, and has not noticed you" : a.kind === "camera" && cameraSees(g, a) ? g.alarm ? "Has you in its light" : "HAS YOU IN ITS LIGHT: alarm next turn" : "Has not noticed you", hunt: calm ?? (strikes(g, a) ? "ABOUT TO STRIKE: hits you next turn" : "Hunting you"), aim: a.kind === "overseer" ? "The signal burns on the marked cells next turn" : a.kind === "bomb" ? "BEEPING: blows up next turn" : a.kind === "brute" ? "REVVING UP: charges down the marked line next turn" : a.kind === "stalker" && tierOf(g) > 1 ? "CROUCHING: leaps at you next turn" : a.mark ? "AIMING at the marked cell" : "AIMING: shoots next turn", move: "Changing place", cool: a.kind === "overseer" ? "Gathering himself" : a.kind === "brute" ? "Gathering itself" : `Cooling, ${a.t} more turn${a.t === 1 ? "" : "s"}: cannot shoot or turn`, off: a.kind === "camera" ? "Dead. It sees nothing" : a.dormant ? "In store, switched off" : a.kind !== "turret" ? "Switched off" : g.p.overrides && !l.actors.some(o => o.kind === "overseer") ? "Switched off. Walk into it: the override box makes it yours" : "Switched off" }[a.state], leader = leaderOf(g, a);
		const yours = a.ally ? "" : mine && s.ok ? `<p class="hit">You hit ${mine.dmg}${mine.why.length ? ` (${esc(mine.why.join(", "))})` : ""}</p>` : s.blocked ? p(`${nameOf(s.blocked)} is in the way`, "dim") : s.why ? p(s.why, "dim") : "", its = hit ? p(`It hits ${shots}${hit.dmg}${hit.why.length ? ` (${hit.why.join(", ")})` : ""}${less && less < hit.dmg ? `, ${shots}${less} if you move` : ""}`, "in") : "";
		show(`${a.ally ? "Your sentry" : nameOf(a)}${a.kind === "revenant" ? "" : `, ${a.hp}/${a.max}`}${a.guard?.n ? `, shield ${a.guard.n}` : ""}`, p(a.stun ? `Stopped for ${a.stun} more turn${a.stun === 1 ? "" : "s"}` : a.ally ? "Fires at your enemies" : a.kind === "egg" ? a.state === "aim" ? `Hatches in ${a.t}` : "Quiet, as long as no queen calls" : state + (leader ? ". Led by the controller" : ""), "dim") + yours + its,
			a.still ? p("He worked here, like everybody.") : p(FIERCER[a.kind] && tierOf(g) >= FIERCER[a.kind]![0] ? FIERCER[a.kind]![1] : def.help) + (a.kind === "turret" || a.dormant ? told3(a.dormant ? "robot" : "turret") : ""));
	} else if (at === pointed && same(at, g.p)) { const by = SIDES8(at).map(q => coverAt(l, q.x, q.y)).find(c => c); show("You", p(by ? `Beside a ${nameOfCover(by.kind)}: it takes half of each hit that comes from there` : "Out in the open: nothing takes a hit for you", by ? "hit" : "dim"), p("You do not know how long you slept. There is a fresh scar behind your ear, and something under it that hums. It does not tell you what to do. Not yet.")); }
	else if (mine) show(`Trap: ${mine.ids.map(id => GRENADES[id].name).join(", ")}`, p(armed(g, mine) ? "Armed. Goes off when one of them is beside it, never for you." : "Sleeps while you stand beside it."), p("Shoot it to set it off. Walk onto it to take it up again."));
	else if (l.works?.some(w => w.box && same(w.box, at))) { const w = l.works.find(w => w.box && same(w.box, at))!; show("Box beside the gate", p(w.kept ? `Your ${w.kept.weapons.map(q => WEAPONS[q.id].name.toLowerCase()).join(", ") || "grenades"} and all grenades are in it. Walk into it` : "Walk into it to put your weapons in", "hit"), p("It opens to both sides of the gate.")); }
	else if (c?.kind === "container") show("Freight container", p("It goes up again in a few turns", "dim"), p("Nobody gets past it as long as it lies here. Beside you, it takes half of each hit."));
	else if (c) show(`${c.leak ? c.leak.length ? "Leaking " : "Empty " : ""}${c.kind === "barrel" ? "Fuel barrel" : c.leak ? nameOfCover(c.kind) : nameOfCover(c.kind)[0].toUpperCase() + nameOfCover(c.kind).slice(1)}${c.fixed ? "" : `, ${c.hp}/${c.max}`}`, (c.over ? p(`OVERLOADING: blows up in ${c.over} turn${c.over === 1 ? "" : "s"}. Walk into it ${3 - (c.hand ?? 0)} more time${c.hand === 2 ? "" : "s"} to shut it down by hand, or get three steps away`, "in") : "") + (c.lit ? p(BLASTS[c.kind]?.fire ? `ABOUT TO BLOW UP: ${c.lit === 1 ? "next turn" : `in ${c.lit} turns`}. Get three steps away` : `On fire for ${c.lit} more turn${c.lit === 1 ? "" : "s"}`, "in") : "") + (c.loot && !c.stash && steps(c, g.p) <= 2 ? p(searches() ? "Something is in it. Walk into it" : "Something in it glints", "hit") : HOLDS.has(c.kind) && searches() ? p("Walk into it to look what is in it", "dim") : "") + p(c.fixed ? `${c.kind === "pillar" ? "Holds the ceiling up" : "Bolted down"}. Beside you, it takes half of each hit, for as long as you like.` : c.kind === "wheelchair" ? "Light cover on wheels: walk into it and it rolls ahead of you." : c.kind === "tank" ? "Beside you, it takes half of each hit, but it bursts easily and leaves acid." : BLASTS[c.kind] ? BLASTS[c.kind]!.help : `Beside you, it takes half of each hit. Holds about ${Math.ceil(c.hp / 18)} more turret burst${c.hp > 18 ? "s" : ""}.`));
	else if (tube && (aiming || at === pointed || !same(tube.at, at))) show("Fuel pipe", p(tube.pipe.t ? tube.pipe.lit ? `Burns for ${tube.pipe.t} more turn${tube.pipe.t === 1 ? "" : "s"}` : `Runs for ${tube.pipe.t} more turn${tube.pipe.t === 1 ? "" : "s"}` : tube.pipe.hole ? "Dry" : aiming ? "Shoot it to make a hole" : "Full", tube.pipe.t ? "in" : "dim"), p(tube.pipe.hole && !tube.pipe.t ? "Nothing comes out of it any more." : "With a hole in it, it sprays 4 cells into the room for 6 turns. Set fire to that, or use the laser, and it is a jet of flame. If they hit you while you stand before it, they hit the pipe too."));
	else if (grateAt(l, at) && (aiming || at === pointed)) show("Loose grating", p(aiming ? "A shot brings out what lives behind it, or bends it shut" : "Something may live behind it. Or not", aiming ? "hit" : "dim"), p("Close by, it can burst open whenever you come past."));
	else if (fire) show("Fire", p(`Burns for ${fire.t} more turn${fire.t === 1 ? "" : "s"}. ${HEAT.live} damage a turn, ${HEAT.besideLive} beside it.`));
	else if (acid && !it) show("Acid", p(`Stays for ${acid.t} more turn${acid.t === 1 ? "" : "s"}. It burns whoever stands in it.`));
	else if (l.spills?.some(q => same(q, at)) && !it) show("Fuel on the floor", p("A shot at it, an explosion or a robot that breaks in it sets fire to all of it. Then it burns for 6 turns."));
	else if (it) show(it.kind === "card" ? `${COLOR_NAME[it.color]} card` : it.kind === "weapon" ? WEAPONS[it.id].name + (it.mk > 1 ? " Mk " + "I".repeat(it.mk) : "") : it.kind === "ware" ? `Wetware: ${WARES[it.id].name}` : it.kind === "grenade" ? `${GRENADES[it.id].name} grenade${it.n > 1 ? ` x${it.n}` : ""}` : { plate: "Bone plating", override: "Override box", med: "Medkit", shells: "Shotgun shells", cell: "Power cell", log: "Log" }[it.kind],
		p(it.kind === "weapon" ? WEAPONS[it.id].help : it.kind === "ware" ? WARES[it.id].help : it.kind === "med" ? "Health +20." : it.kind === "grenade" ? GRENADES[it.id].help : it.kind === "cell" ? `Fills your energy, and charges your shield past what it usually holds, up to ${2 * g.p.maxShield}.` : it.kind === "shells" ? `${it.n ?? SHELLS} shells.` : it.kind === "log" ? "Someone wrote something down." : it.kind === "plate" ? "10 more health, for good." : it.kind === "override" ? "Walk into a sentry that is off: it is yours." : it.color === "orange" ? "Opens the vaults on every deck." : `Opens the ${it.color} lock.`) + (it.kind === "weapon" || it.kind === "ware" || it.kind === "grenade" ? told3(it.id) : it.kind === "override" ? told3("override") : ""));
	else if (l.fuses?.some(q => same(q, at))) show("Fuse box", p(fuseAt(l, at) ? "One shot, and it lets off its charge" : "Burnt out", fuseAt(l, at) ? "hit" : "dim"), p("14 damage to all in the three by three cells before it, 10 to you. Machines in it stop for 3 turns, and you lose your shield and your energy."));
	else if (l.works?.some(w => w.kind === "pane" && shutter(w, at))) { const w = l.works.find(w => w.kind === "pane")!, n = w.cracks ?? 0; show(w.done || w.state === "rest" ? "Steel shutters" : w.state === "on" ? "No window" : "The big window", p(w.done || w.state === "rest" ? "Where the window was." : w.state === "on" ? "Nothing between you and nothing." : w.state === "warn" ? `Breaks in ${w.t}` : n > 1 ? "One more hit, and it goes" : n ? "Cracked" : "Whole", w.done ? "dim" : "in"), p(w.done ? "" : "Behind it there is nothing.")); }
	else if (l.works?.some(w => shutter(w, at))) { const w = l.works.find(w => shutter(w, at))!; show("Door to space", p(w.gaping ? "Jammed open" : w.state === "on" ? "Open" : "Shut", "dim"), p(w.gaping ? "Whoever did that did not come back in." : "Its panel is behind the glass, in the room above.")); }
	else if (l.glass?.some(q => same(q, at))) show("Glass", p("You see through it. Nobody down there sees you, and no shot goes through.", "dim"));
	else if (leverAt(l, at)?.gaping) show("Panel of the hangar", p("Burnt out", "dim"), p("The door to space stands open for good. Behind this glass there is no air."));
	else if (leverAt(l, at)?.kind === "bay") { const w = leverAt(l, at)!; show("Panel of the hangar", p(w.card && !g.p.cards.includes(w.card) ? `It wants the ${w.card} card` : w.state === "idle" ? `Walk into it: the door to space opens ${WARNS} turns later` : w.state === "warn" ? `Opens in ${Math.min(WARNS, w.t)}. Walk into it again to call it off` : w.state === "on" ? "Open" : `The air is coming back: ${w.t} more turns`, w.state === "idle" || w.state === "warn" ? "hit" : "dim"), p("What is not bolted down goes out, whoever it is and whatever you wanted to pick up. Behind something heavy you hold on. The loaders stay: they have magnets in their feet.")); }
	else if (leverAt(l, at)?.kind === "crane") { const w = leverAt(l, at)!; show("Panel of the crane", p(w.state === "idle" ? "Stand under it and choose where the container falls" : w.state === "warn" ? "The container falls next turn" : "Not ready yet", w.state === "idle" ? "hit" : "dim"), p(`${CRUSH.foe} damage in the middle, ${CRUSH.near} round it, a turn after you have chosen. It does not ask whose side anybody is on.`)); }
	else if (leverAt(l, at)) {
		const w = leverAt(l, at)!, rain = w.kind === "rain", ready = w.auto || w.state === "idle";
		show(rain ? "Switch of the sprinklers" : "Switch of the burner", p(rain ? ready ? "Eight turns of rain" : w.state === "on" ? `Rains for ${w.t} more turn${w.t === 1 ? "" : "s"}` : "The tanks are filling up again" : w.auto ? "The timer is stuck: pull it to stop the burner" : ready ? "One flame, a turn after you pull it" : "Not ready yet", ready ? "hit" : "dim"),
			p(`Walk into it to pull it, or shoot it from afar. ${rain ? "The rain puts out fires in this room, washes away fuel and acid, and outside nobody hears what you do." : "The flame does 15 to you, 30 to other flesh and 5 to machines, and all that lies there burns."}`));
	} else if (l.works?.some(w => w.caps?.some(q => same(q, at)))) show("Puffballs", p("They burst when somebody comes beside them", "in"), p("Then nobody sees farther than a step through the spores, neither you nor they, for 5 turns. You can shoot them from afar. Those who sleep do not set them off."));
	else if (l.works?.some(w => w.gate && same(w.gate, at))) { const w = l.works.find(w => w.gate && same(w.gate, at))!, off = w.done || l.terminal.used; show("Security gate", p(off ? "Dead" : armedWith(g.p) ? "It will raise the alarm: you carry weapons" : "It finds nothing on you", off || !armedWith(g.p) ? "hit" : "in"), p("Put your weapons and grenades into the box beside it, go through, and take them out on the other side. It screams at robots and armed husks as well. The camera console or an EMP switches it off.")); }
	else if (!it && grated(at)) show("Grating of the burner", p(grated(at)!.auto ? `Flames every ${BEAT} turns` : "Flames when somebody pulls a switch", "in"), p("Two switches hang on the upper wall."));
	else if (d?.weld) show(`Welded door, ${d.weld}/${WELD}`, p(aim(g, at).weld === "cut" ? "Cut it open with the laser" : "It holds until they have beaten it down", "hit"), p("Most of them need ten turns for it, a loader about five. Those who cannot open doors leave it alone. The laser cuts it open again; you can also shoot it down or strike it."));
	else if (d && !d.lock && !d.sealed && !d.lift && aiming && g.p.weapons[g.p.hand].id === "laser") show("Door", p(aim(g, at).weld ? "Weld it shut" : aim(g, at).why || "They are in the way", aim(g, at).weld ? "hit" : "dim"), p("A welded door holds most of them for ten turns. It takes one charge."));
	else if (d?.lock) show(`Locked door`, p(g.p.cards.includes(d.lock) ? `You have the ${d.lock} card. Walk into it.` : `Needs the ${d.lock} card.`));
	else if (d && at === pointed && !d.lift) { const body = bodyIn(l, d); show("Door", p(d.sealed ? d.works ? "Shut until this room is done with you" : "Shut by the deck: something alien is in the room" : body ? "A body holds it open" : d.dead ? "Its lock is burnt out" : d.open ? "Open" : "Shut", d.sealed ? "in" : "dim"), p(body ? "It cannot shut. Everybody sees and walks through it, those as well who cannot open doors." : "It opens for you, and for most of those with hands. It shuts by itself.")); }
	else if (liftAt(l, at)) show(`Lift to ${liftAt(l, at)!.name}`, p(g.left[liftAt(l, at)!.to] < 0 ? "You have not been there." : "It leads both ways."));
	else if (l.hatches?.some(q => same(q, at))) show(l.hatches.find(q => same(q, at))!.ship === "marr" ? "Marr's ship" : "Hatch of the shuttle", p("A way out", "hit"));
	else if (l.pod && same(at, l.pod)) show("Shuttle", p("The way out."));
	else if (at === pointed && l.wrecks?.some(w => same(w.a, at))) { const w = l.wrecks.find(w => same(w.a, at))!; show(`Broken ${nameOf(w.a).toLowerCase()}`, p(w.begun ? `Being put together again, ${w.t} of 3 turns` : "Nothing moves in it", w.begun ? "in" : "dim"), p("A repair drone can put it together again. Stand on it, and it cannot get up.")); }
	else if (same(at, l.terminal)) show("Security console", p(l.terminal.used ? "Burnt out, and the lines behind it." : "Walk into it to overload the lines: every camera and every sentry on this deck burns out.", l.terminal.used ? "dim" : "hit"), l.terminal.used ? "" : p("A sentry that is yours stays on. The others you can make yours afterwards, if you have an override box."));
	// (and all else that lies, stands or hangs there: at least its name)
	if (at !== pointed) return;
	const more = scraps(at).filter(([name], i, all) => all.findIndex(q => q[0] === name) === i && name !== box.querySelector("b")?.textContent);
	if (box.hidden && more.length) { const [name, text] = more.shift()!; show(name, text ? p(text) : ""); }
	if (!box.hidden && more.length) box.insertAdjacentHTML("beforeend", p(`Also here: ${more.map(q => q[0][0].toLowerCase() + q[0].slice(1)).join(", ")}`, "dim"));
}
/** That furniture can be searched stands on it only once he has found out, or has had the tip. */
const searches = () => knows(g, "furniture.search") || tips().includes("search");
/** What lies about in a cell, in the order you would notice it. */
function scraps(at: Pos): [name: string, text?: string][] {
	const l = g.level, here = <T extends Pos>(all: T[] | undefined | null) => (all ?? []).filter(q => same(q, at)), turns = (n: number) => `${n} more turn${n === 1 ? "" : "s"}`, floor = tile(l, at.x, at.y) !== WALL;
	const out: [string, string?][] = [];
	for (const q of here(l.live)) out.push(["Grenade", `Goes off in ${q.t} turn${q.t === 1 ? "" : "s"}`]);
	for (const q of here(l.clouds)) out.push(["Smoke", `Nobody sees through it. Stays for ${turns(q.t)}.`]);
	for (const f of here(l.fallen)) out.push(ENEMIES[f.kind].machine || f.kind === "mender" ? [`Broken ${nameOf(f as unknown as Actor).toLowerCase()}`, "Nothing moves in it."] : [`Dead ${nameOf(f as unknown as Actor).toLowerCase()}`, "This one stays down."]);
	for (const q of here(l.remains).filter(lies).reverse()) out.push([REMAINS_TEXT[q.kind][0], REMAINS_TEXT[q.kind][1]]);
	for (const m of here(l.marks).reverse()) out.push(m.kind === "chips" ? ["Pieces", `All that is left of a ${nameOfCover(m.of!)}.`] : m.kind === "burn" ? ["Scorch mark", "Something burnt here."] : ["Crater", "Something blew up here."]);
	if (here(l.broken).length) out.push(["Torn out door", "Nobody shuts this one any more."]);
	if (here(l.chairs).length) out.push(["Chair", "In nobody's way: you can walk over it."]);
	if (here(l.fires).length) out.push(["Fire", "This one does not go out."]);
	if (here(l.pools).some(q => !q.fire)) out.push(["Acid"]);
	if (here(l.spills).length) out.push(["Fuel on the floor"]);
	if (here(l.wet).length) out.push(["Puddle", "Water. It does nothing to you."]);
	const deep = pitAt(l, at.x, at.y);
	if (here(deep?.ladders).length) out.push(["Ladder", "The way down into the pit, and up again."]);
	else if (deep) out.push([l.works?.some(w => w.mouth) ? "Floor of the hangar" : "Pit", "Only ladders lead in and out."]);
	for (const q of here(l.gates)) out.push([`Gate ${q.letter}`, q.state]);
	if (floor) for (const q of l.stripes) if (q.path.includes(idx(l, at.x, at.y))) out.push([`Painted line to ${q.to}`]);
	for (const name of view3d?.painted(g, at) ?? []) out.push([name]);
	return out;
}
const CHOIR = "voidrogue.choir", choirOpen = () => kept(CHOIR, false), openChoir = () => { try { localStorage.setItem(CHOIR, "true"); } catch { /* then it is won again */ } };
/** So many games lost on Normal, and not one won on any difficulty: then there is an easier one. */
const CALM = "voidrogue.calm", PATIENCE = 10, calmOpen = () => kept(CALM, false), openCalm = () => { try { localStorage.setItem(CALM, "true"); } catch { /* then it takes as many again */ } };
{ const unlock = new URLSearchParams(location.search).get("unlock"); if (unlock === "choir") openChoir(); if (unlock === "calm") openCalm(); }
const EVER = "voidrogue.ever";
/** All games on this device: how many, and how many times you got out, by difficulty. */
interface Ever { games: number; out: number; best: Record<string, number>; kills: number; /** how many on each difficulty */ on?: Record<string, number>; /** a try-out once left a record for the choir: it has been taken out */ clean?: true }
/** The tips he has so far, in the order they came. Who has played before there was an order gets one for each of his games. */
const TOLD = "voidrogue.tips"; let newest = "";
function tips(): string[] {
	const have = kept<string[] | null>(TOLD, null); if (have) return have.filter(id => id in TIPS);
	const all = Object.keys(TIPS).sort(() => Math.random() - 0.5).slice(0, kept<Ever>(EVER, { games: 0, out: 0, best: {}, kills: 0 }).games); try { localStorage.setItem(TOLD, JSON.stringify(all)); } catch { /* private window */ } return all;
}
/** One more, or "" when he has them all. */
function nextTip(): string {
	const have = tips(), left = Object.keys(TIPS).filter(id => !have.includes(id)), id = left[Math.floor(Math.random() * left.length)] ?? "";
	if (id) try { localStorage.setItem(TOLD, JSON.stringify([...have, id])); } catch { /* private window */ } return id;
}
/** The help, with what he has been told and what he has found out himself. */
function openHelp() {
	const have = tips(), found = (Object.keys(SECRETS) as Secret[]).filter(id => kept<string[]>(FOUND, []).includes(id) || knows(g, id)), all = Object.keys(TIPS).length, NAMES: Record<string, string> = { emp: "EMP", turret: "Sentry", override: "Override box" };
	const of = (id: string) => { const k = id.split(".")[0]; return NAMES[k] ?? k[0].toUpperCase() + k.slice(1); };
	$("tips-n").textContent = `${have.length} of ${all}`; $("tips").innerHTML = have.map(id => `<li>${esc(TIPS[id])}</li>`).join("") + (have.length < all ? `<li class="dim">Each game you finish, won or lost, brings one more.</li>` : "");
	$("found-n").textContent = `${found.length} of ${Object.keys(SECRETS).length}`; $("found").innerHTML = `<li class="dim">Nobody tells you these. Try things.</li>` + (Object.keys(SECRETS) as Secret[]).map(id => found.includes(id) ? `<li><b>${of(id)}</b>: ${esc(SECRETS[id])}</li>` : `<li class="dim">???</li>`).join("");
	$<HTMLDialogElement>("help").showModal();
}
let outro: import("./outro.ts").Outro | null = null, tolder = "";
const pageOf = (id: string) => { $("end").dataset.page = id; $("end").querySelector(".card")!.scrollTop = 0; };
const clock = (s: number) => s >= 3600 ? `${Math.floor(s / 3600)} h ${Math.floor(s / 60) % 60} min` : `${Math.max(1, Math.round(s / 60))} min`, level = () => g.choir ? "Choir" : HARD[g.hard ?? 1];
function end() {
	const dlg = $<HTMLDialogElement>("end"), won = g.over === "won";
	if (!g.over || dlg.open || document.body.classList.contains("after")) return;
	const t = tally(g), id = `${g.seed}/${g.turn}`; $("end-new").hidden = true;
	$("end-again").textContent = won ? "Play again" : "Try again"; $("end-title").textContent = won ? "You got out" : g.both ? "Neither of you" : "You died";
	$("end-text").textContent = won ? g.ship === "marr" ? "Marr's ship does not ask where you want to go. In its hold stands crate 4471, strapped down with great care. On the seat beside you lies a blanket, folded, and on it a card in very neat handwriting: For the journey. You are not alone." : "The shuttle falls away from the station. Behind your eyes somebody whistles the first half of a tune, and waits. You are the only one left who knows the rest." : g.both ? "The window goes, and the air with it. Marr lets go of the desk before you do. Out there nobody hums. For a while you turn round each other, two coats of ice in the light of the station, and he looks as if he were about to say something kind. Kestrel's next ship is sixteen days away." : epitaph(g);
	if (won && !trial && g.hard === 3 && !choirOpen()) { openChoir(); $("end-which").textContent = "Choir"; $("end-text").textContent += " Somewhere behind you the others take it up."; $("end-new").hidden = false; }
	const ever = kept<Ever>(EVER, { games: 0, out: 0, best: {}, kills: 0 }); if (!ever.clean) { delete ever.best.Choir; ever.clean = true; }
	if (tolder !== id) {
		// (those from before they were counted one by one: taken for Normal)
		// (a try-out is no game)
		tolder = id; ever.on ??= { Normal: ever.games };
		if (!trial) { if (!ever.on[level()]) delete ever.best[level()]; ever.on[level()] = (ever.on[level()] ?? 0) + 1; ever.games++; ever.kills += g.kills; }
		if (won && !trial) { ever.out++; const was = ever.best[level()]; if (!was || g.turn < was) ever.best[level()] = g.turn; }
		if (!trial && !ever.out && ever.on.Normal >= PATIENCE && !calmOpen()) { openCalm(); $("end-which").textContent = "Calm"; $("end-new").hidden = false; }
		if (!trial) newest = nextTip();
		if (!trial) try { localStorage.setItem(EVER, JSON.stringify(ever)); } catch { /* private window */ }
	}
	const tiles = [[g.turn, "turns"], [clock(t.time), "at the game"], [g.kills, g.kills === 1 ? "kill" : "kills"], [`${g.left.filter((n, d) => n >= 0 || d === g.deck).length}/${g.decks.length}`, "decks"]];
	$("end-few").innerHTML = tiles.map(([n, what]) => `<div><b>${n}</b>${what}</div>`).join("");
	$("end-ever").textContent = `Difficulty: ${level()}. Station ${g.seed}. ${trial ? "A try-out, not counted" : ever.games === 1 ? "Your first game" : `Game ${ever.games}, ${ever.out ? `out ${ever.out} time${ever.out > 1 ? "s" : ""}` : "not out yet"}`}${!trial && ever.best[level()] ? `, best on ${level()} in ${ever.best[level()]} turns` : ""}.`;
	$("end-logs-n").textContent = `${g.logs.filter(e => !e.way).length} found`; $("end-logs").innerHTML = pagesOf(); $("end-look").hidden = won;
	// the long list
	const line = (name: string, v: string | number) => `<tr><th>${esc(name)}</th><td>${v}</td></tr>`, table = (title: string, rows: string[]) => rows.length ? `<h2>${title}</h2><table>${rows.join("")}</table>` : "", many = (o: Record<string, number | undefined>, f: (k: string) => string) => Object.entries(o).sort((a, b) => b[1]! - a[1]!).map(([k, n]) => line(f(k), n!));
	const rooms = DECKS.map((_, d) => d === g.deck || g.left[d] >= 0 ? levelOf(g, d).rooms.length - unseen(g, d).rooms : 0).reduce((a, b) => a + b, 0);
	$("end-stats").innerHTML = table("The way", [line("Difficulty", level()), line("Station", g.seed), line("Turns", g.turn), line("Time at the game", clock(t.time)), line("Steps", t.steps), line("Rooms seen", rooms), ...DECKS.flatMap((n, d) => t.decks[d] ? [line(`Turns on ${n}`, t.decks[d])] : [])])
		+ table("What you did", [line("Damage dealt", t.dealt), ...many(t.shots, k => k === "hands" ? "Blows struck" : `${WEAPONS[k as "pistol"].name} fired`), line("Grenades thrown and set", t.thrown), line("Doors welded and cut", t.welds), line("Generators saved", g.saved ?? 0), line("Things picked up", t.picked), line("Logs found", g.logs.filter(e => !e.way).length), line("Cards found", g.facts.filter(f => f.have || f.opened).length)])
		+ table("Who fell", many(t.fell, k => ENEMIES[k as Actor["kind"]].name)) + table("What it cost", [line("Health lost", t.lost), line("Taken by your shield", t.shield), line("Alarms", t.alarms), ...many(t.by, k => k).slice(0, 8)])
		+ table("All your games", [line("Games", ever.games), line("Got out", ever.out), ...many(ever.on ?? {}, k => `On ${k}`), line("Kills", ever.kills), ...Object.entries(ever.best).filter(([k]) => ever.on?.[k]).map(([k, n]) => line(`Fewest turns on ${k}`, n))]);
	{ const id = trial ? "" : newest; $("end-tip").hidden = !id; $("end-tip").innerHTML = id ? `<b>Tip</b> ${esc(TIPS[id])}` : ""; }
	// (who keeps waiting with Space, or taps on, would be in a new game before he has read a word)
	shownAt = performance.now(); pressed = false;
	pageOf("sum"); dlg.classList.toggle("won", won); dlg.classList.remove("told", "named"); dlg.showModal();
	if (!won) return;
	sound.theme();
	void import("./outro.ts").then(({ Outro }) => {
		if (!dlg.open) return;
		outro = new Outro($<HTMLCanvasElement>("outro"), g.ship === "marr"); outro.run();
		const wait = window.setInterval(() => { if (!outro || outro.late) dlg.classList.add("named"); if (!outro || outro.over) { clearInterval(wait); dlg.classList.add("told"); } }, 120);
	}).catch(() => dlg.classList.add("told"));
}
let shownAt = 0, pressed = false;
// (a key counts only if it went down after that: not one that is still held, nor the next of many)
$("end").addEventListener("keydown", e => { if (!e.repeat) pressed = performance.now() - shownAt > 1200; }, true);
$("end").addEventListener("click", e => { if (e.detail ? performance.now() - shownAt > 700 : pressed) return; e.preventDefault(); e.stopPropagation(); }, true);
$("end").addEventListener("click", e => {
	const dlg = $("end"), b = (e.target as HTMLElement).closest<HTMLElement>("button[data-page]");
	if (dlg.classList.contains("won") && !dlg.classList.contains("told")) { outro?.end(); dlg.classList.add("told"); return; }
	if (b) pageOf(b.dataset.page!);
});
// (Escape would close it and leave you in front of a dead picture)
$("end").addEventListener("cancel", e => { e.preventDefault(); $("end").classList.add("told"); outro?.end(); });
/** The deck where you died: as much of it as you have seen, all of it in full light. Nothing can be done there any more. */
$("end-look").onclick = () => { stopAim(); hover = null; g.vis = [...g.explored]; document.body.classList.add("after"); $("b-back").hidden = false; $<HTMLDialogElement>("end").close("look"); pointed = null; hud(); info(); };
$("b-back").onclick = () => { document.body.classList.remove("after"); $("b-back").hidden = true; end(); };
/** The stories of the decks he has seen, and the pages he has read: the next stations tell them less often. */
function remember() {
	const met = [...g.decks.map((d, i) => g.left[i] >= 0 || i === g.deck ? d?.level ?? g.level : null)].flatMap(l => l?.tales ?? []);
	met.push(...keysOf(g.logs.map(e => e.text)));
	met.push(...g.marr?.lines ?? []);
	if (!trial) try { localStorage.setItem(KNOWN, JSON.stringify([...new Set([...kept<string[]>(KNOWN, []).filter(t => !met.includes(t)), ...met])].slice(-500))); } catch { /* it only matters for variety */ }
}
function restart() { remember(); halt(); noticed.clear(); stopAim(); hover = null; pan = { x: 0, y: 0 }; g = fresh(); sound.turnDone(g, false); addEvents(g.events, performance.now()); hud(); save(); }

// ---------------------------------------------------------------- input
const MOVES: Record<string, [number, number]> = {
	ArrowUp: [0, -1], ArrowDown: [0, 1], ArrowLeft: [-1, 0], ArrowRight: [1, 0], KeyW: [0, -1], KeyS: [0, 1], KeyA: [-1, 0], KeyD: [1, 0],
	Numpad8: [0, -1], Numpad2: [0, 1], Numpad4: [-1, 0], Numpad6: [1, 0], Numpad7: [-1, -1], Numpad9: [1, -1], Numpad1: [-1, 1], Numpad3: [1, 1],
	Home: [-1, -1], PageUp: [1, -1], End: [-1, 1], PageDown: [1, 1],
};
const ZOOMS = { min: 18, max: 150 };
/** `free`: held by two fingers it may go past its ends for as long (see `settle`), but not so far off that the deck is out of the camera's reach. */
const setZoom = (z: number, free = false) => { const was = zoom; zoom = free ? Math.max(Math.min(ZOOMS.min, Math.max(9, innerHeight / 55)), Math.min(320, z)) : Math.max(ZOOMS.min, Math.min(ZOOMS.max, Math.round(z))); pan = { x: pan.x * zoom / was, y: pan.y * zoom / was }; };
// (one rest for each time the key is held down)
let rested = false; addEventListener("keyup", e => { rested = false; down.delete(e.code); });
// (two arrows at once are a slanting step: so the first one waits a moment for the second)
const down = new Set<string>(), CHORD = 45; let chord: [number, number] | null = null; addEventListener("blur", () => down.clear());
function steer(code: string, m: [number, number], again: boolean) {
	if (m[0] && m[1]) return strike(m, again);
	down.add(code); const sum = [...down].reduce(([x, y], c) => [x + MOVES[c][0], y + MOVES[c][1]], [0, 0]), to: [number, number] = [Math.sign(sum[0]), Math.sign(sum[1])], way = to[0] || to[1] ? to : m;
	if (again) { if (!chord) strike(way, true); return; }
	if (chord) { chord = way; return; }
	chord = way; window.setTimeout(() => { const c = chord!; chord = null; if (!document.querySelector("dialog[open]")) strike(c, false); }, CHORD);
}
function strike(m: [number, number], again: boolean) {
	const to = { x: g.p.x + m[0], y: g.p.y + m[1] };
	if (!aiming && atPanel(to)) startCrane();
	else if (aiming && target) { const t = { x: target.x + m[0], y: target.y + m[1] }; if (inside(g.level, t.x, t.y)) target = t; info(); }
	else if (again && actorAt(g.level, to.x, to.y)?.kind === "turret") { /* a key held down must not spend the override box */ }
	else { halt(); step({ type: "move", dx: m[0], dy: m[1] }); info(); }
}
addEventListener("keydown", e => {
	if (filming()) { if (!e.repeat) view3d!.skip(); return e.preventDefault(); }
	if (document.querySelector("dialog[open]") || e.ctrlKey || e.metaKey || e.altKey) return;
	if ((e.code === "Space" || e.code === "Enter") && (e.target as HTMLElement).closest?.("button, summary")) return;
	const m = MOVES[e.code], slot = /^Digit([1-3])$/.exec(e.code);
	if (m) steer(e.code, m, e.repeat);
	else if (slot) press("w" + (Number(slot[1]) - 1));
	else if (e.code === "KeyF" || (e.code === "Enter" && aiming)) press("aim");
	else if (e.code === "Tab" && aiming) nextTarget();
	else if (e.code === "Escape") { pointed = null; allOfIt = false; halt(); stopAim(); hud(); }
	else if (e.code === "Space" || e.code === "Period" || e.code === "Numpad5") { if (!e.repeat) press("wait"); else if (!resting && !rested && !aiming) { rested = true; rest(); } }
	else if (e.code === "KeyQ") press("aegis");
	else if (e.code === "KeyE") press("surge");
	else if (e.code === "KeyR") press("ride");
	else if (e.code === "KeyG") press("toss");
	else if (e.code === "KeyT" && throwing) press("trap");
	else if (e.code === "KeyL") { document.body.classList.toggle("log"); log(); }
	else if (e.code === "KeyH" || e.key === "?") openHelp();
	else if (e.code === "KeyI") change({ details: !set.details });
	else if (e.code === "KeyO") options();
	else if (e.code === "KeyC") home = true;
	else if (e.key === "+" || e.key === "=") setZoom(zoom * 1.2);
	else if (e.key === "-") setZoom(zoom / 1.2);
	else return;
	e.preventDefault();
});
// (a click leaves the keys with the game: Space would press the same button again)
addEventListener("click", e => { if (e.detail && !document.querySelector("dialog[open]")) (document.activeElement as HTMLElement | null)?.blur(); });
addEventListener("pointerup", () => { if (!document.querySelector("dialog[open]")) (document.activeElement as HTMLElement | null)?.blur(); });
function press(id: string) {
	halt(); askedOf = "";
	if (g.over) return;
	if (id === "aim") { if (aiming && target) shoot(target); else startAim(); }
	else if (id.startsWith("t-")) { const kind = id.slice(2) as GrenadeId; if (throwing === kind) stopAim(); else if (g.p.grenades?.[kind]) takeGrenade(kind); }
	else if (id === "toss") { if (throwing || carried().length) nextGrenade(); }
	else if (id === "wait") { if (aiming) { stopAim(); hud(); } else step({ type: "wait" }); }
	else if (id === "trap") { if (throwing) shoot({ x: g.p.x, y: g.p.y }); }
	else if (id === "crane" || (id === "ride" && craneAt(g))) { if (craning) stopAim(); else startCrane(); }
	else if (id === "ride") step({ type: "lift" });
	else if (id === "aegis" || id === "surge") step({ type: "ware", id });
	else if (/^w\d$/.test(id)) {
		// (the weapon in hand aims, and once more it stops aiming)
		const i = Number(id[1]), own = aiming && !throwing && !craning;
		if (!g.p.weapons[i]) return;
		if (throwing || craning) stopAim();
		if (i !== g.p.hand) step({ type: "weapon", i }); else if (own) stopAim(); else startAim();
	}
	info(); hud();
}
// (a finger held on a button, or the right mouse button, asks what it is: then the button does nothing else)
let holding = 0, held = false;
$("slots").addEventListener("pointerdown", e => {
	const id = (e.target as HTMLElement).closest("button")?.id ?? ""; clearTimeout(holding); held = false;
	if (askedOf) { askedOf = ""; info(); }
	// (Wait held down is a rest)
	if (id === "wait" && !aiming && e.button !== 2) { holding = window.setTimeout(() => { held = true; rest(); }, 420); return; }
	if (e.pointerType === "mouse" ? e.button === 2 : true) holding = window.setTimeout(() => { held = true; askedOf = id; info(); }, e.pointerType === "mouse" ? 0 : 420);
});
for (const type of ["pointerup", "pointercancel", "pointerleave"]) $("slots").addEventListener(type, e => { if ((e as PointerEvent).pointerType !== "mouse" || type === "pointerup") clearTimeout(holding); });
$("slots").addEventListener("contextmenu", e => e.preventDefault());
$("slots").addEventListener("click", e => { if (held) { held = false; return; } const b = (e.target as HTMLElement).closest("button"); if (b) press(b.id); });
$("decks").addEventListener("click", e => {
	const t = e.target as HTMLElement, go = t.closest<HTMLElement>(".goto"), row = t.closest<HTMLElement>("[data-show]");
	if (go) { shown = null; travel(Number(go.dataset.deck)); }
	else if (row) { const d = Number(row.dataset.show); shown = d === (shown ?? g.deck) ? d === g.deck ? null : g.deck : d; log(); }
	// (a tap on the plan of this deck walks there)
	else if (t.id === "mini" && !g.over) { const b = t.getBoundingClientRect(), l = g.level, at = { x: Math.floor(((e as MouseEvent).clientX - b.left) / b.width * l.w), y: Math.floor(((e as MouseEvent).clientY - b.top) / b.height * l.h) }; if (tile(l, at.x, at.y) !== WALL && g.explored[idx(l, at.x, at.y)]) { document.body.classList.remove("log"); goTo(at); } }
});
$("facts").addEventListener("click", e => {
	const b = (e.target as HTMLElement).closest<HTMLElement>("[data-card]"); if (!b) return;
	const c = b.dataset.card as Color, f = g.facts.find(f => f.color === c)!; told2 = told2 === c ? null : c;
	// (its place unfolds: of a card you have, where its lock is; else where it should be)
	if (told2) { (g.noted ??= {})[c] = factOf(f); const to = f.have ? f.doors[0]?.deck : f.card?.deck ?? f.doors[0]?.deck; shown = to !== undefined && (to === g.deck || g.left[to] >= 0) ? to : shown; save(); }
	log();
});
$("go").onclick = () => { if (!spot) return travel(Number($("go").dataset.deck)); document.body.classList.remove("log"); goTo(spot); info(); };
$("msgs").addEventListener("click", e => {
	const page = (e.target as HTMLElement).closest<HTMLElement>(".read")?.dataset.page;
	if (page === undefined) return;
	halt(); document.body.classList.add("log"); log();
	for (const d of $("logs").querySelectorAll("details")) { d.open = d.dataset.page === page; if (d.open) d.scrollIntoView({ block: "start" }); }
});
$("logs").addEventListener("click", e => {
	const b = (e.target as HTMLElement).closest<HTMLElement>("[data-star]"); if (!b) return;
	const i = Number(b.dataset.star), page = g.logs[i]; if (page.star) delete page.star; else page.star = true;
	b.outerHTML = starOf(i); $("logs").querySelector<HTMLElement>(`[data-star="${i}"]`)?.focus(); save();
});
$("b-log").onclick = () => { shown = null; document.body.classList.toggle("log"); log(); };
$("b-in").onclick = () => setZoom(zoom * 1.2); $("b-out").onclick = () => setZoom(zoom / 1.2);
$("b-help").onclick = () => openHelp();
$("b-home").onclick = () => { home = true; };
$("info").addEventListener("click", e => { if ((e.target as HTMLElement).closest("#more")) change({ details: !set.details }); });

// ---------------------------------------------------------------- settings
/** What of it holds in this game: in a nightmare nothing marks an enemy. */
const shownAs = (): Settings => g.hard === 3 ? { ...set, rings: false, outlines: false } : set;
function change(s: Partial<Settings>) {
	set = { ...set, ...s };
	try { localStorage.setItem(SETTINGS, JSON.stringify(set)); } catch { /* private window: until the page is closed */ }
	view3d?.look(shownAs()); sound.levels(set);
	$("goal").hidden = !set.goal; info();
}
const form = $<HTMLFormElement>("options"), field = (name: string) => form.elements.namedItem(name) as HTMLInputElement | RadioNodeList;
const numbers = () => { $("tilt-now").textContent = `${set.tilt}\u00b0`; $("pace-now").textContent = ["slow", "easy", "normal", "brisk", "fast"][set.pace - 1]; for (const k of ["sound", "around", "echo", "music", "fisheye"] as const) $(k + "-now").textContent = set[k] ? String(set[k]) : "off"; };
function options() {
	const tilt = field("tilt") as HTMLInputElement;
	tilt.min = String(TILTS.min); tilt.max = String(TILTS.max); tilt.step = String(TILTS.step); tilt.value = String(set.tilt);
	(field("sharp") as RadioNodeList).value = String(set.sharp);
	{ const bad = playing && g.hard === 3; for (const k of ["rings", "outlines"]) (field(k) as HTMLInputElement).disabled = bad; $("settings").classList.toggle("nightmare", bad); }
	for (const k of ["goal", "details", "rings", "outlines", "glow", "heat", "blood", "fog", "mirror", "relief", "rim", "full"] as const) (field(k) as HTMLInputElement).checked = set[k];
	for (const k of ["sound", "around", "echo", "music", "pace", "fisheye"] as const) (field(k) as HTMLInputElement).value = String(set[k]);
	numbers(); $("o-menu").hidden = !playing;
	$<HTMLDialogElement>("settings").showModal(); $("settings").scrollTop = 0;
}
form.addEventListener("input", () => {
	change({ tilt: Number((field("tilt") as HTMLInputElement).value), sharp: Number((field("sharp") as RadioNodeList).value) as Settings["sharp"], fog: (field("fog") as HTMLInputElement).checked, blood: (field("blood") as HTMLInputElement).checked, relief: (field("relief") as HTMLInputElement).checked, rim: (field("rim") as HTMLInputElement).checked, mirror: (field("mirror") as HTMLInputElement).checked, pace: Number((field("pace") as HTMLInputElement).value), fisheye: Number((field("fisheye") as HTMLInputElement).value), goal: (field("goal") as HTMLInputElement).checked, details: (field("details") as HTMLInputElement).checked, rings: (field("rings") as HTMLInputElement).checked, outlines: (field("outlines") as HTMLInputElement).checked, glow: (field("glow") as HTMLInputElement).checked, heat: (field("heat") as HTMLInputElement).checked, sound: Number((field("sound") as HTMLInputElement).value), music: Number((field("music") as HTMLInputElement).value), echo: Number((field("echo") as HTMLInputElement).value), around: Number((field("around") as HTMLInputElement).value), full: (field("full") as HTMLInputElement).checked });
	if (set.full !== !!document.fullscreenElement) fill(set.full);
	numbers();
});
$("b-set").onclick = options;
// (while you tilt the camera the panel lets the picture through)
for (const [name, on] of [["pointerdown", true], ["pointerup", false], ["pointercancel", false]] as const) (field("tilt") as HTMLInputElement).addEventListener(name, () => $("settings").classList.toggle("peek", on));
$("o-help").onclick = () => { $<HTMLDialogElement>("settings").close(); openHelp(); };
$("o-menu").onclick = () => { $<HTMLDialogElement>("settings").close(); menu(); };
$<HTMLDialogElement>("end").addEventListener("close", e => { const d = e.target as HTMLDialogElement; outro?.stop(); outro = null; if (d.returnValue === "look") { d.returnValue = ""; return; } if (d.returnValue === "menu") menu(); else restart(); d.returnValue = ""; });

// ---------------------------------------------------------------- title
const title = $<HTMLDialogElement>("title"), sky = new Title($<HTMLCanvasElement>("sky")), HARD = ["Calm", "Normal", "Hard", "Nightmare"];
const turnTo = (view: "main" | "new" | "credits") => { title.dataset.view = view; title.querySelector<HTMLElement>(`[data-for=${view}] :is(button:not([hidden]):not(.back), input:checked)`)?.focus(); };
/** The game goes on where it is: it is saved after every turn. */
function menu() {
	halt(); stopAim(); document.body.classList.remove("log");
	const on = !g.over && (playing || !!saved), at = `${g.level.name}, turn ${g.turn}, ${g.choir ? "Choir" : HARD[g.hard ?? 1]}`;
	$("t-go").hidden = $("t-ends").hidden = !on; $("t-where").textContent = at; $("t-ends").textContent = `This ends your saved game (${at}).`;
	// (what comes after a nightmare is only told to who has got out of one)
	$("t-choir").hidden = !choirOpen(); $("t-calm").hidden = !calmOpen();
	(($<HTMLFormElement>("t-start")).elements.namedItem("hard") as RadioNodeList).value = String(set.hard === 4 && !choirOpen() ? 3 : set.hard === 0 && !calmOpen() ? 1 : set.hard);
	if (!title.open) title.showModal();
	turnTo("main"); sky.run(); sound.theme(); window.setTimeout(() => void load3d(), 2600);
}
function play() { playing = true; view3d?.look(shownAs()); title.close(); sky.stop(); sound.turnDone(g, false); hud(); save(); void load3d(); void filmed(); }
/** The end film is fetched at the beginning: whoever plays while a new version comes out would look for it where it no longer is. */
const filmed = () => import("./outro.ts").catch(() => null);
title.addEventListener("cancel", e => { e.preventDefault(); if (title.dataset.view !== "main") turnTo("main"); });
$("t-go").onclick = play;
$("t-new").onclick = () => turnTo("new"); $("t-credits").onclick = () => turnTo("credits"); $("t-set").onclick = options; $("t-help").onclick = () => openHelp();
for (const b of title.querySelectorAll<HTMLElement>(".back")) b.onclick = () => turnTo("main");
$("t-start").addEventListener("submit", e => {
	e.preventDefault();
	change({ hard: Number((($<HTMLFormElement>("t-start")).elements.namedItem("hard") as RadioNodeList).value) as Settings["hard"] });
	playing = true; restart(); play(); $<HTMLDialogElement>("intro").showModal();
});
$("version").textContent = `v${__VERSION__}`;
$("t-credit-list").innerHTML = [...CREDITS, { title: "Music", lines: TRACKS.map(t => t.by ? `${t.title}, ${t.by}` : t.title) }].map(c => `<h2>${esc(c.title)}</h2>${c.lines.map(l => `<div>${esc(l)}</div>`).join("")}`).join("");
$("reload").onclick = () => location.reload();
/** The back button of the Android app (apps/android): shuts what is open, else opens the settings. False on the title: then the app goes away. */
(window as unknown as { goBack: () => boolean }).goBack = () => {
	if (filming()) { view3d!.skip(); return true; }
	const open = [...document.querySelectorAll<HTMLDialogElement>("dialog[open]")], top = open.find(d => d !== title) ?? open[0];
	if (top?.id === "broken" || (top === title && title.dataset.view === "main")) return false;
	if (top) { if (top.dispatchEvent(new Event("cancel", { cancelable: true }))) top.close(); }
	else if (!$("b-back").hidden) $("b-back").click();
	else if (document.body.classList.contains("log")) { document.body.classList.remove("log"); log(); }
	else if (aiming) { stopAim(); hud(); }
	else options();
	return true;
};

const pointers = new Map<number, Pos>();
let start: Pos | null = null, dragged = false, pinch = 0;
/** Two fingers up or down tilt the camera: where they were, and how steep it was then. */
let fingers: { y: number; from: number; on: boolean } | null = null;
/** The tilt while it is held or on its way back; otherwise it is as set. */
let leaning: number | null = null;
let tilting: { x: number; y: number; from: number; far: boolean } | null = null, rolled = 0;
const FREE_TILT = { min: 12, max: 80 }, TILT_FROM = 14, TILT_BY = 0.22;
/** Let go past the end of a scale, the camera goes back to it. */
function settle(ms: number) {
	// (a wheel has no end to its turning: a moment after its last notch it springs back)
	if (pointers.size > 1 || tilting || performance.now() - rolled < 220) return;
	const k = 1 - Math.exp(-Math.min(100, ms) / 90), z = Math.max(ZOOMS.min, Math.min(ZOOMS.max, zoom));
	if (z !== zoom) { const next = zoom + (z - zoom) * k; setZoom(Math.abs(next - z) < 0.4 ? z : next, true); if (Math.abs(zoom - z) < 0.4) zoom = z; }
	if (leaning === null) return;
	const t = Math.max(TILTS.min, Math.min(TILTS.max, Math.round(leaning)));
	leaning += (t - leaning) * k;
	if (Math.abs(leaning - t) < 0.15) { leaning = null; if (t !== set.tilt) change({ tilt: t }); }
}
const cellAt = (e: PointerEvent | MouseEvent) => shows3d() ? view3d!.toCell(g, e.clientX, e.clientY) : { x: -1, y: -1 };
const onScreen = (p: Pos) => view3d!.toScreen(p);
/** Three quick taps on the panel that tells of something, and you see it through the hero's eyes. (Nobody is told: it is for those who try things.) */
const HIGH: Partial<Record<Actor["kind"], [middle: number, high: number]>> = { crawler: [0.18, 0.45], skitter: [0.25, 0.6], bomb: [0.22, 0.5], egg: [0.25, 0.6], cleaner: [0.25, 0.6], mender: [0.35, 0.6], camera: [0.82, 0.4], queen: [0.5, 1.1], brute: [0.5, 1.05] };
let taps: number[] = [];
function onPanel(e: PointerEvent) {
	const box = $("info"), at = pointed ?? target, b = box.getBoundingClientRect();
	if (box.hidden || !at || e.clientX < b.left || e.clientX > b.right || e.clientY < b.top || e.clientY > b.bottom) return false;
	const now = performance.now(); taps = [...taps.filter(t => now - t < 900), now];
	if (taps.length > 2 && !g.over && !same(at, g.p) && visible(g, at)) {
		const who = standing(at), [up, size] = who ? HIGH[who.kind] ?? [0.42, 0.95] : tile(g.level, at.x, at.y) === WALL ? [0.55, 0.9] : coverAt(g.level, at.x, at.y) ? [0.35, 0.9] : [0.1, 0.6];
		taps = []; halt(); view3d!.gaze(g, at, box.querySelector("b")?.textContent?.replace(/, \d+\/\d+$/, "") ?? "", up, size);
	}
	return true;
}
canvas.addEventListener("pointerdown", e => {
	if (!shows3d()) return;
	if (filming()) return view3d!.skip();
	if ((pointed || aiming) && onPanel(e)) return;
	home = false; clearTimeout(asking); if (askedOf) { askedOf = ""; info(); }
	if (pointed) { hover = pointed = null; allOfIt = false; info(); }
	// (the right button tilts the view, up and down; without a move it asks. The middle one drags it, like the left, but never clicks)
	if (e.pointerType === "mouse" && e.button === 2 && !pointers.size) { canvas.setPointerCapture(e.pointerId); tilting = { x: e.clientX, y: e.clientY, from: leaning ?? set.tilt, far: false }; return; }
	if (e.pointerType === "mouse" && (e.button > 1 || pointers.size)) return;
	if (e.button === 1) e.preventDefault();
	if (e.pointerType !== "mouse" && !pointers.size) asking = window.setTimeout(() => { if (dragged || pointers.size !== 1) return; dragged = true; hover = pointed = cellAt(e); info(); }, 450);
	canvas.setPointerCapture(e.pointerId);
	pointers.set(e.pointerId, { x: e.clientX, y: e.clientY });
	if (pointers.size === 1) { start = { x: e.clientX - pan.x, y: e.clientY - pan.y }; dragged = false; }
	else { dragged = true; const [a, b] = [...pointers.values()]; pinch = Math.hypot(a.x - b.x, a.y - b.y) / zoom; fingers = { y: (a.y + b.y) / 2, from: leaning ?? set.tilt, on: false }; }
});
canvas.addEventListener("pointermove", e => {
	if (tilting) { if (!tilting.far && Math.hypot(e.clientX - tilting.x, e.clientY - tilting.y) < 6) return; tilting.far = true; leaning = Math.max(FREE_TILT.min, Math.min(FREE_TILT.max, tilting.from + (e.clientY - tilting.y) * TILT_BY)); return; }
	if (e.pointerType === "mouse" && !pointers.size) { hover = cellAt(e); info(); return; }
	const was = pointers.get(e.pointerId);
	if (!was || !start) return;
	pointers.set(e.pointerId, { x: e.clientX, y: e.clientY });
	if (pointers.size > 1) { const [a, b] = [...pointers.values()]; setZoom(Math.hypot(a.x - b.x, a.y - b.y) / pinch, true);
		if (fingers) {
			// (a pinch is never quite level: only a clear way up or down tilts)
			const far = (a.y + b.y) / 2 - fingers.y;
			if (!fingers.on && Math.abs(far) > TILT_FROM) { fingers.on = true; fingers.y += Math.sign(far) * TILT_FROM; }
			if (fingers.on) leaning = Math.max(FREE_TILT.min, Math.min(FREE_TILT.max, fingers.from + ((a.y + b.y) / 2 - fingers.y) * TILT_BY));
		}
		return;
	}
	const next = { x: e.clientX - start.x, y: e.clientY - start.y };
	const far = Math.hypot(next.x - pan.x, next.y - pan.y);
	// (on a slow device the press can come before the first move: then it was a drag after all)
	if (pointed) { if (far < 14) return; pointed = hover = null; info(); }
	if (dragged || far > 9) { clearTimeout(asking); dragged = true; pan = next; }
});
canvas.addEventListener("pointerleave", () => { if (pointed) return; hover = null; info(); });
canvas.addEventListener("pointercancel", e => { tilting = null; clearTimeout(asking); pointers.delete(e.pointerId); dragged = true; });
canvas.addEventListener("pointerup", e => {
	if (tilting) { if (e.button === 2) { const far = tilting.far; tilting = null; if (!far) { allOfIt = true; pointed = cellAt(e); info(); } } return; }
	const click = pointers.size === 1 && !dragged;
	pointers.delete(e.pointerId); clearTimeout(asking);
	// (one finger of two is up: the other goes on from here)
	const rest = [...pointers.values()][0]; if (rest) start = { x: rest.x - pan.x, y: rest.y - pan.y };
	if (!click || e.button) return;
	// (a tap on an arrow brings that foe and you into the picture)
	const mark = marks.find(m => Math.hypot(m.at.x - e.clientX, m.at.y - e.clientY) < 26), whom = mark && g.level.actors.find(a => a.id === mark.id);
	if (whom) { const v = view(), s = onScreen(whom), me = onScreen(g.p), cx = (v.left + innerWidth - v.right) / 2, cy = (v.top + innerHeight - v.bottom) / 2; pan = { x: pan.x + cx - (s.x + me.x) / 2, y: pan.y + cy - (s.y + me.y) / 2 }; return; }
	if (g.over) return;
	const at = cellAt(e), l = g.level, foe = inside(l, at.x, at.y) && visible(g, at) ? standing(at) : undefined;
	document.body.classList.remove("log");
	if (walking.length || resting) return halt();
	if (!inside(l, at.x, at.y)) return;
	if (aiming) { if (same(at, g.p) && !throwing && !craning) stopAim(); else if (target && same(target, at)) shoot(at); else if (!throwing && !craning && bare(at)) { strides(1, null); step({ type: "move", dx: at.x - g.p.x, dy: at.y - g.p.y }); pace = RUN; return; } else { target = at; info(); } hud(); }
	else if (foe && !foe.still && foe.kind !== "cleaner" && !byHand(foe)) { if (e.pointerType === "mouse") shoot(foe); else startAim(foe); }
	else if (same(at, g.p)) press("wait");
	else if ((tile(l, at.x, at.y) !== WALL || leverAt(l, at)) && g.explored[idx(l, at.x, at.y)]) { goTo(at); info(); }
});
canvas.addEventListener("contextmenu", e => { e.preventDefault(); });
canvas.addEventListener("wheel", e => { e.preventDefault(); rolled = performance.now(); setZoom(zoom * (e.deltaY < 0 ? 1.12 : 1 / 1.12), true); }, { passive: false });

// ---------------------------------------------------------------- picture
function view(): View {
	// (the height of the words is always the same there: the picture must not jump)
	if (lying.matches) { const words = 56; return { zoom, pan, tilt: leaning ?? set.tilt, left: 0, right: $("bottom").offsetWidth, top: 30, bottom: words * 0.6, names: [$("top").offsetHeight, innerHeight - words] }; }
	return { zoom, pan, tilt: leaning ?? set.tilt, left: 0, right: small.matches ? 0 : 290, top: 50, bottom: $("bottom").offsetHeight * 0.8, names: [$("top").offsetHeight, innerHeight - $("bottom").offsetHeight] };
}
// (for a while, until it is known what is slow on which phone: speed.ts)
const speed = new Speed($("b-fps"), () => ({ version: __VERSION__, game: g, settings: set, zoom, engine: view3d?.stats ?? {} }));
let dpr = 0, then = 0;
let view3d: View3D | null = null, loading = false;
/** The picture stands: until then the page says that it loads. */
const shows3d = () => !!view3d?.ready(g);
/** The film at a lift is on: any key or tap skips it, and does nothing else. */
const filming = () => !!view3d?.playing && !document.querySelector("dialog[open]");
const parts = () => import("./view3d/index.tsx"), broken = () => { const d = $<HTMLDialogElement>("broken"); if (!d.open) d.showModal(); };
async function load3d() {
	if (view3d || loading) return;
	loading = true;
	try { view3d = (await parts()).mount($("stage"), broken, () => sound.stride(g)); view3d.look(shownAs()); }
	catch (e) { console.error("3D view:", e); broken(); }
	loading = false;
}
function frame(now: number) {
	requestAnimationFrame(frame);
	speed.tick(now);
	const r = Math.min(devicePixelRatio || 1, 2), w = Math.round(innerWidth * r), h = Math.round(innerHeight * r);
	if (canvas.width !== w || canvas.height !== h || dpr !== r) { canvas.width = w; canvas.height = h; dpr = r; }
	if (home) { const k = Math.exp(-Math.min(100, now - then) / 110); pan = { x: pan.x * k, y: pan.y * k }; if (Math.hypot(pan.x, pan.y) < 0.5) { pan = { x: 0, y: 0 }; home = false; } }
	settle(now - then); then = now;
	// (behind the title the picture is made ready, and then rests)
	view3d?.show(!title.open || !shows3d()); if (title.open && view3d && !shows3d()) view3d.update(g, view());
	if (title.open || $("end").classList.contains("won") && $<HTMLDialogElement>("end").open) return;
	$("b-home").hidden = home || Math.hypot(pan.x, pan.y) < zoom / 2;
	const v = view(), at = g.over ? null : aiming ? target : hover, foe = at && inside(g.level, at.x, at.y) && visible(g, at) && standing(at);
	const o: Overlay = { at, aiming, route, shot: craning && target ? hoist(g, target) : throwing && target ? toss(g, throwing, target) : at && !walking.length && (aiming || (foe && !foe.ally)) ? aim(g, at) : null };
	if (view3d) { view3d.update(g, v); document.body.classList.toggle("film", filming()); document.body.classList.toggle("drawn", shows3d()); }
	if (shows3d()) { view3d!.draw(ctx, r, g, o, now); return arrows(r, now); }
	ctx.setTransform(1, 0, 0, 1, 0, 0); ctx.fillStyle = "#05070b"; ctx.fillRect(0, 0, w, h);
	ctx.fillStyle = `rgb(255 154 60 / ${0.55 + 0.35 * Math.sin(now / 420)})`; ctx.font = `600 ${17 * r}px system-ui, sans-serif`; ctx.textAlign = "center"; ctx.textBaseline = "middle"; ctx.fillText("Loading the deck", w / 2, h / 2);
}
/** Over the picture: where the foes are that it does not show. */
function arrows(r: number, now: number) {
	if (filming() || g.over) { marks = []; return; }
	const side = small.matches ? 8 : 0, free = { left: 4, top: $("top").offsetHeight + 4, right: innerWidth - view().right - side, bottom: lying.matches ? innerHeight - 60 : $("bars").getBoundingClientRect().top - 4 };
	if (!shownAs().rings) { marks = []; return; }
	marks = drawMarkers(ctx, r, threats(g).map(t => ({ id: t.id, name: nameOf(t), far: steps(t, g.p), at: onScreen(t), color: t.kind === "camera" ? "#ffdc5a" : "#ff5a3c", since: performance.now() - (noticed.get(t.id) ?? -1e9) })), free, now);
}
hud(); requestAnimationFrame(frame);
// (a seed in the address goes right into that game: for tests)
if (asked || trial) play(); else { menu(); void parts().catch(() => { /* it is asked for again, and then it tells */ }); }
small.addEventListener("change", hud); lying.addEventListener("change", hud);
// for tests and tinkering in the console
Object.assign(window, { voidrogue: { get game() { return g; }, step, goTo, travel, view, startAim, get view3d() { return shows3d() ? view3d : null; }, nextGrenade } });
