import type {
  CharacterData,
  ComboDamageOptions,
  ComboStepInput,
  DamageResult,
  DamageRules,
  MoveData,
} from "@/types/combo";

export const defaultDamageRules: DamageRules = {
  generalAttackScaling: [1, 1, 0.8, 0.7, 0.6, 0.5, 0.4, 0.3, 0.2, 0.1],
  lightNormalOr2mkStarterScaling: [
    1, 0.8, 0.7, 0.6, 0.5, 0.4, 0.3, 0.2, 0.1, 0.1,
  ],
  starter30AttackScaling: [1, 0.7, 0.6, 0.5, 0.4, 0.3, 0.2, 0.1, 0.1],
  minimumScaling: 0.1,
  counterHitDamageBonus: 1.2,
  punishCounterDamageBonus: 1.2,
  perfectParryScalingMultiplier: 0.5,
  crushScalingMultiplier: 0.8,
  driveRushScalingMultiplier: 0.85,
};

export const defaultComboDamageOptions: ComboDamageOptions = {
  firstMoveHitType: "normal",
  perfectParry: false,
  crush: false,
  rawParryDriveRush: false,
};

export function getMoveHits(move: MoveData, step?: ComboStepInput): number[] {
  const hits = Array.isArray(move.damage) ? move.damage : [move.damage];

  if (
    step?.specialCancel &&
    typeof move.specialCancelHitCount === "number"
  ) {
    return hits.slice(0, move.specialCancelHitCount);
  }

  return hits;
}

function getAttackScaling(
  combo: ComboStepInput[],
  movesById: Map<string, MoveData>,
  rules: DamageRules,
): number[] {
  const starter = combo
    .map((step) => movesById.get(step.moveId))
    .find((move) => move && !isSystemMove(move));

  if (
    starter?.starterScalingProfile === "lightNormalOr2mk" ||
    starter?.starterScalingProfile === "starter20"
  ) {
    return rules.lightNormalOr2mkStarterScaling;
  }

  if (starter?.starterScalingProfile === "starter30") {
    return rules.starter30AttackScaling;
  }

  return rules.generalAttackScaling;
}

function getFirstMoveDamageBonus(
  options: ComboDamageOptions,
  rules: DamageRules,
): number {
  if (options.firstMoveHitType === "counter") {
    return rules.counterHitDamageBonus;
  }

  if (options.firstMoveHitType === "punishCounter") {
    return rules.punishCounterDamageBonus;
  }

  return 1;
}

function getGlobalScalingMultiplier(
  options: ComboDamageOptions,
  rules: DamageRules,
): number {
  return [
    options.perfectParry ? rules.perfectParryScalingMultiplier : 1,
    options.crush ? rules.crushScalingMultiplier : 1,
  ].reduce((product, multiplier) => product * multiplier, 1);
}

function floorScalingPercent(scaling: number): number {
  return Math.floor(scaling * 100) / 100;
}

function getScalingStep(scaling: number[], index: number): number {
  return (
    scaling[index] ??
    scaling[scaling.length - 1] ??
    defaultDamageRules.minimumScaling
  );
}

function isLevel3SuperArt(move: MoveData): boolean {
  return move.category === "super" && move.superArtLevel === 3;
}

function isDriveRushStep(
  step: ComboStepInput,
  move: MoveData,
): boolean {
  if (step.driveRush && move.category === "system") {
    return true;
  }

  if (step.driveRush && move.driveRushCancelable) {
    return true;
  }

  return Boolean(
    step.driveRush &&
      move.category === "normal" &&
      move.cancel?.some((cancelType) => ["special", "super"].includes(cancelType)),
  );
}

function isSystemMove(move: MoveData): boolean {
  return move.category === "system";
}

function countsEachHitForComboScaling(move: MoveData): boolean {
  return move.category === "targetCombo";
}

function getScalingHitCount(
  move: MoveData,
  damagingStepIndex: number,
  hitCount: number,
): number {
  if (countsEachHitForComboScaling(move)) {
    return hitCount;
  }

  if (damagingStepIndex > 0 && move.comboedIntoScalingHits) {
    return move.comboedIntoScalingHits;
  }

  return 1;
}

function shouldApplyFirstMoveDamageBonus(
  move: MoveData,
  damagingStepIndex: number,
  hitIndex: number,
): boolean {
  if (damagingStepIndex !== 0) {
    return false;
  }

  if (move.category === "targetCombo") {
    return hitIndex === 0;
  }

  return true;
}

