# A few more things for Voidrogue

Small pictures for "Voidrogue", a sci-fi horror roguelike seen from above at a tilt. Use your image generation tool. Write no game code and change no existing file. Save to `art/gen/more/` as PNG. Pixel art, chunky readable pixels, about 32 colours, dark outline, even light, no cast shadows. Work in passes and stop after each one.

## PASS 1: puffballs, `puffball_color.png`

1280 x 768, 5 columns x 3 rows of square cells of 256, on flat #FF00FF, hard edges, at least 12 px of magenta round everything. Seen from slightly above, about 15 degrees, standing on a line 10% above the lower edge of the cell. Pale, fat, round mushrooms that have grown out of the floor of a greenhouse, a little sick and a little beautiful: off-white skin with faint pink veins, brownish base, thin roots on the floor.

- row 1: five different clumps of two to four, ripe and tight
- row 2: the same five, swollen, just before they burst: skin stretched, a crack that shines pale yellow
- row 3: the same five after it: torn, empty skins, flat

## PASS 2: the crane, `container_side_color.png`, `container_door_color.png`, `container_top_color.png`, `crane_panel_color.png`

512 x 512 each, seen exactly from the front (the top from straight above), no perspective, filling the whole square. A small freight container, as wide as it is high: rust-red corrugated steel, dented, scratched edges, grey corner posts. The door side has two leaves with locking bars. No text, no logos. The panel: a yellow steel plate on a wall with a small dark screen, two short sticks with red knobs, one lamp (dark), scratches where hands have been.

## PASS 3: `robot`, `crawler`, `charge`

Sheets like those of the enemies: read `art/ENEMIES.md` for the format, the views, the walk guide and the act rows, and save to `art/gen/actors/`.

- **robot**, "Security robot", two legs, with the walk guide: a broad, clumsy guard machine, off-white and dark steel, amber stripe, a flat head with one red lamp, a short gun in place of the right hand
- **crawler**, "Crawler", no walk guide: the smallest of the brood, flat, as big as a cat, many short legs, pale and wet, all mouth. It comes in swarms, so it has to read as a dark or light blot with legs at 25 px. Rows of `_move_color`: idle, step A, step B, crouch, leap
- **charge**, "Rolling charge", rolls: a knee-high ball in a cage with a yellow and black band and one lamp. Rows of `_move_color`: idle, rolling 1, rolling 2, lamp dark, BEEPING with a bright red lamp

## PASS 4

`_depth` for everything, as in `art/ENEMIES.md`; `_glow` for `puffball` (the cracks of row 2) and for the lamps.
