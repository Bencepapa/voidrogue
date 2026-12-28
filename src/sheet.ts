import { AT, SIZE } from "./view3d/atlas.ts";

/** The drawn pictures, for what is painted on a canvas. They are loaded once somebody asks for them. */
const waiting: (() => void)[] = []; let sheet: HTMLImageElement | null = null;
/** Paints one in the middle; false while they are not there yet. */
export function drawArt(c: CanvasRenderingContext2D, name: string, size: number): boolean {
	if (!sheet?.complete || !sheet.naturalWidth || !AT[name]) return false;
	const [x, y, w, h] = AT[name], k = size / Math.max(w, h); c.drawImage(sheet, x, y, w, h, -w * k / 2, -h * k / 2, w * k, h * k);
	return true;
}
/** Calls `then` when they have come, or not at all if they are there. */
export function whenDrawn(then: () => void) {
	if (!sheet) { sheet = new Image(); sheet.onload = () => { for (const f of waiting.splice(0)) f(); }; sheet.src = `${import.meta.env.BASE_URL}art/color.png`; }
	if (!sheet.complete || !sheet.naturalWidth) waiting.push(then);
}
/** One of them as the background of an element of `px` by `px`. */
export function iconStyle(name: string, px: number): string {
	const [x, y, w, h] = AT[name], k = px / Math.max(w, h);
	return `width:${px}px;height:${px}px;background:url(${import.meta.env.BASE_URL}art/color.png) ${-x * k + (px - w * k) / 2}px ${-y * k + (px - h * k) / 2}px / ${SIZE[0] * k}px ${SIZE[1] * k}px`;
}
