# Enemy sprite sheets for Voidrogue

You make the picture sheets of the enemies in "Voidrogue", a sci-fi horror roguelike seen from above at a tilt. Use your image generation tool. Write no game code and change no existing file.

## How to work

Work in passes and stop after each one, so that the result can be looked at.

- PASS 1: `trooper` only, both sheets. Stop. The walk has to be right before you draw anybody else.
- PASS 2: all other `_move_color` and `_act_color` sheets, one enemy after the other, in the order of the list.
- PASS 3: `_depth` for every sheet.
- PASS 4: `_glow` for every sheet.

Save to `art/gen/actors/` as PNG: `<name>_move_color.png`, `<name>_act_color.png`, later `<name>_move_depth.png` and so on. Write `art/gen/actors/INDEX.md` with every sheet and what is in each row.

Look at these before you start:

- `art/guide/walk_guide.png` and `art/guide/walk_guide_labelled.png`: the walk, frame by frame (see WALK)
- `engine/public/actors/survivor1/diffuse.png`: the hero. Match his size of pixels, amount of detail, proportions, palette and dark outline
- `engine/public/actors/zombie1/diffuse.png`, `alien1`, `robot1` in the same folder: what is used now and is to be replaced. Take the mood, not the design

## Every sheet

- Square image, at least 1280 x 1280, a grid of 5 columns x 5 rows of equal square cells. No grid lines, no labels.
- Flat solid magenta #FF00FF everywhere outside the figure and in every hole you can look through. Hard edges, no magenta fringe, no shadow on the ground, no floor.
- Nothing crosses into another cell. At least 12 px of magenta round every figure.
- One figure in each cell, the same individual in all 50 cells of its two sheets: same clothes, same colours, same gear on the same side, same scale. An upright figure is about 80% of the cell high.
- The feet stand on the same line in all cells of a row, 10% above the lower edge of the cell, and the middle of the body is over the middle of the cell. A figure in the air is higher; one that lies is on that line.
- Pixel art, chunky readable pixels, about 32 colours, dark outline. Clean albedo: even light, no cast shadows, no light from one side. No glow around lamps.
- Seen from slightly above, about 15 degrees, as in the guide.
- The silhouette alone must tell the enemies apart at 60 px high.

Columns, always in this order:

1. FRONT: it looks at the viewer
2. THREE-QUARTER FRONT: it looks to the lower left
3. SIDE: it looks to the LEFT edge of the picture
4. THREE-QUARTER BACK: it looks to the upper left
5. BACK: it looks away from the viewer

Columns 2, 3 and 4 all look LEFT. None looks right. The game mirrors them.

## WALK (all who have two legs)

Rows of `<name>_move_color`:

1. IDLE
2. WALK 1: its LEFT foot is forward and touches the ground with the heel, the RIGHT foot is behind on its toes
3. WALK 2: it stands on the straight LEFT leg, the RIGHT leg swings past with a bent knee
4. WALK 3: its RIGHT foot is forward and touches the ground with the heel, the LEFT foot is behind on its toes
5. WALK 4: it stands on the straight RIGHT leg, the LEFT leg swings past with a bent knee

Give `art/guide/walk_guide.png` to the image tool as the pose reference. It has the same 5 x 5 grid. In it the figure's own LEFT arm and leg are RED, its own RIGHT arm and leg are BLUE. Draw the enemy over the mannequin, cell by cell, in exactly that pose. The red and blue are only a guide and must not appear in the result.

How to tell the legs apart, because LEFT and RIGHT are the figure's own:

| | its LEFT leg (red) | WALK 1 | WALK 3 |
|---|---|---|---|
| front | on the RIGHT side of the picture | the leg on the picture's right is nearer: lower and longer | the leg on the picture's left is nearer: lower and longer |
| side | the leg NEARER to the viewer, drawn over the other | the near leg reaches to the left, the far leg trails to the right | the far leg reaches to the left, the near leg trails to the right |
| back | on the LEFT side of the picture | the leg on the picture's left is farther off: higher and shorter | the leg on the picture's right is farther off: higher and shorter |

