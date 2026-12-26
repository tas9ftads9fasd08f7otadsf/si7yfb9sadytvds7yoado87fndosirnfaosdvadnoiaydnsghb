export interface Spot {
  x: number;
  y: number;
}

/** 374 As the app's area picker: a shape under a fingertip across is a slip, not an area. */
export const LEAST_ACROSS = 44;
/** 374 The ring goes in the address, which a phone reads up to 32 KB of. */
export const MOST_POINTS = 200;

export function isLargeEnough(path: Spot[]): boolean {
  if (path.length < 3) return false;
  const across = path.map((spot) => spot.x);
  const down = path.map((spot) => spot.y);
  return (
    Math.max(...across) - Math.min(...across) >= LEAST_ACROSS && Math.max(...down) - Math.min(...down) >= LEAST_ACROSS
  );
}

function offLine(spot: Spot, from: Spot, to: Spot): number {
  const [dx, dy] = [to.x - from.x, to.y - from.y];
  const length = Math.hypot(dx, dy);
  if (!length) return Math.hypot(spot.x - from.x, spot.y - from.y);
  return Math.abs(dy * (spot.x - from.x) - dx * (spot.y - from.y)) / length;
}

/** Douglas-Peucker: every spot farther than `slack` pixels from the line kept. */
function kept(path: Spot[], slack: number): Spot[] {
  const keeps = new Set([0, path.length - 1]);
  const spans: [number, number][] = [[0, path.length - 1]];
  for (let span = spans.pop(); span; span = spans.pop()) {
    const [first, last] = span;
    let [farthest, distance] = [first, slack];
    for (let at = first + 1; at < last; at++) {
      const off = offLine(path[at]!, path[first]!, path[last]!);
      if (off > distance) [farthest, distance] = [at, off];
    }
    if (farthest === first) continue;
    keeps.add(farthest);
    spans.push([first, farthest], [farthest, last]);
  }
  return path.filter((_, at) => keeps.has(at));
}

/** The drawn path with no more spots than the address holds, its shape kept to a pixel where it can be. */
export function simplified(path: Spot[], most = MOST_POINTS): Spot[] {
  let made = path;
  for (let slack = 1; made.length > most; slack *= 1.5) made = kept(path, slack);
  return made;
}
