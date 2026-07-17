"use client";

import { useEffect, useMemo, useRef, useState, type ReactNode } from "react";
import comboRepositoryData from "@/data/combo-repository.json";
import { appVersionLabel, versionHistory } from "@/data/version-history";
import { mBison } from "@/lib/characters";
import {
  calculateComboDamage,
  defaultComboDamageOptions,
  formatScaling,
} from "@/lib/damage";
import {
  canExperimentalMoveConnectAtIndex,
  getExperimentalJuggleStateBefore,
  getExperimentalMoveResultAtIndex,
} from "@/lib/juggle-experimental-app";
import { buildJuggleDeveloperReport } from "@/lib/juggle-developer-mode";
import { JuggleDeveloperPanel } from "@/lib/juggle-developer-mode-view";
import type {
  ComboDamageOptions,
  ComboStepInput,
  DamageHitBreakdown,
  FirstMoveHitType,
  MoveData,
} from "@/types/combo";

const starterCombo: ComboStepInput[] = [
  { moveId: "5lp" },
  { moveId: "236kk" },
  { moveId: "drive-parry", driveRush: true },
  { moveId: "tc-shadow-hammer" },
  { moveId: "214lp" },
  { moveId: "sa3" },
];

const noneMoveId = "none";
const defaultAddedMoveId = noneMoveId;
const lightChainNormalMoveIds = new Set(["5lp", "2lp", "2lk"]);
const groundTargetComboMoveIds = new Set([
  "tc-shadow-hammer",
  "tc-shadow-spear",
]);
const temporarilyHiddenMoveIds = new Set([
  "tc-hell-attack",
  "jlp",
  "jmp",
  "jhp",
  "jlk",
  "jmk",
  "jhk",
  "head-press",
  "od-head-press",
  "skull-diver",
  "devil-reverse",
  "od-devil-reverse",
  "psycho-mine",
  "throw-forward",
  "throw-back",
]);
const driveRushHitAdvantageBonus = 4;
const uncanceledDriveParryStartup = 45;
const fiveHkCrumpleGroundStartupWindow = 7;
const useExperimentalJuggleStateLogic = true;
const limitedJuggleStateTipText =
  "Limited Juggle State set opponent airborne where only certain normals, specials, and supers can connect. ";
const driveRushLimitedJugglePrivilegeTipText =
  "This Drive Rush Cancel allows the next normal to connect and reset the Limited Juggle State.";
const starterDamageOptions: ComboDamageOptions = {
  ...defaultComboDamageOptions,
  firstMoveHitType: "punishCounter",
};
type MoveCancelToggles = Record<string, boolean>;
const starterMoveCancelToggles: MoveCancelToggles = {
  "0:5lp": true,
  "4:214lp": true,
};
const comboRepositoryStorageKey = "sf6-damage-calculator.combo-repository";
const discordInviteUrl = "https://discord.gg/PEhcrnagpC";
const githubRepositoryUrl = "https://github.com/The-phonx/sf6_damage_calculator";

interface ComboRepositoryEntry {
  notation: string;
  damage?: number;
}

const defaultComboRepository = comboRepositoryData as ComboRepositoryEntry[];

interface LimitedJuggleState {
  active: boolean;
  endedInKnockdown: boolean;
  seenMoveIds: Set<string>;
  starterMoveId?: string;
}

type TooltipLabel = ReactNode | ((detailVisible: boolean) => ReactNode);

interface TooltipProps {
  children: ReactNode;
  className?: string;
  detail?: ReactNode;
  label: TooltipLabel;
  showOnFocus?: boolean;
}

interface TooltipContent {
  label: TooltipLabel;
  detail: ReactNode;
}

type MoveRowTooltipKind =
  | "startupFrames"
  | "advantage"
  | "driveRushCancel"
  | "moveCancel";

interface MoveRowTooltipContext {
  appCanConnect: boolean;
  combo: ComboStepInput[];
  damageOptions: ComboDamageOptions;
  developerMode: boolean;
  frameAdvantageLabel: string;
  frameLinkLimitEnabled: boolean;
  index: number;
  move: MoveData | undefined;
  moveCancelToggles: MoveCancelToggles;
  previousMoveCancelEnabled: boolean;
  startupLabel: string;
}

function DiscordIcon() {
  return (
    <svg
      aria-hidden="true"
      className="h-6 w-6"
      fill="currentColor"
      viewBox="0 0 24 24"
    >
      <path d="M19.54 5.34a18.53 18.53 0 0 0-4.64-1.43.13.13 0 0 0-.14.07c-.2.35-.43.81-.59 1.17a17.22 17.22 0 0 0-5.15 0 12.7 12.7 0 0 0-.6-1.17.14.14 0 0 0-.14-.07 18.47 18.47 0 0 0-4.64 1.43.12.12 0 0 0-.06.05C.65 9.74-.13 13.99.26 18.18c0 .02.02.05.05.07a18.67 18.67 0 0 0 5.69 2.88.14.14 0 0 0 .15-.05c.44-.6.83-1.23 1.16-1.9a.14.14 0 0 0-.08-.19 12.08 12.08 0 0 1-1.78-.85.14.14 0 0 1-.01-.23c.12-.09.24-.18.35-.27a.13.13 0 0 1 .14-.02c3.72 1.7 7.75 1.7 11.43 0a.13.13 0 0 1 .15.02c.11.09.23.18.35.27a.14.14 0 0 1-.01.23c-.57.34-1.17.63-1.78.85a.14.14 0 0 0-.08.2c.34.66.73 1.29 1.16 1.89a.14.14 0 0 0 .15.05 18.61 18.61 0 0 0 5.7-2.88.14.14 0 0 0 .05-.08c.46-4.84-.77-9.05-3.35-12.78a.11.11 0 0 0-.06-.06ZM8.02 15.63c-1.12 0-2.04-1.03-2.04-2.29s.9-2.29 2.04-2.29c1.15 0 2.06 1.04 2.04 2.29 0 1.26-.9 2.29-2.04 2.29Zm7.21 0c-1.12 0-2.04-1.03-2.04-2.29s.9-2.29 2.04-2.29c1.15 0 2.06 1.04 2.04 2.29 0 1.26-.9 2.29-2.04 2.29Z" />
    </svg>
  );
}

function GitHubIcon() {
  return (
    <svg
      aria-hidden="true"
      className="h-5 w-5"
      fill="currentColor"
      viewBox="0 0 24 24"
    >
      <path
        clipRule="evenodd"
        d="M12 2C6.48 2 2 6.59 2 12.25c0 4.53 2.87 8.36 6.84 9.72.5.1.68-.22.68-.49 0-.24-.01-.88-.01-1.73-2.78.62-3.37-1.37-3.37-1.37-.45-1.18-1.11-1.5-1.11-1.5-.91-.64.07-.63.07-.63 1 .07 1.53 1.06 1.53 1.06.89 1.56 2.34 1.11 2.91.85.09-.66.35-1.11.63-1.37-2.22-.26-4.56-1.14-4.56-5.06 0-1.12.39-2.03 1.03-2.75-.1-.26-.45-1.31.1-2.72 0 0 .84-.28 2.75 1.05A9.3 9.3 0 0 1 12 6.98c.85 0 1.7.12 2.5.35 1.91-1.33 2.75-1.05 2.75-1.05.55 1.41.2 2.46.1 2.72.64.72 1.03 1.63 1.03 2.75 0 3.93-2.34 4.8-4.57 5.05.36.32.68.95.68 1.92 0 1.39-.01 2.51-.01 2.85 0 .27.18.59.69.49A10.15 10.15 0 0 0 22 12.25C22 6.59 17.52 2 12 2Z"
        fillRule="evenodd"
      />
    </svg>
  );
}

function Tooltip({
  children,
  className = "",
  detail,
  label,
  showOnFocus = true,
}: TooltipProps) {
  const [renderDetail, setRenderDetail] = useState(false);
  const [detailVisible, setDetailVisible] = useState(false);
  const detailAnimationRef = useRef<number | null>(null);
  const detailHideTimerRef = useRef<number | null>(null);
  const detailTimerRef = useRef<number | null>(null);

  const clearDetailTimer = () => {
    if (detailTimerRef.current) {
      window.clearTimeout(detailTimerRef.current);
      detailTimerRef.current = null;
    }

    if (detailHideTimerRef.current) {
      window.clearTimeout(detailHideTimerRef.current);
      detailHideTimerRef.current = null;
    }

    if (detailAnimationRef.current) {
      window.cancelAnimationFrame(detailAnimationRef.current);
      detailAnimationRef.current = null;
    }
  };

  const queueDetail = () => {
    if (!detail) {
      return;
    }

    clearDetailTimer();
    detailTimerRef.current = window.setTimeout(() => {
      setRenderDetail(true);
      detailAnimationRef.current = window.requestAnimationFrame(() => {
        setDetailVisible(true);
        detailAnimationRef.current = null;
      });
      detailTimerRef.current = null;
    }, 1000);
  };

  const hideDetail = () => {
    clearDetailTimer();
    setDetailVisible(false);
    detailHideTimerRef.current = window.setTimeout(() => {
      setRenderDetail(false);
      detailHideTimerRef.current = null;
    }, 150);
  };

  useEffect(() => clearDetailTimer, []);

  const renderedLabel =
    typeof label === "function" ? label(renderDetail) : label;

  return (
    <div
      className={`group relative ${className}`}
      onBlur={showOnFocus ? hideDetail : undefined}
      onFocus={showOnFocus ? queueDetail : undefined}
      onMouseEnter={queueDetail}
      onMouseLeave={hideDetail}
    >
      {children}
      <div
        className={`pointer-events-none absolute left-1/2 top-full z-50 mt-2 -translate-x-1/2 whitespace-nowrap rounded-md border border-white/10 bg-neutral-950 px-2.5 py-1.5 text-xs font-semibold text-stone-100 opacity-0 shadow-xl shadow-black/40 transition duration-150 group-hover:opacity-100 ${
          showOnFocus ? "group-focus-within:opacity-100" : ""
        }`}
      >
        <div>{renderedLabel}</div>
        {renderDetail && detail ? (
          <div
            className={`mt-1 max-w-64 whitespace-normal text-[0.7rem] font-medium leading-4 text-stone-400 transition duration-150 ${
              detailVisible
                ? "translate-y-0 opacity-100"
                : "-translate-y-0.5 opacity-0"
            }`}
          >
            {detail}
          </div>
        ) : null}
      </div>
    </div>
  );
}

function isComboRepositoryEntry(value: unknown): value is ComboRepositoryEntry {
  if (!value || typeof value !== "object") {
    return false;
  }

  const entry = value as Partial<ComboRepositoryEntry>;

  return (
    typeof entry.notation === "string" &&
    (entry.damage === undefined || typeof entry.damage === "number")
  );
}

function saveComboRepositoryToLocalStorage(repository: ComboRepositoryEntry[]) {
  window.localStorage.setItem(
    comboRepositoryStorageKey,
    JSON.stringify(repository),
  );
}

interface ParsedNotation {
  combo: ComboStepInput[];
  damageOptions: Pick<
    ComboDamageOptions,
    "firstMoveHitType" | "rawParryDriveRush"
  >;
  moveCancelToggles: MoveCancelToggles;
}

interface MoveNotationCandidate {
  move: MoveData;
  notation: string;
}

const notationMoveCandidates: MoveNotationCandidate[] = mBison.moves
  .filter((move) => move.id !== noneMoveId)
  .map((move) => ({
    move,
    notation: move.notation.toLowerCase(),
  }))
  .sort((left, right) => right.notation.length - left.notation.length);

function skipNotationSpaces(text: string, position: number): number {
  let nextPosition = position;

  while (text[nextPosition] === " ") {
    nextPosition += 1;
  }

  return nextPosition;
}

function hasNotationBoundary(text: string, position: number): boolean {
  return position >= text.length || /[\s>]/.test(text[position]);
}

function consumeNotationToken(
  text: string,
  position: number,
  token: string,
): number | undefined {
  const normalizedToken = token.toLowerCase();

  if (!text.slice(position).toLowerCase().startsWith(normalizedToken)) {
    return undefined;
  }

  const nextPosition = position + token.length;

  return hasNotationBoundary(text, nextPosition) ? nextPosition : undefined;
}

function consumeNotationOperator(
  text: string,
  position: number,
): { nextPosition: number; usesMoveCancel: boolean } | undefined {
  const nextPosition = skipNotationSpaces(text, position);

  if (text.slice(nextPosition, nextPosition + 2) === ">>") {
    return { nextPosition: nextPosition + 2, usesMoveCancel: true };
  }

  if (text[nextPosition] === ">") {
    return { nextPosition: nextPosition + 1, usesMoveCancel: false };
  }

  return undefined;
}

function consumeFirstMoveHitTypeNotation(
  text: string,
  position: number,
): { firstMoveHitType: FirstMoveHitType; nextPosition: number } | undefined {
  const counterPosition = consumeNotationToken(text, position, "CH");

  if (counterPosition !== undefined) {
    return {
      firstMoveHitType: "counter",
      nextPosition: skipNotationSpaces(text, counterPosition),
    };
  }

  const punishCounterPosition = consumeNotationToken(text, position, "PC");

  if (punishCounterPosition !== undefined) {
    return {
      firstMoveHitType: "punishCounter",
      nextPosition: skipNotationSpaces(text, punishCounterPosition),
    };
  }

  return undefined;
}

