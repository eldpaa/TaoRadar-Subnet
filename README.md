# Waskita

**Bittensor Subnet Due Diligence & Risk Radar (dTAO) — 1-Page Verifiable Brief in 30 Seconds**

Built as a **100% fresh build** for the **2026 Bittensor Global Hackathon (Track 3 — Build with Bittensor Subnets)**.

---

## Problem & ICP

Retail Bittensor (dTAO) stakers and investors evaluating Alpha tokens across 136+ active subnets currently jump manually across 4–5 tabs (Taostats, Taomarketcap, X, LinkedIn, GitHub) to separate subnets with real working products from narrative or owner-concentration traps. **Waskita** collapses that workflow into a single verifiable 1-page due-diligence brief in under 30 seconds — with no login, no wallet connection, and transparent deterministic risk scoring.

---

## Multi-Subnet Architecture

```text
User (React 19 + Vite 6 + Tailwind v4)
        │
        ▼
GET /api/report?netuid=64  (Vercel Serverless Functions / Local Bun API)
        │
        ├── 3-Tier Vercel-Safe Cache
        │     1. Upstash Redis REST (optional persistent cache)
        │     2. In-Memory Map (+ local .cache/ off Vercel)
        │     3. Static Pre-Warmed JSON (SN64, SN22, SN50, SN8, SN4 -> <200ms)
        │
        └── Live Multi-Subnet Orchestrator (on cache miss or rate-limited Force Refresh)
              ├── Stage 1 (Parallel)
              │     ├── Subtensor Public RPC (@polkadot/api, Finney mainnet, 8s timeout)
              │     ├── SN22 Desearch (Web/GitHub/Docs + X/Reddit + doc extract, 12s timeout)
              │     └── SN-Third Modular Slot (Sprint 3: SN31 rec4ll / SN53 engy)
              ├── Stage 2 (Sequential)
              │     └── SN64 Chutes (TEE LLM synthesis, 20s timeout + 1x fallback + Citation Guard)
              └── Stage 3 (Deterministic)
                    └── Risk Engine (0-100 score + transparent factor breakdown)
```

### Key Safeguards
- **Zero LLM Hallucinated Citations:** `applyCitationGuard` strips any URL from SN64 output that does not literally exist in the SN22 Desearch evidence bundle.
- **Deterministic Risk Score (`server/risk-engine.ts`):** Calculated transparently from objective on-chain metrics + evidence + verdict (base `50`, clamped `0–100`, `LOW` / `MEDIUM` / `HIGH`).
- **Vercel Read-Only Filesystem Safety:** When `VERCEL=1`, zero filesystem writes occur anywhere in cache, rate-limit, or feedback storage.
- **Quota Protection:** `ForceRefreshRateLimiter` enforces per-NetUID cooldown (`FORCE_REFRESH_COOLDOWN_SECONDS=3600`) and per-IP burst cooldown, gracefully returning the cached report with `rateLimited: true` instead of an error screen.

---

## Quick Start (Local Development)

### Prerequisites
- [Bun](https://bun.sh/) `1.2+`

### 1. Install Dependencies
```powershell
cd bittensor-dd-radar
bun install
```

### 2. Configure API Keys (Interactive Wizard or Manual `.env`)
Run the interactive setup wizard (Git Bash / WSL / macOS / Linux):
```bash
bash scripts/setup-wizard.sh
```
Or copy `.env.example` manually in PowerShell:
```powershell
Copy-Item .env.example .env
```
Fill in `DESEARCH_API_KEY` (from `https://console.desearch.ai/`) and `CHUTES_API_KEY` (from `https://chutes.ai/`). Never expose backend API keys with `VITE_*`.

### 3. Run Local Dev (Frontend `:5173` + API `:3001`)
```powershell
bun run dev
```
Open `http://localhost:5173/`.

### 4. CLI Scripts & Verification
```powershell
# Run deterministic unit & integration tests (offline, no API keys required)
bun test

# Strict TypeScript check + Vite production bundle
bun run build

# End-to-end live pipeline smoke test for a single subnet (default: SN64)
bun run smoke 64

# Regenerate static pre-warmed JSON snapshots (SN64, SN22, SN50, SN8, SN4)
bun run warm-cache
```

---

## Deploying to Vercel

1. Push `bittensor-dd-radar/` as a standalone repository to GitHub (verify `.env` is ignored by `.gitignore`).
2. Import the repository at `https://vercel.com/new` (Framework Preset: Vite; Output Directory: `dist`).
3. Add backend environment variables in **Project Settings → Environment Variables**:
   - `DESEARCH_API_KEY`
   - `CHUTES_API_KEY`
   - Optional: `UPSTASH_REDIS_REST_URL`, `UPSTASH_REDIS_REST_TOKEN`
4. Deploy and verify:
   - `GET /api/health`
   - `GET /api/subnets`
   - `GET /api/report?netuid=64`

---

## Fresh Build Disclosure

Waskita was designed and built from scratch specifically for the **2026 Bittensor Global Hackathon (Track 3)**. No pre-existing codebase was forked or reused.
