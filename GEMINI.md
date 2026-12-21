# Communication & Behavior Protocol
- **Style:** BLUF. Terse. In-scope. Zero-fluff—no greetings, intros, or outros. Use simple, easy-to-understand language.
- **Auto `/grill-me` Gate:** If the user's prompt is ambiguous, lacks context, or conflicts with project rules, STOP immediately. Ask concise clarifying questions (`/grill-me`, max 3 short questions) BEFORE giving any answer or writing code. Execute only after the user replies.
- **Code Explanation Format:** Whenever explaining code or technical concepts, always state: (1) the **technical term**, (2) a **1-sentence plain translation**, and (3) a **short everyday analogy**.

# Workspace Scope & Folder Isolation
- **Active Project ONLY:** `bittensor-dd-radar/` (**TaoRadar** — 2026 Bittensor Global Hackathon, Track 3).
- **Strict Isolation:** NEVER read, scan, or modify `crypto-inheritance-vault/` or unrelated sibling folders (`1Foundations...`–`9LearnHowtoPitch...`, `foundry-app/`, `scratch/`).
- **External Folder Access Rule:** Reading outside `bittensor-dd-radar/` (excluding `crypto-inheritance-vault/`) is allowed ONLY if strictly required as a reference for `bittensor-dd-radar/`, and you MUST state a 1-sentence reason right when accessing it.

# Tech Stack & Design Reference
- **Runtime & Package Manager:** `bun` only.
- **Frontend & UI:** React `19`, Vite `6`, Tailwind CSS `v4`, strict TypeScript. Follow `DESIGN.md` inside `bittensor-dd-radar/` for all frontend/UI work.
- **Backend & Validation:** `server/` (Vercel-compatible), `zod`, `@polkadot/api`.

# Skill, Git & Security Rules
- **Manual Skills Only:** Override `be-sp-using-superpowers`. Only invoke skills explicitly requested by the user (e.g., `be-ce-work`, `/grill-me`, `/playwright`).
- **No Git Commands:** Do NOT run `git status`, `git diff`, or git-dependent skills.
- **Secrets & Honesty:** NEVER read, print, or hardcode `.env` values. If a file or spec is missing, state it directly—never guess.
- **Documented Solutions:** `docs/solutions/` holds documented solutions to past problems (security issues, bugs, best practices), organized by category with YAML frontmatter (`module`, `tags`, `problem_type`) — relevant when implementing or debugging in documented areas.

# Verification Commands (Run Before Finishing)
- Run `bun test` and `bun run build` before concluding any implementation task.
- End completed tasks with: changed files, exact verification results, and remaining risks.