function consumeMoveNotation(
  text: string,
  position: number,
): { move: MoveData; nextPosition: number } | undefined {
  const nextPosition = skipNotationSpaces(text, position);

  for (const candidate of notationMoveCandidates) {
    if (
      !text.slice(nextPosition).toLowerCase().startsWith(candidate.notation)
    ) {
      continue;
    }

    const endPosition = nextPosition + candidate.notation.length;

    if (hasNotationBoundary(text, endPosition)) {
      return { move: candidate.move, nextPosition: endPosition };
    }
  }

  return undefined;
}

function consumeDriveRushSuffix(
  text: string,
  position: number,
): { nextPosition: number; driveRush: boolean } {
  const nextPosition = skipNotationSpaces(text, position);
  const lowerText = text.slice(nextPosition).toLowerCase();
  const driveRushSuffixes = ["dr", "xx dr"];

  for (const driveRushSuffix of driveRushSuffixes) {
    if (
      lowerText.startsWith(driveRushSuffix) &&
      hasNotationBoundary(text, nextPosition + driveRushSuffix.length)
    ) {
      return {
        driveRush: true,
        nextPosition: nextPosition + driveRushSuffix.length,
      };
    }
  }

  return { driveRush: false, nextPosition: position };
}

function parseNotationToCombo(notation: string): ParsedNotation | undefined {
  const text = notation.trim().replace(/\s+/g, " ");

  if (!text) {
    return undefined;
  }

  const combo: ComboStepInput[] = [];
  const damageOptions: ParsedNotation["damageOptions"] = {
    firstMoveHitType: "normal",
    rawParryDriveRush: false,
  };
  const moveCancelPairs: number[] = [];
  let position = 0;
  let pendingMoveCancel = false;
  let hasParsedMove = false;

  const rawParryDriveRushPosition = consumeNotationToken(
    text,
    position,
    "Parry DR",
  );

  if (rawParryDriveRushPosition !== undefined) {
    damageOptions.rawParryDriveRush = true;
    position = skipNotationSpaces(text, rawParryDriveRushPosition);

    const operator = consumeNotationOperator(text, position);

    if (operator) {
      position = operator.nextPosition;
      pendingMoveCancel = operator.usesMoveCancel;
    }
  }

  while (position < text.length) {
    position = skipNotationSpaces(text, position);

    if (!hasParsedMove) {
      const hitType = consumeFirstMoveHitTypeNotation(text, position);

      if (hitType) {
        damageOptions.firstMoveHitType = hitType.firstMoveHitType;
        position = hitType.nextPosition;
      }
    }

    const parsedMove = consumeMoveNotation(text, position);

    if (!parsedMove) {
      return undefined;
    }

    const driveRushSuffix = consumeDriveRushSuffix(
      text,
      parsedMove.nextPosition,
    );

    if (driveRushSuffix.driveRush && !canDriveRushCancel(parsedMove.move.id)) {
      return undefined;
    }

    const driveRush = driveRushSuffix.driveRush;
    const stepIndex = combo.length;

    if (isNormalDriveRushCancelIntoParry(combo, parsedMove.move, stepIndex)) {
      return undefined;
    }

    if (pendingMoveCancel && driveRush) {
      return undefined;
    }

    if (pendingMoveCancel) {
      const previousStep = combo[stepIndex - 1];
      const previousMove = previousStep
        ? getMoveById(previousStep.moveId)
        : undefined;

      if (
        !previousMove ||
        !canUseMoveCancel(previousMove.id) ||
        !canMoveCancelIntoMove(previousMove, parsedMove.move)
      ) {
        return undefined;
      }

      moveCancelPairs.push(stepIndex - 1);
      pendingMoveCancel = false;
    }

    combo.push({
      moveId: parsedMove.move.id,
      driveRush,
    });
    hasParsedMove = true;
    position = skipNotationSpaces(text, driveRushSuffix.nextPosition);

    if (position >= text.length) {
      break;
    }

    const operator = consumeNotationOperator(text, position);

    if (!operator) {
      return undefined;
    }

    if (driveRush && operator.usesMoveCancel) {
      return undefined;
    }

    pendingMoveCancel = operator.usesMoveCancel;
    position = operator.nextPosition;
  }

  if (combo.length === 0 || pendingMoveCancel) {
    return undefined;
  }

  const moveCancelToggles = moveCancelPairs.reduce<MoveCancelToggles>(
    (toggles, index) => {
      const step = combo[index];

      if (step) {
        toggles[`${index}:${step.moveId}`] = true;
      }

      return toggles;
    },
    {},
  );

  return { combo, damageOptions, moveCancelToggles };
}

function getFirstMoveHitAdvantageBonus(
  damageOptions: ComboDamageOptions,
): number {
  if (damageOptions.firstMoveHitType === "counter") {
    return 2;
  }

  if (damageOptions.firstMoveHitType === "punishCounter") {
    return 4;
  }

  return 0;
}

function formatFrameValue(value: number | undefined): string {
  if (typeof value !== "number") {
    return "--";
  }

  return value > 0 ? `+${value}` : `${value}`;
}

function formatStartupFrame(value: number | undefined): string {
  if (typeof value !== "number") {
    return "--";
  }

  return `${value}`;
}

function getMoveLabel(move: MoveData): string {
  if (move.id === noneMoveId) {
    return "None";
  }

  return `${move.notation} - ${move.name}`;
}

function isGroundNormalLikeMove(move: MoveData): boolean {
  return (
    move.category === "normal" ||
    move.category === "unique" ||
    groundTargetComboMoveIds.has(move.id)
  );
}

function usesFrameLinkRules(move: MoveData): boolean {
  return (
    isGroundNormalLikeMove(move) ||
    (move.id === "drive-parry" && typeof move.startup === "number") ||
    (move.category === "special" && typeof move.startup === "number") ||
    (move.category === "super" && typeof move.startup === "number")
  );
}

function usesSecondHitFrameData(move: MoveData): boolean {
  return groundTargetComboMoveIds.has(move.id);
}

function isDriveRushEnhancedStep(
  combo: ComboStepInput[],
  move: MoveData | undefined,
  index: number,
  damageOptions: ComboDamageOptions,
): boolean {
  if (!move || move.category === "special" || move.category === "super") {
    return false;
  }

  if (usesSecondHitFrameData(move)) {
    return false;
  }

  if (getLimitedJuggleStateBefore(combo, index, damageOptions).active) {
    return false;
  }

  if (!isGroundNormalLikeMove(move)) {
    return false;
  }

  if (index === 0) {
    return damageOptions.rawParryDriveRush;
  }

  const previousStep = combo[index - 1];

  return Boolean(
    previousStep?.driveRush && canDriveRushCancel(previousStep.moveId),
  );
}

function isDriveRushEnhancedTargetCombo(
  combo: ComboStepInput[],
  index: number,
  damageOptions: ComboDamageOptions,
): boolean {
  if (index === 0) {
    return damageOptions.rawParryDriveRush;
  }

  const previousStep = combo[index - 1];

  return Boolean(
    previousStep?.driveRush && canDriveRushCancel(previousStep.moveId),
  );
}

function isAfterDriveRushCancel(
  combo: ComboStepInput[],
  index: number,
): boolean {
  const previousStep = combo[index - 1];

  return Boolean(
    previousStep?.driveRush && canDriveRushCancel(previousStep.moveId),
  );
}

function isAfterAirborneDriveRushCancel(
  combo: ComboStepInput[],
  index: number,
  damageOptions?: ComboDamageOptions,
): boolean {
  return (
    isAfterDriveRushCancel(combo, index) &&
    getLimitedJuggleStateBefore(combo, index, damageOptions).active
  );
}

function isFiveHkPunishCounterCrumpleAtIndex(
  move: MoveData,
  index: number,
  damageOptions?: ComboDamageOptions,
): boolean {
  return (
    move.id === "5hk" &&
    index === 0 &&
    damageOptions?.firstMoveHitType === "punishCounter"
  );
}

function isAfterDelayedFiveHkPunishCounterCrumple(
  combo: ComboStepInput[],
  move: MoveData,
  index: number,
  damageOptions?: ComboDamageOptions,
): boolean {
  const previousMove = getMoveById(combo[index - 1]?.moveId);
  const startup = getEffectiveStartup(combo, move, index);

  return (
    Boolean(previousMove) &&
    isFiveHkPunishCounterCrumpleAtIndex(
      previousMove as MoveData,
      index - 1,
      damageOptions,
    ) &&
    typeof startup === "number" &&
    startup > fiveHkCrumpleGroundStartupWindow
  );
}

function entersLimitedJuggleStateAtIndex(
  combo: ComboStepInput[],
  move: MoveData,
  index: number,
  damageOptions?: ComboDamageOptions,
): boolean {
  if (useExperimentalJuggleStateLogic && damageOptions) {
    const result = getExperimentalMoveResultAtIndex(
      combo,
      mBison.moves,
      move,
      index,
      damageOptions,
      getEffectiveStartup(combo, move, index),
    );

    return (
      result.canConnect &&
      result.stateAfter.airborne &&
      !result.stateAfter.crumple
    );
  }

  return (
    move.entersLimitedJuggleState === true ||
    (isGroundNormalLikeMove(move) &&
      isAfterAirborneDriveRushCancel(combo, index, damageOptions)) ||
    (isGroundNormalLikeMove(move) &&
      isAfterDelayedFiveHkPunishCounterCrumple(
        combo,
        move,
        index,
        damageOptions,
      ))
  );
}

function canComboInLimitedJuggleStateAtIndex(
  combo: ComboStepInput[],
  move: MoveData,
  index: number,
  damageOptions?: ComboDamageOptions,
): boolean {
  if (useExperimentalJuggleStateLogic && damageOptions) {
    return canExperimentalMoveConnectAtIndex(
      combo,
      mBison.moves,
      move,
      index,
      damageOptions,
      getEffectiveStartup(combo, move, index),
    );
  }

  return (
    move.canComboInLimitedJuggleState === true ||
    (isGroundNormalLikeMove(move) &&
      isAfterAirborneDriveRushCancel(combo, index, damageOptions)) ||
    (isGroundNormalLikeMove(move) &&
      isAfterDelayedFiveHkPunishCounterCrumple(
        combo,
        move,
        index,
        damageOptions,
      ))
  );
}

function endsComboStateAtIndex(
  combo: ComboStepInput[],
  move: MoveData,
  index: number,
  damageOptions?: ComboDamageOptions,
): boolean {
  if (useExperimentalJuggleStateLogic && damageOptions) {
    const result = getExperimentalMoveResultAtIndex(
      combo,
      mBison.moves,
      move,
      index,
      damageOptions,
      getEffectiveStartup(combo, move, index),
    );

    return (
      result.canConnect &&
      (result.stateAfter.airborne ||
        result.stateAfter.knockdown ||
        result.stateAfter.crumple)
    );
  }

  const limitedJuggleState = getLimitedJuggleStateBefore(
    combo,
    index,
    damageOptions,
  );

  return (
    entersLimitedJuggleStateAtIndex(combo, move, index, damageOptions) ||
    move.knockdown === true ||
    (limitedJuggleState.active &&
      move.endsLimitedJuggleStateInKnockdown === true &&
      canComboInLimitedJuggleStateAtIndex(combo, move, index, damageOptions))
  );
}

function endsKnockdownAtIndex(
  combo: ComboStepInput[],
  move: MoveData,
  index: number,
  damageOptions?: ComboDamageOptions,
): boolean {
  if (useExperimentalJuggleStateLogic && damageOptions) {
    const result = getExperimentalMoveResultAtIndex(
      combo,
      mBison.moves,
      move,
      index,
      damageOptions,
      getEffectiveStartup(combo, move, index),
    );

    return (
      result.canConnect &&
      result.stateAfter.knockdown &&
      !result.stateAfter.airborne
    );
  }

  if (
    !useExperimentalJuggleStateLogic &&
    entersLimitedJuggleStateAtIndex(combo, move, index, damageOptions)
  ) {
    return false;
  }

  const limitedJuggleState = getLimitedJuggleStateBefore(
    combo,
    index,
    damageOptions,
  );

  return (
    move.knockdown === true ||
    (limitedJuggleState.active &&
      move.endsLimitedJuggleStateInKnockdown === true &&
      canComboInLimitedJuggleStateAtIndex(combo, move, index, damageOptions))
  );
}

