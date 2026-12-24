import { act, aim, hitOnPlayer, label, newGame, objective, threats, visible, weaponDamage } from "./core/game.ts";
import { COLOR_HEX } from "./core/gen.ts";
import { actorAt, coverAt, doorAt, idx, inside, path, same, steps, tile } from "./core/grid.ts";
import { ENEMIES, WARES, WEAPONS } from "./core/text.ts";
import { WALL, type Action, type Game, type Pos } from "./core/types.ts";
import { addEvents, draw, drawMini, toCell, type Overlay, type View } from "./render.ts";
import type { View3D } from "./view3d/index.tsx";

const $ = <T extends HTMLElement>(id: string) => document.getElementById(id) as T;
const SAVE = "voidrogue.save.1", canvas = $<HTMLCanvasElement>("map"), ctx = canvas.getContext("2d")!;
const small = matchMedia("(max-width: 820px)");
const esc = (s: string) => s.replace(/[&<>"]/g, m => `&#${m.charCodeAt(0)};`);

function load(): Game | null { try { const g = JSON.parse(localStorage.getItem(SAVE) ?? "null") as Game | null; return g && !g.over ? { ...g, events: [] } : null; } catch { return null; } }
function save() { try { if (g.over) localStorage.removeItem(SAVE); else localStorage.setItem(SAVE, JSON.stringify(g)); } catch { /* private window: play on without a save */ } }
const asked = Number(new URLSearchParams(location.search).get("seed")), fresh = () => newGame(Math.floor(Math.random() * 1e9) + 1);
const saved = asked ? null : load();
let g = asked ? newGame(asked) : saved ?? fresh();

let zoom = small.matches ? 30 : 40, pan: Pos = { x: 0, y: 0 }, hover: Pos | null = null, aiming = false, target: Pos | null = null, route: Pos[] = [], walking: Pos[] = [], timer = 0;

// ---------------------------------------------------------------- turns
function step(a: Action): boolean {
	const seen = new Set(threats(g).map(t => t.id)), hp = g.p.hp + g.p.shield, last = g.msgs[g.msgs.length - 1];
	const used = act(g, a);
	addEvents(g.events, performance.now());
	pan = { x: 0, y: 0 };
	if (aiming && target && !(visible(g, target) && (actorAt(g.level, target.x, target.y) || coverAt(g.level, target.x, target.y)))) stopAim();
	hud();
	info();
	save();
	if (g.over) setTimeout(end, g.over === "won" && shows3d() ? 2800 : 900);
	// walking stops for anything new
	return used && !g.over && g.p.hp + g.p.shield >= hp && threats(g).every(t => seen.has(t.id)) && g.msgs[g.msgs.length - 1] === last;
}
function halt() { clearTimeout(timer); walking = []; route = []; }
function walk() {
	const n = walking.shift();
	if (!n) return halt();
	route = walking;
	if (step({ type: "move", dx: n.x - g.p.x, dy: n.y - g.p.y }) && walking.length) timer = window.setTimeout(walk, 75); else halt();
}
function goTo(to: Pos) {
	halt();
	const l = g.level, blocked = (x: number, y: number) => !!coverAt(l, x, y) || same(l.terminal, { x, y }) || (visible(g, { x, y }) && !!actorAt(l, x, y));
	if (steps(g.p, to) === 1) { step({ type: "move", dx: to.x - g.p.x, dy: to.y - g.p.y }); return; }
	walking = path(l, g.p, to, (x, y) => !!g.explored[idx(l, x, y)] && !blocked(x, y) && !(doorAt(l, x, y)?.lock && !g.p.cards.includes(doorAt(l, x, y)!.lock!)));
	walk();
}
const clear = () => { target = null; };
function stopAim() { aiming = false; clear(); info(); }
function targets() { return threats(g).filter(t => aim(g, t).ok).sort((a, b) => Number(a.kind === "camera") - Number(b.kind === "camera") || steps(a, g.p) - steps(b, g.p)); }
function startAim(at?: Pos) { halt(); aiming = true; const t = at ?? targets()[0] ?? threats(g)[0] ?? g.p; target = { x: t.x, y: t.y }; info(); hud(); }
function nextTarget() { const all = targets(); if (!all.length) return; const i = all.findIndex(t => target && same(t, target)); target = { x: all[(i + 1) % all.length].x, y: all[(i + 1) % all.length].y }; info(); }
function shoot(at: Pos) { halt(); step({ type: "fire", x: at.x, y: at.y }); info(); }

// ---------------------------------------------------------------- panels
function hud() {
	const p = g.p, l = g.level, goal = objective(g);
	$("deck").innerHTML = `Deck ${g.deck + 1} of 3: <b>${esc(l.name)}</b>${g.alarm ? ` <span class="alarm">ALARM ${g.alarm}</span>` : ""}`;
	$("goal").textContent = goal.text; $("goal").style.color = goal.color ? COLOR_HEX[goal.color] : "#ffc65c";
	const bar = (name: string, v: number, max: number, color: string, note = "") => `<div class="bar" style="--v:${100 * v / max}%;--c:${color}">${name} ${v}/${max}${note}<i></i></div>`;
	$("bars").innerHTML = bar("Health", p.hp, p.maxHp, p.hp < 18 ? "#ff4d5e" : "#6fdc8c") + bar("Shield", p.shield, p.maxShield, "#62c4ff", p.shield < p.maxShield && p.calm < 6 ? ` (${6 - p.calm})` : "") + bar("Energy", p.energy, p.maxEnergy, "#d59bff");
	const n = small.matches ? 3 : 6, first = g.msgs.findLastIndex(m => m.turn < g.turn - 1);
	$("msgs").innerHTML = g.msgs.map((m, i) => `<div class="${m.tone}${i <= first ? " old" : ""}">${esc(m.text)}</div>`).slice(-n).join("");
	const active = document.activeElement?.id;
	$("slots").innerHTML = p.weapons.map((w, i) => `<button id="w${i}" aria-pressed="${i === p.hand}" title="${esc(WEAPONS[w.id].help)}">${i + 1} ${label(w)}<small>${weaponDamage(w)} dmg${WEAPONS[w.id].max ? `, ${w.ammo}/${WEAPONS[w.id].max}` : ""}${w.id === "laser" && p.calmLaser ? ` (+1 in ${p.calmLaser})` : ""}</small></button>`).join("")
		+ p.wares.map(id => `<button id="${id}" aria-pressed="${p.on === id}" title="${esc(WARES[id].help)}">${id === "aegis" ? "Q" : "E"} ${WARES[id].name}<small>${id === "aegis" ? "shield loss 1/2" : g.half ? "1 more action" : "2 actions a turn"}</small></button>`).join("")
		+ `<button id="aim" aria-pressed="${aiming}">F ${aiming ? "Fire" : "Aim"}<small>${aiming ? "Esc: cancel" : "any cell"}</small></button><button id="wait">Wait<small>Space</small></button>`;
	if (active) document.getElementById(active)?.focus();
	$("facts").innerHTML = g.facts.map(f => `<div class="fact${f.opened ? " done" : ""}" style="--c:${COLOR_HEX[f.color]}"><b>${f.color === "red" ? "&#9650; Red" : "&#9679; Blue"} card</b>: ${f.opened ? "used, lock open" : f.have ? "you have it" : f.card ? "in " + esc(f.card) : "place unknown"}<br><b>Door</b>: ${f.door ? "at " + esc(f.door) : "not found yet"}</div>`).join("");
	$("logs").innerHTML = g.logs.length ? g.logs.map((e, i) => `<details class="log"${i === g.logs.length - 1 ? " open" : ""}><summary>${esc(e.title)}, ${esc(e.deck)}</summary><p>${esc(e.text)}</p></details>`).reverse().join("") : `<p style="color:var(--dim)">None yet. Look for the pale glowing pages.</p>`;
	drawMini($<HTMLCanvasElement>("mini"), g);
}
function info() {
	const at = aiming ? target : hover, l = g.level, box = $("info");
	box.hidden = true;
	if (!at || !inside(l, at.x, at.y) || !g.explored[idx(l, at.x, at.y)]) return;
	const a = visible(g, at) ? actorAt(l, at.x, at.y) : undefined, c = coverAt(l, at.x, at.y), it = l.items.find(i => same(i, at)), d = doorAt(l, at.x, at.y);
	const show = (title: string, ...lines: string[]) => { box.innerHTML = `<b>${esc(title)}</b>` + lines.filter(Boolean).join(""); box.hidden = false; };
	const p = (text: string, cls = "") => `<p class="${cls}">${esc(text)}</p>`;
	if (a) {
		const def = ENEMIES[a.kind], s = aim(g, a), mine = s.hits.find(h => h.a === a), shots = a.kind === "turret" ? "3x" : "";
		const hit = def.dmg ? hitOnPlayer(g, a, def.dmg, a.kind === "skitter" || a.kind === "brute") : null, state = { idle: "Has not noticed you", hunt: "Hunting you", aim: "AIMING: shoots next turn", move: "Changing place", cool: "Cooling: cannot shoot or turn", off: "Switched off" }[a.state];
		show(`${def.name}, ${a.hp}/${a.max}`, p(state, "dim"), mine && s.ok ? p(`Your ${WEAPONS[g.p.weapons[g.p.hand].id].name.toLowerCase()}: ${mine.dmg}${mine.why.length ? " (" + mine.why.join(", ") + ")" : ""}`, "hit") : s.why ? p(s.why, "dim") : "",
			hit ? p(`Its hit on you: ${shots}${hit.dmg}${hit.why.length ? " (" + hit.why.join(", ") + ")" : ""}`, "in") : "", p(def.help));
	} else if (c) show(`${{ crate: "Crate", barrier: "Barrier", barrel: "Fuel barrel" }[c.kind]}, ${c.hp}/${c.max}`, p(c.kind === "barrel" ? "Explodes when shot: 28 damage to everything near, 20 to you." : `Beside you, it takes half of each hit. Holds about ${Math.ceil(c.hp / 18)} more turret burst${c.hp > 18 ? "s" : ""}.`));
	else if (it) show(it.kind === "card" ? `${it.color === "red" ? "Red" : "Blue"} card` : it.kind === "weapon" ? WEAPONS[it.id].name + (it.mk > 1 ? " Mk II" : "") : it.kind === "ware" ? `Wetware: ${WARES[it.id].name}` : { med: "Medkit", shells: "Shotgun shells", cell: "Power cell", log: "Log" }[it.kind],
		p(it.kind === "weapon" ? WEAPONS[it.id].help : it.kind === "ware" ? WARES[it.id].help : it.kind === "med" ? "Health +20." : it.kind === "cell" ? "Fills shield and energy." : it.kind === "shells" ? "4 shells." : it.kind === "log" ? "Someone wrote something down." : `Opens the ${it.color} door.`));
	else if (d?.lock) show(`Locked door`, p(`Needs the ${d.lock} card.`));
	else if (same(at, l.exit)) show(`Lift to ${l.next}`);
	else if (same(at, l.terminal)) show("Camera console", p(l.terminal.used ? "Dead. The cameras are off." : "Walk into it to switch off every camera on this deck."));
}
function end() {
	const dlg = $<HTMLDialogElement>("end");
	if (!g.over || dlg.open) return;
	$("end-title").textContent = g.over === "won" ? "You got out" : "You died";
	$("end-text").textContent = g.over === "won" ? `The lifeboat falls away from the station after ${g.turn} turns and ${g.kills} kills. Behind your eyes, the hum goes on. Somebody signed for your implant too.` : `${g.killer} killed you on ${g.level.name}, after ${g.turn} turns and ${g.kills} kills. ${g.msgs.filter(m => m.tone === "bad").at(-2)?.text ?? ""}`;
	dlg.showModal();
}
function restart() { halt(); stopAim(); hover = null; g = fresh(); addEvents(g.events, performance.now()); hud(); save(); }

// ---------------------------------------------------------------- input
const MOVES: Record<string, [number, number]> = {
	ArrowUp: [0, -1], ArrowDown: [0, 1], ArrowLeft: [-1, 0], ArrowRight: [1, 0], KeyW: [0, -1], KeyS: [0, 1], KeyA: [-1, 0], KeyD: [1, 0],
	Numpad8: [0, -1], Numpad2: [0, 1], Numpad4: [-1, 0], Numpad6: [1, 0], Numpad7: [-1, -1], Numpad9: [1, -1], Numpad1: [-1, 1], Numpad3: [1, 1],
};
const setZoom = (z: number) => { zoom = Math.max(18, Math.min(72, Math.round(z))); };
addEventListener("keydown", e => {
	if (filming()) { if (!e.repeat) view3d!.skip(); return e.preventDefault(); }
	if (document.querySelector("dialog[open]") || e.ctrlKey || e.metaKey || e.altKey) return;
	if ((e.code === "Space" || e.code === "Enter") && (e.target as HTMLElement).closest?.("button, summary")) return;
	const m = MOVES[e.code], slot = /^Digit([1-3])$/.exec(e.code);
	if (m) { if (aiming && target) { const t = { x: target.x + m[0], y: target.y + m[1] }; if (inside(g.level, t.x, t.y)) target = t; info(); } else { halt(); step({ type: "move", dx: m[0], dy: m[1] }); info(); } }
	else if (slot) press("w" + (Number(slot[1]) - 1));
	else if (e.code === "KeyF" || (e.code === "Enter" && aiming)) press("aim");
	else if (e.code === "Tab" && aiming) nextTarget();
	else if (e.code === "Escape") { halt(); stopAim(); hud(); }
	else if (e.code === "Space" || e.code === "Period" || e.code === "Numpad5") press("wait");
	else if (e.code === "KeyQ") press("aegis");
	else if (e.code === "KeyE") press("surge");
	else if (e.code === "KeyV") toggle3d();
	else if (e.code === "KeyL") document.body.classList.toggle("log");
	else if (e.code === "KeyH" || e.key === "?") $<HTMLDialogElement>("help").showModal();
	else if (e.key === "+" || e.key === "=") setZoom(zoom * 1.2);
	else if (e.key === "-") setZoom(zoom / 1.2);
	else return;
	e.preventDefault();
});
function press(id: string) {
	halt();
	if (id === "aim") { if (aiming && target) shoot(target); else startAim(); }
	else if (id === "wait") step({ type: "wait" });
	else if (id === "aegis" || id === "surge") step({ type: "ware", id });
	else if (/^w\d$/.test(id)) step({ type: "weapon", i: Number(id[1]) });
	info(); hud();
}
$("slots").addEventListener("click", e => { const b = (e.target as HTMLElement).closest("button"); if (b) press(b.id); });
$("b-log").onclick = () => document.body.classList.toggle("log");
$("b-in").onclick = () => setZoom(zoom * 1.2); $("b-out").onclick = () => setZoom(zoom / 1.2);
$("b-help").onclick = () => $<HTMLDialogElement>("help").showModal();
$<HTMLDialogElement>("help").addEventListener("close", e => { const d = e.target as HTMLDialogElement; if (d.returnValue === "new") restart(); d.returnValue = ""; });
$<HTMLDialogElement>("end").addEventListener("close", restart);

const pointers = new Map<number, Pos>();
let start: Pos | null = null, dragged = false, pinch = 0;
const cellAt = (e: PointerEvent | MouseEvent) => shows3d() ? view3d!.toCell(g, e.clientX, e.clientY) : toCell(view(), innerWidth, innerHeight, e.clientX, e.clientY);
canvas.addEventListener("pointerdown", e => {
	if (filming()) return view3d!.skip();
	canvas.setPointerCapture(e.pointerId);
	pointers.set(e.pointerId, { x: e.clientX, y: e.clientY });
	if (pointers.size === 1) { start = { x: e.clientX - pan.x, y: e.clientY - pan.y }; dragged = false; }
	else { dragged = true; const [a, b] = [...pointers.values()]; pinch = Math.hypot(a.x - b.x, a.y - b.y) / zoom; }
});
canvas.addEventListener("pointermove", e => {
	if (e.pointerType === "mouse" && !pointers.size) { hover = cellAt(e); info(); return; }
	const was = pointers.get(e.pointerId);
	if (!was || !start) return;
	pointers.set(e.pointerId, { x: e.clientX, y: e.clientY });
	if (pointers.size > 1) { const [a, b] = [...pointers.values()]; setZoom(Math.hypot(a.x - b.x, a.y - b.y) / pinch); return; }
	const next = { x: e.clientX - start.x, y: e.clientY - start.y };
	if (dragged || Math.hypot(next.x - pan.x, next.y - pan.y) > 9) { dragged = true; pan = next; }
});
canvas.addEventListener("pointerleave", () => { hover = null; info(); });
canvas.addEventListener("pointercancel", e => { pointers.delete(e.pointerId); dragged = true; });
canvas.addEventListener("pointerup", e => {
	const click = pointers.size === 1 && !dragged;
	pointers.delete(e.pointerId);
	if (!click || e.button) return;
	const at = cellAt(e), l = g.level, foe = inside(l, at.x, at.y) && visible(g, at) ? actorAt(l, at.x, at.y) : undefined;
	document.body.classList.remove("log");
	if (walking.length) return halt();
	if (!inside(l, at.x, at.y)) return;
	if (aiming) { if (same(at, g.p)) stopAim(); else if (target && same(target, at)) shoot(at); else { target = at; info(); } hud(); }
	else if (foe) { if (e.pointerType === "mouse") shoot(foe); else startAim(foe); }
	else if (same(at, g.p)) press("wait");
	else if (tile(l, at.x, at.y) !== WALL && g.explored[idx(l, at.x, at.y)]) { goTo(at); info(); }
});
canvas.addEventListener("contextmenu", e => { e.preventDefault(); if (!filming() && (e as PointerEvent).pointerType !== "touch") shoot(cellAt(e)); });
canvas.addEventListener("wheel", e => { e.preventDefault(); setZoom(zoom * (e.deltaY < 0 ? 1.12 : 1 / 1.12)); }, { passive: false });

// ---------------------------------------------------------------- picture
function view(): View { return { zoom, pan, left: 0, right: small.matches ? 0 : 290, top: 50, bottom: $("bottom").offsetHeight * 0.8 }; }
let dpr = 0;
// The 3D view (?view=3d) is loaded only when asked for. Until it has a deck on screen, or if it fails, the 2D one is drawn.
let want3d = new URLSearchParams(location.search).get("view") === "3d", view3d: View3D | null = null, loading = false;
const shows3d = () => want3d && !!view3d?.ready(g);
/** The film at a lift is on: any key or tap skips it, and does nothing else. */
const filming = () => want3d && !!view3d?.playing && !document.querySelector("dialog[open]");
async function load3d() {
	if (view3d || loading) return;
	loading = true;
	try { view3d = (await import("./view3d/index.tsx")).mount($("stage"), () => { want3d = false; button3d(); }); }
	catch (e) { console.error("3D view:", e); want3d = false; button3d(); }
	loading = false;
}
function button3d() { const b = $("b-3d"); b.textContent = want3d ? "2D" : "3D"; b.title = `Switch to the ${want3d ? "flat" : "3D"} view (V)`; }
function toggle3d() {
	want3d = !want3d; button3d();
	const url = new URL(location.href);
	if (want3d) url.searchParams.set("view", "3d"); else url.searchParams.delete("view");
	history.replaceState(null, "", url);
	if (want3d) void load3d();
}
$("b-3d").onclick = toggle3d;
button3d();
if (want3d) void load3d();
function frame(now: number) {
	requestAnimationFrame(frame);
	const r = Math.min(devicePixelRatio || 1, 2), w = Math.round(innerWidth * r), h = Math.round(innerHeight * r);
	if (canvas.width !== w || canvas.height !== h || dpr !== r) { canvas.width = w; canvas.height = h; dpr = r; }
	const v = view(), at = aiming ? target : hover, foe = at && inside(g.level, at.x, at.y) && visible(g, at) && actorAt(g.level, at.x, at.y);
	const o: Overlay = { at, aiming, route, shot: at && !walking.length && (aiming || foe) ? aim(g, at) : null };
	if (view3d) {
		view3d.show(want3d);
		if (want3d) view3d.update(g, v);
		document.body.classList.toggle("film", filming());
	}
	if (shows3d()) return view3d!.draw(ctx, r, g, o, now);
	draw(ctx, w, h, g, { zoom: v.zoom * r, pan: { x: pan.x * r, y: pan.y * r }, left: v.left * r, right: v.right * r, top: v.top * r, bottom: v.bottom * r }, o, now);
}
hud(); save(); requestAnimationFrame(frame);
if (!saved) $<HTMLDialogElement>("help").showModal();
small.addEventListener("change", hud);
// for tests and tinkering in the console
Object.assign(window, { voidrogue: { get game() { return g; }, step, goTo, view, startAim, get view3d() { return shows3d() ? view3d : null; } } });
