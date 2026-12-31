/** The picture of the title: a flat line that wakes up and becomes the name of the game. In the O sits the implant, and what it hums runs through the letters. */
const IMPLANT = 1, WAKE = 1500;
const CYAN = "#24f0ff";
/** Where each letter stands in public/space/name.png (tools/title.py prints it), and its size. */
const LETTERS = [[0, 24], [26, 47], [49, 62], [64, 85], [87, 108], [110, 131], [133, 154], [156, 177], [179, 197]], WIDE = 197, HIGH = 25;

/** The windows of the station with a light in them: place and size in its picture (tools/space.py prints them). */
const WINDOWS: [number, number, number, number, string][] = [[382, 134, 4, 4, "#c78bff"], [318, 190, 10, 10, "#ffd9a0"], [444, 190, 10, 10, "#ffd9a0"], [262, 240, 12, 12, "#ffd9a0"], [464, 240, 10, 12, "#ffd9a0"], [324, 292, 10, 12, "#ffd9a0"], [490, 292, 12, 12, "#ff5a51"], [338, 348, 12, 10, "#ffd9a0"], [306, 394, 10, 12, "#ffd9a0"], [418, 394, 12, 12, "#ffd9a0"], [442, 438, 8, 10, "#ffd9a0"]];
const picture = (name: string) => { const o = new Image(); o.src = `${import.meta.env.BASE_URL}space/${name}.png`; return o; };

export class Title {
	private back = picture("back"); private hull = picture("station"); private name = picture("name");
	private canvas: HTMLCanvasElement;
	private c: CanvasRenderingContext2D;
	private size = "";
	private began = 0; private raf = 0;
	private quiet = matchMedia("(prefers-reduced-motion: reduce)");
	constructor(canvas: HTMLCanvasElement) { this.canvas = canvas; this.c = canvas.getContext("2d")!; }
	run() { if (this.raf) return; this.began = performance.now(); const go = (now: number) => { this.raf = requestAnimationFrame(go); this.draw(now); }; this.raf = requestAnimationFrame(go); }
	stop() { cancelAnimationFrame(this.raf); this.raf = 0; }

	private draw(now: number) {
		const r = Math.min(devicePixelRatio || 1, 2), w = Math.round(innerWidth * r), h = Math.round(innerHeight * r), c = this.c;
		if (this.size !== `${w}x${h}`) { this.size = `${w}x${h}`; this.canvas.width = w; this.canvas.height = h; }
		const still = this.quiet.matches, t = still ? 1e6 : now - this.began, s = still ? 0 : now / 1000;
		c.setTransform(1, 0, 0, 1, 0, 0); c.globalAlpha = 1; c.globalCompositeOperation = "source-over";
		c.fillStyle = "#04060b"; c.fillRect(0, 0, w, h);
		this.space(c, w, h, s, r);

		// (whole pixels, all of one size)
		const k = Math.max(1, Math.floor(Math.min(w * 0.97, h * 1.15) / WIDE)), left = Math.round((w - WIDE * k) / 2), top = Math.round(h * 0.15), mid = top + HIGH * k * 0.48, at = (i: number) => (LETTERS[i][0] + LETTERS[i][1]) / 2, ox = left + at(IMPLANT) * k;
		// the hum leaves the implant again and again, and each letter it passes jumps
		const front = (t - WAKE) / 2600 % 1 * WIDE * 1.25, awake = Math.max(0, Math.min(1, (t - WAKE) / 900));
		// (each wave starts with a thump of the O, and the implant in it flashes)
		const since = (t - WAKE) / 2600 % 1 * 2600, thump = still || t < WAKE ? 0 : since < 90 ? since / 90 : Math.exp(-(since - 90) / 170);
		if (awake < 1) {
			// the flat line, with a beat that grows
			c.strokeStyle = CYAN; c.lineWidth = 2 * r; c.globalAlpha = 1 - awake; c.beginPath();
			const end = Math.min(1, t / WAKE) * w;
			for (let x = 0; x <= end; x += 2 * r) { const d = (x - ox) / (w * 0.035); c.lineTo(x, mid - Math.exp(-d * d) * Math.sin(d * 5 + 1) * h * 0.06 * Math.min(1, t / WAKE)); }
			c.stroke(); c.globalAlpha = 1;
		}
		if (awake && this.name.complete && this.name.naturalWidth) LETTERS.forEach(([from, to], i) => {
			const far = Math.abs(at(i) - at(IMPLANT)), d = (far - front) / 13, near = still ? 0 : i === IMPLANT ? thump * 1.3 : Math.exp(-d * d) * (1 - front / (WIDE * 1.3));
			// (each opens as the first wave gets there)
			const open = Math.max(0, Math.min(1, (awake * WIDE * 1.5 - far) / (WIDE * 0.25))); if (!open) return;
			const wide = (to - from) * k * (1 + 0.1 * near), tall = HIGH * k * open * (1 + 0.16 * near), y = mid - tall * 0.48 - (i === IMPLANT ? 0 : Math.round(near * 3) * k);
			c.drawImage(this.name, from, 0, to - from, HIGH, Math.round(left + at(i) * k - wide / 2), Math.round(y), Math.round(wide), Math.round(tall));
		});
		// the implant itself: a few pixels, and its light on what is round it
		const beat = still ? 0.7 : t < WAKE ? 0.55 + 0.45 * Math.sin(s * 2.4) ** 2 : 0.5 + 0.5 * thump, R = HIGH * k * 0.42 * (1 + 0.25 * thump), glow = c.createRadialGradient(ox, mid, 0, ox, mid, R);
		glow.addColorStop(0, "rgb(36 240 255 / .6)"); glow.addColorStop(1, "rgb(36 240 255 / 0)");
		c.globalAlpha = Math.min(1, t / 700) * beat; c.fillStyle = glow; c.fillRect(ox - R, mid - R, R * 2, R * 2);
		c.globalAlpha = Math.min(1, t / 700);
		const dot = (x: number, y: number, a: number, b: number, color: string) => { c.fillStyle = color; c.fillRect(Math.round(ox + x * k), Math.round(mid + y * k), a * k, b * k); };
		dot(-1.5, -2.5, 3, 5, "#0f7f9c"); dot(-2.5, -1.5, 5, 3, "#0f7f9c"); dot(-1.5, -1.5, 3, 3, CYAN); if (beat > 0.8) dot(-0.5, -0.5, 1, 1, "#ffffff");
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
