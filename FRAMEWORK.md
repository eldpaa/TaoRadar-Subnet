# TaoRadar — Master Engineering & Product Blueprint (`FRAMEWORK.md`)

> **Single Source of Truth untuk Developer & AI Coding Agent (Zero-Guesswork Spec)**
> Dokumen ini mengunci **seluruh** konteks produk, aturan hackathon, tech stack, arsitektur Vercel Serverless, kontrak API eksternal, rumus skor risiko, skema data, batas biaya, dan urutan sprint. Baca dokumen ini secara utuh sebelum menulis satu baris kode pun.

---

## 0. Scope Override & Aturan Keras untuk AI Agent di Chat Baru

1. **Override Scope `GEMINI.md`:** Root workspace memiliki `GEMINI.md` yang membatasi proyek default ke `crypto-inheritance-vault/`. Saat mengerjakan **TaoRadar**, **seluruh pekerjaan 100% terisolasi di dalam folder `bittensor-dd-radar/`**. **DILARANG** membaca, mengedit, atau menghapus file di dalam `crypto-inheritance-vault/`.
2. **Lingkungan Eksekusi:** Windows 11, shell **Windows PowerShell 5.1** (jangan gunakan `&&` atau `||`, pakai `;` dan cek `$LASTEXITCODE`).
3. **Package Manager (Strict):** Gunakan **`bun` saja** untuk semua instalasi dan script di `bittensor-dd-radar/` (`bun install`, `bun run dev`, `bun test`, `bun run build`).
4. **Tailwind CSS v4 (Strict):** Gunakan `@tailwindcss/vite` + CSS v4 di `src/index.css` (`@import "tailwindcss";` & `@theme`). **DILARANG** membuat `tailwind.config.js`.
5. **Vite Windows/WSL Safety:** Wajib isolasi `cacheDir` per OS di `vite.config.ts` (`.vite-win` pada `win32`, `.vite-linux` pada Linux), `strictPort: true`, dan proxy `/api` ke server API lokal agar tidak terjadi konflik cache atau layar putih.
6. **Keamanan Rahasia (Strict):** **DILARANG** membaca, mencetak, meng-commit, atau menaruh nilai `.env` di kode frontend (`VITE_*` **tidak boleh** dipakai untuk `DESEARCH_API_KEY`, `CHUTES_API_KEY`, `TAOSTATS_API_KEY`, atau `UPSTASH_REDIS_REST_TOKEN`). Semua API Key hanya hidup di backend/server `.env`.
7. **Status Git:** Root workspace bukan repositori Git. Jangan jalankan `git status`/`git diff` sebelum folder `bittensor-dd-radar/` diinisialisasi sendiri menjadi repo Git mandiri untuk keperluan upload open-source ke GitHub.
8. **Anti-Halusinasi & Kejujuran:** Dilarang mengarang angka on-chain, URL sitasi, atau nama NetUID lama. Jika satu sumber data gagal/timeout, tandai secara jujur (`null` / `"unavailable"`) dan tampilkan blok lain yang berhasil.

---

## 1. Identitas Proyek, Konteks Hackathon, & Strategi Skor Juri

- **Nama Produk:** **TaoRadar**
- **Tagline:** *dTAO Subnet Due Diligence & Risk Radar — 1-Page Verifiable Brief in 30 Seconds*
- **Event:** **2026 Bittensor Global Hackathon** (Host: Federation | Platform: HackQuest | URL: `https://www.hackquest.io/hackathons/2026-Bittensor-Global-Hackathon`)
- **Mode & Tim:** Online | **Solo Builder** (sah: aturan 1–5 orang, maks 1 proyek/peserta)
- **Track Dipilih:** **Track 3 — Build with Bittensor Subnets**
  - **Hadiah:** Total `USD 3,000` (Juara 1 `USD 1,500`, Juara 2 `USD 1,000`, + 5 Community Prizes @ `USD 100` via voting HackQuest).
  - **Syarat Testnet NetUID:** **TIDAK wajib** (hanya wajib untuk Track 1).
