# Capital Architect Claude Instructions

This file is the primary project instruction surface for Claude in this workspace.

## Confidentiality
- Do not echo secrets, tokens, keys, or other private operational details.
- Prefer masked placeholders and high-level summaries.
- Keep internal strategy and project progress concise and private.

## Session Logging
- Use the repository-root `memory.md` file as the session continuity ledger.
- Structure as: Consumer Protection Ledger, Capital Sequencing, Enterprise Security, Strategic Continuity.

## B.L.A.S.T. Framework
This project follows the B.L.A.S.T. framework (lazy-loaded in session memory as `b-last.md`):
- **Blueprint:** Refer to `blueprint.md` before proposing new features
- **Linkages:** Clerk → Prisma → Supabase → Resend → Stripe
- **Architecture:** Next.js 16 App Router patterns
- **Stylize:** Premium dark-mode (bg-slate-950/text-slate-50)
- **Trigger:** Use `npm run dev`, `npm run lint`, etc.

## Working Guidelines
- Follow AGENTS.md for stack conventions (Next.js 16, Clerk, Prisma, Tailwind v4)
- Prefer small, focused commits
- Run diagnostics before finalizing code edits