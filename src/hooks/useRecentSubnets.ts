import { useCallback, useState } from "react";

const RECENT_KEY = "waskita:recent-subnets";
const PINNED_KEY = "waskita:pinned-subnets";
const MAX_RECENT = 6;

export function parseStoredNetuids(raw: string | null): number[] {
  if (!raw) return [];
  try {
    const parsed: unknown = JSON.parse(raw);
    if (!Array.isArray(parsed)) return [];
    const seen = new Set<number>();
    const valid: number[] = [];
    for (const item of parsed) {
      if (typeof item === "number" && Number.isInteger(item) && item >= 1 && item <= 256 && !seen.has(item)) {
        seen.add(item);
        valid.push(item);
      }
    }
    return valid;
  } catch {
    return [];
  }
}

export function recordVisitedSubnet(current: number[], netuid: number, limit = MAX_RECENT): number[] {
  if (!Number.isInteger(netuid) || netuid < 1 || netuid > 256) return current;
  return [netuid, ...current.filter((id) => id !== netuid)].slice(0, limit);
}

export function togglePinnedSubnet(current: number[], netuid: number): number[] {
  if (!Number.isInteger(netuid) || netuid < 1 || netuid > 256) return current;
  if (current.includes(netuid)) {
    return current.filter((id) => id !== netuid);
  }
  return [netuid, ...current];
}

function readStorage(key: string): number[] {
  try {
    return parseStoredNetuids(localStorage.getItem(key));
  } catch {
    return [];
  }
}

function writeStorage(key: string, values: number[]) {
  try {
    localStorage.setItem(key, JSON.stringify(values));
  } catch {}
}

export function useRecentSubnets() {
  const [recentNetuids, setRecentNetuids] = useState<number[]>(() => readStorage(RECENT_KEY));
  const [pinnedNetuids, setPinnedNetuids] = useState<number[]>(() => readStorage(PINNED_KEY));

  const recordVisit = useCallback((netuid: number) => {
    setRecentNetuids((prev) => {
      const next = recordVisitedSubnet(prev, netuid);
      writeStorage(RECENT_KEY, next);
      return next;
    });
  }, []);

  const togglePin = useCallback((netuid: number) => {
    setPinnedNetuids((prev) => {
      const next = togglePinnedSubnet(prev, netuid);
      writeStorage(PINNED_KEY, next);
      return next;
    });
  }, []);

  const isPinned = useCallback(
    (netuid: number) => pinnedNetuids.includes(netuid),
    [pinnedNetuids],
  );

  // Ordered display list: pinned items first, followed by remaining recent items (deduped)
  const orderedHistory = [
    ...pinnedNetuids,
    ...recentNetuids.filter((id) => !pinnedNetuids.includes(id)),
  ];

  return {
    recentNetuids,
    pinnedNetuids,
    orderedHistory,
    recordVisit,
    togglePin,
    isPinned,
  };
}
