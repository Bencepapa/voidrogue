# The station, the planet and the stars of Voidrogue

Pictures for the title screen and for the short film at the end of "Voidrogue", a sci-fi horror roguelike. Use your image generation tool. Write no game code and change no existing file. Save to `art/gen/space/` as PNG.

Look at these first, for the size of the pixels and the mood:

- `art/guide/title_now.png` and `art/guide/ending_now.png`: what the game shows today. The shapes are right, the surfaces are bare
- `public/actors/hero_pistol1/diffuse.png` and `public/actors/trooper1/diffuse.png`: the pixel art of the game

## What it is

An old research station in orbit of a planet that has only a number. Seven round decks, one over the other, widest in the middle, like a stack of plates on a spine, with boxes and tanks bolted to the sides, a dish and a mast on top. Heavy, dirty, built by the lowest bidder forty years ago. Nobody answers its radio. The planet below is cold, blue and indifferent. The last light that stays on is violet.

## The look

- Pixel art as in a good science-fiction adventure of the early nineties: chunky readable pixels, hard edges, dithering in place of soft gradients, about 48 colours in a picture. One pixel of the art is about 1/256 of the height of the picture, unless it says otherwise below
- Night blues and greys. Warm light only in windows, violet only where it is asked for
- No text, no letters, no logos, no numbers. No ship, station or planet that anybody knows from a film or a game
- Nothing drawn that the game adds itself: no title, no blinking lamps, no engine flame

## Work in passes, and stop after each

### PASS 1: the title

The name of the game stands over the upper third, a menu over the lower half in the middle. A phone shows only the middle of these pictures, 45% of the width.

- `title_back.png`, 2048 x 1536, opaque. A retro pixel sky: near-black blue, few big stars and many small ones, a very faint band of dust in dithered dark blue and violet from the lower left to the upper right. At the bottom the curve of the planet, seen from far above, its highest point in the middle at 72% of the height from the top. A thin bright line of air along its edge, clouds in dithered pale blue, the night side toward the bottom. The upper third calm and dark: letters stand there
- `title_station_color.png`, 1536 x 1024, on flat #FF00FF with hard edges. The station from the side and slightly from below, exactly upright, its spine over the middle of the picture, mast included, at least 16 px of magenta all round. Every window is DARK. Lit weakly from the upper left, a thin blue rim of light from the planet below
- `title_station_glow.png`, the same size: pure black, and only the windows that are lit, each a small hard block of warm yellow (#ffd9a0), one or two red, on the top deck only violet ones (#c78bff). About one window in six is lit. It lies exactly on the windows of `title_station_color.png`

### PASS 2: planet and sky for the film

Both are wrapped round a ball. 2048 x 1024, twice as wide as high. The left and the right edge meet without a seam.

- `planet_color.png`: the whole planet unrolled (equirectangular). Deep blue sea, no land that looks like a continent of Earth, two or three dark broken island chains, much cloud in long bands and two big slow whirls. Clouds in dithered pale blue and white, so that they read as weather and not as noise. Even light: no day side and no night side, no edge of light. Near the upper and lower edge everything is drawn out sideways, as it has to be, and ends in one even colour
- `sky_color.png`: the whole sky unrolled. Near-black blue. Small stars of one pixel, a few of four to nine pixels in a cross, pale blue, white and some warm yellow. One faint dithered band of dust and two small far nebulae in dark violet and teal. Not evenly spread: there are empty places. The dimmest third of it calm. Nothing in the upper and lower tenth but small stars. One pixel of the art is 2 px here

### PASS 3: surfaces

- `deck_color.png`, 1024 x 512: the wall of one round deck, unrolled, seen exactly from the front. The left and the right edge meet without a seam; it is repeated many times round the station, so nothing striking on it. Plates of grey-blue painted steel with rivets, scratches and streaks of dirt that run down, a thicker rim along the top and the bottom, two rows of small windows, about ten in a row, all DARK, not all the same: some have a shutter, one is patched over
- `deck2_color.png`, 1024 x 512: the same with other plates: darker, with pipes, vents and a hatch, windows at the same places
- `hull_color.png`, 1024 x 1024, seamless on all four sides: what is seen of the decks from above and below, and the boxes on the sides. Bare plates in different greys, seams, small hatches, a few cables, no windows
- `boat_color.png`, 1024 x 1024: the skin of a small, stubby lifeboat, unrolled round its body. The left and the right edge meet. The upper edge is the nose, the lower edge the engine. Off-white paint, worn to the metal at the nose, one broad rust-red band at a third of the height from the top, small hatch, rivets, black soot toward the lower edge
- `fin_color.png`, 256 x 256: a flat fin in the same rust red, scratched, filling the whole square

### PASS 4: height and light

- `deck_depth.png`, `deck2_depth.png`, `hull_depth.png`, `boat_depth.png`: grayscale height maps, made from the finished colour pictures. White is nearest to the viewer, mid grey is the plate, dark is recessed. Rivets and pipes are rounded, windows lie deeper. Dirt, scratches and paint have no height. Seamless on the same sides
- `deck_glow.png`, `deck2_glow.png`: pure black, and only the panes of the windows in #ffd9a0, about two of three of them, exactly on the windows of the colour picture

## Check before you save

- Put `deck_color`, `deck2_color`, `planet_color`, `sky_color` and `boat_color` three times side by side, `hull_color` 3 x 3: no seam, and nothing that catches the eye again and again
- The edge itself: whatever crosses it (a joint, a pipe, a cloud) is as dark and as wide there as everywhere else, in the height maps too
- glow and depth lie exactly on their colour picture; correct a shift with a script instead of generating again
- the background of `title_station_color` is exactly #FF00FF, with no magenta left in the outline

At the end of each pass list the files and say what you are not satisfied with.