- The arms swing against the legs: left foot forward, right arm forward. Whoever holds a weapon with both hands keeps holding it and turns the shoulders a little instead.
- WALK 1 and WALK 3 must NOT be the same picture, and in the side view they must not look the same: in one the near leg is in front, in the other the far leg.
- The body is a little lower in WALK 1 and 3 than in WALK 2 and 4.
- A limp or a stoop may bend the pose, but never swaps the legs.

If one image does not come out right, make each row an image of its own (5 cells side by side) with the matching row of the guide, and put the rows together with a script.

## ACT (everybody)

Rows of `<name>_act_color`:

1. WINDUP: the turn before the attack, a clear warning
2. ATTACK
3. HIT: it flinches backward
4. FALLING: on its knees, or breaking down
5. DEAD: flat on the ground, no higher than a third of the cell. Drawn wide rather than small

## The enemies

### Two legs, with the walk guide

**trooper**, "Husk trooper". A security guard of the station whom an implant keeps walking after death. Scuffed dark grey-green armour vest and helmet with a cracked visor, one pale dead eye behind it, grey skin, amber stripe on the shoulder. A bony, wire-thin implant sits on the back of the neck and its roots run under the skin of the jaw. Holds a short, blocky carbine with both hands. Stiff and upright, like somebody moved by strings. WINDUP: carbine at the shoulder, aiming. ATTACK: the same with a small muzzle flash.

**rewired**, "Rewired husk". A crewman in a torn orange work overall who has died more than once. Thin, stooped, no weapon. Bare arms with bullet holes, copper wires sewn through the skin like stitches from the neck to the fingers, a bundle of loose cables hanging out of the back. Head tilted to one side, one arm longer and hanging. Sick yellow-green skin. WINDUP: both hands raised, wires taut. ATTACK: a wild downward swipe. DEAD: this one gets up again, so it lies whole, with the wires spread round it.

**cantor**, "Cantor". A husk that hums. Tall and thin, a long pale patient's gown over medical trousers, bare feet, no hair. The jaw is wide open and does not close: out of the throat grows a fan of violet, horn-like implant tissue, like the mouth of a trumpet. The arms are half spread, palms up. Serene and awful. No weapon. WINDUP: breathes in, head back. ATTACK: leans forward and hums, the horn open to its widest.

**overseer**, "Overseer Marr", the boss. The director of the station, alive, and the only one who chose his implant. A big broad-shouldered man, 60, grey beard, in a long dark violet coat with a high collar over a formal station uniform. A crown of thin antennae has grown through the back of his skull, cables from it run down into the coat. Calm, upright, one hand behind his back. No weapon. WINDUP: one arm raised, open hand. ATTACK: the arm brought down, violet light in the palm. FALLING: on one knee, holding his head. The antennae are broken when DEAD.

**brute**, "Loader brute". Not a soldier but a cargo loader of the hangar: a heavy walking machine that is as wide as high, on two short, thick, hydraulic legs with square feet. In place of hands two broad steel fork arms, in front of the chest a scarred ram plate with yellow and black hazard stripes, no neck, one amber lamp as an eye, a small empty driver's cage on the back. Worn yellow-ochre and dark steel. No gun. It fills 85% of the width of the cell. The walk is a heavy stomp with short steps, legs as in the guide. WINDUP: crouched, forks drawn back, ram plate lowered like a bull's head. ATTACK: at full run, leaning far forward, the plate in front. DEAD: a collapsed heap of machine, lamp out.

### On other legs, without the walk guide

Rows of `_move_color` for these:

1. IDLE
2. STEP A: the front leg of one side and the hind leg of the other are forward
3. STEP B: the same with the sides exchanged
4. CROUCH: low, just before a leap
5. LEAP: in the air, stretched out

