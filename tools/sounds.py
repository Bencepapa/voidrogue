"""Cuts the recorded effects of art/gen/sfx (or the folder given) to size for public/sounds/fx: no silence before, a soft end, mono mp3.
Left out: smoke and wake (never recorded), and lift, door_lock, wheelchair, scratch and rustle, which hold only the hum of the recording.
Run in the project's folder: python3 tools/sounds.py [folder]"""
import glob, os, subprocess, sys, wave
import numpy as np
SRC, OUT = (sys.argv[1] if len(sys.argv) > 1 else "art/gen/sfx"), "public/sounds/fx"
# (what it is called in the game: what it is called in the folder)
NAMES = {"pistol": "pistol", "shotgun": "shotgun", "laser": "laser", "enemy": "enemy_shot", "acid": "acid_spit", "boom": "explosion", "break": "break", "hit": "enemy_hit", "hurt": "player_hurt", "shielded": "shield_hit",
    "shield": "shield_recharge", "strike": "punch", "bite": "bite", "pickup": "pickup", "card": "card", "log": "log", "unlock": "unlock", "locked": "locked", "console": "console", "off": "shutdown", "aim": "aim", "beep": "bomb_beep",
    "alarm": "alarm", "shriek": "queen_scream", "ally": "turret_override", "toss": "grenade_throw", "set": "trap_place", "emp": "emp", "vent": "vent_burst", "mend": "repair", "hum": "cantor_hum",
    "insect": "insect_alert", "husk": "husk_alert", "loader": "loader_alert", "robot": "robot_alert"}
os.makedirs(OUT, exist_ok=True); size = 0
for name, file in NAMES.items():
    w = wave.open(f"{SRC}/{file}.wav"); sr = w.getframerate(); x = np.frombuffer(w.readframes(w.getnframes()), "<i2") / 32768
    h = sr // 200; e = np.sqrt((x[:len(x) // h * h].reshape(-1, h) ** 2).mean(1)); loud = np.where(e > e.max() * .03)[0]
    a, b = max(0, loud[0] * h - h // 2), min(len(x), (loud[-1] + 8) * h); x = x[a:b].copy()
    f = min(len(x) // 4, int(sr * .12)); x[-f:] *= np.cos(np.linspace(0, np.pi / 2, f)); x[:48] *= np.linspace(0, 1, 48); x *= .8 / np.abs(x).max()
    subprocess.run(["ffmpeg", "-v", "error", "-y", "-f", "s16le", "-ar", str(sr), "-ac", "1", "-i", "-", "-ar", "44100", "-c:a", "libmp3lame", "-b:a", "80k", f"{OUT}/{name}.mp3"], input=(x * 32767).astype("<i2").tobytes(), check=True)
    size += os.path.getsize(f"{OUT}/{name}.mp3")
print(len(NAMES), "sounds,", size // 1024, "KB")
