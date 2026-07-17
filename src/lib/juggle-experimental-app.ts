import psychodriveCoreDraft from "@/data/characters/m-bison-psychodrive-core-draft.json";
import type {
  ComboDamageOptions,
  ComboStepInput,
  MoveData,
} from "@/types/combo";
import {
  canHitAirborneJuggle,
  getEffectiveJuggleLimit,
  isCrumpleOrHkdEntry,
  type JuggleHitEntry,
} from "@/lib/juggle-experimental";

type ExperimentalVariantKey =
  | "normal"
  | "air"
  | "counterHit"
  | "punishCounter";

type ExperimentalHitVariant = {
  hitstun?: number;
  juggleStart?: number;
  juggleIncrease?: number;
  juggleLimit?: number;
  moveDest?: {
    y?: number;
  };
  moveType?: number;
  damageType?: number;
  inference?: {
    likelyAirKnockdownWhenAirborne?: boolean;
    likelyCrumpleOrHardKnockdown?: boolean;
  };
};

type ExperimentalHitData = {
  variants?: Partial<Record<ExperimentalVariantKey, ExperimentalHitVariant>>;
};

type ExperimentalResolvedMove = {
  hitData?: ExperimentalHitData[];
  moveId: string;
};

type PsychodriveCoreDraft = {
  resolvedMoves?: ExperimentalResolvedMove[];
};

export type ExperimentalComboState = {
  airborne: boolean;
  crumple: boolean;
  juggleCounter: number;
  knockdown: boolean;
  sourceMoveId?: string;
};

export type ExperimentalMoveResult = {
  canConnect: boolean;
  reason: string;
  stateAfter: ExperimentalComboState;
};

const coreDraft = psychodriveCoreDraft as PsychodriveCoreDraft;
const experimentalMoveById = new Map(
  (coreDraft.resolvedMoves ?? []).map((move) => [move.moveId, move]),
);
const crumpleAirbornePoseStartFrame = 30;
const fiveHkCrumpleGroundedStartupWindow = 7;
const fiveHkCrumpleElapsedBeforeFollowup =
  crumpleAirbornePoseStartFrame - fiveHkCrumpleGroundedStartupWindow;

function isNormalLike(move: MoveData): boolean {
  return (
    move.category === "normal" ||
    move.category === "unique" ||
    move.category === "targetCombo"
  );
}

function getVariantKey(
  state: ExperimentalComboState,
  index: number,
  damageOptions: ComboDamageOptions,
): ExperimentalVariantKey {
  if (state.airborne) {
    return "air";
  }

  if (index === 0 && damageOptions.firstMoveHitType === "punishCounter") {
    return "punishCounter";
  }

  if (index === 0 && damageOptions.firstMoveHitType === "counter") {
    return "counterHit";
  }

  return "normal";
}

function getExperimentalMove(moveId: string): ExperimentalResolvedMove | undefined {
  return experimentalMoveById.get(moveId);
}

function getVariant(
  hitData: ExperimentalHitData,
  variantKey: ExperimentalVariantKey,
): ExperimentalHitVariant | undefined {
  return hitData.variants?.[variantKey] ?? hitData.variants?.normal;
}

function toJuggleEntry(variant: ExperimentalHitVariant): JuggleHitEntry {
  return {
    dmgType: variant.damageType,
    hitstun: variant.hitstun,
    juggleIncrease: variant.juggleIncrease ?? 0,
    juggleLimit: variant.juggleLimit ?? 0,
    juggleStart: variant.juggleStart ?? 0,
    moveDestY: variant.moveDest?.y,
    moveType: variant.moveType,
  };
}

function isDriveRushJuggleStep(
  combo: ComboStepInput[],
  index: number,
  move: MoveData,
  damageOptions: ComboDamageOptions,
): boolean {
  if (!isNormalLike(move)) {
    return false;
  }

  if (index === 0) {
    return damageOptions.rawParryDriveRush;
  }

  return Boolean(combo[index - 1]?.driveRush);
}

