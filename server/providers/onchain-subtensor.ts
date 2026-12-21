import { ApiPromise, WsProvider } from "@polkadot/api";
import type { SubnetOnChainMetrics } from "../../shared/schema.js";
import { resolveSubnetName } from "../data/subnet-directory.js";
import { createMetaTracker, type OnChainProvider, type ProviderFactoryOptions } from "./types.js";

const RPC_TIMEOUT_MS = 8_000;
const VALIDATOR_BUDGET_RESERVE_MS = 600;
const MAX_VALIDATORS_FOR_STAKE_SHARE = 64;
const IDLE_DISCONNECT_MS = 30_000;

interface CodecLike {
  toJSON(): unknown;
  toString(): string;
}
type StorageEntry = ((...args: unknown[]) => Promise<CodecLike>) & {
  multi?: (args: unknown[][]) => Promise<CodecLike[]>;
  entries?: () => Promise<[{ args: CodecLike[] }, CodecLike][]>;
};
type SubtensorStorage = Record<string, StorageEntry | undefined>;

class RpcTimeoutError extends Error {}

function toNumber(codec: CodecLike | undefined): number | undefined {
  if (!codec) return undefined;
  const json = codec.toJSON();
  const n = typeof json === "number" ? json : typeof json === "string" ? Number(json) : Number.NaN;
  return Number.isFinite(n) ? n : undefined;
}

function toNumberArray(codec: CodecLike | undefined): number[] | undefined {
  const json = codec?.toJSON();
  if (!Array.isArray(json)) return undefined;
  return json.map((v) => {
    const n = Number(v);
    return Number.isFinite(n) ? n : 0;
  });
}

function decodeBytesField(value: unknown): string | undefined {
  if (typeof value !== "string" || !value) return undefined;
  const text = value.startsWith("0x") ? Buffer.from(value.slice(2), "hex").toString("utf8") : value;
  const clean = text.replace(/\0/g, "").trim();
  return clean || undefined;
}

function decodeIdentityName(identity: CodecLike | undefined): string | undefined {
  const json = identity?.toJSON();
  if (typeof json !== "object" || json === null) return undefined;
  const rec = json as Record<string, unknown>;
  return decodeBytesField(rec.subnetName ?? rec.subnet_name);
}

function round1(n: number): number {
  return Math.round(n * 10) / 10;
}

function topShare(values: number[], top: number): number | undefined {
  const total = values.reduce((a, b) => a + b, 0);
  if (total <= 0) return undefined;
  const topSum = [...values].sort((a, b) => b - a).slice(0, top).reduce((a, b) => a + b, 0);
  return round1((topSum / total) * 100);
}

function withTimeout<T>(promise: Promise<T>, ms: number): Promise<T> {
  let timer: ReturnType<typeof setTimeout>;
  const timeout = new Promise<never>((_, reject) => {
    timer = setTimeout(() => reject(new RpcTimeoutError(`timed out after ${Math.round(ms / 1000)}s`)), ms);
  });
  return Promise.race([promise, timeout]).finally(() => clearTimeout(timer));
}

interface CoreReads {
  name?: string;
  owner?: string;
  active?: number;
  max?: number;
  stakeTao?: number;
  topMinerShare?: number;
  emissionSharePct?: number;
  validatorUids: number[];
  exists?: boolean;
}

