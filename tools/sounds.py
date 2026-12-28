"""Cuts the recorded effects of art/gen/sfx (or the folder given) to size for public/sounds/fx: no silence before, a soft end, mono mp3.
Left out: smoke and wake (never recorded), and lift, door_lock, wheelchair, scratch and rustle, which hold only the hum of the recording.
A better recording for one of them: put it in public/sounds/fx under the game's name, as an mp3.
Run in the project's folder: python3 tools/sounds.py [folder] [name ...]"""
import glob, os, subprocess, sys, wave
import numpy as np
SRC, OUT = (sys.argv[1] if len(sys.argv) > 1 else "art/gen/sfx"), "public/sounds/fx"
# (what it is called in the game: what it is called in the folder)
NAMES = {"pistol": "pistol", "shotgun": "shotgun", "laser": "laser", "enemy": "enemy_shot", "acid": "acid_spit", "boom": "explosion", "break": "break", "hit": "enemy_hit", "hurt": "player_hurt", "shielded": "shield_hit",
    "shield": "shield_recharge", "strike": "punch", "bite": "bite", "pickup": "pickup", "card": "card", "log": "log", "unlock": "unlock", "locked": "locked", "console": "console", "off": "shutdown", "aim": "aim", "beep": "bomb_beep",
    "alarm": "alarm", "shriek": "queen_scream", "ally": "turret_override", "toss": "grenade_throw", "set": "trap_place", "emp": "emp", "vent": "vent_burst", "mend": "repair", "hum": "cantor_hum",
    "insect": "insect_alert", "husk": "husk_alert", "loader": "loader_alert", "robot": "robot_alert"}
SR = 48000
def read(file): w = wave.open(f"{SRC}/{file}.wav"); return np.frombuffer(w.readframes(w.getnframes()), "<i2") / 32768
def part(x, a, b): y = x[int(a * SR):int(b * SR)].copy(); n = SR // 500; y[:n] *= np.linspace(0, 1, n); return y / np.abs(y).max()
def slow(x, k): return np.interp(np.arange(0, len(x) - 1, k), np.arange(len(x)), x)
def dull(x, hz): f = np.fft.rfft(x, len(x) * 2); q = np.fft.rfftfreq(len(x) * 2, 1 / SR); y = np.fft.irfft(f / (1 + (q / hz) ** 4) ** .5)[:len(x)]; return y / np.abs(y).max()
def slide(a, b, len_, fall, buzz=0): t = np.arange(int(len_ * SR)) / SR; p = 2 * np.pi * np.cumsum(b + (a - b) * np.exp(-t * 4 / len_)) / SR; return (np.sin(p) + buzz * np.sin(2 * p) + buzz * .6 * np.sin(3 * p)) * np.exp(-t / fall) * np.minimum(1, t * 400)
def mix(*all):
    out = np.zeros(max(int(at * SR) + len(x) for x, v, at in all))
    for x, v, at in all: out[int(at * SR):int(at * SR) + len(x)] += x * v
    return out
# (the recordings of the weapons hold more than one sound each, and hiss: here they are taken apart. The two clicks after the pistol's shot are the pump of the shotgun)
def pistol(): return mix((dull(slow(part(read("pistol"), .098, .42), .74), 2600), .8, 0), (slide(210, 48, .2, .06), .75, 0))
def shotgun(): return mix((read("shotgun"), 1, 0), (dull(slow(part(read("pistol"), 1.14, 1.34), .85), 4200), .3, .62))
def laser(): return mix((dull(part(read("laser"), 1.2, 1.6), 3400), .55, 0), (slide(1500, 170, .34, .11, .35), .5, 0), (slide(90, 50, .2, .07), .35, 0))
def hit(): return part(read("enemy_hit"), .55, 1.0)
MADE = {"pistol": pistol, "shotgun": shotgun, "laser": laser, "hit": hit}
os.makedirs(OUT, exist_ok=True); size = 0
for name, file in NAMES.items():
    if len(sys.argv) > 2 and name not in sys.argv[2:]: continue
    sr = SR; x = MADE[name]() if name in MADE else read(file)
    h = sr // 200; e = np.sqrt((x[:len(x) // h * h].reshape(-1, h) ** 2).mean(1)); loud = np.where(e > e.max() * .03)[0]
    a, b = max(0, loud[0] * h - h // 2), min(len(x), (loud[-1] + 8) * h); x = x[a:b].copy()
    f = min(len(x) // 4, int(sr * .12)); x[-f:] *= np.cos(np.linspace(0, np.pi / 2, f)); x[:48] *= np.linspace(0, 1, 48); x *= .8 / np.abs(x).max()
    subprocess.run(["ffmpeg", "-v", "error", "-y", "-f", "s16le", "-ar", str(sr), "-ac", "1", "-i", "-", "-ar", "44100", "-c:a", "libmp3lame", "-b:a", "80k", f"{OUT}/{name}.mp3"], input=(x * 32767).astype("<i2").tobytes(), check=True)
    size += os.path.getsize(f"{OUT}/{name}.mp3")
print(len(NAMES), "sounds,", size // 1024, "KB")
