import { loopOf } from "./loops.ts";
import type { Hum } from "./hums.ts";

// (a loop takes a phone some tenths of a second to make: the game goes on meanwhile)
const page = self as unknown as { onmessage: (e: MessageEvent<{ kind: Hum; rate: number }>) => void; postMessage(m: unknown, move: Transferable[]): void };
page.onmessage = ({ data: { kind, rate } }) => { const loop = loopOf(kind, rate); page.postMessage({ kind, loop }, [loop.buffer]); };
