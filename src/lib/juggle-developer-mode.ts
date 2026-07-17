import psychodriveCoreDraft from "@/data/characters/m-bison-psychodrive-core-draft.json";
import type {
  ComboDamageOptions,
  ComboStepInput,
  MoveData,
} from "@/types/combo";
import {
  applyJuggleOnHit,
  canHitAirborneJuggle,
  getEffectiveJuggleLimit,
  isCrumpleOrHkdEntry,
  resolveHitEntryFlag,
  type JuggleHitEntry,
  type JuggleState,
} from "@/lib/juggle-experimental";
import {
  getExperimentalJuggleStateBefore as getLiveExperimentalJuggleStateBefore,
  getExperimentalMoveResultAtIndex as getLiveExperimentalMoveResultAtIndex,
} from "@/lib/juggle-experimental-app";

type ExperimentalVariantKey =
  | "normal"
  | "air"
  | "counterHit"
  | "punishCounter";

type ExperimentalHitVariant = {
  damage?: number;
  hitstun?: number;
  comboAdd?: number;
  juggleStart?: number;
  juggleIncrease?: number;
  juggleLimit?: number;
  driveRushJuggleLimit?: number;
  moveDest?: {
    x?: number;
    y?: number;
  };
  moveTime?: number;
  downTime?: number;
  moveType?: number;
  damageType?: number;
  floorTime?: number;
  boundDest?: number;
  flags?: Record<string, boolean>;
  inference?: {
    hasVerticalLaunch?: boolean;
    likelyAirKnockdownWhenAirborne?: boolean;
    likelyCrumpleOrHardKnockdown?: boolean;
  };
};

type ExperimentalHitData = {
  hitDataId: number;
  sourceHitDataKey?: string;
  variants?: Partial<Record<ExperimentalVariantKey, ExperimentalHitVariant>>;
};

type ExperimentalResolvedMove = {
  moveId: string;
  notation?: string;
  name?: string;
  category?: string;
  appDamage?: unknown;
  internalKeys?: string[];
  internalKey?: string;
  hitRefs?: Array<{
    hitDataId: number;
    startFrame?: number;
    endFrame?: number;
    hitId?: number;
  }>;
  hitData?: ExperimentalHitData[];
  note?: string;
  notes?: string;
};

type PsychodriveCoreDraft = {
  resolvedMoves?: ExperimentalResolvedMove[];
  unresolvedAppMoves?: Array<{ moveId?: string; reason?: string }>;
  engineRulesObserved?: Record<string, string>;
};

type ExperimentalStepState = JuggleState & {
  crumple: boolean;
  knockdown: boolean;
  sourceMoveId?: string;
};

export type JuggleDeveloperReportInput = {
  appCanConnect: boolean;
  combo: ComboStepInput[];
  damageOptions: ComboDamageOptions;
  frameAdvantageLabel: string;
  frameLinkLimitEnabled: boolean;
  index: number;
  move: MoveData | undefined;
  moveCancelEnabled: boolean;
  previousMoveCancelEnabled: boolean;
  startupLabel: string;
};

export type JuggleDeveloperReport = {
  tags: string[];
  logicLines: string[];
  verdictLines: string[];
};

const coreDraft = psychodriveCoreDraft as PsychodriveCoreDraft;
const experimentalMoveById = new Map(
  (coreDraft.resolvedMoves ?? []).map((move) => [move.moveId, move]),
);
const crumpleAirbornePoseStartFrame = 30;
const fiveHkCrumpleGroundedStartupWindow = 7;
const fiveHkCrumpleElapsedBeforeFollowup =
  crumpleAirbornePoseStartFrame - fiveHkCrumpleGroundedStartupWindow;
const unresolvedMoveReasonById = new Map(
  (coreDraft.unresolvedAppMoves ?? [])
    .filter((move) => move.moveId)
    .map((move) => [move.moveId as string, move.reason ?? "Unresolved"]),
);

function getExperimentalMove(moveId: string): ExperimentalResolvedMove | undefined {
  return experimentalMoveById.get(moveId);
}

