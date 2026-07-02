"use client";

import { useMemo, useState } from "react";
import { mBison } from "@/lib/characters";
import {
  calculateComboDamage,
  formatScaling,
  getMoveHits,
} from "@/lib/damage";
import type { ComboStepInput, MoveData } from "@/types/combo";

const starterCombo: ComboStepInput[] = [
  { moveId: "jhp" },
  { moveId: "5mp" },
  { moveId: "2mp" },
  { moveId: "214mp" },
];

function getMoveLabel(move: MoveData): string {
  const damage = getMoveHits(move).join(" + ");
  return `${move.notation} - ${move.name} (${damage})`;
}

export default function Home() {
  const [combo, setCombo] = useState<ComboStepInput[]>(starterCombo);

  const result = useMemo(
    () => calculateComboDamage(mBison, combo),
    [combo],
  );

  const selectedNotation = combo
    .map((step) => mBison.moves.find((move) => move.id === step.moveId)?.notation)
    .filter(Boolean)
    .join(" > ");

  function addMove(moveId: string) {
    setCombo((currentCombo) => [...currentCombo, { moveId }]);
  }

  function updateMove(index: number, moveId: string) {
    setCombo((currentCombo) =>
      currentCombo.map((step, stepIndex) =>
        stepIndex === index ? { moveId } : step,
      ),
    );
  }

  function removeMove(index: number) {
    setCombo((currentCombo) =>
      currentCombo.filter((_, stepIndex) => stepIndex !== index),
    );
  }

  function resetCombo() {
    setCombo(starterCombo);
  }

  return (
    <main className="mx-auto flex min-h-screen w-full max-w-6xl flex-col gap-8 px-5 py-8 sm:px-8 lg:px-10">
      <header className="flex flex-col gap-5 border-b border-white/10 pb-7 md:flex-row md:items-end md:justify-between">
        <div className="space-y-3">
          <p className="text-sm font-semibold uppercase tracking-[0.28em] text-red-300">
            Street Fighter 6
          </p>
          <div>
            <h1 className="text-4xl font-black tracking-normal text-white sm:text-5xl">
              连段伤害计算器
            </h1>
            <p className="mt-3 max-w-2xl text-base leading-7 text-stone-300">
              第一阶段支持 {mBison.name}。选择招式组成连段，页面会用 JSON 数据和基础补正规则实时计算伤害。
            </p>
          </div>
        </div>
        <div className="grid grid-cols-2 gap-3 text-sm sm:grid-cols-3">
          <div className="rounded-lg border border-white/10 bg-black/20 px-4 py-3">
            <div className="text-stone-400">角色</div>
            <div className="mt-1 font-bold text-white">{mBison.name}</div>
          </div>
          <div className="rounded-lg border border-white/10 bg-black/20 px-4 py-3">
            <div className="text-stone-400">体力</div>
            <div className="mt-1 font-bold text-white">{mBison.health}</div>
          </div>
          <div className="rounded-lg border border-white/10 bg-black/20 px-4 py-3">
            <div className="text-stone-400">招式</div>
            <div className="mt-1 font-bold text-white">{mBison.moves.length}</div>
          </div>
        </div>
      </header>

      <section className="grid gap-6 lg:grid-cols-[1.15fr_0.85fr]">
        <div className="rounded-lg border border-white/10 bg-neutral-950/55 p-5 shadow-2xl shadow-black/30">
          <div className="flex flex-col gap-3 border-b border-white/10 pb-5 sm:flex-row sm:items-center sm:justify-between">
            <div>
              <h2 className="text-xl font-bold text-white">连段编辑</h2>
              <p className="mt-1 text-sm text-stone-400">
                {selectedNotation || "请选择至少一个招式"}
              </p>
            </div>
            <div className="flex gap-2">
              <button
                className="rounded-md border border-white/15 px-3 py-2 text-sm font-semibold text-stone-200 transition hover:border-white/35 hover:bg-white/10"
                type="button"
                onClick={resetCombo}
              >
                重置
              </button>
              <button
                className="rounded-md bg-red-500 px-3 py-2 text-sm font-semibold text-white transition hover:bg-red-400"
                type="button"
                onClick={() => addMove(mBison.moves[0].id)}
              >
                添加招式
              </button>
            </div>
          </div>

          <div className="mt-5 space-y-3">
            {combo.map((step, index) => (
              <div
                className="grid gap-3 rounded-lg border border-white/10 bg-white/[0.03] p-3 sm:grid-cols-[2.5rem_1fr_auto]"
                key={`${step.moveId}-${index}`}
              >
                <div className="flex h-10 w-10 items-center justify-center rounded-md bg-red-500/15 font-black text-red-200">
                  {index + 1}
                </div>
                <select
                  className="h-10 w-full rounded-md border border-white/10 bg-neutral-900 px-3 text-sm text-white outline-none transition focus:border-red-300"
                  value={step.moveId}
                  onChange={(event) => updateMove(index, event.target.value)}
                >
                  {mBison.moves.map((move) => (
                    <option key={move.id} value={move.id}>
                      {getMoveLabel(move)}
                    </option>
                  ))}
                </select>
                <button
                  className="h-10 rounded-md border border-white/10 px-3 text-sm font-semibold text-stone-300 transition hover:border-red-300 hover:text-white disabled:cursor-not-allowed disabled:opacity-40"
                  type="button"
                  disabled={combo.length === 1}
                  onClick={() => removeMove(index)}
                >
                  删除
                </button>
              </div>
            ))}
          </div>
        </div>

        <aside className="rounded-lg border border-white/10 bg-neutral-950/55 p-5 shadow-2xl shadow-black/30">
          <h2 className="text-xl font-bold text-white">计算结果</h2>
          <div className="mt-5 grid grid-cols-2 gap-3">
            <div className="rounded-lg bg-red-500 px-4 py-4 text-white">
              <div className="text-sm font-semibold opacity-80">总伤害</div>
              <div className="mt-1 text-4xl font-black">{result.totalDamage}</div>
            </div>
            <div className="rounded-lg border border-white/10 bg-white/[0.04] px-4 py-4">
              <div className="text-sm font-semibold text-stone-400">剩余体力</div>
              <div className="mt-1 text-4xl font-black text-white">
                {result.remainingHealth}
              </div>
            </div>
          </div>

          <div className="mt-5 overflow-hidden rounded-lg border border-white/10">
            <div className="grid grid-cols-[1fr_4.5rem_4.5rem] bg-white/[0.06] px-3 py-2 text-xs font-bold uppercase tracking-[0.16em] text-stone-400">
              <span>Hit</span>
              <span className="text-right">补正</span>
              <span className="text-right">伤害</span>
            </div>
            <div className="max-h-[22rem] overflow-auto">
              {result.hits.map((hit, index) => (
                <div
                  className="grid grid-cols-[1fr_4.5rem_4.5rem] gap-2 border-t border-white/10 px-3 py-3 text-sm"
                  key={`${hit.moveId}-${hit.hitIndex}-${index}`}
                >
                  <div>
                    <div className="font-semibold text-white">
                      {hit.moveName}
                      {hit.hitIndex > 1 ? ` #${hit.hitIndex}` : ""}
                    </div>
                    <div className="mt-1 text-xs text-stone-500">
                      基础 {hit.baseDamage} / 累计 {hit.runningTotal}
                    </div>
                  </div>
                  <div className="text-right font-semibold text-stone-300">
                    {formatScaling(hit.scaling)}
                  </div>
                  <div className="text-right font-black text-red-200">
                    {hit.scaledDamage}
                  </div>
                </div>
              ))}
            </div>
          </div>
          <p className="mt-4 text-xs leading-5 text-stone-500">
            当前算法为第一阶段简化模型：每次命中后补正降低 10%，最低 10%；招式可通过 JSON 覆盖后续补正和最低补正。
          </p>
        </aside>
      </section>
    </main>
  );
}
