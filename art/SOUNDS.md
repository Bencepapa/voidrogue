# Sounds for Voidrogue

What is played, when, and what is wanted instead. Mono, dry (the game adds the echo of the room itself), WAV or MP3, no silence before the sound.
**One file holds exactly one sound**: the last recordings had two or three in a row, and that was heard as an odd second click.
Files go to `public/sounds/fx/<name>.mp3`; the names are those of the first column.

## First: what is not good yet

| name | when | now | wanted | seconds | search for |
| --- | --- | --- | --- | --- | --- |
| pistol | your pistol | rebuilt from the recording: lower, no hiss, no second click | a short, dry, low shot, more thump than crack, clearly weaker than the shotgun | 0.3 | `pistol shot dry close`, `9mm single gunshot`, `silenced pistol thump` |
| laser | your laser | rebuilt: one falling tone and a thump | one electric discharge that falls in pitch, no hiss before it, no click after it | 0.4 | `laser zap low`, `plasma shot heavy`, `electric discharge short` |
| shotgun | your shotgun | recorded shot, and now the pump after it | as it is; a better pump is welcome | 1.0 | `shotgun shot pump`, `12 gauge blast` |
| splash | a step in fuel or acid | made: dull, with drips | one boot in a shallow puddle, thick, no smacking | 0.3 | `boot step puddle`, `footstep mud wet`, `slosh short` |
| page | any page but those about cards and locks | made: rustling paper | one sheet of paper picked up | 0.4 | `paper pick up`, `page turn single` |
| call | Marr calls husks or machines to him | made: a deep chord that bends down, a murmur under it | a deep voice without words through an old loudspeaker, or a low horn; nothing that screams | 2 | `deep horn drone hit`, `demon voice low reverse`, `foghorn distorted` |
| tannoy | Marr speaks over the loudspeakers | made: click, crackle, murmur. The chime is gone, it was taken for the lift | a loudspeaker is switched on, a man murmurs without words, off | 2.5 | `intercom radio chatter`, `pa system click static` |
| voice | Marr speaks in your head | made: a low chord and a murmur | a whisper without words, close to the ear, over a low hum | 3 | `whispers unintelligible`, `ghost voice low` |
| lift | your own ride | made | a door shuts, a heavy cabin starts, hums and stops with one bell | 4 | `freight elevator ride`, `elevator industrial` |
| bell | a lift comes up elsewhere: more of them | made: one far bell | one old lift bell, far off | 1 | `elevator bell single`, `service bell far` |
| door | a door opens | a stone door, twice as fast, with air | a steel sliding door on air | 0.5 | `sci-fi door open`, `pneumatic door` |
| scratch | something behind a grating | made | claws on sheet metal | 1.5 | `claws scratch metal`, `rat in vent` |
| rustle | something moves on through the duct | made | something soft drags through a duct | 1 | `crawl vent`, `cloth drag metal` |
| roll | a wheelchair or a crate is pushed | made | squeaking small wheels | 0.5 | `wheelchair squeak`, `cart wheels squeak` |
| wake | a husk gets up again | made | bones and a breath drawn in | 1.5 | `zombie rise`, `gasp inhale creepy` |
| smoke | a smoke grenade | made | a pop, then gas | 1.5 | `smoke grenade hiss` |

## Recorded, and good

enemy (their shots), acid, boom, break, hit (one of them is hit), hurt (you are), shield, shielded, strike, bite, pickup, card, log (a page about a card or a lock: the chime), unlock, locked, console, off, aim (a sentry or a robot takes aim), beep (something is about to blow up), alarm, ally, toss, set, emp, vent, mend, hum (the jammer), and those who notice you: insect (crawler high, skitter, spitter, stalker, queen deep), husk, loader, robot. shriek is the queen, when she calls her eggs.

## Made by the game, and good enough

weld, bang, klaxon, gas, pop, rain, echo, freeze, switch, burn, leak, seal.

## Music

Seven pieces, one for each deck: Ghost in the Wind (Quarantine), Tales of Darkness (Concourse), Whispers in the Dark (Hydroponics), Dungeon (Cargo Hold), Scarry (Laboratories), Cemetery (Reactor), Crypt (Signal Deck, and until there is a better one the title).
Wanted: `public/sounds/title.mp3`, 1 to 3 minutes, a loop: slow, sad rather than frightening, a few notes that one remembers, because somebody whistles the first half of a tune at the end of the game. Search for `dark ambient piano space`, `sci-fi horror main theme`, `lonely space ambient melody`.

## State, 2026-12-29

The second lot is in: pistol, laser, shotgun with its pump, page, call, tannoy, voice, lift, wake, smoke and the title music. Bell, scratch, rustle and roll stay as the game makes them: he liked those better.
**Still missing: `splash` and `door`.** The files `07_liquid_footstep.wav` and `15_pneumatic_door.wav` came out empty (peak 0.00).

## For Codex

Make those two again, each as a file of its own (PCM16, 48 kHz) in `art/gen/sfx2/`: `splash.wav`, one boot in a shallow thick puddle, 0.3 s; `door.wav`, a steel sliding door on air, 0.5 s. One sound in one file, less than 5 ms before it, peak at -3 dB, no reverb. Measure the peak before you hand them over: the last ones were silent.