All of them come from the same brood but must be told apart at once. Original creatures: no long smooth banana-shaped head, no inner jaw, nothing that recalls a known film.

**stalker**, "Stalker". The leaping hunter. Lean and long, on four legs, with the build of a panther and the skin of a deep-sea fish: blue-black, violet shimmer along the ribs, translucent fins folded on the back. Very long hind legs, narrow wedge-shaped head with a row of small pale eyes on each side, hooked fore claws. WINDUP: pressed to the ground, fins up. ATTACK: both claws forward.

**spitter**, "Spitter". Slow and fat in front, thin behind. Walks on four short, bowed legs. Swollen, half see-through throat sac full of yellow-green acid, a wide toad-like mouth with a tube in it, warty olive skin, acid burns round the lips. It never leaps far: in rows 4 and 5 it hops clumsily. WINDUP: head back, the sac blown up to twice its size. ATTACK: neck stretched out, a jet of acid leaves the mouth (keep it inside the cell). DEAD: burst sac, a flat puddle.

**queen**, "Queen". The mother of the brood: huge, heavy, slow. Six legs, a pale rose and grey armoured back, a long swollen, ribbed egg sac behind that drags on the ground, a broad bone frill round the head like a crown, two big scything fore arms. She fills 90% of the width of the cell. She does not leap: row 4 is LAYING (the sac lifted, an egg half out), row 5 is REARED UP on the hind legs. WINDUP: frill open, screaming at the ceiling. ATTACK: both scythes down.

**skitter**, "Skitter", optional. The small fast one with claws. Looks fine today, draw it only if there is time left: dog-sized, on four thin legs, dark green-grey, with two long sickle claws and a whip tail.

### Machines without legs

Rows of `_move_color`: 1 IDLE, 2 and 3 MOVING leaning slightly forward, 4 lamps dark (switched off, waiting), 5 BUSY.

**controller**, "Controller". The brain of the robots, unarmed. Floats. An off-white upright pod like a lantern, blue ring of light round the middle, a fan of thin antennae on top, three folded sensor arms below, no legs. Elegant beside the clumsy others. BUSY: arms spread, ring bright. ACT 1 and 2: a pulse of the ring. DEAD: fallen on its side, ring dark, antennae bent.

**mender**, "Repair drone", optional. Knee-high, round, on small tracks, off-white with a green cross-shaped lamp, two thin tool arms with a welding tip. BUSY: welding.

**cleaner**, "Cleaning robot", optional. A low square box with a rotating brush in front, a hazard-striped rim, a little water tank and one teal lamp. Friendly. BUSY: brush turning, a wet spot.

## PASS 3: depth

Use each finished colour sheet as the input image:

"Convert this image into a grayscale height map. Keep its exact geometry, layout, size and framing, pixel-aligned with it. White is nearest to the viewer, black is the background. Every rounded part (limbs, chest, head, cables) has a smooth gradient, brightest where it bulges toward the viewer. Limbs nearer to the viewer are clearly brighter than those behind the body. No lighting, no outlines, no noise. Colours, dirt and paint have no height. The magenta background becomes pure black #000000."

## PASS 4: glow

The colour sheet with everything pure black except what shines by itself, in its own colour: eyes, lamps, the violet horn and palm, the acid in the sac, the muzzle flash.

## Check before you save

- 5 x 5 cells, the right views in the right columns, columns 2 to 4 look LEFT
- the same individual everywhere, same gear on the same side
- lay WALK 1 and WALK 3 of the side view over the guide: in WALK 1 the NEAR leg is in front, in WALK 3 the FAR leg. If not, do that row again
- nothing cut off, no text, background exactly #FF00FF
- depth and glow lie exactly on the colour sheet; correct a shift with a script instead of generating again

At the end of each pass list the files and say which cells you are not satisfied with.