function usesAirborneMoveCancelContext(
  combo: ComboStepInput[],
  move: MoveData,
  index: number,
  damageOptions?: ComboDamageOptions,
): boolean {
  if (useExperimentalJuggleStateLogic && damageOptions) {
    const stateBefore = getExperimentalJuggleStateBefore(
      combo,
      mBison.moves,
      index,
      damageOptions,
      getEffectiveStartup(combo, move, index),
    );
    const result = getExperimentalMoveResultAtIndex(
      combo,
      mBison.moves,
      move,
      index,
      damageOptions,
      getEffectiveStartup(combo, move, index),
    );

    return (
      stateBefore.airborne ||
      stateBefore.knockdown ||
      stateBefore.crumple ||
      result.stateAfter.airborne ||
      result.stateAfter.knockdown ||
      result.stateAfter.crumple
    );
  }

  const limitedJuggleState = getLimitedJuggleStateBefore(
    combo,
    index,
    damageOptions,
  );

  return (
    limitedJuggleState.active ||
    limitedJuggleState.endedInKnockdown ||
    entersLimitedJuggleStateAtIndex(combo, move, index, damageOptions) ||
    move.knockdown === true
  );
}

function isCounterEnhancedStep(
  index: number,
  damageOptions: ComboDamageOptions,
): boolean {
  return index === 0 && damageOptions.firstMoveHitType !== "normal";
}

function canCompleteInternalTargetCombo(
  combo: ComboStepInput[],
  move: MoveData,
  index: number,
  damageOptions: ComboDamageOptions,
): boolean {
  if (move.id !== "tc-shadow-hammer") {
    return true;
  }

  if (getLimitedJuggleStateBefore(combo, index, damageOptions).active) {
    return true;
  }

  if (
    isAfterDelayedFiveHkPunishCounterCrumple(combo, move, index, damageOptions)
  ) {
    return true;
  }

  return (
    isCounterEnhancedStep(index, damageOptions) ||
    isDriveRushEnhancedTargetCombo(combo, index, damageOptions)
  );
}

function getEffectiveHitAdvantage(
  combo: ComboStepInput[],
  move: MoveData,
  index: number,
  damageOptions: ComboDamageOptions,
): number | undefined {
  const usesPunishCounterHitAdvantage =
    !usesSecondHitFrameData(move) &&
    index === 0 &&
    damageOptions.firstMoveHitType === "punishCounter" &&
    typeof move.punishCounterHitAdvantage === "number";
  const hitAdvantage = usesPunishCounterHitAdvantage
    ? move.punishCounterHitAdvantage
    : move.hitAdvantage;

  if (typeof hitAdvantage !== "number") {
    return undefined;
  }

  return (
    hitAdvantage +
    (index === 0 &&
    !usesSecondHitFrameData(move) &&
    !usesPunishCounterHitAdvantage
      ? getFirstMoveHitAdvantageBonus(damageOptions)
      : 0) +
    (isDriveRushEnhancedStep(combo, move, index, damageOptions)
      ? driveRushHitAdvantageBonus
      : 0)
  );
}

function buildTooltipContent(
  label: TooltipLabel,
  detail: ReactNode = null,
): TooltipContent {
  return {
    label,
    detail,
  };
}

function buildAdvantageTooltipLabel(normalDetail: ReactNode): ReactNode {
  return (
    <div className="space-y-0.5">
      <div>Hit advantage / combo state</div>
      {normalDetail ? (
        <div className="max-w-64 whitespace-normal text-[0.7rem] font-medium leading-4 text-stone-300">
          {normalDetail}
        </div>
      ) : null}
    </div>
  );
}

function getMoveRowTooltipContent(
  kind: MoveRowTooltipKind,
  context: MoveRowTooltipContext,
): TooltipContent {
  const { combo, damageOptions, index, move, moveCancelToggles } = context;

  if (kind === "startupFrames") {
    return buildTooltipContent(
      // Normal tip edit area: move row startup frames.
      "Startup frames",
      // Extra tip edit area: move row startup frames.
      null,
    );
  }

  if (kind === "driveRushCancel") {
    return buildTooltipContent(
      // Normal tip edit area: move row Drive Rush cancel button.
      "Drive Rush cancel",
      // Extra tip edit area: move row Drive Rush cancel button.
      <div className="space-y-0.5">
        <div>Gain extra frame advantage. Mutually exclusive with SpC.</div>
      </div>,
    );
  }

  if (kind === "moveCancel") {
    return buildTooltipContent(
      // Normal tip edit area: move row SpC button.
      "Special/Super cancel",
      // Extra tip edit area: move row SpC button.
      <div className="space-y-0.5">
        <div>Gain extra frame advantage. Only cancel into certain moves.</div>
      </div>,
    );
  }

  if (!move || move.id === noneMoveId) {
    return buildTooltipContent(
      // Normal tip edit area: no move selected.
      buildAdvantageTooltipLabel(null),
      // Extra tip edit area: no move selected.
      null,
    );
  }

  if (move.id === "drive-parry") {
    const previousMove = getMoveById(combo[index - 1]?.moveId);
    const previousLimitedJuggleState = getLimitedJuggleStateBefore(
      combo,
      index,
      damageOptions,
    );
    const previousStateLabel =
      previousMove &&
      endsKnockdownAtIndex(combo, previousMove, index - 1, damageOptions)
        ? "KD"
        : previousLimitedJuggleState.active
          ? "LJS"
          : null;
    const previousAdvantage = previousMove
      ? getFrameLinkAdvantage(
          combo,
          previousMove,
          index - 1,
          damageOptions,
          moveCancelToggles,
        )
      : undefined;
    const parryStartup = getEffectiveStartup(combo, move, index);

    return buildTooltipContent(
      // Normal tip edit area: Drive Parry.
      buildAdvantageTooltipLabel(
        <div className="space-y-0.5">
          {previousStateLabel ? (
            <div>Previous state: {previousStateLabel}</div>
          ) : (
            <div>Previous adv: {formatFrameValue(previousAdvantage)}</div>
          )}
          <div>Parry duration: {formatStartupFrame(parryStartup)}f</div>
        </div>,
      ),
      // Extra tip edit area: Drive Parry.
      combo[index]?.driveRush &&
        getLimitedJuggleStateBefore(combo, index, damageOptions).active ? (
        <div className="space-y-0.5">
          <div>{driveRushLimitedJugglePrivilegeTipText}</div>
        </div>
      ) : null,
    );
  }

  const limitedJuggleState = getLimitedJuggleStateBefore(
    combo,
    index,
    damageOptions,
  );
  const usesStateMoveCancel =
    isMoveCancelEnabledAtIndex(combo, index, moveCancelToggles) &&
    usesAirborneMoveCancelContext(combo, move, index, damageOptions);
  const usesKnockdownMoveCancel =
    usesStateMoveCancel &&
    endsKnockdownAtIndex(combo, move, index, damageOptions);
  const usesLimitedJuggleMoveCancel =
    usesStateMoveCancel &&
    !usesKnockdownMoveCancel &&
    (limitedJuggleState.active ||
      entersLimitedJuggleStateAtIndex(combo, move, index, damageOptions));
  const usesSpecialToSuperMoveCancel = usesSpecialToSuperMoveCancelAtIndex(
    combo,
    move,
    index,
    moveCancelToggles,
  );
  const usesAirborneDriveRushCancel =
    combo[index]?.driveRush &&
    canDriveRushCancel(move.id) &&
    limitedJuggleState.active;
  const usesCrumpleDriveRushCancel =
    combo[index]?.driveRush &&
    canDriveRushCancel(move.id) &&
    isAfterDelayedFiveHkPunishCounterCrumple(combo, move, index, damageOptions);
  if (usesLimitedJuggleMoveCancel && usesSpecialToSuperMoveCancel) {
    const starterMove =
      getMoveById(limitedJuggleState.starterMoveId ?? "") ?? move;

    return buildTooltipContent(
      // Normal tip edit area: limited juggle special to super move cancel.
      buildAdvantageTooltipLabel(
        <div className="space-y-0.5">
          <div>Limited juggle SpCanceled</div>
        </div>,
      ),
      // Extra tip edit area: limited juggle special to super move cancel.
      <div className="space-y-0.5">
        <div>This move was supposed to set opponent airborne.</div>
        <div>{limitedJuggleStateTipText}</div>
        <div>
          This special is canceled into a super. It should connect without
          further check unless stated.
        </div>
        <div>State started by: {getMoveLabel(starterMove)}</div>
      </div>,
    );
  }

  if (usesLimitedJuggleMoveCancel) {
    const starterMove =
      getMoveById(limitedJuggleState.starterMoveId ?? "") ?? move;

    return buildTooltipContent(
      // Normal tip edit area: limited juggle state move cancel.
      buildAdvantageTooltipLabel(
        <div className="space-y-0.5">
          <div>Limited juggle SpCanceled</div>
        </div>,
      ),
      // Extra tip edit area: limited juggle state move cancel.
      <div className="space-y-0.5">
        <div>This move was supposed to set opponent airborne.</div>
        <div>{limitedJuggleStateTipText}</div>
        <div>State started by: {getMoveLabel(starterMove)}</div>
      </div>,
    );
  }

  if (usesKnockdownMoveCancel && usesSpecialToSuperMoveCancel) {
    return buildTooltipContent(
      // Normal tip edit area: knockdown special to super move cancel.
      buildAdvantageTooltipLabel(
        <div className="space-y-0.5">
          <div>Knockdown SpCanceled</div>
        </div>,
      ),
      // Extra tip edit area: knockdown special to super move cancel.
      <div className="space-y-0.5">
        <div>This move was supposed to knock opponent down.</div>
        <div>
          This special is canceled into a super. It should connect without
          further check unless stated.
        </div>
      </div>,
    );
  }

  if (usesKnockdownMoveCancel) {
    return buildTooltipContent(
      // Normal tip edit area: knockdown state move cancel.
      buildAdvantageTooltipLabel(
        <div className="space-y-0.5">
          <div>Knockdown SpCanceled</div>
        </div>,
      ),
      // Extra tip edit area: knockdown state move cancel.
      <div className="space-y-0.5">
        <div>This move was supposed to knock opponent down.</div>
      </div>,
    );
  }

  if (usesSpecialToSuperMoveCancel) {
    return buildTooltipContent(
      // Normal tip edit area: special to super move cancel.
      buildAdvantageTooltipLabel(
        <div className="space-y-0.5">
          <div>Grounded SpCanceled</div>
        </div>,
      ),
      // Extra tip edit area: special to super move cancel.
      <div className="space-y-0.5">
        <div>
          This special is canceled into a super. It should connect without
          further check unless stated.
        </div>
      </div>,
    );
  }

  if (isFiveHkPunishCounterCrumpleAtIndex(move, index, damageOptions)) {
    return buildTooltipContent(
      // Normal tip edit area: crumple.
      buildAdvantageTooltipLabel(
        <div className="space-y-0.5">
          <div>Crumple</div>
        </div>,
      ),
      // Extra tip edit area: crumple.
      <div className="space-y-0.5">
        <div>
          The next move is treated as grounded if it starts within{" "}
          {fiveHkCrumpleGroundStartupWindow}f.
        </div>
        <div>Slower follow-ups are treated as limited juggle state.</div>
      </div>,
    );
  }

  if (
    !isMoveCancelEnabledAtIndex(combo, index, moveCancelToggles) &&
    usesCrumpleDriveRushCancel &&
    entersLimitedJuggleStateAtIndex(combo, move, index, damageOptions)
  ) {
    return buildTooltipContent(
      // Normal tip edit area: limited juggle state after crumple Drive Rush cancel.
      buildAdvantageTooltipLabel(
        <div className="space-y-0.5">
          <div>Limited juggle state</div>
        </div>,
      ),
      // Extra tip edit area: limited juggle state after crumple Drive Rush cancel.
      <div className="space-y-0.5">
        <div>{limitedJuggleStateTipText}</div>
        <div>{driveRushLimitedJugglePrivilegeTipText}</div>
        <div>
          PsychoDrive checks the defender pose at the actual hit frame before
          applying juggle rules.
        </div>
      </div>,
    );
  }

  if (
    !isMoveCancelEnabledAtIndex(combo, index, moveCancelToggles) &&
    usesAirborneDriveRushCancel &&
    entersLimitedJuggleStateAtIndex(combo, move, index, damageOptions)
  ) {
    const starterMove =
      getMoveById(limitedJuggleState.starterMoveId ?? "") ?? move;

    return buildTooltipContent(
      // Normal tip edit area: limited juggle state after airborne Drive Rush cancel.
      buildAdvantageTooltipLabel(
        <div className="space-y-0.5">
          <div>Limited juggle state</div>
        </div>,
      ),
      // Extra tip edit area: limited juggle state after airborne Drive Rush cancel.
      <div className="space-y-0.5">
        <div>{limitedJuggleStateTipText}</div>
        <div>{driveRushLimitedJugglePrivilegeTipText}</div>
        <div>State started by: {getMoveLabel(starterMove)}</div>
      </div>,
    );
  }

  if (
    !isMoveCancelEnabledAtIndex(combo, index, moveCancelToggles) &&
    entersLimitedJuggleStateAtIndex(combo, move, index, damageOptions)
  ) {
    const starterMove =
      getMoveById(limitedJuggleState.starterMoveId ?? "") ?? move;

    return buildTooltipContent(
      // Normal tip edit area: limited juggle state.
      buildAdvantageTooltipLabel(
        <div className="space-y-0.5">
          <div>Limited juggle state</div>
        </div>,
      ),
      // Extra tip edit area: limited juggle state.
      <div className="space-y-0.5">
        <div>{limitedJuggleStateTipText}</div>
        <div>State started by: {getMoveLabel(starterMove)}</div>
      </div>,
    );
  }

  if (
    !isMoveCancelEnabledAtIndex(combo, index, moveCancelToggles) &&
    usesAirborneDriveRushCancel &&
    endsKnockdownAtIndex(combo, move, index, damageOptions)
  ) {
    return buildTooltipContent(
      // Normal tip edit area: knockdown after airborne Drive Rush cancel.
      buildAdvantageTooltipLabel(
        <div className="space-y-0.5">
          <div>Knockdown</div>
        </div>,
      ),
      // Extra tip edit area: knockdown after airborne Drive Rush cancel.
      <div className="space-y-0.5">
        <div>{driveRushLimitedJugglePrivilegeTipText}</div>
        <div>If unable to cancel, this is the end of the combo</div>
      </div>,
    );
  }

  if (
    !isMoveCancelEnabledAtIndex(combo, index, moveCancelToggles) &&
    endsKnockdownAtIndex(combo, move, index, damageOptions)
  ) {
    return buildTooltipContent(
      // Normal tip edit area: knockdown.
      buildAdvantageTooltipLabel(
        <div className="space-y-0.5">
          <div>Knockdown</div>
        </div>,
      ),
      // Extra tip edit area: knockdown.
      <div className="space-y-0.5">
        <div>If unable to cancel, this is the end of the combo</div>
      </div>,
    );
  }

  const rows: string[] = [];
  rows.push(`Grounded`);
  const usesPunishCounterHitAdvantage =
    !usesSecondHitFrameData(move) &&
    index === 0 &&
    damageOptions.firstMoveHitType === "punishCounter" &&
    typeof move.punishCounterHitAdvantage === "number";
  const baseAdvantage = usesPunishCounterHitAdvantage
    ? move.punishCounterHitAdvantage
    : move.hitAdvantage;
  const firstMoveBonus =
    index === 0 &&
    !usesSecondHitFrameData(move) &&
    !usesPunishCounterHitAdvantage
      ? getFirstMoveHitAdvantageBonus(damageOptions)
      : 0;
  const driveRushBonus = isDriveRushEnhancedStep(
    combo,
    move,
    index,
    damageOptions,
  )
    ? driveRushHitAdvantageBonus
    : 0;
  const usesDriveRushCancelAdvantage =
    combo[index]?.driveRush &&
    canDriveRushCancel(move.id) &&
    typeof move.driveRushCancelHitAdvantage === "number";

  if (usesDriveRushCancelAdvantage) {
    rows.push(
      `Drive Rush cancel adv: ${formatFrameValue(move.driveRushCancelHitAdvantage)}`,
    );
  } else {
    rows.push(`Base adv: ${formatFrameValue(baseAdvantage)}`);
  }

  if (!usesDriveRushCancelAdvantage && usesPunishCounterHitAdvantage) {
    rows.push("Punish Counter adv override");
  } else if (firstMoveBonus !== 0) {
    rows.push(
      `${damageOptions.firstMoveHitType === "counter" ? "Counter" : "Punish Counter"}: +${firstMoveBonus}`,
    );
  }

  if (driveRushBonus !== 0) {
    rows.push(`Drive Rush hit: +${driveRushBonus}`);
  }

  let spcFrameRow: string | undefined;
  let spcFrameDetail: ReactNode = null;

  if (isMoveCancelEnabledAtIndex(combo, index, moveCancelToggles)) {
    if (
      isGroundNormalLikeMove(move) &&
      typeof baseAdvantage === "number" &&
      typeof move.activeFrames === "number" &&
      typeof move.recoveryFrames === "number"
    ) {
      const spcActiveFrameBonus = move.activeFrames - 1;
      const spcRecoveryFrameBonus = move.recoveryFrames;
      const spcFrameBonus = spcActiveFrameBonus + spcRecoveryFrameBonus;
      spcFrameRow = `SpC frame: +${spcFrameBonus}`;
      spcFrameDetail = (
        <div className="space-y-0.5">
          <div>SpC active: +{spcActiveFrameBonus}</div>
          <div>SpC recovery: +{spcRecoveryFrameBonus}</div>
        </div>
      );
      rows.push(spcFrameRow);
    } else {
      rows.push("SpC enabled");
    }
  }

  const renderGroundedAdvantageLabel = (detailVisible: boolean) =>
    buildAdvantageTooltipLabel(
      <div className="space-y-0.5">
        {rows
          .filter((row) => !(detailVisible && row === spcFrameRow))
          .map((row) => (
            <div key={row}>{row}</div>
          ))}
      </div>,
    );

  const groundedAdvantageDetail =
    spcFrameDetail || usesAirborneDriveRushCancel ? (
      <div className="space-y-0.5">
        {spcFrameDetail}
        {usesAirborneDriveRushCancel ? (
          <div>{driveRushLimitedJugglePrivilegeTipText}</div>
        ) : null}
      </div>
    ) : null;

  return buildTooltipContent(
    // Normal tip edit area: grounded frame advantage.
    renderGroundedAdvantageLabel,
    // Extra tip edit area: grounded frame advantage.
    groundedAdvantageDetail,
  );
}

