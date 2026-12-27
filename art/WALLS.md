# Two new walls and two new floors for Voidrogue

Make four seamless textures for "Voidrogue", a sci-fi horror roguelike seen from above at a tilt. Use your image generation tool. Write no game code and change no existing file.

Look at these first and match their size of pixels, amount of detail, dark outlines and wear:
`engine/public/textures/medwall1/diffuse.png`, `crewwall1/diffuse.png`, `floor2/diffuse.png`, `medfloor1/diffuse.png`.

## Work in passes, and stop after each

- PASS 1: the four colour maps
- PASS 2: `_depth` for all four
- PASS 3: `_gloss` and `_metal` for all four, `_glow` for the two walls

Save to `art/gen/walls/` as PNG, exactly 1024 x 1024: `<name>_color.png`, `<name>_depth.png`, `<name>_gloss.png`, `<name>_metal.png`, `<name>_glow.png`.

## Every texture

- Seen exactly from the front (walls) or from straight above (floors). No perspective.
- Fills the whole square. One picture is one cell of the game: a wall panel as wide as it is high, or one floor tile.
- Floors are seamless on all four sides, walls seamless from left to right. Joints between plates run along the edge, half on each side, so that they meet.
- Nothing striking that would show as a pattern when it stands forty times side by side: no single big stain, no unique symbol. Wear is small and spread evenly.
- Pixel art, chunky readable pixels, about 32 colours. Clean albedo: even light, no cast shadows, no highlights, no glow around lamps.
- Mid brightness, low contrast on floors: figures, blood and coloured marks have to stand out from them.
- No text, no logos.

## The four

**hydrowall1**, Hydroponics. A panel of pale sage-green enamelled metal, ribbed vertically in the upper half. Across the middle two thin irrigation pipes in dull copper with small valves, a condensation-streaked band below them, a narrow dark green stripe near the lower edge. A little moss and a few thin roots creep up from the bottom joint. One very thin horizontal grow light, soft pink, right under the upper edge.

**hydrofloor1**, Hydroponics. Four square drain plates of grey-green cast metal with small round holes in rows, wet dark joints between them, moss in the joints, here and there a flat root or a small leaf. No holes bigger than 1/20 of the tile.

**labwall1**, Laboratories. Clean, cold and a little wrong. Smooth off-white ceramic panels, two above and one wide below, thin black rubber seals between them, small countersunk screws. A narrow strip of frosted glass at two thirds of the height with a faint violet light behind it. Hairline cracks in the ceramic, brownish drips below two of the screws.

**labfloor1**, Laboratories. Pale grey-violet hexagonal tiles, about six across, with dark thin joints. Some tiles slightly darker, a few chipped at the corner. The hexagon pattern has to close on all four sides.

## PASS 2: depth

"Convert this image into a grayscale height map. Keep its exact geometry and size, pixel-aligned with it. White is nearest to the viewer, mid grey is the main surface, dark is recessed. Pipes, valves, roots and moss are rounded and have smooth gradients; plates are flat with soft bevelled edges. Holes and joints are dark. Paint, stains, drips and colours have no height. No lighting, no noise." The depth map is seamless on the same sides as its colour map.

## PASS 3: material

- gloss: white is polished or wet, mid grey is painted metal or ceramic, black is matte like moss and rubber
- metal: black and white only, white where bare metal shows
- glow: the colour map with everything pure black except the light strip, in its own colour

## Check before you save

Put each texture 3 x 3 times side by side (walls 3 x 1) and look at the result: no visible seam, no eye-catching repeat. Depth, gloss, metal and glow lie exactly on the colour map; correct a shift with a script instead of generating again. At the end of each pass list the files and say which you are not satisfied with.
