import type { ReactNode } from "react";
import type { JuggleDeveloperReport } from "@/lib/juggle-developer-mode";

export type JuggleDeveloperPanelEntry = {
  key: string;
  report: JuggleDeveloperReport;
  title: string;
};

export function buildJuggleDeveloperTooltipDetail(
  baseDetail: ReactNode,
  report: JuggleDeveloperReport,
): ReactNode {
  return (
    <div className="space-y-2">
      {baseDetail ? <div>{baseDetail}</div> : null}
      <div className="border-t border-white/10 pt-2">
        <div className="font-semibold text-sky-200">Developer mode</div>
        <div className="mt-1">
          <div className="text-stone-300">Tags</div>
          <div className="mt-1 flex max-w-64 flex-wrap gap-1">
            {report.tags.map((tag) => (
              <span
                className="rounded border border-white/10 bg-white/[0.06] px-1.5 py-0.5 text-[0.62rem] leading-3 text-stone-300"
                key={tag}
              >
                {tag}
              </span>
            ))}
          </div>
        </div>
        <div className="mt-2 space-y-1">
          <div className="text-stone-300">Judgement</div>
          {[...report.logicLines, ...report.verdictLines].map((line) => (
            <div key={line}>{line}</div>
          ))}
        </div>
      </div>
    </div>
  );
}

export function JuggleDeveloperPanel({
  reports,
}: {
  reports: JuggleDeveloperPanelEntry[];
}) {
  if (reports.length === 0) {
    return null;
  }

  return (
    <div className="rounded-lg border border-sky-300/20 bg-sky-500/[0.06] p-4">
      <div className="text-sm font-bold uppercase tracking-[0.16em] text-sky-200">
        Developer Mode
      </div>
      <div className="mt-3 space-y-4">
        {reports.map((entry) => (
          <div
            className="rounded-md border border-white/10 bg-black/20 p-3"
            key={entry.key}
          >
            <div className="text-sm font-bold text-white">{entry.title}</div>
            <div className="mt-2">
              <div className="text-xs font-semibold uppercase tracking-[0.12em] text-stone-400">
                Tags
              </div>
              <div className="mt-1 flex flex-wrap gap-1">
                {entry.report.tags.map((tag) => (
                  <span
                    className="rounded border border-white/10 bg-white/[0.06] px-1.5 py-0.5 text-[0.62rem] leading-3 text-stone-300"
                    key={tag}
                  >
                    {tag}
                  </span>
                ))}
              </div>
            </div>
            <div className="mt-3 space-y-1 text-xs leading-5 text-stone-300">
              <div className="font-semibold uppercase tracking-[0.12em] text-stone-400">
                Judgement
              </div>
              {[...entry.report.logicLines, ...entry.report.verdictLines].map(
                (line, lineIndex) => (
                  <div key={`${entry.key}-${lineIndex}`}>{line}</div>
                ),
              )}
            </div>
          </div>
        ))}
      </div>
    </div>
  );
}
