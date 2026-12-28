# A jammer and a better wheelchair for Voidrogue

Pictures for "Voidrogue", a sci-fi horror roguelike seen from above at a tilt. Use your image generation tool. Write no game code and change no existing file. Two passes, stop after each.

If PASS 3 and 4 of `art/MORE.md` (robot, crawler, charge) are not done yet, do those first.

## PASS 1: `jammer`

It replaces the "cantor", a mutated human, whom nobody liked. **No skin, no face, no flesh, no human shape.** Read `art/ENEMIES.md` for the format, the views and the act rows; it rolls, so there is no walk guide. Save to `art/gen/actors/`: `jammer_move_color.png`, `jammer_act_color.png`, then `_depth` and `_glow`.

A machine of electronic warfare that somebody has taken off a warship and set loose on a station: a squat black and gunmetal box on three small wheels, hip-high, with cooling fins, cable bundles and a scratched yellow hazard plate. Out of it grows a mast with a lopsided parabolic dish, as wide as the box, and round the dish a crown of thin rod antennas, one of them bent. Between the rods stand three copper coils. One violet lamp in the middle of the dish, like an eye that does not blink. The whole is as high as a man.

At 60 px high the dish and the rods alone must tell it from the controller (slim, one lamp) and the security robot (broad, two legs).

- Rows of `_move_color`: idle, rolling 1, rolling 2, dish turned aside and lamp dim, JAMMING: dish straight at what it looks at, rods spread, coils and lamp bright violet with small arcs between the coils
- Rows of `_act_color`: as in `art/ENEMIES.md` for a machine that rolls. Its blow is the JAMMING pose, stronger. When it falls the mast breaks and the dish lies beside the box
- `_glow`: the lamp, the coils and the arcs, nothing else

## PASS 2: `wheelchair_color.png`, then `wheelchair_depth.png`

The wheelchair is drawn nearly from the side, and in the game, which looks down on it, it seems flat. The same chair again (`art/gen/chairs_color.png`, third row: cream frame, blue seat, brown grips), seen from **40 degrees above**.

1280 x 256, five square cells of 256 in one row, flat #FF00FF, hard edges, at least 12 px of magenta round the chair, wheels on a line 10% above the lower edge. The same five views as the enemies have: front, three-quarter front, side (it faces LEFT), three-quarter back, back.

- In every view the upper side of the seat is clearly to be seen, about half as deep as it is wide, and so are both armrests from above
- Both large wheels show in every view. From the side the far one stands higher in the picture than the near one, with the seat between them
- The rims of the wheels are ellipses, not circles, in all views but the side view
- Save to `art/gen/more/`
