import assert from "node:assert/strict";
import { test } from "node:test";
import { Cut } from "../src/view3d/cut.ts";

test("the lift film goes down, dark, and up again, without a jump", () => {
	const c = new Cut("leave", 1);
	assert.equal(c.height, 1); assert.equal(c.dark, 0);
	let last = c.height, n = 0;
	const run = (until: () => boolean, up: boolean) => { while (!until()) { c.step(1 / 60); assert.ok(up ? c.height > last - 1e-9 : c.height < last + 1e-9); assert.ok(Math.abs(c.height - last) < 0.03); last = c.height; assert.ok(++n < 1000); } };
	run(() => c.left, false);
	assert.equal(c.height, 0); assert.equal(c.dark, 1);
	c.go("load", 2); c.step(5); assert.equal(c.height, 0); assert.equal(c.dark, 1); assert.equal(c.done, false);
	c.go("arrive"); assert.equal(c.yaw, 2); assert.equal(c.dark, 1);
	run(() => c.done, true);
	assert.equal(c.height, 1); assert.equal(c.dark, 0);
});
test("it can be skipped, and has no flight for those who want less motion", () => {
	const c = new Cut("leave", 0); c.skip(); assert.ok(c.left);
	c.go("load"); c.skip(); assert.equal(c.done, false, "the deck has to be built");
	c.go("arrive"); c.skip(); assert.ok(c.done);
	const calm = new Cut("leave", 0, false, true); for (let i = 0; i < 10; i++) calm.step(0.1); assert.equal(calm.height, 1);
});
