# Waskita — Bittensor Subnet Risk Radar (dTAO)

**1-Page Verifiable Due-Diligence Brief in 30 Seconds for Bittensor dTAO Subnets**

- **Live Production App:** https://waskita-zeta.vercel.app
- **Source Repository:** https://github.com/eldpaa/TaoRadar-Subnet
- **Hackathon:** 2026 Bittensor Global Hackathon — **Track 3 (Build with Bittensor Subnets)**
- **Fresh Build:** 100% greenfield codebase built specifically for this hackathon

---

## Problem & Who It Helps

Retail Bittensor (dTAO) stakers and researchers evaluating Alpha tokens across 136+ active subnets currently jump across 4–5 separate tools (Taostats, explorer pages, GitHub, X/Reddit, docs) just to answer one question: *is this subnet backed by decentralized emission and verifiable shipping proof, or is it an owner-concentrated narrative trap?*

**Waskita** collapses that entire due-diligence flow into a single deterministic 1-page brief in under 30 seconds — with **no login**, **no wallet connection**, and **zero black-box scoring**.

---

## Multi-Subnet Architecture

```text
User Browser (React 19 + Vite 6 + Tailwind v4 + Framer Motion)
        │
        ▼
GET /api/report?netuid=64   (Vercel Serverless ESM Functions / Local Bun API)
        │
        ├── 3-Tier Vercel-Safe Cache
        │     1. Upstash Redis REST (optional persistent cache across cold starts)
        │     2. In-Memory Map (+ atomic local .cache/ off Vercel)
        │     3. Static Pre-Warmed JSON Snapshots (SN64, SN22, SN50, SN8, SN4 -> <200ms)
        │
        └── Live Multi-Subnet Orchestrator (cold miss or rate-limited Force Refresh)
              ├── Stage 1 (Parallel)
              │     ├── Finney Subtensor Public RPC (@polkadot/api, live mainnet state, 8s timeout)
              │     ├── SN22 Desearch (Web/GitHub/Docs + X/Reddit + doc extraction, 12s timeout)
              │     └── Optional Subnet #3 Modular Slot (SN31 / SN53)
              ├── Stage 2 (Sequential)
              │     └── SN64 Chutes (TEE LLM grounded 30s brief + fallback + Citation Guard)
              └── Stage 3 (Deterministic)
                    └── Risk Engine (0–100 transparent score + 4-axis Risk Rosette)
```

### Free-Tier vs. Full Multi-Subnet Mode
- **Free Mode (works out of the box, $0 required):** Live **Finney Mainnet Subtensor RPC** (`subtensor-rpc`) + all 5 instant pre-warmed subnet snapshots (`SN64`, `SN22`, `SN50`, `SN8`, `SN4`) + deterministic risk scoring + full interactive UI. When `DESEARCH_API_KEY` or `CHUTES_API_KEY` are unset, those stages degrade gracefully as `skipped` without breaking the report.
- **Full Multi-Subnet Mode:** Add funded `DESEARCH_API_KEY` (SN22) and `CHUTES_API_KEY` (SN64) in `.env` / Vercel Environment Variables, then run `bun run smoke 64` and `bun run warm-cache` to enrich all 5 static snapshots and live queries with real public evidence and TEE LLM briefs.

---

## Deterministic Risk Rubric & Safeguards

Every risk score starts at **base `50`** and is clamped to **`0–100`** (`0–34 LOW`, `35–64 MEDIUM`, `65–100 HIGH`) strictly by [server/risk-engine.ts](server/risk-engine.ts) — **never invented by an LLM**:

| Signal | Adjustment |
| --- | ---: |
| Top-3 miner emission `> 60%` | `+20` |
| Top-3 validator stake `> 70%` | `+10` |
| Active neurons `< 20%` of capacity | `+10` |
| No verified GitHub or docs link | `+15` |
| Team identity unverified | `+10` |
| Narrative-heavy verdict | `+15` |
| On-chain metrics unavailable | `+5` |
| Verified website + GitHub/docs | `-15` |
| Verified working product verdict | `-15` |
| Decentralized miner emission (`< 35%`) | `-10` |
| Strong active neurons (`>= 70%`) | `-5` |

