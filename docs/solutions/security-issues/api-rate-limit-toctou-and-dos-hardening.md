---
title: "API Rate-Limit TOCTOU, Cold-Subnet Scan DoS, IP Spoofing, and Unbounded Feedback Payloads"
date: 2026-12-14
category: security-issues
module: server/api-security
problem_type: security_issue
component: api_layer
related_components:
  - service_layer
symptoms:
  - "Concurrent requests for the same netuid or same IP bypassed cooldowns and ran duplicate live provider pipelines"
  - "Scanning uncached subnets with refresh=false triggered unlimited live RPC, SN22, and SN64 executions per IP"
  - "Clients could bypass per-IP cooldowns by prepending fake IPs to x-forwarded-for or omitting IP headers"
  - "POST /api/feedback accepted unbounded JSON bodies with no per-IP throttling"
root_cause: concurrency
resolution_type: code_fix
severity: high
tags:
  - rate-limiting
  - toctou
  - dos-protection
  - ip-spoofing
  - serverless-security
  - vercel
  - upstash-redis
---

# API Rate-Limit TOCTOU, Cold-Subnet Scan DoS, IP Spoofing, and Unbounded Feedback Payloads

## Problem
Four high-severity security flaws in the Waskita API pipeline (`server/rate-limit.ts`, `server/orchestrator.ts`, and `server/http-handlers.ts`) allowed callers to bypass per-IP and per-subnet rate limits, trigger duplicate paid external API runs through concurrent requests, scan all 251 uncached subnets via cold cache misses, and flood `POST /api/feedback` with unlimited requests or oversized JSON bodies.

## Symptoms
- Concurrent `GET /api/report` requests for the same `netuid` (or concurrent `refresh=true` requests for different `netuid`s from the same IP) all passed cooldown checks before the first run finished and wrote its timestamp.
- When `refresh=true` hit an active cooldown on a subnet with no cached report, the orchestrator returned `null` from cache resolution and fell through (failed open) to live provider execution.
- Calling `GET /api/report?netuid=N&refresh=false` across subnets `1..256` (251 uncached) triggered unbounded live Subtensor RPC + SN22 + SN64 calls with no per-IP burst cap or concurrency limit.
- `clientIp()` trusted the leftmost `x-forwarded-for` value (trivially spoofable by clients), accepted unvalidated strings, and returned `undefined` when headers were absent, skipping per-IP throttling entirely.
- `POST /api/feedback` called `await request.json()` directly with no byte size cap and no rate limit.

## What Didn't Work
- Checking rate limits via `ForceRefreshRateLimiter.check()` at the start of `generate()` and recording timestamps via `record()` only after slow providers finished (10–30s later) left a wide check-then-act (TOCTOU) race window.
- Applying the refresh IP cooldown directly to `refresh=false` browsing was rejected because browsing one uncached subnet must not block refreshing a different subnet from the same IP (verified by the existing orchestrator contract).
- Trusting only `Content-Length` on `POST /api/feedback` is insufficient because callers can omit `Content-Length` or send chunked streams; the request stream itself must also enforce the byte limit.

## Solution
Hardened all three server boundary layers with 26 new TDD regression tests (92/92 tests passing across 8 test files):

1. **Atomic pre-flight reservation & reusable IP window limiter (`server/rate-limit.ts`):**
   - Added `ForceRefreshRateLimiter.tryReserve(netuid, clientIp?)`, which checks and mutates `lastByNetuid` and `lastByIp` **synchronously before any `await`** to close in-process TOCTOU races, then coordinates across instances using Redis `SET key value NX EX ttl` with partial-conflict `DEL` rollback and conflict timestamp reconciliation.
   - Added `ForceRefreshRateLimiter.release(netuid, clientIp?, reservedAt?)` to free reservations locally and in Redis if a live run aborts before producing a report (such as `AllProvidersFailedError` or concurrency-cap rejection). Callers omit `reservedAt` to avoid 1ms clock-tick mismatches against `this.now()`.
   - Added `IpWindowRateLimiter` (`consume(clientIp?)`) with bounded local LRU/window pruning (`MAX_IP_ENTRIES = 1000`), synchronous pre-`await` increment, Upstash Redis `INCR`/`EXPIRE` pipeline coordination, and unconditional fallback to the `"unknown"` bucket when `clientIp` is blank or missing.