async function readCore(storage: SubtensorStorage, netuid: number): Promise<CoreReads> {
  const call = async (name: string, ...args: unknown[]) => {
    const fn = storage[name];
    if (!fn) throw new Error(`storage ${name} not available`);
    return fn(...args);
  };

  const [exists, identity, owner, active, max, subnetTao, emission, permit, emissionIn] = await Promise.allSettled([
    call("networksAdded", netuid),
    call("subnetIdentitiesV3", netuid).then(
      (v3) => (decodeIdentityName(v3) ? v3 : call("subnetIdentitiesV2", netuid)),
      () => call("subnetIdentitiesV2", netuid),
    ),
    call("subnetOwner", netuid),
    call("subnetworkN", netuid),
    call("maxAllowedUids", netuid),
    call("subnetTAO", netuid),
    call("emission", netuid),
    call("validatorPermit", netuid),
    storage.subnetTaoInEmission?.entries?.() ?? Promise.reject(new Error("subnetTaoInEmission not available")),
  ]);

  const ok = <T>(r: PromiseSettledResult<T>): T | undefined => (r.status === "fulfilled" ? r.value : undefined);

  const name = decodeIdentityName(ok(identity));
  const existsJson = ok(exists)?.toJSON();
  const rao = toNumber(ok(subnetTao));

  const permits = ok(permit)?.toJSON();
  const permitArr = Array.isArray(permits) ? (permits as unknown[]).map(Boolean) : undefined;
  const emissions = toNumberArray(ok(emission));

  let topMinerShare: number | undefined;
  if (emissions && emissions.length > 0) {
    const miners = permitArr ? emissions.filter((_, i) => !permitArr[i]) : emissions;
    topMinerShare = topShare(miners.length > 0 ? miners : emissions, 3);
  }

  let emissionSharePct: number | undefined;
  const emissionEntries = ok(emissionIn);
  if (emissionEntries && emissionEntries.length > 0) {
    let totalEmission = 0;
    let subnetEmission: number | undefined;
    for (const [key, value] of emissionEntries) {
      const id = Number(key.args[0]?.toString());
      const amount = toNumber(value) ?? 0;
      totalEmission += amount;
      if (id === netuid) subnetEmission = amount;
    }
    if (subnetEmission !== undefined && totalEmission > 0) {
      emissionSharePct = round1((subnetEmission / totalEmission) * 100);
    }
  }

  return {
    name,
    owner: ok(owner)?.toString(),
    active: toNumber(ok(active)),
    max: toNumber(ok(max)),
    stakeTao: rao !== undefined ? rao / 1e9 : undefined,
    topMinerShare,
    emissionSharePct,
    validatorUids: permitArr ? permitArr.flatMap((p, uid) => (p ? [uid] : [])) : [],
    exists: typeof existsJson === "boolean" ? existsJson : undefined,
  };
}

async function readTopValidatorStakeShare(
  storage: SubtensorStorage,
  netuid: number,
  validatorUids: number[],
): Promise<number | undefined> {
  if (validatorUids.length === 0 || validatorUids.length > MAX_VALIDATORS_FOR_STAKE_SHARE) return undefined;
  const keys = storage.keys?.multi;
  const alpha = storage.totalHotkeyAlpha?.multi;
  if (!keys || !alpha) return undefined;

  const hotkeys = await keys(validatorUids.map((uid) => [netuid, uid]));
  const stakes = await alpha(hotkeys.map((hk) => [hk.toString(), netuid]));
  const values = stakes.map((s) => toNumber(s) ?? 0);
  return topShare(values, 3);
}

async function resolveTopValidatorStakeShare(
  storage: SubtensorStorage,
  netuid: number,
  validatorUids: number[],
  budgetMs: number,
  warnings: string[],
): Promise<number | undefined> {
  if (validatorUids.length === 0) return undefined;
  if (budgetMs <= 500) {
    warnings.push("Top-3 validator stake concentration skipped (remaining RPC timeout budget too low)");
    return undefined;
  }
  try {
    const share = await withTimeout(readTopValidatorStakeShare(storage, netuid, validatorUids), budgetMs);
    if (share === undefined) {
      warnings.push("Top-3 validator stake concentration unavailable on current chain runtime");
    }
    return share;
  } catch {
    warnings.push("Top-3 validator stake concentration timed out within 8s RPC budget");
    return undefined;
  }
}

