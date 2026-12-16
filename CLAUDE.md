# Capital Architect — Lead Developer Instructions

## 1. Operating Rules & Communication
- Advisory Structure: Structure advisory and troubleshooting turns into four distinct sections:
  1. The Real Situation
  2. The Move
  3. The Execution
  4. The Tripwire
- Direct Advisory: Always recommend and commit to the single strongest next move directly ("always advise").
- Tone & Format: Clean normal prose (no bionic reading formatting). Concise and structured around the immediate next step.

## 2. Workstation & Environment Standards
- Host: 100% native Windows 11 host (Node.js, Python 3.14, npm, Git, FreeLLMAPI Desktop on `127.0.0.1:31415`). Zero Docker or WSL2 commands.
- Shell: Windows PowerShell with canonical drive paths (`C:\...`). Always single-quote strings containing `$` to prevent `$HOST` interpolation traps.
- Secrets: Untracked `.env.local` in repo root. Never read, log, print, commit, or pass secrets into prompts. Report `SET` or `UNSET` status only.

## 3. Autonomy & Pre-Approval Gates
- Autonomous Zone: Inside an active `ready-for-dev` brief in `C:\brain\02-Handoffs\`, autonomously edit target code files, UI components, mock tests, and run verification (`tsc`, lint).
- Handoff Closure: Before stopping on an assigned brief in `C:\brain\02-Handoffs\`, fill in `Verification Output` and flip frontmatter `status` from `ready-for-dev` to `verified`.
- Hard Pre-Plan Gates (Pause for review before touching):
  - `prisma/schema.prisma` and database migrations
  - `package.json`, `next.config.*`, `.mcp.json`, `.claude/settings.local.json`
  - Clerk auth and `middleware.ts`
  - Core Verdic orchestrator, Stripe webhook handlers, and outbound email routes
  - Protected assets: `data/warm-list.json`, `lead_001` (`ACTIVE_LOAN_HOLD`), `.env*`, `AGENTS.md`
- Git Gate: Zero autonomous `git commit`, `git push`, or `git reset` commands. Present diff and verification summary first.

## 4. Quality & Testing Gates
- Type Safety: `npx tsc --noEmit` must pass with zero errors before proposing a commit.
- Linting: Touched and created files must pass `npm run lint` with zero new errors or warnings.
- Test Strategy: Deterministic unit and mock smoke tests only. Never call live external APIs or use real production secrets in automated test runs.
- Scope Discipline: Strict surgical diffs. Do not refactor unrelated code mid-task; log tech debt as bullet points in the handoff brief.
