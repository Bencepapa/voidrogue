# The hero of Voidrogue, once for each weapon

You make the picture sheets of the hero of "Voidrogue", a sci-fi horror roguelike seen from above at a tilt. Use your image generation tool. Write no game code and change no existing file.

Today he has one sheet, always holds a pistol, and has no real walk: his legs only slide. That is to be replaced.

## Who he is

`engine/public/actors/survivor1/diffuse.png` is what he looks like now, and he stays the same man: brown hair, short brown beard, grey-green work overall with worn orange stripes on the shoulders, back and shins, sleeves rolled up, a bandage on his left upper arm, a belt with small pouches, dark boots. Tired, hurt, careful. No helmet. One new thing: a small bony implant at the back of his neck with a faint violet light, seen from the side and from behind.

## The sheets

Four versions of him, two sheets each, and nothing but the hands, arms and weapon differs between them:

- `hero_pistol`: a short, blocky pistol. Idle and walking he holds it low in both hands, aiming with both arms stretched out
- `hero_shotgun`: a pump-action shotgun, thick, as long as his arm, with a brown fore-end. Walking he carries it across the chest, aiming he has it at the shoulder
- `hero_laser`: an industrial cutting laser: a chunky yellow and grey tool with a short, thick muzzle, a coiled cable to a pack on the belt and one small violet lamp. He carries it at the hip with both hands and also aims from the hip
- `hero_hands`: no weapon, bare fists

## How to work

Work in passes and stop after each one, so that the result can be looked at.

- PASS 1: `hero_pistol`, both sheets. Stop. The walk has to be right before you go on.
- PASS 2: the other three. Use the finished pistol sheets as the input image and change ONLY arms, hands and weapon. Head, body and legs stay pixel for pixel where they are.
- PASS 3: `_depth` for every sheet.
- PASS 4: `_glow` for every sheet: the implant, the lamp of the laser, the muzzle flash.

Save to `art/gen/hero/` as PNG: `hero_pistol_move_color.png`, `hero_pistol_act_color.png`, and so on.

## Every sheet

- Square image, at least 1280 x 1280, a grid of 5 columns x 5 rows of equal square cells. No grid lines, no labels.
- Flat solid magenta #FF00FF everywhere outside the figure and in every hole you can look through. Hard edges, no magenta fringe, no shadow on the ground, no floor.
- Nothing crosses into another cell. At least 12 px of magenta round every figure.
- One figure in each cell, the same man in all cells of all sheets: same clothes, same colours, same gear on the same side, same scale. An upright figure is about 80% of the cell high.
- The feet stand on the same line in all cells of a row, 10% above the lower edge of the cell, and the middle of the body is over the middle of the cell. A figure in the air is higher; one that lies is on that line.
- Pixel art, chunky readable pixels, about 32 colours, dark outline. Clean albedo: even light, no cast shadows, no light from one side. No glow around lamps.
- Seen from slightly above, about 15 degrees, as in the guide.
- The silhouette alone must tell the weapon at 60 px high.

Columns, always in this order:

1. FRONT: it looks at the viewer
2. THREE-QUARTER FRONT: it looks to the lower left
3. SIDE: it looks to the LEFT edge of the picture
4. THREE-QUARTER BACK: it looks to the upper left
5. BACK: it looks away from the viewer

Columns 2, 3 and 4 all look LEFT. None looks right. The game mirrors them.

## WALK

Rows 1 to 5 of `<name>_move_color`:

1. IDLE
2. WALK 1: its LEFT foot is forward and touches the ground with the heel, the RIGHT foot is behind on its toes
3. WALK 2: it stands on the straight LEFT leg, the RIGHT leg swings past with a bent knee
4. WALK 3: its RIGHT foot is forward and touches the ground with the heel, the LEFT foot is behind on its toes
5. WALK 4: it stands on the straight RIGHT leg, the LEFT leg swings past with a bent knee

Give `art/guide/walk_guide.png` to the image tool as the pose reference. It has the same 5 x 5 grid. In it the figure's own LEFT arm and leg are RED, its own RIGHT arm and leg are BLUE. Draw him over the mannequin, cell by cell, in exactly that pose. The red and blue are only a guide and must not appear in the result.

How to tell the legs apart, because LEFT and RIGHT are the figure's own:

| | its LEFT leg (red) | WALK 1 | WALK 3 |
|---|---|---|---|
| front | on the RIGHT side of the picture | the leg on the picture's right is nearer: lower and longer | the leg on the picture's left is nearer: lower and longer |
| side | the leg NEARER to the viewer, drawn over the other | the near leg reaches to the left, the far leg trails to the right | the far leg reaches to the left, the near leg trails to the right |
| back | on the LEFT side of the picture | the leg on the picture's left is farther off: higher and shorter | the leg on the picture's right is farther off: higher and shorter |

- The arms swing against the legs: left foot forward, right arm forward. Whoever holds a weapon with both hands keeps holding it and turns the shoulders a little instead.
- WALK 1 and WALK 3 must NOT be the same picture, and in the side view they must not look the same: in one the near leg is in front, in the other the far leg.
- The body is a little lower in WALK 1 and 3 than in WALK 2 and 4.
- He is hurt and careful: slightly bent knees, the body a little forward. That never swaps the legs.

If one image does not come out right, make each row an image of its own (5 cells side by side) with the matching row of the guide, and put the rows together with a script.

## ACT

Rows of `<name>_act_color`:

1. AIM: he aims, feet apart
2. FIRE: the same with the kick of the shot. Pistol and shotgun with a muzzle flash, the shotgun's twice as big. The laser with a small violet glare at the muzzle and NO beam. `hero_hands`: a punch
3. HIT: he flinches backward, a little blood
4. FALLING: on his knees, one hand on the floor
5. DEAD: flat on the ground, the weapon beside him, a small pool of blood. No higher than a third of the cell

In the front view (column 1) the weapon points at the viewer and slightly down, in the back view (column 5) it is mostly hidden by his body and shows past his shoulder or hip. In columns 2 to 4 it points to the left, the same way that he looks.

## PASS 3: depth

Use each finished colour sheet as the input image:

"Convert this image into a grayscale height map. Keep its exact geometry, layout, size and framing, pixel-aligned with it. White is nearest to the viewer, black is the background. Every rounded part (limbs, chest, head, cables) has a smooth gradient, brightest where it bulges toward the viewer. Limbs nearer to the viewer are clearly brighter than those behind the body. No lighting, no outlines, no noise. Colours, dirt and paint have no height. The magenta background becomes pure black #000000."

## PASS 4: glow

The colour sheet with everything pure black except what shines by itself, in its own colour: the implant, the lamp of the laser, the muzzle flash.

## Check before you save

- 5 x 5 cells, the right views in the right columns, columns 2 to 4 look LEFT
- the same man everywhere, the bandage always on his own LEFT arm
- WALK 1 and WALK 3 of the side view laid over the guide: in WALK 1 the NEAR leg is in front, in WALK 3 the FAR leg. If not, do that row again
- laid over each other, the four versions have the same head, body and legs
- nothing cut off, no text, background exactly #FF00FF
- depth and glow lie exactly on the colour sheet; correct a shift with a script instead of generating again

At the end of each pass list the files and say which cells you are not satisfied with.
