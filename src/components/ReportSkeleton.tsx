import { useEffect, useState } from "react";
import { Loader2 } from "lucide-react";
import { cn } from "../lib/utils";

const STAGES = [
  { id: 1, title: "Subtensor RPC", detail: "Querying live Finney stake, emissions & owner" },
  { id: 2, title: "SN22 Desearch", detail: "Collecting official web, GitHub & X signals" },
  { id: 3, title: "SN64 Chutes", detail: "Synthesizing grounded 30s due-diligence brief" },
];

export function ReportSkeleton({ netuid }: { netuid: number }) {
  const [stageIndex, setStageIndex] = useState(0);

  useEffect(() => {
    setStageIndex(0);
    const t1 = setTimeout(() => setStageIndex(1), 1200);
    const t2 = setTimeout(() => setStageIndex(2), 3200);
    return () => {
      clearTimeout(t1);
      clearTimeout(t2);
    };
  }, [netuid]);

  return (
    <section
      aria-busy="true"
      aria-label={`Loading SN${netuid} due diligence report`}
      className="space-y-4"
    >
      {/* Pipeline Progress Banner */}
      <div className="apple-card p-5">
        <div className="flex items-center gap-2 text-[14px] font-medium text-primary">
          <Loader2 className="size-4 animate-spin stroke-[1.6] text-secondary" />
          <span>Running multi-subnet due diligence pipeline for SN{netuid}...</span>
        </div>
        <ol className="mt-4 grid grid-cols-1 gap-3 sm:grid-cols-3">
          {STAGES.map((stage, idx) => {
            const active = idx === stageIndex;
            const complete = idx < stageIndex;
            return (
              <li
                key={stage.id}
                className={cn(
                  "rounded-xl border px-3.5 py-3 text-[13px] transition-colors",
                  active
                    ? "border-primary bg-surface text-primary"
                    : complete
                      ? "border-risk-low/40 bg-risk-low/10 text-primary"
                      : "border-[var(--border-card)] bg-surface/50 text-secondary",
                )}
              >
                <p className="font-mono text-[12px] font-semibold">
                  {stage.id}. {stage.title}
                </p>
                <p className="mt-1 text-[12px] text-secondary">{stage.detail}</p>
              </li>
            );
          })}
        </ol>
      </div>

      {/* Bento Skeleton matching Band 1 (8:4) and Band 2 (7:5) */}
      <div className="grid grid-cols-1 gap-4 xl:grid-cols-12">
        <div className="apple-card h-64 animate-pulse p-6 xl:col-span-8">
          <div className="h-5 w-40 rounded-md bg-surface" />
          <div className="mt-4 h-9 w-28 rounded-md bg-surface" />
          <div className="mt-4 h-2 w-full rounded-full bg-surface" />
          <div className="mt-6 grid grid-cols-2 gap-4">
            <div className="h-16 rounded-xl bg-surface" />
            <div className="h-16 rounded-xl bg-surface" />
          </div>
        </div>
        <div className="apple-card h-64 animate-pulse p-6 xl:col-span-4">
          <div className="h-5 w-28 rounded-md bg-surface" />
          <div className="mx-auto mt-6 size-32 rounded-full border border-[var(--border-card)] bg-surface/60" />
        </div>
      </div>

      <div className="grid grid-cols-1 gap-4 xl:grid-cols-12">
        <div className="apple-card h-72 animate-pulse p-6 xl:col-span-7">
          <div className="h-5 w-36 rounded-md bg-surface" />
          <div className="mt-5 grid grid-cols-2 gap-3">
            <div className="h-20 rounded-xl bg-surface" />
            <div className="h-20 rounded-xl bg-surface" />
            <div className="h-20 rounded-xl bg-surface" />
            <div className="h-20 rounded-xl bg-surface" />
          </div>
        </div>
        <div className="apple-card h-72 animate-pulse p-6 xl:col-span-5">
          <div className="h-5 w-36 rounded-md bg-surface" />
          <div className="mt-5 space-y-3">
            <div className="h-12 rounded-xl bg-surface" />
            <div className="h-12 rounded-xl bg-surface" />
            <div className="h-12 rounded-xl bg-surface" />
          </div>
        </div>
      </div>
    </section>
  );
}
