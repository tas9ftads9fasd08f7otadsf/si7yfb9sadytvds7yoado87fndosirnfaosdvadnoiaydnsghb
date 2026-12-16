/** A border too near an edge leaves one map a sliver nobody can grab. */
export const EDGE = 0.1;

/** AEzw The border's place, as a share of the map's width, from where the pointer is. */
export function borderAt(x: number, left: number, width: number): number {
  if (!(width > 0)) return 0.5;
  return Math.min(1 - EDGE, Math.max(EDGE, (x - left) / width));
}

/** AEzw The right map shows only what lies right of the border. */
export function clipOf(share: number): string {
  return `inset(0 0 0 ${(share * 100).toFixed(2)}%)`;
}
