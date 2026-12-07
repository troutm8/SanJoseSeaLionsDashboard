/**
 * Which net a shot was aimed at, in stored rink feet (x -100..100 from centre ice).
 *
 * The feed normalizes direction for the whole game: the away team always attacks +x and the
 * home team -x, in every period (checked over every game through 2026-12-06). Scorers
 * occasionally tag a stretch of shots at the wrong end, though, about 4% of them. A shot on
 * goal from behind the shooter's own blue line does not happen, so a shot deep in the "wrong"
 * zone is taken at its location; anything in the neutral zone follows the team's direction.
 */
export const BLUE_LINE = 25;

/** +1 if the shot was at the +x net, -1 if at the -x net. */
export function attackSign(x: number, shooterIsHome: boolean | null | undefined): 1 | -1 {
  if (Math.abs(x) > BLUE_LINE || shooterIsHome == null) return x >= 0 ? 1 : -1;
  return shooterIsHome ? -1 : 1;
}

/** Rotate a shot so the given side attacks right (+x) and the other left. */
export function orient(s: { x: number; y: number; shooterIsHome?: boolean | null }, attacksRight: boolean): { x: number; y: number } {
  const sign = attackSign(s.x, s.shooterIsHome);
  const flip = attacksRight ? sign < 0 : sign > 0;
  return flip ? { x: -s.x, y: -s.y } : { x: s.x, y: s.y };
}