function getLastHitData(
  experimentalMove: ExperimentalResolvedMove | undefined,
): ExperimentalHitData | undefined {
  return experimentalMove?.hitData?.at(-1);
}

function getVariantKey(
  state: ExperimentalStepState,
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

function getVariant(
  experimentalMove: ExperimentalResolvedMove | undefined,
  variantKey: ExperimentalVariantKey,
): ExperimentalHitVariant | undefined {
  const variants = getLastHitData(experimentalMove)?.variants;

  return variants?.[variantKey] ?? variants?.normal;
}

function getVariantFromHitData(
  hitData: ExperimentalHitData,
  variantKey: ExperimentalVariantKey,
): ExperimentalHitVariant | undefined {
  return hitData.variants?.[variantKey] ?? hitData.variants?.normal;
}

function toJuggleEntry(variant: ExperimentalHitVariant): JuggleHitEntry {
  return {
    dmgType: variant.damageType,
    downTime: variant.downTime,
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
  move: MoveData | undefined,
): boolean {
  if (!move) {
    return false;
  }

  if (index === 0) {
    return false;
  }

  const previousStep = combo[index - 1];

  return Boolean(
    previousStep?.driveRush &&
      (move.category === "normal" ||
        move.category === "unique" ||
        move.category === "targetCombo"),
  );
}

function getAppMoveTags(move: MoveData): string[] {
  const tags = [
    `category:${move.category}`,
    `damage:${Array.isArray(move.damage) ? move.damage.join("+") : move.damage}`,
  ];

  if (typeof move.startup === "number") tags.push(`startup:${move.startup}f`);
  if (typeof move.hitAdvantage === "number") tags.push(`adv:${move.hitAdvantage >= 0 ? "+" : ""}${move.hitAdvantage}`);
  if (typeof move.hitstun === "number") tags.push(`hitstun:${move.hitstun}`);
  if (move.knockdown) tags.push("KD");
  if (move.entersLimitedJuggleState) tags.push("sets:LJS");
  if (move.canComboInLimitedJuggleState) tags.push("can-hit:LJS");
  if (move.endsLimitedJuggleStateInKnockdown) tags.push("LJS-end:KD");
  if (move.driveRushCancelable) tags.push("DRC");
  if (move.cancel?.length) tags.push(`cancel:${move.cancel.join("/")}`);
  if (move.starterScalingProfile) tags.push(`starter:${move.starterScalingProfile}`);
  if (typeof move.superArtLevel !== "undefined") tags.push(`SA:${move.superArtLevel}`);

  return tags;
}

function getExperimentalTags(
  experimentalMove: ExperimentalResolvedMove | undefined,
  variant: ExperimentalHitVariant | undefined,
  variantKey: ExperimentalVariantKey,
): string[] {
  if (!experimentalMove) {
    return ["pd:unresolved"];
  }

  const hitData = getLastHitData(experimentalMove);
  const tags = [
    "pd:resolved",
    `pd-variant:${variantKey}`,
  ];

  if (experimentalMove.internalKey) tags.push(`internal:${experimentalMove.internalKey}`);
  if (experimentalMove.internalKeys?.length) tags.push(`internal:${experimentalMove.internalKeys.join("|")}`);
  if (hitData) tags.push(`hitData:${hitData.sourceHitDataKey ?? hitData.hitDataId}`);
  if (typeof variant?.juggleStart === "number") tags.push(`JS:${variant.juggleStart}`);
  if (typeof variant?.juggleIncrease === "number") tags.push(`JI:${variant.juggleIncrease}`);
  if (typeof variant?.juggleLimit === "number") tags.push(`JL:${variant.juggleLimit}`);
  if (typeof variant?.driveRushJuggleLimit === "number") tags.push(`DR-JL:${variant.driveRushJuggleLimit}`);
  if (typeof variant?.moveType === "number") tags.push(`MoveType:${variant.moveType}`);
  if (typeof variant?.damageType === "number") tags.push(`DmgType:${variant.damageType}`);
  if (variant?.inference?.hasVerticalLaunch) tags.push("vertical-launch");
  if (variant?.inference?.likelyAirKnockdownWhenAirborne) tags.push("air-hit:KD");
  if (variant?.inference?.likelyCrumpleOrHardKnockdown) tags.push("crumple/HKD");
  if (variant?.flags) {
    Object.entries(variant.flags).forEach(([key, value]) => {
      if (value) tags.push(`flag:${key}`);
    });
  }

  return tags;
}

function applyExperimentalStep(
  state: ExperimentalStepState,
  combo: ComboStepInput[],
  index: number,
  appMove: MoveData | undefined,
  damageOptions: ComboDamageOptions,
): ExperimentalStepState {
  if (!appMove || appMove.id === "none" || appMove.category === "system") {
    return state;
  }

  const experimentalMove = getExperimentalMove(appMove.id);
  const variantKey = getVariantKey(state, index, damageOptions);
  const variant = getVariant(experimentalMove, variantKey);

  if (!variant) {
    return {
      ...state,
      sourceMoveId: appMove.id,
    };
  }

  const entry = toJuggleEntry(variant);
  const wasDriveRush = isDriveRushJuggleStep(combo, index, appMove);
  const nextState = applyJuggleOnHit(state, entry, { wasDriveRush });
  const crumple = isCrumpleOrHkdEntry(entry);
  const knockdown =
    appMove.knockdown === true ||
    variant.inference?.likelyAirKnockdownWhenAirborne === true ||
    crumple;

  return {
    ...nextState,
    crumple,
    knockdown,
    sourceMoveId: appMove.id,
  };
}

function getExperimentalStateBefore(
  combo: ComboStepInput[],
  movesById: Map<string, MoveData>,
  index: number,
  damageOptions: ComboDamageOptions,
): ExperimentalStepState {
  let state: ExperimentalStepState = {
    airborne: false,
    crumple: false,
    juggleCounter: 0,
    knockdown: false,
  };

  for (let stepIndex = 0; stepIndex < index; stepIndex += 1) {
    const appMove = movesById.get(combo[stepIndex]?.moveId);
    state = applyExperimentalStep(
      state,
      combo,
      stepIndex,
      appMove,
      damageOptions,
    );
  }

  return state;
}

function formatState(state: ExperimentalStepState): string {
  if (state.crumple) return `crumple from ${state.sourceMoveId ?? "unknown"}`;
  if (state.airborne && state.knockdown) {
    return `airborne KD JC${state.juggleCounter}`;
  }
  if (state.knockdown) return `KD from ${state.sourceMoveId ?? "unknown"}`;
  if (state.airborne) return `airborne JC${state.juggleCounter}`;
  return "grounded";
}

function getCrumpleElapsedBeforeFollowup(sourceMoveId: string | undefined): number {
  return sourceMoveId === "5hk" ? fiveHkCrumpleElapsedBeforeFollowup : 0;
}

function getCrumpleActionFrameAtHit(
  state: ExperimentalStepState,
  startup: number | undefined,
): number | undefined {
  if (!state.crumple || typeof startup !== "number") {
    return undefined;
  }

  return Math.max(startup - 1, 0) + getCrumpleElapsedBeforeFollowup(state.sourceMoveId);
}

function resolveCrumpleStateAtHit(
  state: ExperimentalStepState,
  startup: number | undefined,
): ExperimentalStepState {
  const crumpleActionFrame = getCrumpleActionFrameAtHit(state, startup);

  if (crumpleActionFrame === undefined) {
    return state;
  }

  if (crumpleActionFrame < crumpleAirbornePoseStartFrame) {
    return {
      ...state,
      crumple: false,
    };
  }

  return {
    airborne: true,
    crumple: false,
    juggleCounter: state.juggleCounter,
    knockdown: true,
    sourceMoveId: state.sourceMoveId,
  };
}

function applyDeveloperHitState(
  state: ExperimentalStepState,
  entry: JuggleHitEntry,
  variant: ExperimentalHitVariant,
  wasDriveRush: boolean,
  moveId: string,
): ExperimentalStepState {
  const nextJuggleState = applyJuggleOnHit(state, entry, { wasDriveRush });
  const crumple = isCrumpleOrHkdEntry(entry);
  const knockdown =
    variant.inference?.likelyAirKnockdownWhenAirborne === true ||
    entry.moveType === 18 ||
    entry.moveType === 74 ||
    (state.airborne && entry.moveType === 13);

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
    const nextJuggleState = applyJuggleOnHit(state, entry, { wasDriveRush });

    if (nextJuggleState.airborne) {
      return {
        ...nextJuggleState,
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

  return {
    ...state,
    ...nextJuggleState,
    crumple: false,
    knockdown: false,
    sourceMoveId: moveId,
  };
}

function addHitSequenceVerdict(
  verdictLines: string[],
  experimentalMove: ExperimentalResolvedMove,
  stateAtHit: ExperimentalStepState,
  combo: ComboStepInput[],
  index: number,
  move: MoveData,
  damageOptions: ComboDamageOptions,
) {
  const hitDataList = experimentalMove.hitData ?? [];

  if (hitDataList.length <= 1) {
    return;
  }

  const wasDriveRush = isDriveRushJuggleStep(combo, index, move);
  let currentState = stateAtHit;

  verdictLines.push(
    `hit sequence: ${hitDataList.length} hit entries, checked in order.`,
  );

  for (const [hitIndex, hitData] of hitDataList.entries()) {
    const variantKey = getVariantKey(currentState, index, damageOptions);
    const variant = getVariantFromHitData(hitData, variantKey);
    const hitLabel = `hit ${hitIndex + 1} [${hitData.sourceHitDataKey ?? hitData.hitDataId}]`;

    if (!variant) {
      verdictLines.push(
        `${hitLabel}: missing ${variantKey} variant; route falls back outside the experimental data.`,
      );
      return;
    }

    const entry = toJuggleEntry(variant);
    const effectiveLimit = getEffectiveJuggleLimit(entry, { wasDriveRush });
    const stateBeforeHit = formatState(currentState);

    if (currentState.airborne) {
      const passes = canHitAirborneJuggle(currentState, entry, {
        wasDriveRush,
      });

      verdictLines.push(
        `${hitLabel}: ${variantKey}, before ${stateBeforeHit}, JL check JC${currentState.juggleCounter} <= JL${effectiveLimit} => ${passes ? "pass" : "fail"}.`,
      );

      if (!passes) {
        verdictLines.push(`${hitLabel}: route stops here.`);
        return;
      }
    } else {
      verdictLines.push(
        `${hitLabel}: ${variantKey}, before ${stateBeforeHit}, grounded target so no JL gate.`,
      );
    }

    currentState = applyDeveloperHitState(
      currentState,
      entry,
      variant,
      wasDriveRush,
      move.id,
    );
    verdictLines.push(
      `${hitLabel}: on hit JS ${entry.juggleStart}, JI ${entry.juggleIncrease}${wasDriveRush ? " -> DR sets JS/JI to 0" : ""}; after ${formatState(currentState)}.`,
    );
  }
}

function parseDisplayedFrame(label: string): number | undefined {
  const match = label.match(/[+-]?\d+/);

  return match ? Number(match[0]) : undefined;
}

function formatSignedFrame(value: number): string {
  return `${value >= 0 ? "+" : ""}${value}`;
}

function addAppConnectionVerdict(
  verdictLines: string[],
  input: JuggleDeveloperReportInput,
  previousMove: MoveData | undefined,
  stateBefore: ExperimentalStepState,
) {
  const {
    appCanConnect,
    combo,
    frameAdvantageLabel,
    frameLinkLimitEnabled,
    index,
    previousMoveCancelEnabled,
    startupLabel,
  } = input;
  const previousStep = combo[index - 1];
  const startup = parseDisplayedFrame(startupLabel);
  const advantage = parseDisplayedFrame(frameAdvantageLabel);

  if (index === 0) {
    verdictLines.push("app route check: first move, no previous move to validate.");
    return;
  }

  if (!frameLinkLimitEnabled) {
    verdictLines.push("app route check: Frame Link Limit is off.");
    return;
  }

  verdictLines.push(
    appCanConnect ? "app route check: pass" : "app route check: fail",
  );

  if (!previousMove) {
    verdictLines.push("reason: previous move is missing, so the app cannot evaluate the route.");
    return;
  }

  if (previousMoveCancelEnabled) {
    verdictLines.push("reason: previous move uses SpC, so the next move must be in its cancel list.");
  }

  if (previousStep?.driveRush) {
    verdictLines.push("reason: previous move uses DR cancel, so DR cancel advantage is used before frame-link checks.");
  }

  if (startup !== undefined && advantage !== undefined) {
    if (stateBefore.crumple) {
      verdictLines.push(
        "frame reason: previous state is crumple, so grounded adv is only a display value; PsychoDrive pose/juggle rules decide this route.",
      );
    } else {
      const relation = startup <= advantage ? "<=" : ">";
      const result = startup <= advantage ? "connects" : "too slow";
      verdictLines.push(
        `frame reason: startup ${startup}f ${relation} adv ${formatSignedFrame(advantage)} => ${result}.`,
      );
    }
  } else if (frameAdvantageLabel === "KD") {
    verdictLines.push("frame reason: previous move ends in KD; grounded frame-link routing should stop unless a cancel or explicit juggle route applies.");
  } else if (frameAdvantageLabel === "LJS") {
    verdictLines.push("frame reason: previous move leaves LJS; use juggle eligibility instead of normal grounded advantage.");
  } else if (frameAdvantageLabel === "Crpl") {
    verdictLines.push("frame reason: previous move causes crumple; early follow-ups can be grounded, later ones use crumple/juggle rules.");
  } else if (frameAdvantageLabel === "--") {
    verdictLines.push("frame reason: displayed adv is hidden because a cancel or state route bypasses normal grounded advantage.");
  } else {
    verdictLines.push("frame reason: startup/adv display is not numeric, so this row needs state or cancel rules.");
  }

  if (stateBefore.airborne && stateBefore.knockdown) {
    verdictLines.push(`state reason: target is in airborne KD at JC${stateBefore.juggleCounter}; PsychoDrive still uses the JL gate before the target lands.`);
  } else if (stateBefore.knockdown) {
    verdictLines.push("state reason: experimental state is KD before this move; it should fail unless app cancel/OTG rules explicitly allow it.");
  } else if (stateBefore.crumple) {
    verdictLines.push("state reason: experimental state is crumple; timing decides whether the follow-up is grounded or airborne.");
  } else if (stateBefore.airborne) {
    verdictLines.push(`state reason: target is airborne at JC${stateBefore.juggleCounter}; JL gate decides juggle eligibility.`);
  } else {
    verdictLines.push("state reason: target is grounded; app frame/cancel rules decide the connection.");
  }
}

export function buildJuggleDeveloperReport(
  input: JuggleDeveloperReportInput,
  allMoves: MoveData[],
): JuggleDeveloperReport {
  const { combo, damageOptions, index, move, moveCancelEnabled } = input;

  if (!move || move.id === "none") {
    return {
      logicLines: ["No move selected."],
      tags: ["none"],
      verdictLines: [],
    };
  }

  const movesById = new Map(allMoves.map((candidate) => [candidate.id, candidate]));
  const previousMove = movesById.get(combo[index - 1]?.moveId);
  const startup = parseDisplayedFrame(input.startupLabel);
  const stateBefore = getLiveExperimentalJuggleStateBefore(
    combo,
    allMoves,
    index,
    damageOptions,
    startup,
  ) as ExperimentalStepState;
  const stateAtHit = resolveCrumpleStateAtHit(stateBefore, startup);
  const liveResult = getLiveExperimentalMoveResultAtIndex(
    combo,
    allMoves,
    move,
    index,
    damageOptions,
    startup,
  );
  const experimentalMove = getExperimentalMove(move.id);
  const variantKey = getVariantKey(stateAtHit, index, damageOptions);
  const variant = getVariant(experimentalMove, variantKey);
  const tags = [
    ...getAppMoveTags(move),
    ...getExperimentalTags(experimentalMove, variant, variantKey),
  ];
  const logicLines = [
    `state before: ${formatState(stateBefore)}`,
    `hit entry flag: ${resolveHitEntryFlag({
      airborne: stateAtHit.airborne,
      counterHit: index === 0 && damageOptions.firstMoveHitType === "counter",
      punishCounter:
        index === 0 && damageOptions.firstMoveHitType === "punishCounter",
    })} (${variantKey})`,
  ];
  if (stateBefore.crumple) {
    logicLines.push(`state at hit frame: ${formatState(stateAtHit)}`);
  }
  const verdictLines: string[] = [];

  addAppConnectionVerdict(verdictLines, input, previousMove, stateBefore);
  verdictLines.push(
    liveResult.canConnect
      ? `live experimental route: pass - ${liveResult.reason}`
      : `live experimental route: fail - ${liveResult.reason}`,
  );
  if (stateBefore.crumple) {
    const elapsedBeforeFollowup = getCrumpleElapsedBeforeFollowup(
      stateBefore.sourceMoveId,
    );
    const crumpleActionFrame = getCrumpleActionFrameAtHit(
      stateBefore,
      startup,
    );

    verdictLines.push(
      crumpleActionFrame !== undefined &&
        crumpleActionFrame < crumpleAirbornePoseStartFrame
        ? `PsychoDrive crumple timing: ${elapsedBeforeFollowup}f overlap + startup ${startup}f - 1 = action 276 frame ${crumpleActionFrame}, before PoseStatus 3, so the target is grounded.`
        : `PsychoDrive crumple timing: ${elapsedBeforeFollowup}f overlap + startup ${startup ?? "?"}f - 1 = action 276 frame ${crumpleActionFrame ?? "?"}, at/after PoseStatus 3; if airborne, the existing juggle counter is used without any free DR bonus.`,
    );
  }

  if (move.id === "drive-parry") {
    verdictLines.push(
      stateAtHit.airborne
        ? "system route: Drive Parry is allowed during airborne state and preserves the current juggle state."
        : "system route: Drive Parry has no attack hit entry; it preserves the current grounded state.",
    );
  } else if (!experimentalMove) {
    verdictLines.push(
      unresolvedMoveReasonById.get(move.id) ?? "PsychoDrive draft has no resolved move data.",
    );
  } else if (!variant) {
    verdictLines.push("No matching hit variant; fallback to app rules.");
  } else {
    const entry = toJuggleEntry(variant);
    const wasDriveRush = isDriveRushJuggleStep(combo, index, move);
    const effectiveLimit = getEffectiveJuggleLimit(entry, { wasDriveRush });

    logicLines.push(`JL check: JC${stateAtHit.juggleCounter} <= JL${effectiveLimit}`);
    logicLines.push(`on hit: JS ${entry.juggleStart}, JI ${entry.juggleIncrease}${wasDriveRush ? " -> DR sets JS/JI to 0" : ""}`);

    addHitSequenceVerdict(
      verdictLines,
      experimentalMove,
      stateAtHit,
      combo,
      index,
      move,
      damageOptions,
    );

    if (stateAtHit.airborne) {
      const passesJuggleGate = canHitAirborneJuggle(stateAtHit, entry, {
        wasDriveRush,
      });
      verdictLines.push(
        passesJuggleGate
          ? "displayed hit juggle gate: pass"
          : "displayed hit juggle gate: fail",
      );
      verdictLines.push(
        passesJuggleGate
          ? `juggle reason: effective JL${effectiveLimit} covers current JC${stateAtHit.juggleCounter}.`
          : `juggle reason: current JC${stateAtHit.juggleCounter} is higher than effective JL${effectiveLimit}.`,
      );
    } else {
      verdictLines.push("displayed hit juggle gate: grounded target, no JL gate");
      verdictLines.push("juggle reason: JL only gates airborne juggle hits.");
    }

    if (isCrumpleOrHkdEntry(entry)) {
      verdictLines.push("MoveType is in crumple/HKD bucket: 10/11/18/74.");
    }
  }

  if (moveCancelEnabled) {
    logicLines.push("SpC enabled: existing app cancel rules still decide connection.");
  }

  return {
    logicLines,
    tags,
    verdictLines,
  };
}
