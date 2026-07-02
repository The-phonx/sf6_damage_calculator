import type {
  CharacterData,
  ComboStepInput,
  DamageResult,
  DamageRules,
  MoveData,
} from "@/types/combo";

export const defaultDamageRules: DamageRules = {
  initialScaling: 1,
  scalingStep: 0.1,
  minimumScaling: 0.1,
};

export function getMoveHits(move: MoveData): number[] {
  return Array.isArray(move.damage) ? move.damage : [move.damage];
}

export function calculateComboDamage(
  character: CharacterData,
  combo: ComboStepInput[],
  rules: DamageRules = defaultDamageRules,
): DamageResult {
  const movesById = new Map(character.moves.map((move) => [move.id, move]));
  let currentScaling = rules.initialScaling;
  let totalDamage = 0;

  const hits = combo.flatMap((step) => {
    const move = movesById.get(step.moveId);

    if (!move) {
      throw new Error(`Unknown move id: ${step.moveId}`);
    }

    const moveHits = getMoveHits(move);
    const breakdown = moveHits.map((baseDamage, index) => {
      const minimumScaling = move.minimumScaling ?? rules.minimumScaling;
      const appliedScaling = Math.max(currentScaling, minimumScaling);
      const scaledDamage = Math.floor(baseDamage * appliedScaling);

      totalDamage += scaledDamage;
      currentScaling = Math.max(
        rules.minimumScaling,
        currentScaling - rules.scalingStep,
      );

      return {
        moveId: move.id,
        moveName: move.name,
        hitIndex: index + 1,
        baseDamage,
        scaling: appliedScaling,
        scaledDamage,
        runningTotal: totalDamage,
      };
    });

    if (move.followupScalingPenalty) {
      currentScaling = Math.min(
        currentScaling,
        rules.initialScaling - move.followupScalingPenalty,
      );
    }

    return breakdown;
  });

  return {
    totalDamage,
    remainingHealth: Math.max(character.health - totalDamage, 0),
    hits,
    finalScaling: currentScaling,
  };
}

export function formatScaling(scaling: number): string {
  return `${Math.round(scaling * 100)}%`;
}
