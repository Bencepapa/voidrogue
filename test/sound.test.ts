import assert from "node:assert/strict";
import { existsSync, readFileSync } from "node:fs";
import { test } from "node:test";
import { act, newGame } from "../src/core/game.ts";
import { heard, NAMES, soundOf } from "../src/sound.ts";
import { DECKS } from "../src/core/text.ts";

const root = new URL("../", import.meta.url);

test("near is louder than far, walls make it dull, and the side is right", () => {
	const p = { x: 10, y: 10 }, near = heard(p, { x: 11, y: 10 }, true)!, far = heard(p, { x: 18, y: 10 }, true)!, wall = heard(p, { x: 18, y: 10 }, false)!;
	assert.ok(near.gain > far.gain && far.gain > wall.gain && wall.dull && !far.dull);
	assert.ok(far.pan > near.pan && heard(p, { x: 2, y: 10 }, true)!.pan < 0);
	assert.equal(heard(p, { x: 40, y: 10 }, true), null);
});
test("every event of the rules has a sound that exists", () => {
	const cues = /type Cue = ([^;]+);/.exec(readFileSync(new URL("src/core/types.ts", root), "utf8"))![1].match(/\w+/g)!;
	for (const c of cues) assert.ok(NAMES.includes(c), c);
	const source = readFileSync(new URL("src/sound.ts", root), "utf8");
	for (const n of NAMES) assert.match(source, new RegExp(`case "${n}":`), n);
	const g = newGame(4);
	for (let i = 0; i < 60 && !g.over; i++) { act(g, i % 3 ? { type: "move", dx: (i >> 2) % 3 - 1, dy: (i >> 1) % 3 - 1 } : { type: "fire", x: g.p.x + 3, y: g.p.y }); for (const ev of g.events) { const s = soundOf(ev, g.p); if (s) assert.ok(NAMES.includes(s.name), s.name); } }
});
test("each deck has its music", () => {
	const names = /MUSIC = \[([^\]]+)\]/.exec(readFileSync(new URL("src/sound.ts", root), "utf8"))![1].match(/\w+/g)!;
	assert.equal(names.length, DECKS.length);
	for (const n of [...names, "step", "door"]) assert.ok(existsSync(new URL(`public/sounds/${n}.mp3`, root)), n);
});