2. **In-flight coalescing, cold-miss burst cap, and concurrency cap (`server/orchestrator.ts`):**
   - Added `inFlight` Map coalescing per `netuid` (checked both before and after async checks) and synchronous `activeLiveCount++` / `inFlight.set()` registration inside `launchCoalescedLive`, cleaned up in `finally` only after `cache.set(report)` completes.
   - Isolated cold-miss browsing throttling (`coldMissLimiter`, default `5` uncached misses per `60s` per IP with `keyPrefix: "cold"`) from refresh cooldowns (`rateLimiter`), and added `maxConcurrentLive` (default `4`, clamped `>= 1`). Cache hits (on `refresh=false`) and calls coalesced at the pre-limiter `inFlight` check never consume quota (same-tick misses that pass the first `inFlight` check before `launchCoalescedLive` registers `inFlight` still call `coldMissLimiter.consume()` prior to coalescing at the post-limiter check).
   - Replaced fail-open on rate-limited empty cache with typed `RateLimitExceededError(retryAfterSeconds)` and ensured `refresh=true` normalizes missing `clientIp` to `"unknown"` before calling `rateLimiter.tryReserve(netuid, ipKey)`.

3. **Trusted IP extraction, HTTP 429 mapping, and bounded feedback parsing (`server/http-handlers.ts`):**
   - Replaced leftmost `x-forwarded-for` parsing with `clientIp(request)` using `isIP` from `"node:net"` (`MAX_IP_LENGTH = 45`) and rightmost-valid scanning in strict precedence order: `x-vercel-forwarded-for` -> `cf-connecting-ip` -> `x-real-ip` -> `x-forwarded-for` -> `"unknown"`.
   - Mapped `RateLimitExceededError` in `handleReport` to HTTP `429` with `Cache-Control: no-store`, `Retry-After`, and `{ error, retryAfterSeconds }`.
   - Guarded `handleFeedback` with `feedbackLimiter` (`10` requests per `60s` per IP, checked before reading the body) and `readBoundedBytes(request, MAX_FEEDBACK_BODY_BYTES)` (`4096` bytes via `Content-Length` fast-reject + chunked `ReadableStream` byte counting with `reader.cancel()` and `reader.releaseLock()` in `finally` -> HTTP `413`), followed by fatal UTF-8 decoding before `JSON.parse`.

```ts
// Core anti-TOCTOU pattern in server/orchestrator.ts & server/rate-limit.ts:
// 1) Coalesce inFlight before and after async boundaries
// 2) Mutate local reservation synchronously before any await
// 3) Coordinate cross-instance atomically via Redis SET ... NX EX
// 4) Release reservation on total failure or concurrency rejection
```

## Why This Works
- Updating local `Map` state synchronously before the first `await` guarantees two requests arriving in the same event-loop tick cannot both observe an unlocked state.
- Using Redis `SET ... NX EX` for exclusive refresh locks and `INCR`/`EXPIRE` for shared fixed-window IP counters coordinates enforcement across Vercel serverless instances without relying on shared process memory (when Upstash Redis is reachable).
- Separating the `cold` IP window bucket from the `refresh` IP cooldown bucket stops `netuid=1..256` scraping without breaking normal browse-then-refresh UX.
- Preferring platform-injected edge headers and taking the rightmost valid `isIP()` entry neutralizes client-prepended `x-forwarded-for` spoofing and Redis key injection, while the `"unknown"` fallback prevents empty-header rate-limit bypasses.

## Prevention
Apply these standing rules to every new HTTP route, cache orchestrator, or external-API trigger in `server/`:
- **Reserve before awaiting, coalesce around `await`:** Never run a check-then-act cooldown across slow async provider calls. Synchronously update local lock/counter state before the first `await`, use atomic Redis `SET ... NX EX` or `INCR`, deduplicate concurrent work by key (`inFlight`), and re-check `inFlight` after async boundaries.
- **Never fail open on rate-limit misses:** When a rate limiter denies a request and no cached fallback exists, reject with HTTP `429` + `Retry-After` rather than executing live providers.
- **Throttle both explicit refreshes and uncached misses:** Any endpoint that triggers paid APIs or heavy RPC on a cache miss must enforce a per-IP burst budget and a global live concurrency cap.
- **Trust edge IP headers, validate with `isIP`, never skip missing IPs:** Always resolve client IPs through `clientIp(request)` (platform headers first, rightmost valid `x-forwarded-for` last, `"unknown"` fallback); never read `x-forwarded-for.split(",")[0]` or skip rate limiting when IP headers are absent.
- **Rate-limit before reading POST bodies and cap stream bytes:** On every `POST` endpoint, check per-IP rate limits first and enforce a hard byte cap on both `Content-Length` and the chunked request stream before `JSON.parse`.

## Related Issues
- Verified by unit tests in `tests/cache.test.ts`, `tests/orchestrator.test.ts`, and `tests/http-handlers.test.ts`.
- Follow-up non-high hardening items remain out of scope for this fix (WebSocket connection pooling in `server/providers/onchain-subtensor.ts`, strict `http`/`https` URL validation in `shared/schema.ts`, atomic local `feedback.json` writes, and Redis outage fail-closed policy for refreshes).