function getEffectiveHitstun(
  combo: ComboStepInput[],
  move: MoveData,
  index: number,
  damageOptions: ComboDamageOptions,
): number | undefined {
  if (typeof move.hitstun !== "number") {
    return undefined;
  }

  return (
    move.hitstun +
    (index === 0 && !usesSecondHitFrameData(move)
      ? getFirstMoveHitAdvantageBonus(damageOptions)
      : 0) +
    (isDriveRushEnhancedStep(combo, move, index, damageOptions)
      ? driveRushHitAdvantageBonus
      : 0)
  );
}

function getMoveCancelFrameAdvantage(
  combo: ComboStepInput[],
  move: MoveData,
  index: number,
  damageOptions: ComboDamageOptions,
): number | undefined {
  const hitAdvantage = getEffectiveHitAdvantage(
    combo,
    move,
    index,
    damageOptions,
  );

  if (
    !isGroundNormalLikeMove(move) ||
    typeof hitAdvantage !== "number" ||
    typeof move.activeFrames !== "number" ||
    typeof move.recoveryFrames !== "number"
  ) {
    return hitAdvantage;
  }

  return hitAdvantage + move.activeFrames + move.recoveryFrames - 1;
}

function getEffectiveStartup(
  combo: ComboStepInput[],
  move: MoveData,
  index: number,
): number | undefined {
  if (move.id === "drive-parry" && !combo[index]?.driveRush) {
    return uncanceledDriveParryStartup;
  }

  return move.startup;
}

function getParryFrameAdvantage(
  combo: ComboStepInput[],
  move: MoveData,
  index: number,
  damageOptions: ComboDamageOptions,
  moveCancelToggles: MoveCancelToggles,
): number | undefined {
  const previousMove = getMoveById(combo[index - 1]?.moveId);

  if (move.id !== "drive-parry" || !previousMove) {
    return undefined;
  }

  const parryStartup = getEffectiveStartup(combo, move, index);

  if (typeof parryStartup !== "number") {
    return undefined;
  }

  const previousAdvantage = getFrameLinkAdvantage(
    combo,
    previousMove,
    index - 1,
    damageOptions,
    moveCancelToggles,
  );

  if (typeof previousAdvantage !== "number") {
    return undefined;
  }

  return previousAdvantage - parryStartup;
}

function getFrameLinkAdvantage(
  combo: ComboStepInput[],
  move: MoveData,
  index: number,
  damageOptions: ComboDamageOptions,
  moveCancelToggles: MoveCancelToggles,
): number | undefined {
  if (move.id === "drive-parry") {
    return getParryFrameAdvantage(
      combo,
      move,
      index,
      damageOptions,
      moveCancelToggles,
    );
  }

  if (
    combo[index]?.driveRush &&
    canDriveRushCancel(move.id) &&
    typeof move.driveRushCancelHitAdvantage === "number"
  ) {
    return (
      move.driveRushCancelHitAdvantage +
      (index === 0 ? getFirstMoveHitAdvantageBonus(damageOptions) : 0) +
      (isDriveRushEnhancedStep(combo, move, index, damageOptions)
        ? driveRushHitAdvantageBonus
        : 0)
    );
  }

  if (isMoveCancelEnabledAtIndex(combo, index, moveCancelToggles)) {
    return getMoveCancelFrameAdvantage(combo, move, index, damageOptions);
  }

  return getEffectiveHitAdvantage(combo, move, index, damageOptions);
}

function getSelectedMoveFrameData(
  combo: ComboStepInput[],
  moveId: string,
  index: number,
  damageOptions: ComboDamageOptions,
  moveCancelToggles: MoveCancelToggles,
) {
  const move = getMoveById(moveId);

  if (!move || !usesFrameLinkRules(move)) {
    return {
      advantage: "",
      startup: "",
    };
  }

  const startupLabel = `${formatStartupFrame(
    getEffectiveStartup(combo, move, index),
  )}f`;
  const experimentalResult = useExperimentalJuggleStateLogic
    ? getExperimentalMoveResultAtIndex(
        combo,
        mBison.moves,
        move,
        index,
        damageOptions,
        getEffectiveStartup(combo, move, index),
      )
    : undefined;

  if (move.id === "drive-parry") {
    return {
      advantage: formatFrameValue(
        getParryFrameAdvantage(
          combo,
          move,
          index,
          damageOptions,
          moveCancelToggles,
        ),
      ),
      startup: startupLabel,
    };
  }

  if (isFiveHkPunishCounterCrumpleAtIndex(move, index, damageOptions)) {
    return {
      advantage: "Crpl",
      startup: startupLabel,
    };
  }

  if (experimentalResult?.canConnect && experimentalResult.stateAfter.crumple) {
    return {
      advantage: "Crpl",
      startup: startupLabel,
    };
  }

  if (isMoveCancelEnabledAtIndex(combo, index, moveCancelToggles)) {
    if (
      usesAirborneMoveCancelContext(combo, move, index, damageOptions) ||
      usesSpecialToSuperMoveCancelAtIndex(combo, move, index, moveCancelToggles)
    ) {
      return {
        advantage: formatFrameValue(undefined),
        startup: startupLabel,
      };
    }

    const moveCancelAdvantage = getFrameLinkAdvantage(
      combo,
      move,
      index,
      damageOptions,
      moveCancelToggles,
    );

    return {
      advantage: formatFrameValue(moveCancelAdvantage),
      startup: startupLabel,
    };
  }

  if (experimentalResult?.canConnect && experimentalResult.stateAfter.airborne) {
    return {
      advantage: "LJS",
      startup: startupLabel,
    };
  }

  if (experimentalResult?.canConnect && experimentalResult.stateAfter.knockdown) {
    return {
      advantage: "KD",
      startup: startupLabel,
    };
  }

  if (
    !useExperimentalJuggleStateLogic &&
    entersLimitedJuggleStateAtIndex(combo, move, index, damageOptions)
  ) {
    return {
      advantage: "LJS",
      startup: startupLabel,
    };
  }

  if (
    !useExperimentalJuggleStateLogic &&
    (move.knockdown ||
      (getLimitedJuggleStateBefore(combo, index, damageOptions).active &&
        move.endsLimitedJuggleStateInKnockdown &&
        canComboInLimitedJuggleStateAtIndex(combo, move, index, damageOptions)))
  ) {
    return {
      advantage: "KD",
      startup: startupLabel,
    };
  }

  const hitAdvantage = getFrameLinkAdvantage(
    combo,
    move,
    index,
    damageOptions,
    moveCancelToggles,
  );

  return {
    advantage: formatFrameValue(hitAdvantage),
    startup: startupLabel,
  };
}

function getMoveById(moveId: string): MoveData | undefined {
  return mBison.moves.find((move) => move.id === moveId);
}

function canDriveRushCancel(moveId: string): boolean {
  const move = getMoveById(moveId);

  if (move?.id === "drive-parry") {
    return true;
  }

  if (move?.driveRushCancelable) {
    return true;
  }

  return (
    move?.category === "normal" && Boolean(move.cancel?.includes("special"))
  );
}

function isNormalDriveRushCancelIntoParry(
  combo: ComboStepInput[],
  nextMove: MoveData,
  index: number,
): boolean {
  const previousStep = combo[index - 1];
  const previousMove = previousStep
    ? getMoveById(previousStep.moveId)
    : undefined;

  return Boolean(
    nextMove.id === "drive-parry" &&
      previousStep?.driveRush &&
      previousMove &&
      isGroundNormalLikeMove(previousMove) &&
      canDriveRushCancel(previousMove.id),
  );
}

function canUseMoveCancel(moveId: string): boolean {
  const move = getMoveById(moveId);

  return Boolean(
    move?.cancel?.some(
      (cancelType) =>
        cancelType === "special" ||
        cancelType === "super" ||
        cancelType.startsWith("sa"),
    ),
  );
}

function getMoveCancelToggleKey(
  combo: ComboStepInput[],
  index: number,
): string {
  return `${index}:${combo[index]?.moveId ?? ""}`;
}

