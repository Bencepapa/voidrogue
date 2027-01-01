# The Ship Bay: the plan

An eighth deck, from Nightmare on. It takes the place of the Signal Deck for those who go there first, so the game gets no longer.

- **Way in:** a 2x2 freight lift with a double door, down from the Cargo Hold, behind the violet lock.
- **Layout (built: `src/core/shipbay.ts`, to be tried with `?test=bay`):** 3 by 3. The loading bay in the middle, the control room below it, and seven hangars round them: so each has a side toward space. Corner hangars are reached through the observation room beside them. Each hangar lies deeper than the deck, has an observation room behind glass with the panel of its own door, and a ladder down.
- **Hangars:** the wreck; the liner (three places A, B and C with a gate and a lift each, in a hall of their own beside the hangar; one ship is left, at the place whose gate says ON BOARD, and only its lift runs. In a whole station that must be the open gate of Departures); Marr's ship; four without a ship: one whose people got away in time (a list of names), one where the ship was torn off its clamps, one where husks queue with suitcases, one that stands open to space.
- **White card:** it alone opens the hangars of the liner and of Marr's ship, at the door and at the panel. To Marr's ship one gets only through the control room.
- **Glass cabin:** holds the console that burns out all cameras and sentries of the deck; later the place to be when the big window goes.
- **Freight:** crates in the hangars hold things, and stay when the air goes. The best ones stand in the jammed hangar.
- **The jammed hangar:** an EMP opens its inner door for good. No wind in there, only no air: energy, then health. In every vacuum the music and all sounds are dull.
- **Vacuum:** `src/core/bay.ts`. Loaders stay. A husk in a space suit with magnetic boots stays as well (new, or a recoloured trooper), and there should be stronger, recoloured ones of the old kinds.
- **Story:** Kestrel knew, and sent for the crate. Marr knew that they were coming; the big meteor laser fired once at something the radar has no record of, and then both systems were switched off, the dust sweeper too. Since then grit knocks on the outer walls. The pilot had once flown Marr home from Relay Four.
- **Marr here:** first fight in the control room. He falls, the husks stand still, he says that he only wanted nobody to be alone. The white card falls out of his hand. Pick it up, take two or three steps, and he gets up again: he does not speak any more (husks do not), cannot be hurt, and is slow. His own sheet: the head tipped to one side. The glass gives way: a countdown, to be spent on getting into the glass cabin and shutting it. From there you see the vacuum take everything.
- **The glass shot out early:** it cracks in three steps, with a warning. Without him in the room: game over. With him in it: the third ending, neither of you gets away. Broken from outside: he goes, the card stays, and nobody gets up again.
- **The white card** opens both, as the orange one opens all vaults. The choice is which ship you get into, at the green mark beside it: Marr's ship, with crate 4471 on board (you take it home, as Kestrel asked), or a liner (the crate stays; if you opened the door of his hangar before, it is gone for good).

## Still to do

- (Nothing: the light and the music are its own now.)

Done since: the freight lift (`goDown` in `shipbay.ts`: two by two, a double door, a second violet lock in the Cargo Hold, on Nightmare and in the Choir), the deck as the eighth of the station (index 7; the plan of the other seven does not change), Marr in both places until he falls in one, the liner at the gate that boards in Departures, and a lift up to that gate. Marr in the control room, his second form, the window (`pane` in `src/core/game.ts`), the cabin, the third ending, the pages of the deck (`BAY_LOGS`), space behind the window. His reinforcements come out of the observation rooms, as no lift of theirs goes here.

## Sheets (all there)

Both exactly like `overseer1` and `trooper1` (see ENEMIES.md): the same rows, cells, size, magenta ground, black outline, light from above left.

- **overseer_husk1**: Overseer Marr after his death, moved by his implant. The same man, coat and crown of antennae as `overseer1`. The head is tipped far to his right shoulder and stays there in every cell, the mouth hangs open a little, the eyes are empty, both arms hang loose. The implant at the side of his neck glows bright violet, brighter than in any other husk. A dark stain on the shirt. He walks slowly and drags one foot. No row of him aiming: instead he reaches out with one hand.
- **husk_suit1**: a husk in a worn orange and white space suit, the visor cracked, behind it a dim violet light. Thick boots with a ring of blue light at the soles: magnets. A cutting torch in the right hand. It walks heavily and never lifts both feet.

### Flat panels

Flat paintings seen straight on, no perspective, no shadow on the ground, pixel art in the style of the fuse box and the transformer (`art/gen/utility`): dark steel, worn edges, yellow and black hatching, light from above left. The panel fills the picture to its edges. What lies outside its outline: pure magenta #FF00FF. No depth or normal maps, no glow maps: those are made by script. No words that have to be read.

- **bay_panel.png**, 512x256, 2 by 1 cells of 256: the top of the desk under the glass, from which a hangar is opened. Left: a dark screen with a plain drawing of a hangar and its shutter, below it three small round lamps in a row, all off. Right: one big square push button in a yellow and black frame, with a guard bar over it. Second cell: the front of the same desk, with a vent, two cable glands and a hatched foot.
- **bay_panel_dead.png**, the same two cells, burnt out: cracked screen, soot.
- **bay_shutter.png**, 512x512, has to repeat from left to right: the roller shutter of a hangar, broad ribs of grey steel, scratches, a hatched bar along the foot.
- **bay_frame.png**, 256x256, has to repeat from top to bottom: the post beside the shutter, with a rail and a red lamp that is off.

For the ships. They are built of simple bodies (boxes, wedges, cylinders); each picture is one side of one body, without a background, 256 px to a metre and a half:

- **wreck_side.png**, 1024x256: left side of the hull of a small courier ship, nose to the left. White and orange paint, scorched and torn, a long gash in the middle through which ribs and cables show, no name on it but a stencilled "K-06".
- **wreck_top.png**, 1024x512: the same hull from above, nose to the left. A cockpit window, smashed, a hatch that has been cut open, one row of holes burnt by a laser, all in a line.
- **wreck_wing.png**, 512x256: a stub wing from above, broken off at the end.
- **wreck_engine.png**, 256x256: the round nozzle of its engine from behind, cold.
- **marr_side.png**, 1024x256, **marr_top.png**, 1024x512, **marr_engine.png**, 256x256: the Overseer's own ship, nose to the left. Narrow and old-fashioned, very clean, dark violet and silver, one small round window, a tall thin antenna mast folded along its back.
- **clamp.png**, 256x256: a clamp that holds a ship to the floor, from the side, steel and hatched.

The liners need nothing: they have the hull of the ship in the ending (`public/space/boat.png`).

## Marr's fight after the first try-out (0.9.56)

- Only a shot aimed at the big window cracks it, no blast (he stands beside it: three frags at him broke it).
- He has three quarters of his health on the Signal Deck, no sentry, no jammer in the room, and gathers himself between two signals on every difficulty. He comes up to four cells.
- The alarm reaches who is near, not the hangars. Waves of four at most, and the next one only when three or fewer are left.
- His signal does not go through the shut cabin. He comes to its door, knocks five times, and it opens.
- Welded doors of the room take half of each blow.
- `?test=bay` is as on Normal, `?test=bay3` as in a Nightmare station.
- The ship at the gate is called a shuttle, and by the crew the bus. (In the code it is still `liner`.)
- The husks that stand still after Marr fell change places with you, like the cleaning robot. Nothing aims at them by itself; a tap walks.
