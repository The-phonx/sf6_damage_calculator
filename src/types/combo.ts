export type MoveCategory =
  | "normal"
  | "unique"
  | "targetCombo"
  | "jump"
  | "special"
  | "super"
  | "throw"
  | "system";

export type DamageValue = number | number[];

export type StarterScalingProfile =
  | "general"
  | "lightNormalOr2mk"
  | "starter20"
  | "starter30";

export type FirstMoveHitType = "normal" | "counter" | "punishCounter";

export type SuperArtLevel = 1 | 2 | 3 | "CA";

export interface ComboDamageOptions {
  firstMoveHitType: FirstMoveHitType;
  perfectParry: boolean;
  crush: boolean;
  rawParryDriveRush: boolean;
}

export interface MoveData {
  id: string;
  name: string;
  input: string;
  notation: string;
  category: MoveCategory;
  damage: DamageValue;
  startup?: number;
  activeFrames?: number;
  recoveryFrames?: number;
  hitAdvantage?: number;
  punishCounterHitAdvantage?: number;
  hitstun?: number;
  juggleStart?: number;
  juggleIncrease?: number;
  juggleLimit?: number;
  driveRushJuggleLimit?: number;
  knockdown?: boolean;
  canComboInLimitedJuggleState?: boolean;
  entersLimitedJuggleState?: boolean;
  endsLimitedJuggleStateInKnockdown?: boolean;
  cancel?: string[];
  driveRushCancelable?: boolean;
  driveRushCancelHitAdvantage?: number;
  starterScalingProfile?: StarterScalingProfile;
  followupScalingPenalty?: number;
  comboedIntoScalingHits?: number;
  specialCancelHitCount?: number;
  minimumScaling?: number;
  superArtLevel?: SuperArtLevel;
  notes?: string;
}

export interface CharacterData {
  id: string;
  name: string;
  game: "Street Fighter 6";
  health: number;
  sources: string[];
  moves: MoveData[];
}

export interface ComboStepInput {
  moveId: string;
  driveRush?: boolean;
  specialCancel?: boolean;
}

export interface DamageRules {
  generalAttackScaling: number[];
  lightNormalOr2mkStarterScaling: number[];
  starter30AttackScaling: number[];
  minimumScaling: number;
  counterHitDamageBonus: number;
  punishCounterDamageBonus: number;
  perfectParryScalingMultiplier: number;
  crushScalingMultiplier: number;
  driveRushScalingMultiplier: number;
}

export interface DamageHitBreakdown {
  moveId: string;
  moveName: string;
  attackIndex: number;
  hitIndex: number;
  baseDamage: number;
  scaling: number;
  damageBonus: number;
  scaledDamage: number;
  runningTotal: number;
}

export interface DamageResult {
  totalDamage: number;
  remainingHealth: number;
  hits: DamageHitBreakdown[];
  finalScaling: number;
}
