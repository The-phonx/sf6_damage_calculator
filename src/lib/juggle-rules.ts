// Juggle and crumple route rules used by the live calculator.

export const hitEntryFlags = {
  normal: 0,
  crouch: 1,
  air: 2,
  special: 4,
  counter: 8,
  block: 16,
  punishCounter: 12,
} as const;

export type HitEntrySelection = {
  crouching?: boolean;
  airborne?: boolean;
  counterHit?: boolean;
  punishCounter?: boolean;
  blocked?: boolean;
  burnoutBlock?: boolean;
};

export type JuggleHitEntry = {
  juggleStart: number;
  juggleIncrease: number;
  juggleLimit: number;
  hitstun?: number;
  moveType?: number;
  dmgType?: number;
  moveDestY?: number;
  downTime?: number;
};

export type JuggleState = {
  airborne: boolean;
  juggleCounter: number;
};

export type DriveRushJuggleModifier = {
  wasDriveRush: boolean;
  appliesDriveRushJuggleBonus?: boolean;
};

export type CrumplePhase =
  | "none"
  | "grounded-crumple"
  | "airborne-crumple";

export type CrumpleRule = {
  groundedWindow: number;
  airborneJuggleCounter: number;
};

const crumpleOrHkdMoveTypes = new Set([10, 11, 18, 74]);

function usesDriveRushJuggleBonus(
  modifier: DriveRushJuggleModifier,
): boolean {
  return modifier.wasDriveRush && modifier.appliesDriveRushJuggleBonus === true;
}

export function resolveHitEntryFlag(selection: HitEntrySelection): number {
  let flag: number = hitEntryFlags.normal;

  if (selection.blocked) {
    flag = selection.burnoutBlock ? hitEntryFlags.special : hitEntryFlags.block;
  } else {
    if (selection.counterHit) {
      flag |= hitEntryFlags.counter;
    }

    if (selection.punishCounter) {
      flag |= hitEntryFlags.punishCounter;
    }
  }

  if (selection.crouching) {
    flag |= hitEntryFlags.crouch;
  }

  if (selection.airborne) {
    flag |= hitEntryFlags.air;
  }

  return flag;
}

export function getEffectiveJuggleLimit(
  entry: JuggleHitEntry,
  modifier: DriveRushJuggleModifier = { wasDriveRush: false },
): number {
  return entry.juggleLimit + (usesDriveRushJuggleBonus(modifier) ? 3 : 0);
}

export function canHitAirborneJuggle(
  state: JuggleState,
  entry: JuggleHitEntry,
  modifier: DriveRushJuggleModifier = { wasDriveRush: false },
): boolean {
  if (!state.airborne) {
    return true;
  }

  return state.juggleCounter <= getEffectiveJuggleLimit(entry, modifier);
}

export function applyJuggleOnHit(
  state: JuggleState,
  entry: JuggleHitEntry,
  modifier: DriveRushJuggleModifier = { wasDriveRush: false },
): JuggleState {
  const appliesDriveRushJuggleBonus = usesDriveRushJuggleBonus(modifier);
  const juggleStart = appliesDriveRushJuggleBonus ? 0 : entry.juggleStart;
  const juggleIncrease = appliesDriveRushJuggleBonus
    ? 0
    : entry.juggleIncrease;
  const startsJuggle = !state.airborne && Boolean(entry.moveDestY);

  if (startsJuggle) {
    return {
      airborne: true,
      juggleCounter: juggleStart,
    };
  }

  if (state.airborne) {
    return {
      airborne: true,
      juggleCounter: state.juggleCounter + juggleIncrease,
    };
  }

  return state;
}

export function isCrumpleOrHkdEntry(entry: JuggleHitEntry): boolean {
  return entry.moveType != null && crumpleOrHkdMoveTypes.has(entry.moveType);
}

export function resolveCrumplePhase(
  startup: number,
  rule: CrumpleRule | undefined,
): CrumplePhase {
  if (!rule) {
    return "none";
  }

  return startup <= rule.groundedWindow
    ? "grounded-crumple"
    : "airborne-crumple";
}

export function applyCrumpleFollowupState(
  phase: CrumplePhase,
  rule: CrumpleRule | undefined,
): JuggleState {
  if (phase !== "airborne-crumple" || !rule) {
    return {
      airborne: false,
      juggleCounter: 0,
    };
  }

  return {
    airborne: true,
    juggleCounter: rule.airborneJuggleCounter,
  };
}
