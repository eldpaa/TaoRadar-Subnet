import type { SubnetDirectoryItem } from "../../shared/schema.js";

/** Verified live mainnet metadata (Dec 2026, see FRAMEWORK.md Section 3). */
export const SUBNET_DIRECTORY: SubnetDirectoryItem[] = [
  { netuid: 1, name: "Apex", website: "https://apex.macrocosmos.ai" },
  { netuid: 4, name: "Targon", website: "https://targon.com", prewarmed: true },
  { netuid: 5, name: "Hone", website: "https://honedashboard.com" },
  { netuid: 6, name: "Numinous", website: "https://numinouslabs.io" },
  { netuid: 8, name: "Vanta", website: "https://vantanetwork.io", prewarmed: true },
  { netuid: 10, name: "Pareton", website: "https://pareton.ai" },
  { netuid: 22, name: "Desearch", website: "https://desearch.ai", prewarmed: true },
  { netuid: 31, name: "rec4ll", website: "https://rec4ll.com" },
  { netuid: 41, name: "Almanac", website: "https://almnc.ai" },
  { netuid: 42, name: "CADmind", website: "https://cadmind.ai" },
  { netuid: 50, name: "Synth", website: "https://synthdata.co", prewarmed: true },
  { netuid: 53, name: "engy", website: "https://engy.ai" },
  { netuid: 64, name: "Chutes", website: "https://chutes.ai", prewarmed: true },
];

export const PREWARMED_NETUIDS: number[] = [64, 22, 50, 8, 4];

export function getSubnetDirectoryItem(netuid: number): SubnetDirectoryItem | undefined {
  return SUBNET_DIRECTORY.find((s) => s.netuid === netuid);
}

export function resolveSubnetName(netuid: number, chainName?: string): string {
  const trimmed = chainName?.trim();
  if (trimmed) return trimmed;
  return getSubnetDirectoryItem(netuid)?.name ?? `Subnet ${netuid}`;
}
