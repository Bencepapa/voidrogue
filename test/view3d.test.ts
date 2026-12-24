import assert from "node:assert/strict";
import { existsSync, readFileSync } from "node:fs";
import { test } from "node:test";
import { newGame, visible } from "../src/core/game.ts";
import { makeLevel, makeRng } from "../src/core/gen.ts";
import { sees, tile } from "../src/core/grid.ts";
import { DOOR, WALL } from "../src/core/types.ts";
import { lamps, REMEMBERED, revealOf, toMapFile } from "../src/view3d/level.ts";

const root = new URL("../", import.meta.url), engine = existsSync(new URL("engine/src/game/mapFormat.ts", root));

test("every floor cell has a lamp in sight", () => {
	for (let seed = 1; seed <= 60; seed++) {
		const l = makeLevel(makeRng(seed), seed % 3), all = lamps(l);
		for (let y = 0; y < l.h; y++) for (let x = 0; x < l.w; x++)
			if (tile(l, x, y) !== WALL && tile(l, x, y) !== DOOR) assert.ok(all.some(o => sees(l, o, { x, y })), `dark at ${x},${y}, seed ${seed}`);
	}
});

test("the light mask follows what was seen", () => {
	const g = newGame(3), i = g.level.actors.map(a => a.y * g.level.w + a.x).find(n => !g.explored[n])!;
	assert.equal(revealOf(g).levels[i], 0);
	g.explored[i] = 1;
	assert.equal(revealOf(g).levels[i], REMEMBERED);
	assert.ok(visible(g, g.p));
	assert.equal(revealOf(g).levels[g.p.y * g.level.w + g.p.x], 255);
});

test("the engine reads 300 decks as they are", { skip: !engine && "no engine: git submodule update --init" }, async () => {
	const { createServer } = await import("vite");
	const server = await createServer({ root: root.pathname, configFile: false, appType: "custom", logLevel: "error", server: { middlewareMode: true, hmr: false, ws: false }, optimizeDeps: { noDiscovery: true } });
	try {
		const { parseMap } = await server.ssrLoadModule("/engine/src/game/mapFormat.ts");
		for (let seed = 1; seed <= 300; seed++) {
			const l = makeLevel(makeRng(seed), seed % 3), m = parseMap("t", toMapFile(l, seed % 3));
			assert.equal(m.doors.length, l.doors.length, `doors, seed ${seed}`);
			assert.equal(m.props?.length ?? 0, l.cover.filter(c => c.kind === "crate").length, `crates, seed ${seed}`);
			for (let y = 0; y < l.h; y++) for (let x = 0; x < l.w; x++) assert.equal(m.cells[y][x] === "wall", tile(l, x, y) === WALL, `cell ${x},${y}, seed ${seed}`);
		}
	} finally { await server.close(); }
});

test("the listed engine pictures exist", { skip: !engine }, () => {
	for (const name of readFileSync(new URL("engine-files.txt", root), "utf8").split("\n").filter(s => s && !s.startsWith("#"))) assert.ok(existsSync(new URL("engine/public/" + name, root)), name);
});