function shouldStartAirborneJuggle(
  state: ExperimentalComboState,
  entry: JuggleHitEntry,
): boolean {
  if (state.airborne || !entry.moveDestY) {
    return false;
  }

  const damageType = entry.dmgType;

  if (
    typeof damageType === "number" &&
    (damageType & 8) === 0 &&
    damageType !== 21 &&
    damageType !== 32
  ) {
    return false;
  }

  return true;
}

function getEmptyState(): ExperimentalComboState {
  return {
    airborne: false,
    crumple: false,
    juggleCounter: 0,
    knockdown: false,
  };
}

function getCrumpleElapsedBeforeFollowup(sourceMoveId: string | undefined): number {
  return sourceMoveId === "5hk" ? fiveHkCrumpleElapsedBeforeFollowup : 0;
}

function getCrumpleFollowupState(
  startup: number | undefined,
  sourceMoveId: string | undefined,
): ExperimentalComboState {
  const crumpleActionFrame =
    Math.max((startup ?? 1) - 1, 0) +
    getCrumpleElapsedBeforeFollowup(sourceMoveId);

  if (crumpleActionFrame < crumpleAirbornePoseStartFrame) {
    return getEmptyState();
  }

  return {
    airborne: true,
    crumple: false,
    juggleCounter: 0,
    knockdown: true,
  };
}

function isKnockdownEntry(
  state: ExperimentalComboState,
  entry: JuggleHitEntry,
  variant: ExperimentalHitVariant,
): boolean {
  if (variant.inference?.likelyAirKnockdownWhenAirborne) {
    return true;
  }

  if (state.airborne && entry.moveType === 13) {
    return true;
  }

  return entry.moveType === 18 || entry.moveType === 74;
}

function applyAirborneJuggleState(
  state: ExperimentalComboState,
  entry: JuggleHitEntry,
  wasDriveRush: boolean,
): Pick<ExperimentalComboState, "airborne" | "juggleCounter"> {
  if (shouldStartAirborneJuggle(state, entry)) {
    return {
      airborne: true,
      juggleCounter: wasDriveRush ? 0 : entry.juggleStart,
    };
  }

  if (state.airborne) {
    return {
      airborne: true,
      juggleCounter:
        state.juggleCounter + (wasDriveRush ? 0 : entry.juggleIncrease),
    };
  }

  return {
    airborne: false,
    juggleCounter: 0,
  };
}

function isCrumpleEntry(entry: JuggleHitEntry): boolean {
  return entry.moveType === 10 || entry.moveType === 11;
}

function applyConnectedHit(
  state: ExperimentalComboState,
  entry: JuggleHitEntry,
  variant: ExperimentalHitVariant,
  wasDriveRush: boolean,
  moveId: string,
): ExperimentalComboState {
  const crumple = isCrumpleEntry(entry);
  const knockdown = isKnockdownEntry(state, entry, variant);

  if (crumple) {
    return {
      airborne: false,
      crumple: true,
      juggleCounter: 0,
      knockdown: false,
      sourceMoveId: moveId,
    };
  }

  if (knockdown) {
    const nextJuggle = applyAirborneJuggleState(state, entry, wasDriveRush);

    if (nextJuggle.airborne) {
      return {
        ...nextJuggle,
        crumple: false,
        knockdown: true,
        sourceMoveId: moveId,
      };
    }

    return {
      airborne: false,
      crumple: false,
      juggleCounter: 0,
      knockdown: true,
      sourceMoveId: moveId,
    };
  }

  if (shouldStartAirborneJuggle(state, entry)) {
    return {
      airborne: true,
      crumple: false,
      juggleCounter: wasDriveRush ? 0 : entry.juggleStart,
      knockdown: false,
      sourceMoveId: moveId,
    };
  }

  if (state.airborne) {
    return {
      airborne: true,
      crumple: false,
      juggleCounter:
        state.juggleCounter + (wasDriveRush ? 0 : entry.juggleIncrease),
      knockdown: false,
      sourceMoveId: moveId,
    };
  }

  if (isCrumpleOrHkdEntry(entry)) {
    return {
      airborne: false,
      crumple: false,
      juggleCounter: 0,
      knockdown: false,
      sourceMoveId: moveId,
    };
  }

  return {
    ...getEmptyState(),
    sourceMoveId: moveId,
  };
}

