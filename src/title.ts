/** The picture of the title: a flat line that wakes up and becomes the name of the game. The O is the implant, and what it hums runs through the letters. */
const WORD = "VOIDROGUE", IMPLANT = 1, WAKE = 1500;
const ORANGE = "#ff9a3c", PALE = "#dfe9f5";

export class Title {
	private canvas: HTMLCanvasElement;
	private c: CanvasRenderingContext2D;
	private word = document.createElement("canvas");
	private size = ""; private letters: number[] = [];
	private began = 0; private raf = 0;
	private quiet = matchMedia("(prefers-reduced-motion: reduce)");
	constructor(canvas: HTMLCanvasElement) { this.canvas = canvas; this.c = canvas.getContext("2d")!; }
	run() { if (this.raf) return; this.began = performance.now(); const go = (now: number) => { this.raf = requestAnimationFrame(go); this.draw(now); }; this.raf = requestAnimationFrame(go); }
	stop() { cancelAnimationFrame(this.raf); this.raf = 0; }

	/** The name in one line, as wide as the screen lets it be. */
	private letter(w: number) {
		const o = this.word, c = o.getContext("2d")!, wide = Math.min(w * 0.9, this.canvas.height * 1.15), font = (px: number) => `900 ${px}px "Arial Narrow", "Roboto Condensed", system-ui, sans-serif`;
		c.font = font(100);
		const gap = 0.07, sum = [...WORD].reduce((n, ch) => n + c.measureText(ch).width, 0) / 100 + gap * (WORD.length - 1), px = wide / sum;
		o.width = Math.ceil(wide); o.height = Math.ceil(px * 1.6);
		c.font = font(px); c.fillStyle = PALE; c.textBaseline = "alphabetic"; c.textAlign = "left";
		// (letters taller than wide: they have to fill a narrow screen)
		c.setTransform(1, 0, 0, 1.75, 0, 0);
		let x = 0;
		this.letters = [];
		[...WORD].forEach((ch, i) => { const at = c.measureText(ch).width; this.letters.push(x + at / 2); if (i !== IMPLANT) c.fillText(ch, x, px * 0.82); else { c.lineWidth = px * 0.115; c.strokeStyle = PALE; c.beginPath(); c.ellipse(x + at / 2, px * 0.465, at / 2 - px * 0.08, px * 0.3, 0, 0, 7); c.stroke(); } x += at + gap * px; });
		c.setTransform(1, 0, 0, 1, 0, 0);
	}
	private draw(now: number) {
		const r = Math.min(devicePixelRatio || 1, 2), w = Math.round(innerWidth * r), h = Math.round(innerHeight * r), c = this.c;
		if (this.size !== `${w}x${h}`) { this.size = `${w}x${h}`; this.canvas.width = w; this.canvas.height = h; this.letter(w); }
		const still = this.quiet.matches, t = still ? 1e6 : now - this.began, s = still ? 0 : now / 1000;
		c.setTransform(1, 0, 0, 1, 0, 0); c.globalAlpha = 1; c.globalCompositeOperation = "source-over";
		c.fillStyle = "#04060b"; c.fillRect(0, 0, w, h);
		const chance = (i: number) => { const v = Math.sin(i * 127.1) * 43758.5453; return v - Math.floor(v); };
		// stars, slowly past
		for (let i = 0; i < 150; i++) { const near = 0.3 + 0.7 * chance(i + 0.2), x = ((chance(i) * w - s * 5 * near * r) % w + w) % w, y = chance(i + 0.5) * h; c.globalAlpha = near * (0.45 + 0.25 * Math.sin(s * 1.3 + i)); c.fillStyle = i % 9 ? "#cfe0ff" : "#ffd9a0"; c.fillRect(x, y, near > 0.85 ? 2 * r : r, near > 0.85 ? 2 * r : r); }
		this.station(c, w, h, s, r, chance);

		const o = this.word, left = Math.round((w - o.width) / 2), top = Math.round(h * 0.14), mid = top + o.height * 0.51, ox = left + this.letters[IMPLANT];
		// the hum leaves the implant again and again, and shakes what it passes
		const front = (t - WAKE) / 2600 % 1 * o.width * 1.25, awake = Math.max(0, Math.min(1, (t - WAKE) / 900)), step = Math.max(2, Math.round(2 * r));
		c.globalAlpha = 1;
		if (awake < 1) {
			// the flat line, with a beat that grows
			c.strokeStyle = ORANGE; c.lineWidth = 2 * r; c.globalAlpha = 1 - awake; c.beginPath();
			const at = Math.min(1, t / WAKE) * w;
			for (let x = 0; x <= at; x += step) { const d = (x - ox) / (w * 0.035); c.lineTo(x, mid - Math.exp(-d * d) * Math.sin(d * 5 + 1) * h * 0.06 * Math.min(1, t / WAKE)); }
			c.stroke(); c.globalAlpha = 1;
		}
		if (awake) for (let x = 0; x < o.width; x += step) {
			const far = Math.abs(x - this.letters[IMPLANT]), d = (far - front) / (o.width * 0.07), near = still ? 0 : Math.exp(-d * d) * (1 - front / (o.width * 1.3));
			// (each column opens as the first wave gets there)
			const open = Math.max(0, Math.min(1, (awake * o.width * 1.5 - far) / (o.width * 0.25)));
			if (!open) continue;
			const tall = o.height * open, y = mid - tall * 0.51 + Math.sin(x * 0.09 / r + s * 22) * near * 9 * r;
			c.drawImage(o, x, 0, step, o.height, left + x, y, step, tall);
			if (near > 0.08) { c.globalCompositeOperation = "source-atop"; c.globalAlpha = near * 0.9; c.fillStyle = ORANGE; c.globalCompositeOperation = "multiply"; c.fillRect(left + x, y, step, tall); c.globalAlpha = 1; c.globalCompositeOperation = "source-over"; }
		}
		// the implant itself
		const beat = still ? 0.7 : 0.55 + 0.45 * Math.sin(s * 2.4) ** 2, R = o.height * 0.075 * (0.8 + 0.25 * beat), glow = c.createRadialGradient(ox, mid, 0, ox, mid, R * 6);
		glow.addColorStop(0, ORANGE); glow.addColorStop(0.18, "rgb(255 130 40 / .55)"); glow.addColorStop(1, "transparent");
		c.globalAlpha = Math.min(1, t / 700) * beat; c.fillStyle = glow; c.fillRect(ox - R * 6, mid - R * 6, R * 12, R * 12);
		c.globalAlpha = Math.min(1, t / 700); c.fillStyle = "#fff0d8"; c.beginPath(); c.arc(ox, mid, R * 0.55, 0, 7); c.fill();
		c.globalAlpha = 1;
	}
	/** The station against the stars: seven decks one over the other, hardly a light left on. */
	private station(c: CanvasRenderingContext2D, w: number, h: number, s: number, r: number, chance: (i: number) => number) {
		const cx = w * 0.5, base = h * 1.02, unit = Math.max(w * 0.115, 46 * r), tall = h * 0.075;
		c.globalAlpha = 1;
		const planet = c.createRadialGradient(cx, h * 2.05, h * 1.05, cx, h * 2.05, h * 1.33);
		planet.addColorStop(0, "#0a1b2a"); planet.addColorStop(0.55, "#123049"); planet.addColorStop(0.7, "rgb(60 120 170 / .3)"); planet.addColorStop(1, "transparent");
		c.fillStyle = planet; c.fillRect(0, h * 0.55, w, h * 0.45);
		for (let d = 0; d < 7; d++) {
			const wide = unit * [2.2, 4.4, 5.4, 6.4, 5, 3.4, 1.8][d], y = base - (d + 1) * tall, x = cx - wide / 2 + (chance(d + 40) - 0.5) * unit * 0.6;
			c.fillStyle = d % 2 ? "#111a28" : "#152030"; c.fillRect(x, y, wide, tall - 2 * r); c.fillStyle = "#2b3d55"; c.fillRect(x, y, wide, r);
			const n = Math.floor(wide / (9 * r));
			for (let i = 0; i < n; i++) if (chance(d * 97 + i) > 0.86) {
				// (here and there one flickers, or goes out for a while)
				const v = chance(d * 31 + i + 0.4), on = v < 0.3 ? Math.sin(s * (2 + v * 9) + i) > -0.4 : Math.sin(s * 0.23 + v * 20) > -0.75;
				c.fillStyle = on ? d === 6 ? "#e6b8ff" : v > 0.8 ? "#ff5a3c" : "#ffd9a0" : "#182231"; c.fillRect(x + i * 9 * r + 3 * r, y + tall * (0.3 + 0.3 * (i % 2)), 3 * r, 3 * r);
			}
		}
		c.fillStyle = "#152030"; c.fillRect(cx - 2 * r, base - 8.6 * tall, 3 * r, tall * 1.7);
		if (Math.sin(s * 2) > 0) { c.fillStyle = "#ff4a3c"; c.fillRect(cx - 2.5 * r, base - 8.7 * tall, 4 * r, 4 * r); }
		// (what you come from is dark; words stand here)
		const shade = c.createLinearGradient(0, h * 0.35, 0, h); shade.addColorStop(0, "transparent"); shade.addColorStop(1, "rgb(4 6 11 / .35)"); c.fillStyle = shade; c.fillRect(0, h * 0.35, w, h * 0.65);
	}
}
