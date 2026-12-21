import { describe, expect, test } from "bun:test";
import {
  parseStoredNetuids,
  recordVisitedSubnet,
  togglePinnedSubnet,
} from "../src/hooks/useRecentSubnets";

describe("recent & pinned subnets helpers", () => {
  test("parseStoredNetuids filters invalid entries and deduplicates", () => {
    expect(parseStoredNetuids(null)).toEqual([]);
    expect(parseStoredNetuids("not-json")).toEqual([]);
    expect(parseStoredNetuids(JSON.stringify([64, 22, 64, 0, 999, "8", 8.5, 4]))).toEqual([
      64, 22, 4,
    ]);
  });

  test("recordVisitedSubnet keeps newest first, deduped, and capped", () => {
    let list: number[] = [];
    for (const id of [1, 2, 3, 4, 5, 6, 7]) {
      list = recordVisitedSubnet(list, id, 6);
    }
    expect(list).toEqual([7, 6, 5, 4, 3, 2]);
    expect(recordVisitedSubnet(list, 4, 6)).toEqual([4, 7, 6, 5, 3, 2]);
  });

  test("togglePinnedSubnet adds and removes pinned netuids cleanly", () => {
    const added = togglePinnedSubnet([64], 22);
    expect(added).toEqual([22, 64]);
    const removed = togglePinnedSubnet(added, 64);
    expect(removed).toEqual([22]);
  });
});
