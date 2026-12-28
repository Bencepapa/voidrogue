#!/bin/sh
# Makes the walls and floors of art/gen/walls (or the folder given) into public/textures/<name>1, with the engine's own converter.
# Needs the packages of the voidcrew repository (npm install there): VOIDCREW=<its folder> sh tools/walls.sh [folder]
set -e
here=$(cd "$(dirname "$0")/.." && pwd); src=${1:-$here/art/gen/walls}; tmp=$(mktemp -d); python3 "$here/tools/walls.py" "$src" "$tmp"
cd "${VOIDCREW:-$here/../voidcrew}"
for n in hydrowall1 hydrofloor1 labwall1 labfloor1; do
	glow=""; [ -f "$tmp/${n}_glow.png" ] && glow="--glow $tmp/${n}_glow.png"
	node_modules/.bin/tsx scripts/process-texture.ts --diffuse "$tmp/${n}_color.png" --depth "$tmp/${n}_depth.png" --gloss "$tmp/${n}_gloss.png" --metal "$tmp/${n}_metal.png" $glow --out "$here/public/textures/$n" $( [ $n = hydrofloor1 ] && echo "--normal-strength 1.8" )
done
python3 "$here/tools/walls.py" --join "$here/public/textures"
rm -r "$tmp"