export function createSubtensorProvider({ config }: ProviderFactoryOptions): OnChainProvider {
  interface PooledConn {
    provider: WsProvider;
    apiPromise: Promise<ApiPromise>;
    api?: ApiPromise;
    activeUsers: number;
    idleTimer?: ReturnType<typeof setTimeout>;
  }

  let pooled: PooledConn | undefined;

  async function teardown(conn: PooledConn): Promise<void> {
    if (conn.idleTimer) clearTimeout(conn.idleTimer);
    if (pooled === conn) pooled = undefined;
    if (!conn.api) conn.apiPromise.then((a) => a.disconnect()).catch(() => undefined);
    await Promise.allSettled([conn.api?.disconnect(), conn.provider.disconnect()]);
  }

  function scheduleIdleClose(conn: PooledConn): void {
    if (conn.idleTimer) clearTimeout(conn.idleTimer);
    conn.idleTimer = setTimeout(() => {
      if (conn.activeUsers === 0) void teardown(conn);
    }, IDLE_DISCONNECT_MS);
    conn.idleTimer.unref?.();
  }

  function openConnection(): PooledConn {
    const provider = new WsProvider(config.subtensorRpcUrl, false);
    const apiPromise = ApiPromise.create({ provider, noInitWarn: true });
    const conn: PooledConn = { provider, apiPromise, activeUsers: 0 };
    provider.connect().catch(() => undefined);
    apiPromise
      .then((readyApi) => {
        conn.api = readyApi;
        readyApi.on("disconnected", () => {
          if (pooled === conn && conn.activeUsers === 0) void teardown(conn);
        });
      })
      .catch(() => {
        if (pooled === conn) pooled = undefined;
      });
    return conn;
  }

  return async ({ netuid }) => {
    const { elapsedMs, meta } = createMetaTracker("subtensor-rpc");
    const fail = (note: string) => ({
      metrics: null,
      meta: meta("failed", note),
      warnings: [`On-chain metrics unavailable: ${note}`],
    });

    const reuseAllowed = !config.isVercel;
    let conn: PooledConn;
    if (reuseAllowed && pooled && pooled.provider.isConnected) {
      conn = pooled;
      if (conn.idleTimer) clearTimeout(conn.idleTimer);
    } else if (reuseAllowed && pooled && !pooled.api) {
      conn = pooled;
      if (conn.idleTimer) clearTimeout(conn.idleTimer);
    } else {
      if (reuseAllowed && pooled) void teardown(pooled);
      conn = openConnection();
      if (reuseAllowed) pooled = conn;
    }

    conn.activeUsers++;
    let failed = false;

    try {
      const api = await withTimeout(conn.apiPromise, RPC_TIMEOUT_MS);
      conn.api = api;

      const storage = (api.query as unknown as Record<string, SubtensorStorage | undefined>).subtensorModule;
      if (!storage) return fail("subtensorModule storage not found on this chain runtime");

      const remaining = () => RPC_TIMEOUT_MS - elapsedMs();
      const core = await withTimeout(readCore(storage, netuid), Math.max(remaining(), 1));

      if (core.exists === false) return fail(`SN${netuid} does not exist on-chain`);
      if (core.active === undefined && core.max === undefined && !core.owner) {
        return fail("chain storage layout did not match expected Subtensor runtime");
      }

      const warnings: string[] = [];
      const topValidatorStakeSharePct = await resolveTopValidatorStakeShare(
        storage,
        netuid,
        core.validatorUids,
        remaining() - VALIDATOR_BUDGET_RESERVE_MS,
        warnings,
      );

      const missingNeuronCounts = core.active === undefined || core.max === undefined;
      if (missingNeuronCounts) {
        warnings.push("Neuron participation counts were unavailable from RPC");
      }

      const metrics: SubnetOnChainMetrics = {
        netuid,
        subnetName: core.name ?? undefined,
        ownerAddress: core.owner,
        activeNeurons: missingNeuronCounts ? 0 : core.active!,
        maxNeurons: missingNeuronCounts ? 0 : core.max!,
        emissionSharePct: core.emissionSharePct,
        totalStakeTao: core.stakeTao,
        topMinerEmissionSharePct: core.topMinerShare,
        topValidatorStakeSharePct,
        explorerSubnetUrl: `https://taostats.io/subnets/${netuid}`,
        explorerOwnerUrl: core.owner ? `https://taostats.io/account/${core.owner}` : undefined,
        source: "subtensor-rpc",
        fetchedAt: new Date().toISOString(),
      };

      const name = resolveSubnetName(netuid, metrics.subnetName);
      return { metrics, meta: meta("ok", `SN${netuid} ${name}`), warnings };
    } catch (error) {
      failed = true;
      return fail(error instanceof Error ? error.message : "unknown RPC error");
    } finally {
      conn.activeUsers = Math.max(0, conn.activeUsers - 1);
      if (!reuseAllowed || (failed && conn.activeUsers === 0)) {
        // @polkadot/api WsProvider keeps serverless event loops open unless disconnected.
        await teardown(conn);
      } else if (conn.activeUsers === 0) {
        scheduleIdleClose(conn);
      }
    }
  };
}