- **Jadwal Kritis (WIB / UTC+7):**
  - Core Building Sprint: 7–18 Des 2026
  - **Target Working Prototype (Checkpoint #2):** **22 Desember 2026, 22:59 WIB**
  - Holiday Break: 23 Des 2026 – 3 Jan 2027
  - Testing, Iteration & Finalization: 4–11 Jan 2027
  - **Hard Final Submission & Roster Lock:** **12 Januari 2027, 22:59 WIB** *(target kirim internal: 11 Jan 2027)*
  - Pengumuman Pemenang: 16 Januari 2027
- **Rubrik Penilaian Track 3 (100 Poin Dasar + Bonus hingga +10 Poin = Maks 110 Poin):**
  1. `Product relevance and utility` (**20%**) — menyelesaikan masalah nyata untuk target audiens jelas.
  2. `Effective use of Bittensor subnets` (**20%**) — kedalaman & relevansi integrasi output subnet.
  3. `Creativity and innovation` (**15%**) — diferensiasi dari solusi yang ada.
  4. `Technical execution and reliability` (**15%**) — stabilitas, kualitas kode, keandalan integrasi subnet.
  5. `Product design and user experience` (**10%**) — kejelasan, kemudahan pakai, anti-error.
  6. `Competitive advantage` (**10%**) — keunggulan nyata memakai komoditas subnet dibanding cara konvensional.
  7. `Growth and commercialization potential` (**10%**) — jalur adopsi nyata & *go-to-market* (GTM).
  - **Bonus Multi-Subnet (Wajib Fungsional & Bermakna, Bukan Tempelan):**
    - 1 subnet = `0` | **2 subnet berbeda = `+3` poin** *(Target MVP v1: SN22 + SN64)* | **3 subnet berbeda = `+6` poin** *(Target Upgrade Minggu 3: +SN31 atau SN53)* | 4 subnet = `+8` | 5+ subnet = `+10`.
    - *Aturan penting:* Banyak endpoint/model dari subnet yang sama tetap dihitung **1 subnet**.
- **Peta Kompetitor Track 3 di Gallery (per 7–9 Des 2026 — Hindari Duplikasi):**
  - `NaCite` (evidence checker riset baterai sodium-ion, Python, SN64)
  - `VeriTau` (evidence agent untuk prediction markets, Python)
  - `TaoLens` (terminal forecast khusus SN6 Numinous, React)
  - **Diferensiasi TaoRadar:** Fokus pada **proteksi risiko & riset pra-staking lintas 136+ subnet dTAO** dengan menggabungkan *on-chain RPC* + *multi-subnet off-chain evidence & synthesis* + *skor risiko transparan*.
- **Syarat Wajib Final Submission HackQuest:**
  1. Nama proyek, deskripsi singkat, pilihan Track 3.
  2. Repositori GitHub *open-source* + README setup & dokumentasi teknis jelas (100% *fresh build*).
  3. Live Working Prototype URL (Vercel).
  4. Video Demo walkthrough fungsionalitas inti (2–3 menit, tunjukkan live query multi-subnet).
  5. Short Pitch / ringkasan strategi *go-to-market* (GTM) — senjata utama kita: **data uji coba ke 3–10 staker asli**.

---

## 2. Inti Produk, ICP, & Validasi Lapangan (Ryan Tjhin Playbook)

### Inti Simpel Produk (1 Kalimat)
Menyelesaikan masalah staker ritel Bittensor (dTAO) yang malas/pusing membuka 5 tab manual (Taostats, Taomarketcap, X, LinkedIn, GitHub) dengan menyiapkan **rangkuman jejak tim, bukti produk nyata, dan *red-flag* emisi/owner subnet dalam 1 halaman 30 detik**.

### Rumus 1 Kalimat ICP
> **Staker/investor ritel Bittensor (dTAO)** yang **kesulitan membedakan subnet berproduk nyata vs jebakan narasi/owner** saat **memilih token Alpha di antara 136+ subnet aktif**, saat ini memakai **pengecekan manual lintas 4–5 tab (Taostats, Taomarketcap, X, LinkedIn, GitHub)**, dan ingin **1 halaman laporan bukti + skor *red-flag* terverifikasi dalam 30 detik**.

### Fakta Wawancara Lapangan #1 (`0xLabubu`, Miner & Staker, Discord Bittensor, 9 Des 2026)
7 langkah pengecekan manual yang benar-benar dilakukan di lapangan sebelum *staking* dTAO:
1. Cek jejak sosial tim & founder (X, Facebook, LinkedIn, web).
2. Cek validitas ide & bukti produk subnet.
3. Cek log transaksi beli/jual awal di Taostats.
4. Cek daftar miner di `taomarketcap`.
5. Cek siapa saja penerima emisi terbesar.
6. Cek para validator.
7. Cek jumlah Alpha yang di-stake, pemrosesan emisi *owner*, dan transaksi wallet *owner*.

- **Pemetaan ke TaoRadar v1 (`USD 0` On-Chain):** Poin 1–2 ditarik oleh **SN22 Desearch** + disintesis **SN64 Chutes**; poin 4–7 (state aktif: Alpha/stake, emisi, neuron aktif, konsentrasi top miner/validator, alamat owner) ditarik gratis lewat **Subtensor Public RPC** + tombol 1 klik **`Inspect Owner Tx on Taostats ↗`** ke alamat owner; poin 3 & histori transfer mendalam disiapkan di slot modular `onchain-taostats.ts` (hanya diaktifkan jika 2–3+ staker penguji di Minggu 3 benar-benar memintanya).
- **Catatan ICP:** `0xLabubu` lebih dominan sebagai *miner* sehingga menolak mencoba alat staking. Target pengujian Sprint 3 wajib difokuskan ke **staker ritel / investor dTAO**.

---

## 3. Peringatan NetUID Live Mainnet (Verifikasi `taostats.io`, 9 Des 2026)

> **WAJIB BACA BAGI AI:** Jangan pernah memakai data pelatihan 2024–2025 untuk menamai subnet Bittensor. Banyak NetUID telah diganti pada mainnet dTAO (136 subnet aktif per 9 Des 2026):

| NetUID | Status Live (Des 2026) | Catatan Penting untuk Kode & Demo |
| --- | --- | --- |
| **SN1** | **Apex** (`apex.macrocosmos.ai`) | General intelligence platform |
| **SN4** | **Targon** (`targon.com`, Rank #3) | Incentivized compute — **Pre-warmed Demo #5** |
| **SN5** | **Hone** (`honedashboard.com`) | **BUKAN lagi OpenKaito!** |
| **SN6** | **Numinous** (`numinouslabs.io`) | LLM forecasting aggregation (dipakai kompetitor TaoLens) |
| **SN8** | **Vanta** (`vantanetwork.io`, Rank #4) | Ex-Taoshi PTN (tanpa self-serve REST API) — **Pre-warmed Demo #4** |
| **SN10** | **Pareton** (`pareton.ai`) | **BUKAN lagi Sturdy!** |
| **SN22** | **Desearch** (`desearch.ai`) | **SUBNET #1 DI TAORADAR** (Web + X/Reddit + Docs) — **Pre-warmed Demo #2** |
| **SN31** | **rec4ll** (`rec4ll.com`) | Decentralized RAG & Memory API — **Kandidat Subnet #3 (Minggu 3)** |
| **SN41** | **Almanac** (`almnc.ai`) | Prediction market (masih waitlist/beta, bukan self-serve API) |
| **SN42** | **CADmind** (`cadmind.ai`) | **BUKAN lagi Masa!** |
| **SN50** | **Synth** (`synthdata.co`, Rank #30) | Finance prediction/risk (paid `USD 49/bln`) — **Pre-warmed Demo #3** |
| **SN53** | **engy** (`engy.ai`, Rank #5) | Verified inference — **Kandidat Subnet #3 (Minggu 3)** |
| **SN64** | **Chutes** (`chutes.ai`, Rank #2) | **SUBNET #2 DI TAORADAR** (Serverless LLM + TEE) — **Pre-warmed Demo #1** |

---

## 4. Tech Stack Terkunci, Target Deploy Vercel, & Struktur Folder Exact

### Tech Stack Exact
- **Frontend:** `React 19`, `Vite 6`, `TypeScript` (strict, alias `@/*` -> `./src/*`), `Tailwind CSS v4` (`@tailwindcss/vite`), `lucide-react`.
- **Backend / API Layer:** **Vercel Serverless Functions** (`api/*.ts`, runtime Node 20+) yang memanggil modul logika bersama di `server/` + **Local Dev API Server** (`server/dev-server.ts` pada port `3001` lewat `Bun.serve`) agar pengembangan lokal di Windows berjalan dengan `bun run dev` tanpa perlu login Vercel CLI.
- **Blockchain On-Chain Client:** `@polkadot/api` (koneksi ke Subtensor Public RPC).
- **Schema & Validation:** `zod` (dipakai bersama di `shared/schema.ts` untuk validasi request, response, dan output JSON dari LLM SN64).
- **Testing:** `bun test` (unit test deterministik tanpa butuh internet/API Key untuk `risk-engine`, `cache`, & validator sitasi).
- **Deployment Target:** **Vercel (Gratis)** — 1 repo terhubung ke GitHub, auto-deploy SPA + `/api/*`.

### Struktur Direktori Exact (`bittensor-dd-radar/`)

```text
bittensor-dd-radar/
├── FRAMEWORK.md                        # Dokumen acuan ini
├── README.md                           # Setup guide, arsitektur multi-subnet, disclosure fresh build
├── package.json                        # Scripts: dev, dev:web, dev:api, build, test, smoke, warm-cache
├── tsconfig.json                       # Strict TS + path alias @/* -> ./src/*
├── vite.config.ts                      # OS cacheDir (.vite-win/.vite-linux), port 5173, proxy /api -> localhost:3001
├── vercel.json                         # SPA fallback rewrite + maxDuration: 60 untuk /api/report
├── .env.example                        # Template seluruh env vars (tanpa secret asli)
├── .gitignore                          # Wajib ignore: .env, .env.local, .cache/, .vite-win/, .vite-linux/, node_modules/, dist/
├── index.html                          # Inline dark-canvas loading shell (anti blank white screen)
│
├── shared/
│   └── schema.ts                       # Shared TypeScript interfaces + Zod schemas (frontend & backend)
│
├── api/                                # Entrypoint tipis Vercel Serverless Functions (hanya adapt req/res -> server/)
│   ├── subnets.ts                      # GET  /api/subnets
│   ├── report.ts                       # GET  /api/report?netuid=64&refresh=false
│   ├── feedback.ts                     # POST /api/feedback
│   └── health.ts                       # GET  /api/health
│
├── server/                             # Seluruh logika bisnis backend (dipakai Vercel & local dev-server)
│   ├── dev-server.ts                   # Bun HTTP server port 3001 untuk local dev tanpa Vercel CLI
│   ├── config.ts                       # Pembacaan & validasi env vars secara aman
│   ├── cache.ts                        # 3-Tier Cache (Pre-warmed -> Upstash Redis optional -> In-Memory / local .cache)
│   ├── rate-limit.ts                   # Rate-limit Force Refresh (per NetUID & IP) agar kuota API aman
│   ├── risk-engine.ts                  # Kalkulator skor risiko deterministik 0-100 + scoreBreakdown
│   ├── orchestrator.ts                 # Pipeline paralel [OnChain + SN22] -> SN64 -> [Optional SN3] + graceful fallback
│   ├── data/
│   │   ├── subnet-directory.ts         # Daftar metadata subnet terverifikasi (Des 2026) untuk search/autocomplete
│   │   └── prewarmed/                  # Static JSON pre-warmed (komit ke repo untuk demo <200ms)
│   │       ├── sn-64.json              # Chutes
│   │       ├── sn-22.json              # Desearch
│   │       ├── sn-50.json              # Synth
│   │       ├── sn-8.json               # Vanta
│   │       └── sn-4.json               # Targon
│   └── providers/
│       ├── types.ts                    # Interface modular semua provider
│       ├── onchain-subtensor.ts        # MVP v1: Subtensor Public RPC gratis (@polkadot/api)
│       ├── onchain-taostats.ts         # Slot modular: otomatis aktif hanya jika TAOSTATS_API_KEY diisi nanti
│       ├── sn22-desearch.ts            # Subnet #1: Desearch web + X/social + docs/GitHub extractor
│       ├── sn64-chutes.ts              # Subnet #2: Chutes OpenAI-compatible LLM + Zod & citation guardrail
│       └── sn-third-optional.ts        # Subnet #3 Modular Slot (Minggu 3: SN31 rec4ll / SN53 engy -> +6 poin)
│
├── scripts/
│   ├── smoke-test-pipeline.ts          # CLI Sprint 1: `bun run smoke 64` (tes live end-to-end 1 subnet)
│   └── warm-cache.ts                   # CLI generate/update file prewarmed JSON secara terkontrol
│
├── tests/                              # Unit tests via `bun test`
│   ├── risk-engine.test.ts             # Uji rumus skor 0-100, batas clamp, & green/red flags
│   ├── cache.test.ts                   # Uji TTL, prewarmed fallback, & no-fs-write saat VERCEL=1
│   └── citation-guard.test.ts          # Uji pembersihan halusinasi URL pada output SN64
│
└── src/                                # React 19 Frontend
    ├── main.tsx                        # Mount React + AppErrorBoundary + vite:preloadError cooldown guard
    ├── index.css                       # Tailwind v4 + CSS semantic tokens (mudah dipoles user nanti)
    ├── App.tsx                         # Halaman tunggal: Header + SubnetSelector + 4 Blok Laporan
    ├── lib/
    │   └── api.ts                      # Typed fetch client ke /api/* + handling error bersih
    └── components/
        ├── AppErrorBoundary.tsx        # Fallback error UI (anti layar putih)
        ├── SubnetSelector.tsx          # Search/input NetUID + 5 chip Pre-Warmed siap klik 1 detik
        ├── PipelineStatusBar.tsx       # Badge transparansi: subnet mana yang jalan, latency ms, & status cache
        ├── VerdictCard.tsx             # Blok 1: Identitas, Skor 0-100 + Breakdown transparan, Green/Red Flags
        ├── OnChainHealthCard.tsx       # Blok 2: Metrik RPC + tombol 1-klik "Inspect Owner Tx on Taostats ↗"
        ├── EvidenceProofCard.tsx       # Blok 3: Official links + X/Reddit/GitHub signals (SN22) klik langsung
        ├── SynthesisBriefCard.tsx      # Blok 4: Sintesis 30 detik (SN64) + sitasi + Micro-Feedback 1 klik
        └── ReportSkeleton.tsx          # Loading progresif 3 tahap (RPC -> SN22 -> SN64)
```

---

## 5. Spesifikasi Teknis Integrasi Eksternal, Env Vars, & Cache Vercel

### A. Daftar Environment Variables (`.env.example`)

```dotenv
# Wajib untuk query live multi-subnet (hanya di backend / Vercel Project Settings)
DESEARCH_API_KEY=
CHUTES_API_KEY=

# Konfigurasi model SN64 Chutes (mudah ganti jika model utama sedang Cold)
CHUTES_MODEL=google/gemma-4-26B-A4B-it-TEE
CHUTES_FALLBACK_MODEL=deepseek-ai/DeepSeek-V3-0324-TEE

# On-chain RPC gratis Bittensor Mainnet (Finney)
SUBTENSOR_RPC_URL=wss://entrypoint-finney.opentensor.ai:443

# Opsional: Cache persisten produksi di Vercel (Upstash Redis Free Tier)
UPSTASH_REDIS_REST_URL=
UPSTASH_REDIS_REST_TOKEN=

# Opsional: Aktifkan nanti hanya jika upgrade Taostats Power (USD 9/bln)
TAOSTATS_API_KEY=

# Opsional: Slot Subnet #3 di Minggu 3 (SN31 rec4ll / SN53 engy -> bonus +6 poin)
THIRD_SUBNET_PROVIDER=
THIRD_SUBNET_API_KEY=

# Pengaman biaya & rate limit
CACHE_TTL_SECONDS=28800
FORCE_REFRESH_COOLDOWN_SECONDS=3600
```

### B. Kontrak Detail 3 Pipa Data MVP

1. **On-Chain Gratis — `server/providers/onchain-subtensor.ts` (`@polkadot/api`):**
   - **Endpoint:** `wss://entrypoint-finney.opentensor.ai:443`
   - **Timeout & Cleanup Keras:** Maksimal **8 detik** (`Promise.race`). Wajib memanggil `api.disconnect()` di dalam blok `finally` agar koneksi WebSocket tidak menahan eksekusi Vercel Serverless Function.
   - **Data yang Diambil:**
     - Identitas/nama subnet (jika tersedia di chain state; fallback ke `subnet-directory.ts`)
     - Alamat `owner` (coldkey/hotkey) → dipakai membentuk tautan langsung `https://taostats.io/account/${ownerAddress}` dan `https://taostats.io/subnets/${netuid}`
     - Jumlah neuron aktif (`activeNeurons`) vs kapasitas (`maxNeurons`)
     - Total stake/Alpha & porsi emisi subnet (`emissionSharePct`)
     - Konsentrasi emisi Top 3 Miner (`topMinerEmissionSharePct`) dan konsentrasi stake Top 3 Validator (`topValidatorStakeSharePct`)
   - **Graceful Failure:** Jika RPC gagal/timeout atau struktur storage chain berubah pada versi runtime terbaru, catat di `warnings[]` dan kembalikan `onChain: null` — **jangan crash seluruh request**.

2. **Subnet #1 — `server/providers/sn22-desearch.ts` (SN22 Desearch):**
   - **Referensi Resmi:** `https://www.desearch.ai/docs/guide/introduction/desearch-ai` | Console: `https://console.desearch.ai/`
   - **Anggaran & Hemat Kuota (`USD 5` kredit starter):** Maksimal **2–3 panggilan ringan per laporan yang tidak terkena cache**:
     - Query 1 (Web/Docs/GitHub): `Bittensor subnet {netuid} {subnetName} github docs website` (maks 6 hasil)
     - Query 2 (Social/X/Reddit): `Bittensor SN{netuid} OR "subnet {netuid}" {subnetName}` (maks 8 post)
     - Query 3 *(Opsional)*: Extract teks dari 1 URL situs/docs resmi terbaik (potong teks maks **4.000 karakter** sebelum dikirim ke SN64).
   - **Timeout Keras:** **12 detik** (antisipasi p95/p99 latency Desearch).
   - **Sanitasi Wajib:** Hanya terima URL `http://` atau `https://`, deduplikasi URL, potong snippet maks 350 karakter per item.

3. **Subnet #2 — `server/providers/sn64-chutes.ts` (SN64 Chutes):**
   - **Endpoint:** `POST https://llm.chutes.ai/v1/chat/completions` (OpenAI-compatible)
   - **Auth Header:** `Authorization: Bearer ${CHUTES_API_KEY}`
   - **Biaya:** Pay-as-you-go super murah (~`USD 0.04` input / `USD 0.16` output per 1M token pada `google/gemma-4-26B-A4B-it-TEE`).
   - **Anti-Cold-Start & Timeout:** Timeout keras **20 detik**. Jika model utama mengembalikan HTTP `502`/`503`/`504` atau *cold-start timeout*, otomatis 1x fallback ke `CHUTES_FALLBACK_MODEL`.
   - **Grounded-Only Guardrail (Wajib Ditegakkan di Kode):**
     - Prompt meminta output **STRICT JSON** (tanpa markdown wrapper bila memungkinkan; tetap sediakan JSON extractor aman).
     - Validasi output memakai `ChutesSynthesisSchema.safeParse(...)`.
     - **Citation Guard (`citation-guard.test.ts`):** Filter array `citationUrls` agar **HANYA** menyisakan URL yang benar-benar ada di hasil `DesearchEvidenceBundle` (hapus total URL karangan LLM!).

### C. Strategi 3-Tier Cache (Wajib Kompatibel Vercel Serverless!)

- **Aturan Kritis Vercel:** Saat `process.env.VERCEL === "1"`, **DILARANG** menulis ke filesystem (`fs.writeFileSync` akan crash karena read-only).
- **Urutan Pencarian Cache di `GET /api/report?netuid=X`:**
  1. Jika `refresh !== "true"`:
     - **Tier 1 (Upstash Redis REST):** Cek key `taoradar:report:{netuid}` (jika env Upstash diisi).
     - **Tier 2 (In-Memory Map / Local `.cache/` saat dev non-Vercel):** Cek apakah ada entri yang usianya `< CACHE_TTL_SECONDS` (default 8 jam).
     - **Tier 3 (Pre-Warmed Static JSON):** Jika `server/data/prewarmed/sn-{netuid}.json` tersedia, kembalikan instan (`< 200 ms`, `cacheSource: "prewarmed"`).
  2. Jika cache miss **atau** `refresh=true` dan lolos rate-limit (`FORCE_REFRESH_COOLDOWN_SECONDS = 3600`):
     - Jalankan `orchestrator.ts` (paralel `OnChain` + `SN22 Desearch` → lalu `SN64 Chutes`).
     - Simpan hasil ke Upstash Redis (jika aktif) + In-Memory Map (+ `.cache/` jika lokal non-Vercel).
  3. Jika `refresh=true` terkena cooldown/rate-limit:
     - Tetap kembalikan laporan cache yang tersedia dengan `rateLimited: true` + `retryAfterSeconds` (HTTP `200`, tampilkan toast/banner halus — **bukan** halaman error).

---

## 6. Rumus Skor Risiko Deterministik & Transparan (`server/risk-engine.ts`)

Skor risiko **tidak** dikarang bebas oleh LLM. `risk-engine.ts` menghitung skor secara deterministik dari data objektif + klasifikasi bukti SN64, sehingga bisa diuji unit test dan dijelaskan transparan ke user:

- **Base Score:** `50` (netral)
- **Faktor Penambah Risiko (Red Flags):**
  - `topMinerEmissionSharePct > 60` → **`+20`** (*"High miner emission concentration (>60% in top 3)"*)
  - `topValidatorStakeSharePct > 70` → **`+10`** (*"High validator stake concentration (>70% in top 3)"*)
  - `activeNeurons / maxNeurons < 0.2` (bila `maxNeurons > 0`) → **`+10`** (*"Low active neuron participation (<20% capacity)"*)
  - Tidak ada URL GitHub maupun dokumentasi di `officialLinks` SN22 → **`+15`** (*"No public GitHub or docs link verified"*)
  - `teamPubliclyIdentified === false` → **`+10`** (*"Team/founder public background not verified"*)
  - `productVsNarrativeVerdict === "narrative-heavy"` → **`+15`** (*"Evidence leans narrative-heavy over working product"*)
  - `onChain === null` → **`+5`** (*"On-chain metrics temporarily unavailable — verify manually"*)
- **Faktor Pengurang Risiko (Green Flags):**
  - Ditemukan situs resmi + GitHub/docs publik aktif → **`-15`** (*"Public website & technical docs/GitHub verified"*)
  - `productVsNarrativeVerdict === "verified-product"` → **`-15`** (*"Working product/API footprint evidenced"*)
  - `topMinerEmissionSharePct !== undefined && topMinerEmissionSharePct < 35` → **`-10`** (*"Healthy decentralized miner emission distribution"*)
  - `activeNeurons / maxNeurons >= 0.7` → **`-5`** (*"Strong active neuron participation"*)
- **Clamp Akhir (`0..100`) & Label:**
  - `0–34` = **`LOW`**
  - `35–64` = **`MEDIUM`**
  - `65–100` = **`HIGH`**
- Seluruh faktor yang aktif dikembalikan dalam array `scoreBreakdown: RiskFactor[]` agar ditampilkan di Blok 1.

---

## 7. Kontrak API HTTP & Skema Data (`shared/schema.ts`)

### Endpoint HTTP (`/api/*`)

| Method & Path | Query / Body | Response Sukses (`200`) | Error Handling |
| --- | --- | --- | --- |
| `GET /api/subnets` | — | `{ subnets: SubnetDirectoryItem[], prewarmedNetuids: number[] }` | `500` JSON error standar |
| `GET /api/report` | `?netuid=<1..256>&refresh=<true\|false>` | `SubnetDueDiligenceReport` | `400` jika `netuid` invalid; `503` hanya jika **semua** provider gagal total & tak ada cache |
| `POST /api/feedback` | `{ netuid: number, helpful: boolean, note?: string }` | `{ ok: true, counts: { helpful: number, total: number } }` | `400` jika payload tidak lolos Zod |
| `GET /api/health` | — | `{ ok: true, providers: { rpc: true, sn22Configured: boolean, sn64Configured: boolean, redisConfigured: boolean, taostatsConfigured: boolean } }` | Tidak pernah mengembalikan isi API key |

### Skema TypeScript Inti (`shared/schema.ts`)

```typescript
export interface ProviderExecutionMeta {
  id: "subtensor-rpc" | "taostats-api" | "SN22-Desearch" | "SN64-Chutes" | "SN-Third";
  status: "ok" | "cached" | "failed" | "skipped";
  latencyMs: number;
  note?: string;
}

export interface SubnetOnChainMetrics {
  netuid: number;
  subnetName?: string;
  ownerAddress?: string;
  activeNeurons: number;
  maxNeurons: number;
  emissionSharePct?: number;
  totalStakeTao?: number;
  topMinerEmissionSharePct?: number;
  topValidatorStakeSharePct?: number;
  explorerSubnetUrl: string;
  explorerOwnerUrl?: string;
  source: "subtensor-rpc" | "taostats-api";
  fetchedAt: string;
}

export interface EvidenceItem {
  title: string;
  snippet: string;
  url: string;
  sourceType: "web" | "x" | "reddit" | "github" | "docs";
  publishedAt?: string;
}

export interface DesearchEvidenceBundle {
  netuid: number;
  queriesUsed: string[];
  officialLinks: EvidenceItem[];
  socialSignals: EvidenceItem[];
  extractedDocSnippet?: string;
  fetchedAt: string;
}

export interface ChutesSynthesisResult {
  plainSummary: string;
  productVsNarrativeVerdict:
    | "verified-product"
    | "early-stage"
    | "narrative-heavy"
    | "insufficient-data";
  teamPubliclyIdentified: boolean;
  greenFlags: string[];
  redFlags: string[];
  keyRisksBeforeStaking: string[];
  citationUrls: string[];
  modelUsed: string;
}

export interface RiskFactor {
  label: string;
  delta: number;
  reason: string;
}

export interface RiskAssessment {
  score: number; // 0-100 (deterministik dari risk-engine.ts)
  level: "LOW" | "MEDIUM" | "HIGH";
  breakdown: RiskFactor[];
}

export interface SubnetDueDiligenceReport {
  netuid: number;
  subnetName: string;
  generatedAt: string;
  cached: boolean;
  cacheSource: "live" | "redis" | "memory" | "local-file" | "prewarmed";
  rateLimited?: boolean;
  retryAfterSeconds?: number;
  subnetsUsed: string[]; // contoh: ["SN22-Desearch", "SN64-Chutes"]
  providerMeta: ProviderExecutionMeta[];
  warnings: string[];
  risk: RiskAssessment;
  onChain: SubnetOnChainMetrics | null;
  evidence: DesearchEvidenceBundle | null;
  synthesis: ChutesSynthesisResult | null;
}
```

---

## 8. Spesifikasi UI/UX & Edge Cases Wajib (Baseline Siap Dipoles User)

User akan memoles tampilan visual akhir sendiri, sehingga AI wajib membangun **fondasi UI/UX yang bersih, semantik, responsif, dan kebal edge-case**:

1. **Semantic CSS Tokens di `src/index.css`:** Definisikan seluruh warna di `@theme` / `:root` (`--bg-canvas`, `--bg-card`, `--border-subtle`, `--text-primary`, `--text-muted`, `--accent-primary`, `--risk-low`, `--risk-medium`, `--risk-high`) dengan default **Dark Financial Terminal** + angka monospace (`tabular-nums`). Dengan begitu user bisa mengganti tema warna dalam 5 menit tanpa mengubah komponen.
2. **Halaman Utama (Tanpa Login, Tanpa Wajib Connect Wallet, Tanpa Chatbot Gimik):**
   - **Header & `SubnetSelector`:** Input cari NetUID (`1–256`) atau nama subnet + **5 chip *Pre-Warmed* siap klik instan** (`SN64 Chutes`, `SN22 Desearch`, `SN50 Synth`, `SN8 Vanta`, `SN4 Targon`).
   - **`PipelineStatusBar`:** Menampilkan badge subnet aktif yang menyusun laporan (`SN22 Desearch`, `SN64 Chutes`, `Subtensor RPC`), latency ms, usia cache, dan tombol `Refresh Live` (menghormati cooldown).
   - **4 Blok Laporan (Grid Responsif 2 kolom desktop, 1 kolom mobile):**
     - **Blok 1 (`VerdictCard`):** Nama + NetUID, Skor Risiko `0–100` (`LOW`/`MEDIUM`/`HIGH`), breakdown faktor skor yang bisa dilihat, serta daftar *Green Flags* & *Red Flags*.
     - **Blok 2 (`OnChainHealthCard`):** Total stake/Alpha, emisi, neuron aktif vs kapasitas, konsentrasi Top 3 Miner & Top 3 Validator, alamat *owner* (dipendekkan + tombol *Copy* 1 klik), dan tombol langsung **`Inspect Owner Tx on Taostats ↗`**.
     - **Blok 3 (`EvidenceProofCard`):** Tautan resmi (Website, GitHub, Docs) + sinyal komunitas X/Reddit dengan **link eksternal `target="_blank" rel="noopener noreferrer"`**.
     - **Blok 4 (`SynthesisBriefCard`):** Ringkasan 30 detik bahasa manusia, status *Real Product vs Narrative*, risiko utama sebelum staking, sitasi URL terverifikasi, dan footer **Micro-Feedback 1 klik** (`Helpful? [Yes] [Missing something]`).
3. **Semua State Wajib Ditangani Rapi:**
   - **Loading (`ReportSkeleton`):** Indikator progres 3 tahap (`Subtensor RPC` → `SN22 Desearch` → `SN64 Chutes`) agar user paham proses multi-subnet sedang berjalan.
   - **Partial Failure:** Banner peringatan halus jika 1 provider gagal (misal RPC timeout), 3 blok lainnya tetap tampil utuh.
   - **Worst-Case Data Safety:** Nama subnet panjang (`truncate`/`break-words`), alamat SS58 panjang, array `socialSignals` kosong, nilai `null`/`undefined` → tampilkan label jujur `"Unavailable"` / `"No public evidence found"`, nol overflow horizontal di mobile (`375px`) maupun desktop (`1440px`).
   - **Anti Blank Screen:** `index.html` menyertakan inline dark canvas + fallback teks; `main.tsx` membungkus `<App />` dengan `<AppErrorBoundary>` + listener `vite:preloadError` (cooldown `sessionStorage` 60 detik).

---

## 9. Urutan Sprint & Kriteria Selesai (*Definition of Done*)

### Sprint 1 — Inisialisasi Proyek & 3 Pipa Data End-to-End (Target: 11–13 Des)
- [ ] Scaffold folder `bittensor-dd-radar/` lengkap sesuai Struktur Direktori Section 4 (`bun install` bersih).
- [ ] Implementasi `shared/schema.ts`, `server/risk-engine.ts`, `server/cache.ts`, `server/rate-limit.ts`, dan 3 provider (`onchain-subtensor.ts`, `sn22-desearch.ts`, `sn64-chutes.ts`) + stub modular `onchain-taostats.ts` & `sn-third-optional.ts`.
- [ ] Implementasi `scripts/smoke-test-pipeline.ts` dan verifikasi sukses menarik 1 laporan JSON lengkap (`SN64`) secara live memakai `.env` lokal user.
- [ ] Unit test (`bun test`) lulus 100% untuk `risk-engine`, `cache`, dan `citation-guard`.

### Sprint 2 — UI 4 Blok, Pre-Warmed Cache, & Deploy Vercel (Target Checkpoint #2: <= 22 Des)
- [ ] Implementasi seluruh komponen React (`src/components/*`) + `server/dev-server.ts` + Vercel entrypoints (`api/*.ts`, `vercel.json`).
- [ ] Generate 5 file `server/data/prewarmed/sn-*.json` (`SN64`, `SN22`, `SN50`, `SN8`, `SN4`) memakai `scripts/warm-cache.ts`.
- [ ] Verifikasi lokal: `bun test`, `bun run build` (`tsc -b && vite build`), dan Browser QA (`playwright-cli` di `http://localhost:5173/`, `0` console errors, uji desktop & mobile, uji partial/null state).
- [ ] Deploy live ke **Vercel** dan verifikasi semua endpoint `/api/*` di produksi berjalan tanpa error filesystem.

### Sprint 3 — Validasi 3–10 Staker Asli & Upgrade Subnet #3 (Target: 23 Des – 3 Jan)
- [ ] Bagikan URL live Vercel ke **3–10 staker dTAO asli** (Discord/X Bittensor); catat di tabel (user, NetUID dicek, feedback utama, pemakaian ulang).
- [ ] Perbaiki 1–2 keluhan paling berulang *(jika >=2–3 staker meminta histori transaksi owner otomatis, baru pertimbangkan aktifkan `TAOSTATS_API_KEY` 1 bulan `USD 9`)*.
- [ ] Aktifkan **Subnet #3** di `server/providers/sn-third-optional.ts` (misal **SN31 rec4ll** atau **SN53 engy**) sehingga skor bonus Multi-Subnet naik dari `+3` menjadi **`+6` poin**.

### Sprint 4 — Final Polish, Video Demo, & Submission HackQuest (Target: 4 – 11 Jan 2027)
- [ ] Inisialisasi Git repo mandiri di `bittensor-dd-radar/`, pastikan `.env` tidak pernah ter-commit, push ke GitHub publik dengan `README.md` rapi (arsitektur, setup, *fresh build disclosure*).
- [ ] Rekam **Video Demo 2–3 menit** menunjukkan live multi-subnet query + skor risiko transparan.
- [ ] Susun **Short Pitch / GTM Summary (5–7 slide)** berisi: 1 Kalimat ICP + Arsitektur Multi-Subnet + **Data Uji Coba User Asli (Sprint 3)** + Roadmap komersialisasi.
- [ ] Submit final di HackQuest paling lambat **11 Januari 2027** (batas resmi 12 Jan 2027, 22:59 WIB) & promosikan ke komunitas Bittensor untuk peluang **Community Prize `USD 100`**.

---

## 10. Perintah Verifikasi Wajib Sebelum Klaim Selesai (di Setiap Sprint)

```powershell
# Jalankan di dalam folder bittensor-dd-radar/
bun test
bun run build
# Saat menguji live pipeline dengan .env lokal (hanya jika API key sudah diisi user):
bun run smoke 64
```
