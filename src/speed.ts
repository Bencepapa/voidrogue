import type { Game } from "./core/types.ts";
import type { Settings } from "./settings.ts";

interface Now { version: string; game: Game; settings: Settings; zoom: number; /** ViewportStats of the engine */ engine: object }
/** How many frames a second: on a button that copies all that may explain it. For testing only. */
export class Speed {
	private frames: number[] = [];
	private last = 0; private shown = 0; private said = 0;
	constructor(button: HTMLElement, now: () => Now) { this.button = button; this.now = now; button.onclick = () => void this.copy(); }
	private readonly button: HTMLElement;
	private readonly now: () => Now;
	private gl: WebGL2RenderingContext | null = null;
	/** what the graphics card was asked for in this frame, and in the last whole one */
	private count = { calls: 0, triangles: 0, targets: 0 }; private frame = { ...this.count };
	/** (the engine's own numbers are those of its last pass only) */
	private watch() {
		const gl = document.querySelector<HTMLCanvasElement>("#stage canvas")?.getContext("webgl2") ?? null;
		if (!gl || gl === this.gl) return;
		this.gl = gl; const own = gl as unknown as Record<string, (...a: number[]) => void>, n = this.count;
		for (const [name, at, many] of [["drawArrays", 2, 0], ["drawElements", 1, 0], ["drawArraysInstanced", 2, 3], ["drawElementsInstanced", 1, 4]] as const) { const was = own[name].bind(gl); own[name] = (...a) => { n.calls++; if (a[0] === 4) n.triangles += a[at] / 3 * (many ? a[many] : 1); was(...a); }; }
		const bind = own.bindFramebuffer.bind(gl); own.bindFramebuffer = (...a) => { n.targets++; bind(...a); };
	}
	tick(t: number) {
		this.frame = { ...this.count }; this.count.calls = this.count.triangles = this.count.targets = 0;
		const d = t - this.last; this.last = t;
		// (a longer stop is a page that was hidden, or a deck that loads)
		if (d > 0 && d < 1500) { this.frames.push(d); if (this.frames.length > 600) this.frames.shift(); }
		if (t - this.shown < 500 || t < this.said) return;
		this.shown = t; this.watch(); this.button.firstElementChild!.textContent = String(Math.round(1000 / mean(this.frames.slice(-40))));
	}
	report(): string {
		const { version, game: g, settings: s, zoom, engine } = this.now(), l = g.level, f = [...this.frames].sort((a, b) => a - b), at = (p: number) => (f[Math.min(f.length - 1, Math.floor(f.length * p))] ?? 0).toFixed(1);
		const gl = this.gl, c = gl?.canvas as HTMLCanvasElement | undefined, info = gl?.getExtension("WEBGL_debug_renderer_info");
		const gpu = gl ? gl.getParameter(info ? info.UNMASKED_RENDERER_WEBGL : gl.RENDERER) : "?", { sound: _, music: _m, echo: _e, around: _a, rev: _r, ...look } = s, nav = navigator as Navigator & { deviceMemory?: number };
		return [
			`Voidrogue ${version}, deck ${g.deck + 1} ${l.name}, seed ${g.seed}, turn ${g.turn}, at ${g.p.x},${g.p.y}`,
			`fps ${(1000 / mean(this.frames)).toFixed(1)} over ${this.frames.length} frames; ms: middle ${at(0.5)}, slow ${at(0.95)}, slowest ${at(1)}`,
			`one frame: ${this.frame.calls} draws, ${Math.round(this.frame.triangles)} triangles, ${this.frame.targets} target changes`,
			`engine ${JSON.stringify(engine)}`,
			`picture ${c?.width}x${c?.height} on ${innerWidth}x${innerHeight}, ratio ${devicePixelRatio}, zoom ${Math.round(zoom)}`,
			`deck: smoke ${!!l.smoke}, dark ${!!l.dark}, fires ${l.fires?.length ?? 0}, actors ${l.actors.length}, cover ${l.cover.length}, in sight ${g.vis.reduce((n: number, v) => n + (v ? 1 : 0), 0)}`,
			`settings ${JSON.stringify(look)}`,
			`gpu ${gpu}; cores ${nav.hardwareConcurrency}, memory ${nav.deviceMemory ?? "?"} GB`,
			nav.userAgent,
		].join("\n");
	}
	private async copy() {
		const text = this.report(); let ok = true;
		try { await navigator.clipboard.writeText(text); }
		catch { const t = document.createElement("textarea"); t.value = text; document.body.append(t); t.select(); ok = document.execCommand("copy"); t.remove(); }
		this.said = performance.now() + 1500; this.button.firstElementChild!.textContent = ok ? "OK" : "no";
	}
}
const mean = (a: number[]) => a.reduce((n, v) => n + v, 0) / (a.length || 1) || 1000;