function isMoveCancelEnabledAtIndex(
  combo: ComboStepInput[],
  index: number,
  moveCancelToggles: MoveCancelToggles,
): boolean {
  const step = combo[index];

  return Boolean(
    step &&
    canUseMoveCancel(step.moveId) &&
    (moveCancelToggles[getMoveCancelToggleKey(combo, index)] ?? false),
  );
}

function canMoveCancelIntoMove(
  previousMove: MoveData,
  nextMove: MoveData,
): boolean {
  if (!canUseMoveCancelException(previousMove, nextMove)) {
    return false;
  }

  if (nextMove.category === "special") {
    return Boolean(previousMove.cancel?.includes("special"));
  }

  if (nextMove.category !== "super") {
    return false;
  }

  if (previousMove.cancel?.includes("super")) {
    return true;
  }

  const superArtLevel = nextMove.superArtLevel;

  return Boolean(
    superArtLevel &&
    previousMove.cancel?.includes(`sa${superArtLevel}`.toLowerCase()),
  );
}

function canUseMoveCancelException(
  previousMove: MoveData,
  nextMove: MoveData,
): boolean {
  if (previousMove.id === "46pp" && nextMove.id === "sa2") {
    return false;
  }

  return true;
}

function usesSpecialToSuperMoveCancelAtIndex(
  combo: ComboStepInput[],
  move: MoveData,
  index: number,
  moveCancelToggles: MoveCancelToggles,
): boolean {
  const nextMove = getMoveById(combo[index + 1]?.moveId);

  return Boolean(
    nextMove &&
    move.category === "special" &&
    nextMove.category === "super" &&
    isMoveCancelEnabledAtIndex(combo, index, moveCancelToggles) &&
    canMoveCancelIntoMove(move, nextMove),
  );
}

function canSelectMoveAtIndex(move: MoveData, index: number): boolean {
  if (temporarilyHiddenMoveIds.has(move.id)) {
    return false;
  }

  if (move.id === noneMoveId) {
    return index > 0;
  }

  return index > 0 || move.category !== "system";
}

function getLimitedJuggleStateBefore(
  combo: ComboStepInput[],
  index: number,
  damageOptions?: ComboDamageOptions,
): LimitedJuggleState {
  if (useExperimentalJuggleStateLogic && damageOptions) {
    const state = getExperimentalJuggleStateBefore(
      combo,
      mBison.moves,
      index,
      damageOptions,
    );

    return {
      active: state.airborne,
      endedInKnockdown: state.knockdown && !state.airborne,
      seenMoveIds: new Set<string>(),
      starterMoveId: state.sourceMoveId,
    };
  }

  let active = false;
  let endedInKnockdown = false;
  let starterMoveId: string | undefined;
  let seenMoveIds = new Set<string>();

  for (let stepIndex = 0; stepIndex < index; stepIndex += 1) {
    const move = getMoveById(combo[stepIndex].moveId);

    if (!move) {
      continue;
    }

    if (move.category === "system") {
      continue;
    }

    const entersLimitedJuggleState = entersLimitedJuggleStateAtIndex(
      combo,
      move,
      stepIndex,
      damageOptions,
    );

    if (move.knockdown && !entersLimitedJuggleState) {
      active = false;
      endedInKnockdown = true;
      starterMoveId = undefined;
      seenMoveIds = new Set<string>();
      continue;
    }

    if (entersLimitedJuggleState) {
      if (!active) {
        starterMoveId = move.id;
      }

      active = true;
      endedInKnockdown = false;
      seenMoveIds.add(move.id);
      continue;
    }

    if (
      active &&
      move.endsLimitedJuggleStateInKnockdown &&
      canComboInLimitedJuggleStateAtIndex(combo, move, stepIndex, damageOptions)
    ) {
      active = false;
      endedInKnockdown = true;
      starterMoveId = undefined;
      seenMoveIds = new Set<string>();
      continue;
    }

    if (
      active &&
      !entersLimitedJuggleStateAtIndex(combo, move, stepIndex, damageOptions)
    ) {
      active = false;
      endedInKnockdown = false;
      starterMoveId = undefined;
      seenMoveIds = new Set<string>();
    }
  }

  return { active, endedInKnockdown, seenMoveIds, starterMoveId };
}

function canConnectDuringLimitedJuggle(
  combo: ComboStepInput[],
  move: MoveData,
  index: number,
  state: LimitedJuggleState,
  damageOptions?: ComboDamageOptions,
): boolean {
  if (useExperimentalJuggleStateLogic && damageOptions) {
    return canExperimentalMoveConnectAtIndex(
      combo,
      mBison.moves,
      move,
      index,
      damageOptions,
      getEffectiveStartup(combo, move, index),
    );
  }

  if (!state.active) {
    return false;
  }

  if (
    entersLimitedJuggleStateAtIndex(combo, move, index, damageOptions) &&
    state.seenMoveIds.has(move.id)
  ) {
    return false;
  }

  return (
    move.id === "drive-parry" ||
    move.category === "special" ||
    move.category === "super" ||
    canComboInLimitedJuggleStateAtIndex(combo, move, index, damageOptions)
  );
}

function canCancelIntoSuper(
  previousMove: MoveData,
  nextMove: MoveData,
): boolean {
  if (!canUseMoveCancelException(previousMove, nextMove)) {
    return false;
  }

  if (nextMove.category !== "super") {
    return false;
  }

  if (
    previousMove.category === "normal" &&
    previousMove.cancel?.includes("super")
  ) {
    return true;
  }

  if (previousMove.category !== "special") {
    return false;
  }

  if (previousMove.cancel?.includes("super")) {
    return true;
  }

  const superArtLevel = nextMove.superArtLevel;

  return Boolean(
    superArtLevel &&
    previousMove.cancel?.includes(`sa${superArtLevel}`.toLowerCase()),
  );
}

function canConnectAfterMoveCancel(
  combo: ComboStepInput[],
  previousMove: MoveData,
  nextMove: MoveData,
  previousMoveIndex: number,
  damageOptions: ComboDamageOptions,
  moveCancelToggles: MoveCancelToggles,
): boolean {
  if (!canMoveCancelIntoMove(previousMove, nextMove)) {
    return false;
  }

  if (previousMove.category === "special" && nextMove.category === "super") {
    return canCancelIntoSuper(previousMove, nextMove);
  }

  if (
    usesAirborneMoveCancelContext(
      combo,
      previousMove,
      previousMoveIndex,
      damageOptions,
    )
  ) {
    return true;
  }

  if (
    isGroundNormalLikeMove(previousMove) &&
    (nextMove.category === "special" || nextMove.category === "super")
  ) {
    const hitstun = getEffectiveHitstun(
      combo,
      previousMove,
      previousMoveIndex,
      damageOptions,
    );

    return (
      typeof hitstun === "number" &&
      typeof nextMove.startup === "number" &&
      nextMove.startup + 1 <= hitstun
    );
  }

  const moveCancelAdvantage = getFrameLinkAdvantage(
    combo,
    previousMove,
    previousMoveIndex,
    damageOptions,
    moveCancelToggles,
  );

  return (
    typeof moveCancelAdvantage === "number" &&
    typeof nextMove.startup === "number" &&
    nextMove.startup <= moveCancelAdvantage
  );
}

function canLinkNormalAfterPreviousMove(
  combo: ComboStepInput[],
  nextMove: MoveData,
  index: number,
  damageOptions: ComboDamageOptions,
  moveCancelToggles: MoveCancelToggles,
): boolean {
  const previousStep = combo[index - 1];
  const previousMove = previousStep
    ? getMoveById(previousStep.moveId)
    : undefined;
  const limitedJuggleState = getLimitedJuggleStateBefore(
    combo,
    index,
    damageOptions,
  );
  const previousMoveCancelEnabled =
    previousMove &&
    isMoveCancelEnabledAtIndex(combo, index - 1, moveCancelToggles);
  const experimentalStateBefore = useExperimentalJuggleStateLogic
    ? getExperimentalJuggleStateBefore(
        combo,
        mBison.moves,
        index,
        damageOptions,
        getEffectiveStartup(combo, nextMove, index),
      )
    : undefined;

  if (
    !useExperimentalJuggleStateLogic &&
    previousMove &&
    isFiveHkPunishCounterCrumpleAtIndex(previousMove, index - 1, damageOptions)
  ) {
    const nextStartup = getEffectiveStartup(combo, nextMove, index);

    if (typeof nextStartup !== "number") {
      return false;
    }

    if (nextStartup <= fiveHkCrumpleGroundStartupWindow) {
      return true;
    }

    return canConnectDuringLimitedJuggle(
      combo,
      nextMove,
      index,
      {
        active: true,
        endedInKnockdown: false,
        seenMoveIds: new Set<string>(),
      },
      damageOptions,
    );
  }

  if (experimentalStateBefore?.crumple) {
    return canExperimentalMoveConnectAtIndex(
      combo,
      mBison.moves,
      nextMove,
      index,
      damageOptions,
      getEffectiveStartup(combo, nextMove, index),
    );
  }

  if (
    previousMove &&
    endsKnockdownAtIndex(combo, previousMove, index - 1, damageOptions)
  ) {
    if (!previousMoveCancelEnabled) {
      return false;
    }

    return canConnectAfterMoveCancel(
      combo,
      previousMove,
      nextMove,
      index - 1,
      damageOptions,
      moveCancelToggles,
    );
  }

  if (previousMoveCancelEnabled) {
    return canConnectAfterMoveCancel(
      combo,
      previousMove,
      nextMove,
      index - 1,
      damageOptions,
      moveCancelToggles,
    );
  }

  if (limitedJuggleState.endedInKnockdown) {
    return false;
  }

  if (limitedJuggleState.active) {
    return canConnectDuringLimitedJuggle(
      combo,
      nextMove,
      index,
      limitedJuggleState,
      damageOptions,
    );
  }

  if (
    !previousMove ||
    !usesFrameLinkRules(previousMove) ||
    !usesFrameLinkRules(nextMove)
  ) {
    return true;
  }

  if (previousMove.id === "drive-parry") {
    const parryAdvantage = getFrameLinkAdvantage(
      combo,
      previousMove,
      index - 1,
      damageOptions,
      moveCancelToggles,
    );

    return (
      typeof parryAdvantage === "number" &&
      typeof nextMove.startup === "number" &&
      nextMove.startup <= parryAdvantage
    );
  }

  if (previousStep?.driveRush && canDriveRushCancel(previousStep.moveId)) {
    const driveRushCancelAdvantage = getFrameLinkAdvantage(
      combo,
      previousMove,
      index - 1,
      damageOptions,
      moveCancelToggles,
    );

    return (
      typeof driveRushCancelAdvantage === "number" &&
      typeof nextMove.startup === "number" &&
      nextMove.startup <= driveRushCancelAdvantage
    );
  }

  if (
    previousMove.category === "normal" &&
    nextMove.category === "normal" &&
    lightChainNormalMoveIds.has(previousMove.id) &&
    lightChainNormalMoveIds.has(nextMove.id)
  ) {
    return true;
  }

  if (!useExperimentalJuggleStateLogic && previousMove.knockdown) {
    return false;
  }

  if (
    typeof previousMove.hitAdvantage !== "number" ||
    typeof nextMove.startup !== "number"
  ) {
    return typeof previousMove.hitAdvantage !== "number";
  }

  const hitAdvantage = getFrameLinkAdvantage(
    combo,
    previousMove,
    index - 1,
    damageOptions,
    moveCancelToggles,
  );

  if (typeof hitAdvantage !== "number") {
    return false;
  }

  return nextMove.startup <= hitAdvantage;
}

function canSelectComboMove(move: MoveData, index: number): boolean {
  return canSelectMoveAtIndex(move, index);
}

function canFrameLinkComboMove(
  combo: ComboStepInput[],
  move: MoveData,
  index: number,
  damageOptions: ComboDamageOptions,
  moveCancelToggles: MoveCancelToggles,
): boolean {
  if (move.id === noneMoveId) {
    return true;
  }

  if (isNormalDriveRushCancelIntoParry(combo, move, index)) {
    return false;
  }

  return (
    canCompleteInternalTargetCombo(combo, move, index, damageOptions) &&
    canLinkNormalAfterPreviousMove(
      combo,
      move,
      index,
      damageOptions,
      moveCancelToggles,
    )
  );
}

function canChooseComboMove(
  combo: ComboStepInput[],
  move: MoveData,
  index: number,
  damageOptions: ComboDamageOptions,
  limitNormalLinks: boolean,
  moveCancelToggles: MoveCancelToggles,
): boolean {
  const previousMove = getMoveById(combo[index - 1]?.moveId);
  const previousMoveCancelEnabled =
    limitNormalLinks &&
    index > 0 &&
    isMoveCancelEnabledAtIndex(combo, index - 1, moveCancelToggles);

  return (
    canSelectComboMove(move, index) &&
    !isNormalDriveRushCancelIntoParry(combo, move, index) &&
    (move.id === noneMoveId ||
      !previousMoveCancelEnabled ||
      Boolean(previousMove && canMoveCancelIntoMove(previousMove, move))) &&
    (!limitNormalLinks ||
      canFrameLinkComboMove(
        combo,
        move,
        index,
        damageOptions,
        moveCancelToggles,
      ))
  );
}

