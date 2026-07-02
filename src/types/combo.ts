export type MoveCategory =
  | "normal"
  | "unique"
  | "targetCombo"
  | "jump"
  | "special"
  | "super"
  | "throw";

export type DamageValue = number | number[];

export interface MoveData {
  id: string;
  name: string;
  input: string;
  notation: string;
  category: MoveCategory;
  damage: DamageValue;
  startup?: number;
  cancel?: string[];
  followupScalingPenalty?: number;
  minimumScaling?: number;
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
}

export interface DamageRules {
  initialScaling: number;
  scalingStep: number;
  minimumScaling: number;
}

export interface DamageHitBreakdown {
  moveId: string;
  moveName: string;
  hitIndex: number;
  baseDamage: number;
  scaling: number;
  scaledDamage: number;
  runningTotal: number;
}

export interface DamageResult {
  totalDamage: number;
  remainingHealth: number;
  hits: DamageHitBreakdown[];
  finalScaling: number;
}
