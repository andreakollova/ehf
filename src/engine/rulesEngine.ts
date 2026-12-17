import { getPitchDims } from '../core/tuning';
import type { CardType, MatchFormat, RuleSetConfig } from '../core/types';

/**
 * Checks whether (x, z) is inside the target shooting circle (D).
 * attackingSide = 1 means attacking +X goal; -1 means attacking -X goal.
 */
export function isInsideShootingCircle(
  x: number,
  z: number,
  attackingSide: 1 | -1,
  format: MatchFormat
): boolean {
  if (format === 'hockey5s') return true;
  const dims = getPitchDims(format);
  const goalX = (dims.length / 2) * attackingSide;
  // Must be on pitch side of backline
  if (attackingSide === 1 && x > goalX + 0.15) return false;
  if (attackingSide === -1 && x < goalX - 0.15) return false;

  const halfGoal = dims.goalWidth / 2;
  const r = dims.circleRadius;

  if (Math.abs(z) <= halfGoal) {
    return Math.abs(goalX - x) <= r;
  }
  const postZ = z > 0 ? halfGoal : -halfGoal;
  const dx = x - goalX;
  const dz = z - postZ;
  return dx * dx + dz * dz <= r * r;
}

export function isInside23mZone(x: number, attackingSide: 1 | -1, format: MatchFormat): boolean {
  const dims = getPitchDims(format);
  const goalX = (dims.length / 2) * attackingSide;
  return Math.abs(goalX - x) <= dims.line23m;
}

export interface FoulDecision {
  foulType: 'backstick' | 'feet' | 'dangerous_ball' | 'tackle_foul' | 'deliberate_circle';
  offendingTeam: 'home' | 'away';
  restart: 'FreeHit' | 'PenaltyCorner' | 'PenaltyStroke';
  card?: CardType;
  label: string;
}

export function evaluateFoulConsequence(
  foulType: FoulDecision['foulType'],
  offendingTeam: 'home' | 'away',
  x: number,
  z: number,
  format: MatchFormat,
  rules: RuleSetConfig
): FoulDecision | null {
  if (foulType === 'backstick' && !rules.enforceBackstick) return null;
  if (foulType === 'feet' && !rules.enforceFeet) return null;
  if (foulType === 'dangerous_ball' && !rules.enforceDangerousBall) return null;

  // Defending side of offendingTeam: home defends -X, away defends +X
  const defendedGoalSide: 1 | -1 = offendingTeam === 'home' ? -1 : 1;
  const inOwnCircle = isInsideShootingCircle(x, z, defendedGoalSide, format);
  const inOwn23 = isInside23mZone(x, defendedGoalSide, format);

  let restart: FoulDecision['restart'] = 'FreeHit';
  let card: CardType | undefined;

  if (format === '11v11' && inOwnCircle) {
    restart = foulType === 'deliberate_circle' ? 'PenaltyStroke' : 'PenaltyCorner';
  } else if (format === '11v11' && inOwn23 && foulType === 'deliberate_circle') {
    restart = 'PenaltyCorner';
  }

  if (rules.enableCards) {
    if (foulType === 'deliberate_circle') {
      card = Math.random() > 0.45 ? 'yellow' : 'green';
    } else if (foulType === 'tackle_foul' && Math.random() > 0.72) {
      card = 'green';
    } else if (foulType === 'dangerous_ball' && Math.random() > 0.78) {
      card = 'green';
    }
  }

  const labelMap: Record<FoulDecision['foulType'], string> = {
    backstick: 'Backstick Infringement',
    feet: 'Foot / Body Obstruction',
    dangerous_ball: 'Dangerous Raised Ball',
    tackle_foul: 'Stick Interference / Hacking',
    deliberate_circle: 'Deliberate Foul in Circle',
  };

  return {
    foulType,
    offendingTeam,
    restart,
    card,
    label: labelMap[foulType],
  };
}
