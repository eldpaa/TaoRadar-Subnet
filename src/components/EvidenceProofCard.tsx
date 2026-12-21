import { BookOpen, ExternalLink, Github, Globe, MessageSquare } from "lucide-react";
import type { DesearchEvidenceBundle, EvidenceItem } from "../../shared/schema";
import { cn } from "../lib/utils";

interface EvidenceProofCardProps {
  evidence: DesearchEvidenceBundle | null;
  expanded?: boolean;
  className?: string;
}

function sourceBadge(type: EvidenceItem["sourceType"]) {
  switch (type) {
    case "github":
      return { label: "GitHub", Icon: Github };
    case "docs":
      return { label: "Docs", Icon: BookOpen };
    case "x":
      return { label: "X", Icon: MessageSquare };
    case "reddit":
      return { label: "Reddit", Icon: MessageSquare };
    case "web":
      return { label: "Web", Icon: Globe };
  }
}

function EvidenceRow({ item }: { item: EvidenceItem }) {
  const { label, Icon } = sourceBadge(item.sourceType);
  return (
    <li className="min-w-0 py-3.5 first:pt-1 last:pb-0">
      <div className="flex items-start justify-between gap-3">
        <a
          href={item.url}
          target="_blank"
          rel="noopener noreferrer"
          className="eth-link inline-flex min-w-0 flex-1 items-center gap-1.5 text-[14px] font-medium text-primary underline decoration-transparent underline-offset-4 transition-colors duration-150"
        >
          <span className="break-words">{item.title}</span>
          <ExternalLink className="size-3.5 shrink-0 stroke-[1.6] text-secondary" />
        </a>
        <span className="inline-flex shrink-0 items-center gap-1.5 rounded-full border border-[var(--border-card)] bg-surface px-2.5 py-0.5 text-[12px] font-medium text-secondary">
          <Icon className="size-3 stroke-[1.6]" aria-hidden="true" />
          {label}
        </span>
      </div>
      {item.snippet && (
        <p className="mt-1 max-w-[65ch] break-words text-[13px] leading-relaxed text-secondary">
          {item.snippet}
        </p>
      )}
      <p className="mt-1 truncate font-mono text-[12px] text-secondary">{item.url}</p>
    </li>
  );
}

export function EvidenceProofCard({
  evidence,
  expanded = false,
  className,
}: EvidenceProofCardProps) {
  const totalCount = evidence
    ? evidence.officialLinks.length + evidence.socialSignals.length
    : 0;

  return (
    <article
      className={cn("apple-card flex min-w-0 flex-col gap-5 p-5 sm:p-6", className)}
    >
      <div className="flex items-center justify-between gap-3">
        <h2 className="flex min-w-0 items-center gap-2 text-[15px] font-semibold tracking-[-0.015em] text-primary sm:text-[16px]">
          <Globe className="size-4 shrink-0 stroke-[1.6] text-secondary" aria-hidden="true" />
          <span className="truncate">Public Evidence &amp; Signals (SN22)</span>
        </h2>
        <span className="inline-flex shrink-0 items-center whitespace-nowrap rounded-full border border-[var(--border-card)] bg-surface px-2.5 py-0.5 font-sans text-[12px] font-medium tabular-nums text-secondary">
          {totalCount} item{totalCount === 1 ? "" : "s"}
        </span>
      </div>

      {evidence === null ? (
        <div className="flex flex-1 flex-col justify-center space-y-2 py-2">
          <p className="text-[15px] font-semibold text-primary">
            SN22 Desearch evidence unavailable
          </p>
          <p className="max-w-[60ch] text-[14px] leading-relaxed text-secondary">
            No public links or social posts were retrieved for this snapshot (provider skipped,
            missing balance/key, or request timed out).
          </p>
        </div>
      ) : (
        <div
          className={cn(
            "grid grid-cols-1 gap-5",
            expanded && "lg:grid-cols-2 lg:gap-8",
          )}
        >
          <div>
            <h3 className="text-[12px] font-semibold uppercase tracking-wider text-secondary">
              Official Links &amp; Code ({evidence.officialLinks.length})
            </h3>
            {evidence.officialLinks.length === 0 ? (
              <p className="mt-2 text-[14px] leading-relaxed text-secondary">
                No public evidence found for official website, GitHub, or documentation.
              </p>
            ) : (
              <ul className="mt-2 divide-y divide-[var(--border-card)]">
                {evidence.officialLinks.map((item) => (
                  <EvidenceRow key={item.url} item={item} />
                ))}
              </ul>
            )}
          </div>

          <div
            className={cn(
              "border-t border-[var(--border-card)] pt-5",
              expanded && "lg:border-t-0 lg:border-l lg:pt-0 lg:pl-8",
            )}
          >
            <h3 className="text-[12px] font-semibold uppercase tracking-wider text-secondary">
              Community Signals ({evidence.socialSignals.length})
            </h3>
            {evidence.socialSignals.length === 0 ? (
              <p className="mt-2 text-[14px] leading-relaxed text-secondary">
                No public social posts found on X or Reddit.
              </p>
            ) : (
              <ul className="mt-2 divide-y divide-[var(--border-card)]">
                {evidence.socialSignals.map((item) => (
                  <EvidenceRow key={item.url} item={item} />
                ))}
              </ul>
            )}
          </div>
        </div>
      )}
    </article>
  );
}