### Production Security & Reliability Highlights
- **Zero Hallucinated Citations:** `applyCitationGuard` strips any SN64 citation URL that does not literally exist in the SN22 evidence bundle, and `SafeHttpUrlSchema` enforces strict `http:`/`https:` URLs across all schemas.
- **Atomic Cooldown & DoS Protection:** `ForceRefreshRateLimiter` + `IpWindowRateLimiter` prevent TOCTOU races, cold-subnet scan bursts, and concurrent fan-out spikes while serving cached reports gracefully on cooldown.
- **Strict Body & IP Hygiene:** `POST /api/feedback` enforces a 4 KB streaming byte cap + per-IP rate limiting; proxy IP extraction trusts Vercel edge headers only when `VERCEL=1`.
- **Vercel Read-Only Filesystem Safety:** Zero filesystem writes occur anywhere when `VERCEL=1`; local JSON writes use atomic temp-file renames.

---

## HTTP API Reference

| Endpoint | Method | Description |
| --- | --- | --- |
| `/api/health` | `GET` | Public boolean provider readiness (`rpc`, `sn22Configured`, `sn64Configured`, `redisConfigured`, `taostatsConfigured`). Never exposes secrets. |
| `/api/subnets` | `GET` | Curated Bittensor subnet directory and list of pre-warmed NetUIDs (`[64, 22, 50, 8, 4]`). |
| `/api/report?netuid=64&refresh=false` | `GET` | Returns a schema-validated `SubnetDueDiligenceReport` (cached/pre-warmed or live multi-subnet refresh). |
| `/api/feedback` | `POST` | Submits `{ "netuid": 64, "helpful": true }` and returns updated vote totals (rate-limited, max 4 KB). |

---

## Quick Start (Local Development)

### Prerequisites
- [Bun](https://bun.sh/) `1.2+`

### 1. Install Dependencies
```bash
bun install
```

### 2. Configure Environment (`.env`)
Copy the template (works immediately in **Free Mode** with Finney RPC):
```bash
cp .env.example .env
```
Or run one of the interactive setup wizards (Git Bash / WSL / macOS / Linux):
- **Free-Tier Setup & Vercel Launch Wizard:** `bash scripts/deploy-free-wizard.sh`
- **Full Multi-Subnet Wizard (SN22 + SN64 + Upstash):** `bash scripts/setup-wizard.sh`

> Never prefix backend API keys with `VITE_`, and never commit `.env` (already ignored by `.gitignore`).

### 3. Run Local Dev Servers (Web `:5173` + API `:3001`)
```bash
bun run dev
```
Open `http://localhost:5173/`.

### 4. Verification & Pipeline Scripts
```bash
# Offline unit & integration test suite (89 tests across 9 files, no API keys required)
bun test

# Strict TypeScript check + production Vite bundle (code-split, 0 chunk warnings)
bun run build

# Live multi-subnet pipeline smoke test (requires funded SN22/SN64 keys for full output)
bun run smoke 64

# Regenerate static pre-warmed snapshots (SN64, SN22, SN50, SN8, SN4)
bun run warm-cache
```

---

## Deploying to Vercel

1. Import this repository at https://vercel.com/new (`Framework Preset: Vite`, `Output Directory: dist`).
2. Add environment variables in **Project Settings → Environment Variables** (never prefix with `VITE_`):
   - **Free Mode:** `SUBTENSOR_RPC_URL=wss://entrypoint-finney.opentensor.ai:443`, `CACHE_TTL_SECONDS=28800`, `FORCE_REFRESH_COOLDOWN_SECONDS=3600`
   - **Optional Free Persistent Cache:** `UPSTASH_REDIS_REST_URL`, `UPSTASH_REDIS_REST_TOKEN`
   - **Full Multi-Subnet Mode:** `DESEARCH_API_KEY`, `CHUTES_API_KEY`
3. Deploy and verify `GET /api/health`, `GET /api/subnets`, and `GET /api/report?netuid=64` return `200 OK`.

---

## Fresh Build Disclosure

**Waskita** was designed, architected, and implemented from scratch specifically for the **2026 Bittensor Global Hackathon (Track 3 — Build with Bittensor Subnets)**. No pre-existing codebase was forked or reused.