function canShowMoveOption(
  combo: ComboStepInput[],
  move: MoveData,
  index: number,
  damageOptions: ComboDamageOptions,
  limitNormalLinks: boolean,
  moveCancelToggles: MoveCancelToggles,
): boolean {
  return (
    move.id === combo[index]?.moveId ||
    canChooseComboMove(
      combo,
      move,
      index,
      damageOptions,
      limitNormalLinks,
      moveCancelToggles,
    )
  );
}

interface DamageDisplayRow {
  key: string;
  moveName: string;
  hitLabel: string;
  baseDamageLabel: string;
  scalingLabel: string;
  damageBonus: number;
  scaledDamage: number;
  runningTotal: number;
}

function shouldGroupDamageHits(hit: DamageHitBreakdown): boolean {
  return getMoveById(hit.moveId)?.category === "special";
}

function getHitLabel(hit: DamageHitBreakdown): string {
  if (getMoveById(hit.moveId)?.category === "targetCombo") {
    return `TC hit #${hit.hitIndex}`;
  }

  return hit.hitIndex > 1 ? `Hit ${hit.hitIndex}` : "1 hit";
}

function getFirstMoveHitTypeNotation(hitType: FirstMoveHitType): string {
  if (hitType === "counter") {
    return "CH";
  }

  if (hitType === "punishCounter") {
    return "PC";
  }

  return "";
}

function createDamageDisplayRows(
  hits: DamageHitBreakdown[],
): DamageDisplayRow[] {
  const rows: DamageDisplayRow[] = [];

  hits.forEach((hit, index) => {
    const lastRow = rows[rows.length - 1];
    const canGroup =
      lastRow &&
      shouldGroupDamageHits(hit) &&
      lastRow.key === `${hit.moveId}-${hit.attackIndex}`;

    if (canGroup) {
      lastRow.hitLabel = `${Number.parseInt(lastRow.hitLabel, 10) + 1} hits`;
      lastRow.baseDamageLabel = `${lastRow.baseDamageLabel}+${hit.baseDamage}`;
      lastRow.scaledDamage += hit.scaledDamage;
      lastRow.runningTotal = hit.runningTotal;
      return;
    }

    rows.push({
      key: shouldGroupDamageHits(hit)
        ? `${hit.moveId}-${hit.attackIndex}`
        : `${hit.moveId}-${hit.attackIndex}-${hit.hitIndex}-${index}`,
      moveName: hit.moveName,
      hitLabel: getHitLabel(hit),
      baseDamageLabel: `${hit.baseDamage}`,
      scalingLabel: formatScaling(hit.scaling),
      damageBonus: hit.damageBonus,
      scaledDamage: hit.scaledDamage,
      runningTotal: hit.runningTotal,
    });
  });

  return rows;
}

