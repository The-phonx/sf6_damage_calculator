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
} from "@/lib/juggle-rules";

type JuggleVariantKey =
  | "normal"
  | "air"
  | "counterHit"
  | "punishCounter";

type JuggleHitVariant = {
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

type JuggleHitData = {
  variants?: Partial<Record<JuggleVariantKey, JuggleHitVariant>>;
};

type JuggleResolvedMove = {
  hitData?: JuggleHitData[];
  moveId: string;
};

type PsychodriveCoreDraft = {
  resolvedMoves?: JuggleResolvedMove[];
};

export type JuggleRouteState = {
  airborne: boolean;
  crumple: boolean;
  juggleCounter: number;
  knockdown: boolean;
  sourceMoveId?: string;
};

export type JuggleRouteResult = {
  canConnect: boolean;
  reason: string;
  stateAfter: JuggleRouteState;
};

export type JuggleRouteGateInfo = {
  currentJuggleCounter: number;
  minimumJuggleLimit?: number;
  resultingJuggleCounter?: number;
};

const coreDraft = psychodriveCoreDraft as PsychodriveCoreDraft;
const routeMoveById = new Map(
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
  state: JuggleRouteState,
  index: number,
  damageOptions: ComboDamageOptions,
): JuggleVariantKey {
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

function getRouteMove(moveId: string): JuggleResolvedMove | undefined {
  return routeMoveById.get(moveId);
}

function getVariant(
  hitData: JuggleHitData,
  variantKey: JuggleVariantKey,
): JuggleHitVariant | undefined {
  return hitData.variants?.[variantKey] ?? hitData.variants?.normal;
}

function toJuggleEntry(variant: JuggleHitVariant): JuggleHitEntry {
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
  state: JuggleRouteState,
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

function getEmptyState(): JuggleRouteState {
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
): JuggleRouteState {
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
  state: JuggleRouteState,
  entry: JuggleHitEntry,
  variant: JuggleHitVariant,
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
  state: JuggleRouteState,
  entry: JuggleHitEntry,
  appliesDriveRushJuggleBonus: boolean,
): Pick<JuggleRouteState, "airborne" | "juggleCounter"> {
  if (shouldStartAirborneJuggle(state, entry)) {
    return {
      airborne: true,
      juggleCounter: appliesDriveRushJuggleBonus ? 0 : entry.juggleStart,
    };
  }

  if (state.airborne) {
    return {
      airborne: true,
      juggleCounter:
        state.juggleCounter +
        (appliesDriveRushJuggleBonus ? 0 : entry.juggleIncrease),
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
  state: JuggleRouteState,
  entry: JuggleHitEntry,
  variant: JuggleHitVariant,
  appliesDriveRushJuggleBonus: boolean,
  moveId: string,
): JuggleRouteState {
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
    const nextJuggle = applyAirborneJuggleState(
      state,
      entry,
      appliesDriveRushJuggleBonus,
    );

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
      juggleCounter: appliesDriveRushJuggleBonus ? 0 : entry.juggleStart,
      knockdown: false,
      sourceMoveId: moveId,
    };
  }

  if (state.airborne) {
    return {
      airborne: true,
      crumple: false,
      juggleCounter:
        state.juggleCounter +
        (appliesDriveRushJuggleBonus ? 0 : entry.juggleIncrease),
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

export function getJuggleRouteResultAtIndex(
  combo: ComboStepInput[],
  allMoves: MoveData[],
  move: MoveData,
  index: number,
  damageOptions: ComboDamageOptions,
  startup?: number,
): JuggleRouteResult {
  let state = getJuggleRouteStateBefore(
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

  const routeMove = getRouteMove(move.id);

  if (!routeMove?.hitData?.length) {
    return {
      canConnect: !state.airborne,
      reason: state.airborne
        ? "No PsychoDrive hit data for airborne juggle check."
        : "No PsychoDrive hit data; grounded route falls back to frame rules.",
      stateAfter: state,
    };
  }

  let currentState = state;
  const appliesDriveRushJuggleBonus = isDriveRushJuggleStep(
    combo,
    index,
    move,
    damageOptions,
  );

  for (const [hitIndex, hitData] of routeMove.hitData.entries()) {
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
      !canHitAirborneJuggle(currentState, entry, {
        appliesDriveRushJuggleBonus,
        wasDriveRush: appliesDriveRushJuggleBonus,
      })
    ) {
      return {
        canConnect: false,
        reason: `hit ${hitIndex + 1}: JC${currentState.juggleCounter} exceeds JL${getEffectiveJuggleLimit(entry, {
          appliesDriveRushJuggleBonus,
          wasDriveRush: appliesDriveRushJuggleBonus,
        })}.`,
        stateAfter: currentState,
      };
    }

    currentState = applyConnectedHit(
      currentState,
      entry,
      variant,
      appliesDriveRushJuggleBonus,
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

export function canMoveConnectByJuggleRoute(
  combo: ComboStepInput[],
  allMoves: MoveData[],
  move: MoveData,
  index: number,
  damageOptions: ComboDamageOptions,
  startup?: number,
): boolean {
  return getJuggleRouteResultAtIndex(
    combo,
    allMoves,
    move,
    index,
    damageOptions,
    startup,
  ).canConnect;
}

export function getJuggleRouteGateInfoAtIndex(
  combo: ComboStepInput[],
  allMoves: MoveData[],
  move: MoveData,
  index: number,
  damageOptions: ComboDamageOptions,
  startup?: number,
): JuggleRouteGateInfo | undefined {
  let state = getJuggleRouteStateBefore(
    combo,
    allMoves,
    index,
    damageOptions,
    startup,
  );

  if (state.crumple) {
    state = getCrumpleFollowupState(startup, state.sourceMoveId);
  }

  const routeMove = getRouteMove(move.id);
  const hitDataList = routeMove?.hitData ?? [];

  if (!hitDataList.length) {
    if (!state.airborne) {
      return undefined;
    }

    return {
      currentJuggleCounter: state.juggleCounter,
    };
  }

  const appliesDriveRushJuggleBonus = isDriveRushJuggleStep(
    combo,
    index,
    move,
    damageOptions,
  );
  const currentJuggleCounter = state.juggleCounter;
  let currentState = state;
  let minimumJuggleLimit: number | undefined;

  for (const hitData of hitDataList) {
    const variant = getVariant(
      hitData,
      getVariantKey(currentState, index, damageOptions),
    );

    if (!variant) {
      break;
    }

    const entry = toJuggleEntry(variant);
    const effectiveJuggleLimit = getEffectiveJuggleLimit(entry, {
      appliesDriveRushJuggleBonus,
      wasDriveRush: appliesDriveRushJuggleBonus,
    });

    minimumJuggleLimit =
      typeof minimumJuggleLimit === "number"
        ? Math.min(minimumJuggleLimit, effectiveJuggleLimit)
        : effectiveJuggleLimit;

    currentState = applyConnectedHit(
      currentState,
      entry,
      variant,
      appliesDriveRushJuggleBonus,
      move.id,
    );
  }

  return {
    currentJuggleCounter,
    minimumJuggleLimit,
    resultingJuggleCounter: currentState.airborne && !currentState.crumple
      ? currentState.juggleCounter
      : undefined,
  };
}

export function getJuggleRouteStateBefore(
  combo: ComboStepInput[],
  allMoves: MoveData[],
  index: number,
  damageOptions: ComboDamageOptions,
  nextStartup?: number,
): JuggleRouteState {
  let state = getEmptyState();

  for (let stepIndex = 0; stepIndex < index; stepIndex += 1) {
    const move = allMoves.find((candidate) => candidate.id === combo[stepIndex]?.moveId);

    if (!move || move.id === "none" || move.category === "system") {
      continue;
    }

    const result = getJuggleRouteResultAtIndex(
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