function isSpecialCancelIntoLevel3SuperArt(
  move: MoveData,
  previousMove: MoveData | undefined,
): boolean {
  return isLevel3SuperArt(move) && previousMove?.category === "special";
}

function getBaseMoveScaling(
  move: MoveData,
  previousMove: MoveData | undefined,
  attackIndex: number,
  attackScaling: number[],
): number {
  if (!isSpecialCancelIntoLevel3SuperArt(move, previousMove)) {
    return getScalingStep(attackScaling, attackIndex);
  }

  if (attackIndex === 1) {
    return Math.max(0, getScalingStep(attackScaling, attackIndex) - 0.1);
  }

  return getScalingStep(attackScaling, attackIndex + 1);
}

export function calculateComboDamage(
  character: CharacterData,
  combo: ComboStepInput[],
  options: ComboDamageOptions = defaultComboDamageOptions,
  rules: DamageRules = defaultDamageRules,
): DamageResult {
  const movesById = new Map(character.moves.map((move) => [move.id, move]));
  const attackScaling = getAttackScaling(combo, movesById, rules);
  const firstMoveDamageBonus = getFirstMoveDamageBonus(options, rules);
  const globalScalingMultiplier = getGlobalScalingMultiplier(options, rules);
  let driveRushScalingActive = false;
  let followupScalingCap = 1;
  let scalingAttackIndex = 0;
  let damagingStepIndex = 0;
  let totalDamage = 0;

  const hits = combo.flatMap((step, stepIndex) => {
    const move = movesById.get(step.moveId);
    const previousStep = combo[stepIndex - 1];
    const previousMove = previousStep
      ? movesById.get(previousStep.moveId)
      : undefined;

    if (!move) {
      throw new Error(`Unknown move id: ${step.moveId}`);
    }

    if (isSystemMove(move)) {
      return [];
    }

    if (
      previousStep &&
      previousMove &&
      isDriveRushStep(previousStep, previousMove) &&
      !(isSystemMove(previousMove) && damagingStepIndex === 0)
    ) {
      driveRushScalingActive = true;
    }

    const moveHits = getMoveHits(move, step);
    const scaleEachHit = countsEachHitForComboScaling(move);
    const scalingHitCount = getScalingHitCount(
      move,
      damagingStepIndex,
      moveHits.length,
    );
    const breakdown = moveHits.map((baseDamage, index) => {
      const hitAttackIndex = scalingAttackIndex + (scaleEachHit ? index : 0);
      const baseScaling = getBaseMoveScaling(
        move,
        previousMove,
        hitAttackIndex,
        attackScaling,
      );
      const moveScaling = Math.min(baseScaling, followupScalingCap);
      const minimumScaling = move.minimumScaling ?? 0;
      const scaledComboScaling = floorScalingPercent(
        moveScaling *
        globalScalingMultiplier *
        (driveRushScalingActive ? rules.driveRushScalingMultiplier : 1),
      );
      const appliedScaling = Math.max(scaledComboScaling, minimumScaling);
      const damageBonus = shouldApplyFirstMoveDamageBonus(
        move,
        damagingStepIndex,
        index,
      )
        ? firstMoveDamageBonus
        : 1;
      const scaledDamage = Math.floor(
        baseDamage * appliedScaling * damageBonus,
      );

      totalDamage += scaledDamage;

      return {
        moveId: move.id,
        moveName: move.name,
        attackIndex: hitAttackIndex + 1,
        hitIndex: index + 1,
        baseDamage,
        scaling: appliedScaling,
        damageBonus,
        scaledDamage,
        runningTotal: totalDamage,
      };
    });

    scalingAttackIndex += scalingHitCount;
    damagingStepIndex += 1;

    if (move.followupScalingPenalty) {
      followupScalingCap = Math.min(1, 1 - move.followupScalingPenalty);
    }

    return breakdown;
  });

  return {
    totalDamage,
    remainingHealth: Math.max(character.health - totalDamage, 0),
    hits,
    finalScaling: floorScalingPercent(
      getScalingStep(attackScaling, scalingAttackIndex) *
        globalScalingMultiplier *
        (driveRushScalingActive ? rules.driveRushScalingMultiplier : 1),
    ),
  };
}

export function formatScaling(scaling: number): string {
  return `${Math.round(scaling * 100)}%`;
}
