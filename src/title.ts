/** The picture of the title: a flat line that wakes up and becomes the name of the game. The O is the implant, and what it hums runs through the letters. */
const WORD = "VOIDROGUE", IMPLANT = 1, WAKE = 1500;
const ORANGE = "#ff9a3c", PALE = "#dfe9f5";

/** The windows of the station with a light in them: place and size in its picture (tools/space.py prints them). */
const WINDOWS: [number, number, number, number, string][] = [[382, 134, 4, 4, "#c78bff"], [318, 190, 10, 10, "#ffd9a0"], [444, 190, 10, 10, "#ffd9a0"], [262, 240, 12, 12, "#ffd9a0"], [464, 240, 10, 12, "#ffd9a0"], [324, 292, 10, 12, "#ffd9a0"], [490, 292, 12, 12, "#ff5a51"], [338, 348, 12, 10, "#ffd9a0"], [306, 394, 10, 12, "#ffd9a0"], [418, 394, 12, 12, "#ffd9a0"], [442, 438, 8, 10, "#ffd9a0"]];
const picture = (name: string) => { const o = new Image(); o.src = `${import.meta.env.BASE_URL}space/${name}.png`; return o; };

export class Title {
	private back = picture("back"); private hull = picture("station");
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
		this.space(c, w, h, s, r);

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
	/** The planet and the station before it (art/SPACE.md). Until the pictures are there, only stars. */
	private space(c: CanvasRenderingContext2D, w: number, h: number, s: number, r: number) {
		const [back, hull] = [this.back, this.hull];
		c.imageSmoothingEnabled = false;
		if (back.complete && back.naturalWidth) {
			// (over the whole screen and a little more: it drifts by a hair)
			const k = Math.max(w * 1.03 / back.naturalWidth, h / back.naturalHeight), x = (w - back.naturalWidth * k) / 2 + Math.sin(s * 0.05) * w * 0.014;
			c.drawImage(back, x, h - back.naturalHeight * k, back.naturalWidth * k, back.naturalHeight * k);
		}
		for (let i = 0; i < 26; i++) { const v = Math.sin(i * 91.7) * 43758.5453, a = v - Math.floor(v), b = (a * 97.3) % 1; c.globalAlpha = 0.5 + 0.5 * Math.sin(s * (0.8 + b) + i); c.fillStyle = i % 5 ? "#cfe0ff" : "#ffd9a0"; c.fillRect(Math.round(a * w), Math.round(b * h * 0.62), 2 * r, 2 * r); }
		c.globalAlpha = 1;
		if (!hull.complete || !hull.naturalWidth) return;
		// (its body is 540 of the 768 wide, and 488 of the 512 high, from 12 on)
		const k = Math.min(w * 0.94, h * 0.72) / 540, x = Math.round(w / 2 - 384 * k), y = Math.round(h * 0.335 + Math.sin(s * 0.21) * 3 * r - 12 * k), box = (a: number, b: number, u: number, v: number) => c.fillRect(x + a * k, y + b * k, u * k, v * k);
		c.drawImage(hull, x, y, hull.naturalWidth * k, hull.naturalHeight * k);
		WINDOWS.forEach(([a, b, u, v, color], i) => {
			// (one flickers, one goes out for a while, and on top somebody is always there)
			const on = i === 0 ? 0.6 + 0.4 * Math.sin(s * 2.4) ** 2 : i === 5 ? Number(Math.sin(s * 9) * Math.sin(s * 3.1) > -0.35) : i % 4 === 3 ? Number(Math.sin(s * 0.23 + i) > -0.7) : 1;
			if (!on) return;
			c.globalAlpha = on; c.fillStyle = color; box(a, b, u, v); c.globalAlpha = 0.14 * on; box(a - u / 2, b - v / 2, u * 2, v * 2); c.globalAlpha = 1;
		});
		if (Math.sin(s * 2) > 0) { c.fillStyle = "#ff4a3c"; box(382, 11, 4, 4); c.globalAlpha = 0.25; box(378, 7, 12, 12); c.globalAlpha = 1; }
		// (words stand here)
		const shade = c.createLinearGradient(0, h * 0.4, 0, h); shade.addColorStop(0, "transparent"); shade.addColorStop(0.35, "rgb(4 6 11 / .42)"); shade.addColorStop(1, "rgb(4 6 11 / .6)"); c.fillStyle = shade; c.fillRect(0, h * 0.4, w, h * 0.6);
	}
}