export function getExperimentalMoveResultAtIndex(
  combo: ComboStepInput[],
  allMoves: MoveData[],
  move: MoveData,
  index: number,
  damageOptions: ComboDamageOptions,
  startup?: number,
): ExperimentalMoveResult {
  let state = getExperimentalJuggleStateBefore(
    combo,
    allMoves,
    index,
    damageOptions,
    startup,
  );

  if (state.knockdown && !state.airborne) {
    return {
      canConnect: false,
      reason: `Previous state is KD from ${state.sourceMoveId ?? "unknown"}.`,
      stateAfter: state,
    };
  }

  const hadCrumpleState = state.crumple;

  if (hadCrumpleState) {
    state = getCrumpleFollowupState(startup, state.sourceMoveId);
  }

  if (move.id === "drive-parry") {
    return {
      canConnect: true,
      reason: state.airborne
        ? "Drive Parry is allowed during airborne state; current juggle state is preserved."
        : "Drive Parry is allowed; grounded route keeps the current state.",
      stateAfter: state,
    };
  }

  const experimentalMove = getExperimentalMove(move.id);

  if (!experimentalMove?.hitData?.length) {
    return {
      canConnect: !state.airborne,
      reason: state.airborne
        ? "No PsychoDrive hit data for airborne juggle check."
        : "No PsychoDrive hit data; grounded route falls back to frame rules.",
      stateAfter: state,
    };
  }

  let currentState = state;
  const wasDriveRush = isDriveRushJuggleStep(combo, index, move, damageOptions);

  for (const [hitIndex, hitData] of experimentalMove.hitData.entries()) {
    const variant = getVariant(
      hitData,
      getVariantKey(currentState, index, damageOptions),
    );

    if (!variant) {
      return {
        canConnect: !currentState.airborne,
        reason: currentState.airborne
          ? "Missing air hit variant for juggle check."
          : "Missing hit variant; grounded route falls back to frame rules.",
        stateAfter: currentState,
      };
    }

    const entry = toJuggleEntry(variant);

    if (
      currentState.airborne &&
      !canHitAirborneJuggle(currentState, entry, { wasDriveRush })
    ) {
      return {
        canConnect: false,
        reason: `hit ${hitIndex + 1}: JC${currentState.juggleCounter} exceeds JL${getEffectiveJuggleLimit(entry, { wasDriveRush })}.`,
        stateAfter: currentState,
      };
    }

    currentState = applyConnectedHit(
      currentState,
      entry,
      variant,
      wasDriveRush,
      move.id,
    );
  }

  return {
    canConnect: true,
    reason: currentState.airborne && currentState.knockdown
      ? `Connected; state is airborne KD JC${currentState.juggleCounter}.`
      : currentState.airborne
      ? `Connected; state is airborne JC${currentState.juggleCounter}.`
      : currentState.knockdown
        ? "Connected; move ends in KD."
        : currentState.crumple
          ? "Connected; move causes crumple."
          : "Connected; target remains grounded.",
    stateAfter: currentState,
  };
}

export function canExperimentalMoveConnectAtIndex(
  combo: ComboStepInput[],
  allMoves: MoveData[],
  move: MoveData,
  index: number,
  damageOptions: ComboDamageOptions,
  startup?: number,
): boolean {
  return getExperimentalMoveResultAtIndex(
    combo,
    allMoves,
    move,
    index,
    damageOptions,
    startup,
  ).canConnect;
}

export function getExperimentalJuggleStateBefore(
  combo: ComboStepInput[],
  allMoves: MoveData[],
  index: number,
  damageOptions: ComboDamageOptions,
  nextStartup?: number,
): ExperimentalComboState {
  let state = getEmptyState();

  for (let stepIndex = 0; stepIndex < index; stepIndex += 1) {
    const move = allMoves.find((candidate) => candidate.id === combo[stepIndex]?.moveId);

    if (!move || move.id === "none" || move.category === "system") {
      continue;
    }

    const result = getExperimentalMoveResultAtIndex(
      combo,
      allMoves,
      move,
      stepIndex,
      damageOptions,
      typeof move.startup === "number" ? move.startup : undefined,
    );

    state = result.stateAfter;
  }

  return state;
}