export default function Home() {
  const [combo, setCombo] = useState<ComboStepInput[]>(starterCombo);
  const [damageOptions, setDamageOptions] =
    useState<ComboDamageOptions>(starterDamageOptions);
  const [limitNormalLinks, setLimitNormalLinks] = useState(true);
  const [developerMode, setDeveloperMode] = useState(false);
  const [selectedDeveloperReportKey, setSelectedDeveloperReportKey] =
    useState<string | null>(null);
  const [moveCancelToggles, setMoveCancelToggles] = useState<MoveCancelToggles>(
    starterMoveCancelToggles,
  );
  const [comboRepository, setComboRepository] = useState<
    ComboRepositoryEntry[]
  >(defaultComboRepository);
  const [isEditingNotation, setIsEditingNotation] = useState(false);
  const [notationDraft, setNotationDraft] = useState("");
  const [notationCopied, setNotationCopied] = useState(false);
  const [notationParseError, setNotationParseError] = useState("");
  const [renderVersionHistory, setRenderVersionHistory] = useState(false);
  const [showVersionHistory, setShowVersionHistory] = useState(false);
  const notationClickTimer = useRef<number | null>(null);
  const versionHistoryAnimationRef = useRef<number | null>(null);
  const versionHistoryHideTimerRef = useRef<number | null>(null);
  const versionHistoryRef = useRef<HTMLSpanElement | null>(null);

  useEffect(() => {
    const savedRepositoryText = window.localStorage.getItem(
      comboRepositoryStorageKey,
    );

    if (!savedRepositoryText) {
      return;
    }

    try {
      const savedRepository = JSON.parse(savedRepositoryText);

      if (!Array.isArray(savedRepository)) {
        return;
      }

      setComboRepository(savedRepository.filter(isComboRepositoryEntry));
    } catch {
      window.localStorage.removeItem(comboRepositoryStorageKey);
    }
  }, []);

  useEffect(
    () => () => {
      if (versionHistoryAnimationRef.current) {
        window.cancelAnimationFrame(versionHistoryAnimationRef.current);
      }

      if (versionHistoryHideTimerRef.current) {
        window.clearTimeout(versionHistoryHideTimerRef.current);
      }
    },
    [],
  );

  useEffect(() => {
    if (!renderVersionHistory) {
      return;
    }

    const closeOnOutsidePointerDown = (event: PointerEvent) => {
      if (
        versionHistoryRef.current?.contains(event.target as Node | null)
      ) {
        return;
      }

      closeVersionHistory();
    };

    window.addEventListener("pointerdown", closeOnOutsidePointerDown);

    return () => {
      window.removeEventListener("pointerdown", closeOnOutsidePointerDown);
    };
  }, [renderVersionHistory]);

  const damageCombo = useMemo(
    () =>
      combo.map((step, index) => ({
        ...step,
        specialCancel: isMoveCancelEnabledAtIndex(
          combo,
          index,
          moveCancelToggles,
        ),
      })),
    [combo, moveCancelToggles],
  );
  const result = useMemo(
    () => calculateComboDamage(mBison, damageCombo, damageOptions),
    [damageCombo, damageOptions],
  );
  const damageRows = useMemo(
    () => createDamageDisplayRows(result.hits),
    [result.hits],
  );
  const developerReports = useMemo(() => {
    if (!developerMode || !selectedDeveloperReportKey) {
      return [];
    }

    return combo.flatMap((step, index) => {
      const move = getMoveById(step.moveId);

      if (!move || move.id === noneMoveId) {
        return [];
      }

      const reportKey = `${index}-${move.id}`;

      if (reportKey !== selectedDeveloperReportKey) {
        return [];
      }

      const frameData = getSelectedMoveFrameData(
        combo,
        step.moveId,
        index,
        damageOptions,
        moveCancelToggles,
      );
      const appCanConnect = canChooseComboMove(
        combo,
        move,
        index,
        damageOptions,
        limitNormalLinks,
        moveCancelToggles,
      );
      const previousMoveCancelEnabled =
        limitNormalLinks &&
        index > 0 &&
        isMoveCancelEnabledAtIndex(combo, index - 1, moveCancelToggles);

      return [
        {
          key: reportKey,
          report: buildJuggleDeveloperReport(
            {
              appCanConnect,
              combo,
              damageOptions,
              frameAdvantageLabel: frameData.advantage,
              frameLinkLimitEnabled: limitNormalLinks,
              index,
              move,
              moveCancelEnabled: isMoveCancelEnabledAtIndex(
                combo,
                index,
                moveCancelToggles,
              ),
              previousMoveCancelEnabled,
              startupLabel: frameData.startup,
            },
            mBison.moves,
          ),
          title: `${index + 1}. ${move.notation} - ${move.name}`,
        },
      ];
    });
  }, [
    combo,
    damageOptions,
    developerMode,
    limitNormalLinks,
    moveCancelToggles,
    selectedDeveloperReportKey,
  ]);

  const selectedNotation = (() => {
    const firstMoveHitTypeNotation = getFirstMoveHitTypeNotation(
      damageOptions.firstMoveHitType,
    );
    let notationText = damageOptions.rawParryDriveRush ? "Parry DR" : "";
    let previousStepIndex: number | undefined;
    let hasDisplayedFirstMove = false;

    combo.forEach((step, index) => {
      const move = getMoveById(step.moveId);

      if (!move || move.id === noneMoveId) {
        return;
      }

      const stepNotation =
        step.driveRush && canDriveRushCancel(step.moveId)
          ? `${move.notation} DR`
          : move.notation;
      const displayedStepNotation =
        !hasDisplayedFirstMove && firstMoveHitTypeNotation
          ? `${firstMoveHitTypeNotation} ${stepNotation}`
          : stepNotation;

      if (!notationText) {
        notationText = displayedStepNotation;
        previousStepIndex = index;
        hasDisplayedFirstMove = true;
        return;
      }

      const previousMove =
        previousStepIndex === undefined
          ? undefined
          : getMoveById(combo[previousStepIndex].moveId);
      const usesMoveCancel =
        previousStepIndex !== undefined &&
        index === previousStepIndex + 1 &&
        previousMove !== undefined &&
        isMoveCancelEnabledAtIndex(
          combo,
          previousStepIndex,
          moveCancelToggles,
        ) &&
        canMoveCancelIntoMove(previousMove, move);

      notationText += `${usesMoveCancel ? " >> " : " > "}${displayedStepNotation}`;
      previousStepIndex = index;
      hasDisplayedFirstMove = true;
    });

    return notationText;
  })();
  const displayedNotation = selectedNotation;

  async function copyNotationToClipboard() {
    if (!displayedNotation) {
      return;
    }

    await navigator.clipboard.writeText(displayedNotation);
    setNotationCopied(true);
    window.setTimeout(() => setNotationCopied(false), 900);
  }

  function handleNotationClick() {
    if (isEditingNotation) {
      return;
    }

    if (notationClickTimer.current) {
      window.clearTimeout(notationClickTimer.current);
    }

    notationClickTimer.current = window.setTimeout(() => {
      void copyNotationToClipboard();
      notationClickTimer.current = null;
    }, 180);
  }

  function startEditingNotation() {
    if (notationClickTimer.current) {
      window.clearTimeout(notationClickTimer.current);
      notationClickTimer.current = null;
    }

    setNotationDraft(displayedNotation);
    setNotationParseError("");
    setIsEditingNotation(true);
  }

  function applyNotation(notation: string): boolean {
    const parsedNotation = parseNotationToCombo(notation);

    if (!parsedNotation) {
      setNotationParseError("Could not parse notation");
      return false;
    }

    setCombo(parsedNotation.combo);
    setDamageOptions((currentOptions) => ({
      ...currentOptions,
      firstMoveHitType: currentOptions.perfectParry
        ? "punishCounter"
        : currentOptions.crush
          ? "normal"
          : parsedNotation.damageOptions.firstMoveHitType,
      rawParryDriveRush: parsedNotation.damageOptions.rawParryDriveRush,
    }));
    setMoveCancelToggles(parsedNotation.moveCancelToggles);
    setNotationDraft(notation);
    setNotationParseError("");
    return true;
  }

  function commitNotationEdit() {
    if (!applyNotation(notationDraft)) {
      return;
    }

    setIsEditingNotation(false);
  }

  function applyRecommendedCombo(notation: string) {
    applyNotation(notation);
    setIsEditingNotation(false);
  }

  function saveCurrentCombo() {
    if (!displayedNotation) {
      return;
    }

    setComboRepository((currentRepository) => {
      const existingIndex = currentRepository.findIndex(
        (entry) => entry.notation === displayedNotation,
      );
      const savedEntry: ComboRepositoryEntry = {
        notation: displayedNotation,
        damage: result.totalDamage,
      };

      const nextRepository =
        existingIndex === -1
          ? [...currentRepository, savedEntry]
          : currentRepository.map((entry, index) =>
              index === existingIndex ? savedEntry : entry,
            );

      saveComboRepositoryToLocalStorage(nextRepository);

      return nextRepository;
    });
  }

  function deleteRepositoryCombo(notation: string) {
    setComboRepository((currentRepository) => {
      const nextRepository = currentRepository.filter(
        (entry) => entry.notation !== notation,
      );

      saveComboRepositoryToLocalStorage(nextRepository);

      return nextRepository;
    });
  }

  function resetComboRepository() {
    window.localStorage.removeItem(comboRepositoryStorageKey);
    setComboRepository(defaultComboRepository);
  }

  function addMove(moveId: string) {
    setCombo((currentCombo) => {
      const requestedMove = getMoveById(moveId);

      return requestedMove
        ? [...currentCombo, { moveId: requestedMove.id, driveRush: false }]
        : [...currentCombo, { moveId: noneMoveId, driveRush: false }];
    });
  }

  function updateMove(index: number, moveId: string) {
    const move = getMoveById(moveId);

    if (
      !move ||
      !canChooseComboMove(
        combo,
        move,
        index,
        damageOptions,
        limitNormalLinks,
        moveCancelToggles,
      )
    ) {
      return;
    }

    setCombo((currentCombo) =>
      currentCombo.map((step, stepIndex) =>
        stepIndex === index
          ? {
              moveId,
              driveRush: canDriveRushCancel(moveId) ? step.driveRush : false,
            }
          : step,
      ),
    );
  }

  function toggleDriveRush(index: number) {
    const moveCancelKey = getMoveCancelToggleKey(combo, index);
    const willEnableDriveRush = !combo[index]?.driveRush;

    setCombo((currentCombo) =>
      currentCombo.map((step, stepIndex) =>
        stepIndex === index && canDriveRushCancel(step.moveId)
          ? { ...step, driveRush: !step.driveRush }
          : step,
      ),
    );

    if (willEnableDriveRush) {
      setMoveCancelToggles((currentToggles) => ({
        ...currentToggles,
        [moveCancelKey]: false,
      }));
    }
  }

  function toggleMoveCancel(index: number) {
    const key = getMoveCancelToggleKey(combo, index);
    const willEnableMoveCancel = !(moveCancelToggles[key] ?? false);

    setMoveCancelToggles((currentToggles) => ({
      ...currentToggles,
      [key]: willEnableMoveCancel,
    }));

    if (willEnableMoveCancel) {
      setCombo((currentCombo) =>
        currentCombo.map((step, stepIndex) =>
          stepIndex === index ? { ...step, driveRush: false } : step,
        ),
      );
    }
  }

  function removeMove(index: number) {
    setCombo((currentCombo) =>
      currentCombo.filter((_, stepIndex) => stepIndex !== index),
    );
  }

  function resetCombo() {
    setCombo(starterCombo);
    setDamageOptions(starterDamageOptions);
    setMoveCancelToggles(starterMoveCancelToggles);
    setIsEditingNotation(false);
    setNotationParseError("");
  }

  function clearVersionHistoryTimers() {
    if (versionHistoryAnimationRef.current) {
      window.cancelAnimationFrame(versionHistoryAnimationRef.current);
      versionHistoryAnimationRef.current = null;
    }

    if (versionHistoryHideTimerRef.current) {
      window.clearTimeout(versionHistoryHideTimerRef.current);
      versionHistoryHideTimerRef.current = null;
    }
  }

  function openVersionHistory() {
    clearVersionHistoryTimers();
    setRenderVersionHistory(true);
    versionHistoryAnimationRef.current = window.requestAnimationFrame(() => {
      setShowVersionHistory(true);
      versionHistoryAnimationRef.current = null;
    });
  }

  function closeVersionHistory() {
    clearVersionHistoryTimers();
    setShowVersionHistory(false);
    versionHistoryHideTimerRef.current = window.setTimeout(() => {
      setRenderVersionHistory(false);
      versionHistoryHideTimerRef.current = null;
    }, 150);
  }

  function toggleVersionHistory() {
    if (renderVersionHistory) {
      closeVersionHistory();
      return;
    }

    openVersionHistory();
  }

  function updateFirstMoveHitType(firstMoveHitType: FirstMoveHitType) {
    setDamageOptions((currentOptions) => ({
      ...currentOptions,
      firstMoveHitType: currentOptions.perfectParry
        ? "punishCounter"
        : currentOptions.crush
          ? "normal"
          : firstMoveHitType,
    }));
  }

  function toggleDamageOption(
    option: "perfectParry" | "crush" | "rawParryDriveRush",
  ) {
    setDamageOptions((currentOptions) => {
      if (option === "perfectParry") {
        const perfectParry = !currentOptions.perfectParry;

        return {
          ...currentOptions,
          firstMoveHitType: perfectParry
            ? "punishCounter"
            : currentOptions.firstMoveHitType,
          perfectParry,
          crush: perfectParry ? false : currentOptions.crush,
        };
      }

      if (option === "rawParryDriveRush") {
        return {
          ...currentOptions,
          rawParryDriveRush: !currentOptions.rawParryDriveRush,
        };
      }

      const crush = !currentOptions.crush;

      return {
        ...currentOptions,
        firstMoveHitType: crush ? "normal" : currentOptions.firstMoveHitType,
        perfectParry: crush ? false : currentOptions.perfectParry,
        crush,
      };
    });
  }

  return (
    <main className="mx-auto flex min-h-screen w-full max-w-none flex-col gap-8 px-5 py-8 sm:px-8 lg:px-10">
      <header className="flex flex-col gap-5 border-b border-white/10 pb-7 md:flex-row md:items-end md:justify-between">
        <div className="space-y-3">
          <p className="text-sm font-semibold uppercase tracking-[0.28em] text-red-300">
            Street Fighter 6
          </p>
          <div>
            <h1 className="flex flex-wrap items-baseline gap-2 text-4xl font-black tracking-normal text-white sm:text-5xl">
              <span>Combo Damage Calculator</span>
              <span
                className="relative inline-block !text-sm !font-semibold !text-stone-400 sm:!text-base"
                ref={versionHistoryRef}
              >
                <button
                  aria-expanded={renderVersionHistory}
                  className={`m-0 inline cursor-pointer appearance-none border-0 bg-transparent p-0 transition hover:text-stone-200 active:text-white ${
                    renderVersionHistory ? "text-stone-200" : ""
                  }`}
                  style={{ font: "inherit" }}
                  type="button"
                  onClick={toggleVersionHistory}
                >
                  {appVersionLabel}
                </button>
                {renderVersionHistory ? (
                  <div
                    className={`absolute left-1/2 top-full z-50 mt-2 w-80 max-w-[calc(100vw-2rem)] -translate-x-1/2 whitespace-nowrap rounded-md border border-white/10 bg-neutral-950 px-2.5 py-1.5 text-xs font-semibold text-stone-100 shadow-xl shadow-black/40 transition duration-150 ${
                      showVersionHistory
                        ? "translate-y-0 opacity-100"
                        : "-translate-y-0.5 opacity-0"
                    }`}
                  >
                    <div>Version History</div>
                    <div
                      className={`mt-1 max-w-80 whitespace-normal text-[0.7rem] font-medium leading-4 text-stone-400 transition duration-150 ${
                        showVersionHistory
                          ? "translate-y-0 opacity-100"
                          : "-translate-y-0.5 opacity-0"
                      }`}
                    >
                      <div className="space-y-2">
                        {versionHistory.map((entry) => (
                          <div
                            className="border-t border-white/10 pt-2 first:border-t-0 first:pt-0"
                            key={entry.version}
                          >
                            <div className="font-semibold text-stone-100">
                              {entry.version} - {entry.title}
                            </div>
                            <ul className="mt-1 list-disc space-y-0.5 pl-4">
                              {entry.changes.map((change) => (
                                <li key={change}>{change}</li>
                              ))}
                            </ul>
                          </div>
                        ))}
                      </div>
                    </div>
                  </div>
                ) : null}
              </span>
            </h1>
            <p className="mt-3 max-w-2xl rounded-md border border-cyan-300/30 bg-cyan-300/10 px-3 py-2 text-sm font-semibold leading-5 text-cyan-100 shadow-lg shadow-cyan-950/20">
              Hover frame values and buttons for details. Hold for 1s to show
              extra notes.
            </p>
          </div>
        </div>
        <div className="flex flex-col gap-3 md:items-end">
          <div className="flex gap-2">
            <a
              aria-label="Open Discord community"
              className="inline-flex h-10 items-center justify-center gap-2 rounded-md border border-indigo-300/30 bg-indigo-400/10 px-3 text-sm font-bold text-indigo-100 transition hover:border-indigo-200/60 hover:bg-indigo-400/20 hover:text-white"
              href={discordInviteUrl}
              rel="noreferrer"
              target="_blank"
              title="Discord"
            >
              <span>Join Discord!</span>
              <DiscordIcon />
            </a>
            <a
              aria-label="Open GitHub repository"
              className="inline-flex h-10 w-10 items-center justify-center rounded-md border border-white/15 bg-white/[0.06] text-stone-200 transition hover:border-white/40 hover:bg-white/10 hover:text-white"
              href={githubRepositoryUrl}
              rel="noreferrer"
              target="_blank"
              title="GitHub"
            >
              <GitHubIcon />
            </a>
          </div>
          <div className="grid grid-cols-2 gap-3 text-sm sm:grid-cols-3">
            <div className="rounded-lg border border-white/10 bg-black/20 px-4 py-3">
              <div className="text-stone-400">Character</div>
              <div className="mt-1 font-bold text-white">{mBison.name}</div>
            </div>
            <div className="rounded-lg border border-white/10 bg-black/20 px-4 py-3">
              <div className="text-stone-400">Health</div>
              <div className="mt-1 font-bold text-white">{mBison.health}</div>
            </div>
            <div className="rounded-lg border border-white/10 bg-black/20 px-4 py-3">
              <div className="text-stone-400">Moves</div>
              <div className="mt-1 font-bold text-white">
                {mBison.moves.length}
              </div>
            </div>
          </div>
        </div>
      </header>

      <section className="grid items-start gap-6 lg:grid-cols-[1.15fr_0.85fr]">
        <div className="rounded-lg border border-white/10 bg-neutral-950/55 p-5 shadow-2xl shadow-black/30">
          <div className="grid gap-3 border-b border-white/10 pb-3 sm:grid-cols-[minmax(0,1fr)_auto] sm:items-start">
            <div className="min-w-0 flex-1">
              <h2 className="text-xl font-bold text-white">Combo Builder</h2>
              <div className="mt-1 flex min-w-0 flex-wrap items-center gap-2">
                {isEditingNotation ? (
                  <input
                    autoFocus
                    className="w-full min-w-0 appearance-none bg-transparent p-0 text-sm leading-5 text-stone-400 outline-none"
                    value={notationDraft}
                    onBlur={commitNotationEdit}
                    onChange={(event) => setNotationDraft(event.target.value)}
                    onKeyDown={(event) => {
                      if (event.key === "Enter") {
                        commitNotationEdit();
                      }

                      if (event.key === "Escape") {
                        setNotationParseError("");
                        setIsEditingNotation(false);
                      }
                    }}
                  />
                ) : (
                  <button
                    className="group relative block max-w-full cursor-copy whitespace-normal break-words text-left text-sm leading-5 text-stone-400 transition hover:text-stone-200"
                    type="button"
                    onClick={handleNotationClick}
                    onDoubleClick={startEditingNotation}
                  >
                    {displayedNotation || "Select at least one move"}
                    <span className="pointer-events-none absolute left-0 top-full z-40 mt-2 whitespace-nowrap rounded-md border border-white/10 bg-neutral-950 px-2.5 py-1.5 text-xs font-semibold text-stone-100 opacity-0 shadow-xl shadow-black/40 transition group-hover:opacity-100">
                      {notationCopied ? "Copied" : "Notation"}
                    </span>
                  </button>
                )}
              </div>
              <div className="mt-1 text-xs font-medium leading-4 text-stone-500">
                Click notation to copy. Double-click to edit.
              </div>
              {notationParseError ? (
                <div className="mt-1 text-xs font-semibold text-red-300">
                  {notationParseError}
                </div>
              ) : null}
            </div>
            <div className="flex flex-col items-start gap-2 sm:items-end">
              <div className="flex shrink-0 gap-2">
                <button
                  className="h-10 w-24 shrink-0 rounded-md border border-white/15 text-sm font-semibold text-stone-200 transition hover:border-white/35 hover:bg-white/10"
                  type="button"
                  onClick={resetCombo}
                >
                  Reset
                </button>
                <button
                  className="h-10 w-28 shrink-0 rounded-md bg-red-500 text-sm font-semibold text-white transition hover:bg-red-400"
                  type="button"
                  onClick={() => addMove(defaultAddedMoveId)}
                >
                  Add Move
                </button>
              </div>
              <label className="flex cursor-pointer items-center gap-2 text-sm font-semibold text-stone-300">
                <input
                  checked={limitNormalLinks}
                  className="h-4 w-4 accent-sky-400"
                  type="checkbox"
                  onChange={() => setLimitNormalLinks((current) => !current)}
                />
                Frame Link Limit
              </label>
              <label className="flex cursor-pointer items-center gap-2 text-sm font-semibold text-sky-200">
                <input
                  checked={developerMode}
                  className="h-4 w-4 accent-sky-400"
                  type="checkbox"
                  onChange={() => setDeveloperMode((current) => !current)}
                />
                Developer Mode
              </label>
            </div>
          </div>

          <div className="mt-5 space-y-3">
            {combo.map((step, index) => {
              const selectedMove = getMoveById(step.moveId);
              const frameData = getSelectedMoveFrameData(
                combo,
                step.moveId,
                index,
                damageOptions,
                moveCancelToggles,
              );
              const appCanConnect =
                selectedMove === undefined ||
                canChooseComboMove(
                  combo,
                  selectedMove,
                  index,
                  damageOptions,
                  limitNormalLinks,
                  moveCancelToggles,
                );
              const previousMoveCancelEnabled =
                limitNormalLinks &&
                index > 0 &&
                isMoveCancelEnabledAtIndex(combo, index - 1, moveCancelToggles);
              const tooltipContext = {
                appCanConnect,
                combo,
                damageOptions,
                developerMode,
                frameAdvantageLabel: frameData.advantage,
                frameLinkLimitEnabled: limitNormalLinks,
                index,
                move: selectedMove,
                moveCancelToggles,
                previousMoveCancelEnabled,
                startupLabel: frameData.startup,
              };
              const startupTooltip = getMoveRowTooltipContent(
                "startupFrames",
                tooltipContext,
              );
              const advantageTooltip = getMoveRowTooltipContent(
                "advantage",
                tooltipContext,
              );
              const driveRushCancelTooltip = getMoveRowTooltipContent(
                "driveRushCancel",
                tooltipContext,
              );
              const moveCancelTooltip = getMoveRowTooltipContent(
                "moveCancel",
                tooltipContext,
              );
              const isDriveRushEnhanced = isDriveRushEnhancedStep(
                combo,
                selectedMove,
                index,
                damageOptions,
              );
              const isDriveRushCanceling =
                step.driveRush && canDriveRushCancel(step.moveId);
              const isDriveRushStartup =
                selectedMove?.id === "drive-parry" && isDriveRushCanceling;
              const canToggleMoveCancel =
                limitNormalLinks && canUseMoveCancel(step.moveId);
              const moveCancelToggleKey = getMoveCancelToggleKey(combo, index);
              const isMoveCancelEnabled =
                moveCancelToggles[moveCancelToggleKey] ?? false;
              const isMoveCancelAdvantage =
                limitNormalLinks && isMoveCancelEnabled;
              const isFrameLinkInvalid =
                limitNormalLinks &&
                selectedMove !== undefined &&
                !appCanConnect;

              return (
                <div
                  className={`relative grid gap-3 rounded-lg border border-white/10 p-3 md:grid-cols-[2.75rem_minmax(0,1fr)] ${
                    isFrameLinkInvalid ? "bg-red-400/[0.10]" : "bg-white/[0.03]"
                  }`}
                  key={`${step.moveId}-${index}`}
                >
                  <div className="relative z-10 flex h-10 w-11 shrink-0 items-center justify-center rounded-md bg-red-950 font-black text-red-200">
                    {index + 1}
                  </div>
                  <div className="flex min-w-0 gap-1">
                    {limitNormalLinks ? (
                      <Tooltip
                        className="h-10 w-9 shrink-0"
                        detail={startupTooltip.detail}
                        label={startupTooltip.label}
                      >
                        <div
                          className={`flex h-full w-full items-center justify-center text-base font-medium ${
                            isDriveRushStartup
                              ? "text-emerald-300"
                              : "text-stone-200"
                          }`}
                        >
                          {frameData.startup}
                        </div>
                      </Tooltip>
                    ) : null}
                    <select
                      className="h-10 min-w-0 flex-1 rounded-md border border-white/10 bg-neutral-900 px-3 text-sm text-white outline-none transition focus:border-red-300"
                      value={step.moveId}
                      onChange={(event) =>
                        updateMove(index, event.target.value)
                      }
                    >
                      {mBison.moves
                        .filter((move) =>
                          canShowMoveOption(
                            combo,
                            move,
                            index,
                            damageOptions,
                            limitNormalLinks,
                            moveCancelToggles,
                          ),
                        )
                        .map((move) => (
                          <option key={move.id} value={move.id}>
                            {getMoveLabel(move)}
                          </option>
                        ))}
                    </select>
                    {limitNormalLinks ? (
                      <Tooltip
                        className="h-10 w-9 shrink-0"
                        detail={advantageTooltip.detail}
                        label={advantageTooltip.label}
                      >
                        <button
                          className={`flex h-full w-full appearance-none items-center justify-center border-0 bg-transparent p-0 text-base font-medium ${
                            isMoveCancelAdvantage
                              ? "text-sky-300"
                              : isDriveRushEnhanced || isDriveRushCanceling
                                ? "text-emerald-300"
                                : "text-stone-200"
                          }`}
                          onClick={() =>
                            setSelectedDeveloperReportKey(
                              `${index}-${selectedMove?.id ?? noneMoveId}`,
                            )
                          }
                          type="button"
                        >
                          {frameData.advantage}
                        </button>
                      </Tooltip>
                    ) : null}
                    <div className="ml-auto flex h-10 w-[5.75rem] shrink-0 items-center justify-end gap-1">
                      {canDriveRushCancel(step.moveId) ? (
                        <Tooltip
                          className="h-10 w-11"
                          detail={driveRushCancelTooltip.detail}
                          label={driveRushCancelTooltip.label}
                          showOnFocus={false}
                        >
                          <button
                            className={`h-full w-full rounded-md border text-sm font-black transition ${
                              step.driveRush
                                ? "border-emerald-300 bg-emerald-400 text-neutral-950"
                                : "border-emerald-400/40 bg-emerald-500/15 text-emerald-200 hover:bg-emerald-400/25"
                            }`}
                            type="button"
                            onClick={() => toggleDriveRush(index)}
                          >
                            &gt;&gt;
                          </button>
                        </Tooltip>
                      ) : null}
                      {canToggleMoveCancel ? (
                        <Tooltip
                          className="h-10 w-11"
                          detail={moveCancelTooltip.detail}
                          label={moveCancelTooltip.label}
                          showOnFocus={false}
                        >
                          <button
                            className={`h-full w-full rounded-md border text-sm font-black transition ${
                              isMoveCancelEnabled
                                ? "border-sky-300 bg-sky-400 text-neutral-950"
                                : "border-sky-400/40 bg-sky-500/15 text-sky-200 hover:bg-sky-400/25"
                            }`}
                            type="button"
                            onClick={() => toggleMoveCancel(index)}
                          >
                            SpC
                          </button>
                        </Tooltip>
                      ) : null}
                    </div>
                    <button
                      className="h-10 w-11 shrink-0 rounded-md border border-red-300/30 bg-red-500/10 text-lg font-semibold leading-none text-red-200 transition hover:border-red-300/60 hover:bg-red-400/20 disabled:cursor-not-allowed disabled:opacity-40"
                      type="button"
                      disabled={combo.length === 1}
                      onClick={() => removeMove(index)}
                      aria-label="Remove move"
                    >
                      &times;
                    </button>
                  </div>
                  {index === 0 ? (
                    <div className="space-y-3 rounded-md border border-white/10 bg-black/20 p-3 md:col-start-2">
                      <div className="text-xs font-bold uppercase tracking-[0.16em] text-stone-400">
                        First Move Modifiers
                      </div>
                      <div className="grid gap-2 2xl:grid-cols-[1.35fr_1.35fr]">
                        <div className="grid gap-px overflow-hidden rounded-md border border-white/10 bg-white/10 sm:grid-cols-3">
                          {[
                            ["normal", "Normal"],
                            ["counter", "Counter"],
                            ["punishCounter", "Punish Counter"],
                          ].map(([value, label]) => {
                            const hitType = value as FirstMoveHitType;
                            const isActive =
                              damageOptions.firstMoveHitType === hitType;
                            const isLocked =
                              (damageOptions.perfectParry &&
                                hitType !== "punishCounter") ||
                              (damageOptions.crush && hitType !== "normal");

                            return (
                              <button
                                className={`min-h-10 px-3 text-xs font-bold whitespace-nowrap transition ${
                                  isActive
                                    ? "bg-red-500 text-white"
                                    : isLocked
                                      ? "bg-neutral-950 text-stone-600"
                                      : "bg-neutral-900 text-stone-300 hover:bg-white/10"
                                }`}
                                disabled={isLocked}
                                key={value}
                                type="button"
                                onClick={() => updateFirstMoveHitType(hitType)}
                              >
                                {label}
                              </button>
                            );
                          })}
                        </div>
                        <div className="grid gap-2 sm:grid-cols-3">
                          <button
                            className={`min-h-10 rounded-md border px-3 text-xs font-bold whitespace-nowrap transition ${
                              damageOptions.rawParryDriveRush
                                ? "border-emerald-300 bg-emerald-400/20 text-emerald-100"
                                : "border-white/10 bg-neutral-900 text-stone-300 hover:bg-white/10"
                            }`}
                            type="button"
                            onClick={() =>
                              toggleDamageOption("rawParryDriveRush")
                            }
                          >
                            Raw Parry DR
                          </button>
                          <button
                            className={`min-h-10 rounded-md border px-3 text-xs font-bold whitespace-nowrap transition ${
                              damageOptions.perfectParry
                                ? "border-sky-300 bg-sky-400/20 text-sky-100"
                                : "border-white/10 bg-neutral-900 text-stone-300 hover:bg-white/10"
                            }`}
                            type="button"
                            onClick={() => toggleDamageOption("perfectParry")}
                          >
                            Perfect Parry
                          </button>
                          <button
                            className={`min-h-10 rounded-md border px-3 text-xs font-bold whitespace-nowrap transition ${
                              damageOptions.crush
                                ? "border-amber-300 bg-amber-400/20 text-amber-100"
                                : "border-white/10 bg-neutral-900 text-stone-300 hover:bg-white/10"
                            }`}
                            type="button"
                            onClick={() => toggleDamageOption("crush")}
                          >
                            Crush
                          </button>
                        </div>
                      </div>
                    </div>
                  ) : null}
                </div>
              );
            })}
          </div>
          <div className="mt-6 border-t border-white/10 pt-4">
            <div className="flex flex-wrap items-center justify-between gap-3">
              <h3 className="text-xl font-bold text-white text-stone-400">
                Combo Repository
              </h3>
              <div className="flex flex-wrap gap-2">
                <button
                  className="h-9 rounded-md border border-white/15 bg-white/[0.03] px-3 text-xs font-bold text-stone-200 transition hover:border-white/35 hover:bg-white/10"
                  type="button"
                  onClick={resetComboRepository}
                >
                  Reset Repository
                </button>
                <button
                  className="h-9 rounded-md border border-red-300/30 bg-red-500/10 px-3 text-xs font-bold text-red-100 transition hover:border-red-300/60 hover:bg-red-400/20"
                  type="button"
                  onClick={saveCurrentCombo}
                >
                  Save Combo
                </button>
              </div>
            </div>
            <div className="mt-0 text-xs text-stone-500">
              Right-click a combo to delete it.
            </div>
            <div className="mt-3 grid gap-2">
              {comboRepository.map((entry) => (
                <button
                  className="grid gap-2 rounded-md border border-white/10 bg-white/[0.03] px-3 py-2 text-left text-sm leading-5 text-stone-300 transition hover:border-red-300/40 hover:bg-red-400/10 hover:text-stone-100 sm:grid-cols-[minmax(0,1fr)_auto]"
                  key={entry.notation}
                  type="button"
                  onClick={() => applyRecommendedCombo(entry.notation)}
                  onContextMenu={(event) => {
                    event.preventDefault();
                    deleteRepositoryCombo(entry.notation);
                  }}
                >
                  <span className="min-w-0 break-words">{entry.notation}</span>
                  {typeof entry.damage === "number" ? (
                    <span className="whitespace-nowrap text-xs font-black text-red-200">
                      {entry.damage} dmg
                    </span>
                  ) : null}
                </button>
              ))}
            </div>
          </div>
        </div>

        <div className="space-y-5">
          <aside className="rounded-lg border border-white/10 bg-neutral-950/55 p-5 shadow-2xl shadow-black/30">
            <h2 className="text-xl font-bold text-white">Damage Result</h2>
            <div className="mt-5 grid grid-cols-2 gap-3">
              <div className="rounded-lg bg-red-500 px-4 py-4 text-white">
                <div className="text-sm font-semibold opacity-80">
                  Total Damage
                </div>
                <div className="mt-1 text-4xl font-black">
                  {result.totalDamage}
                </div>
              </div>
              <div className="rounded-lg border border-white/10 bg-white/[0.04] px-4 py-4">
                <div className="text-sm font-semibold text-stone-400">
                  Remaining Opponent Health
                </div>
                <div className="mt-1 text-4xl font-black text-white">
                  {result.remainingHealth}
                </div>
              </div>
            </div>

            <div className="mt-5 overflow-hidden rounded-lg border border-white/10">
              <div className="grid grid-cols-[minmax(0,1fr)_5rem_5rem] bg-white/[0.06] px-3 py-2 text-xs font-bold uppercase tracking-[0.16em] text-stone-400">
                <span>Hit ({result.hits.length})</span>
                <span className="text-right">Scaling</span>
                <span className="text-right">Damage</span>
              </div>
              <div>
                {damageRows.map((row) => (
                  <div
                    className="grid grid-cols-[minmax(0,1fr)_5rem_5rem] gap-2 border-t border-white/10 px-3 py-3 text-sm"
                    key={row.key}
                  >
                    <div className="min-w-0">
                      <div className="break-words font-semibold text-white">
                        {row.moveName}
                        <span className="ml-2 whitespace-nowrap text-xs font-bold text-stone-500">
                          {row.hitLabel}
                        </span>
                      </div>
                      <div className="mt-1 text-xs text-stone-500">
                        Base {row.baseDamageLabel} / Total {row.runningTotal}
                        {row.damageBonus > 1
                          ? ` / Bonus ${formatScaling(row.damageBonus)}`
                          : ""}
                      </div>
                    </div>
                    <div className="whitespace-nowrap text-right font-semibold text-stone-300">
                      {row.scalingLabel}
                    </div>
                    <div className="whitespace-nowrap text-right font-black text-red-200">
                      {row.scaledDamage}
                    </div>
                  </div>
                ))}
              </div>
            </div>
          </aside>
          {developerMode ? (
            <JuggleDeveloperPanel reports={developerReports} />
          ) : null}
        </div>
      </section>
    </main>
  );
}
