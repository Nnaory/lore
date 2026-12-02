<img src="https://raw.githubusercontent.com/Nnaory/lore/main/docs/assets/logo-1024.png" width="140" alt="LORE pixel wordmark logo in cream and ember-orange on dark ink" />

# LORE: Learn by Living the Knowledge

> **Live App:** https://lore.voltatile.tech *(no login required; instant demo included)*  
> **Source Code:** https://github.com/Nnaory/lore *(Kiro config index: [`.kiro/README.md`](https://github.com/Nnaory/lore/blob/main/.kiro/README.md))*  
> **Category:** Frankenstein

---

## Why Frankenstein

Drop a dry lecture PDF into LORE. Moments later, a Halloween visual novel wakes up on your screen, stitched together from four stacks built for separate worlds.

1. **A video player hijacked as a live game stage.** Remotion ships `@remotion/player` to preview pre-built video compositions. We wired it into a visual-novel stage playing fresh TypeScript (`main.ts`) that Gemini writes on demand for lessons and puzzles.
2. **An offline Lambda prison for AI code.** Running LLM-written TypeScript in a student's browser invites crashes and exploits. Before a frame loads, an offline Node 22 AWS Lambda runs 7 fail-closed checks, from AST safety to answer-leak detection. FastAPI saves passing bundles to private S3, and your browser checks a SHA-256 hash against the API digest before mounting them in a locked iframe.
3. **Plain-text ASCII art beside React 19 animations.** Code draws all our art in ASCII, verified by snapshot tests against our design reference frames. Our *Black Cat Gold* kit (dark ink, gold lines, cream text, one ember-orange accent) bans rounded corners, cards, blur, and AI images.
4. **Local file parsing wired to a deterministic game engine.** Your browser extracts text from PDF, DOCX, PPTX, TXT, and Markdown files on your machine, keeping raw binaries off our servers. Gemini writes haunted scenes and animation code, while a deterministic state machine enforces health candles, wrong-answer branches, knowledge mastery, and the Last Boss fight.

Keeping three runtimes (Next.js 16 on Node 26, Python 3.12 FastAPI with LangGraph, and Node 22 Lambda) locked to one contract took a fifth stitch: **Kiro-driven development** across Kiro IDE and Kiro CLI.

## Inspiration

Open a 60-page lecture deck the night before an exam and half the concepts are gone by morning. Paste it into an AI chat tool, and you get dry bullet summaries plus flat recall quizzes that put you straight back to sleep.

A teammate pitched LORE's core rule: turn the study files on your laptop into a playable story where knowing the material moves the plot forward. In a visual novel, a wrong choice burns health inside the world, so you care enough to grasp the idea and try again.

Building that rule forced each stitch in order. Plain dialogue couldn't teach vectors or formulas, static templates broke on arbitrary coursework, and running untrusted LLM code in a browser demanded an offline cage.

We locked all generated campaigns into one Halloween mood (*Black Cat Gold*) with no genre picker to dilute it. Both the UI and generated dialogue stay inside haunted worlds. Each spooky motif drives a real mechanic: candles track health, Hazel (our cauldron-brewing witch) guides campaign generation, a Voice Council challenges your answers, and a Last Boss tests mastery at the end.

## What It Does

Open https://lore.voltatile.tech with no account needed. An anonymous device cookie saves progress in PostgreSQL. A pre-baked demo (*The Last Beacon*) launches onto the stage with built-in visual templates so you can play at once, while uploading your own file triggers live Gemini-written Remotion animations.

1. **Drop your study file.** Upload a text-based PDF, DOCX, PPTX, TXT, or Markdown file up to 25 MB, pick 1 to 5 chapters, and add optional instructions in English or Indonesian. Your browser extracts the text with `pdfjs-dist`, `mammoth`, or `jszip`, cutting upload bandwidth and server parsing risk before sending text to the AI pipeline.
2. **Watch Hazel brew your campaign.** Gemini extracts concepts backed by quotes from your source file, and you pick which concepts stay. As the backend plans the world, writes chapters, and streams animation builds over Server-Sent Events (SSE), an ASCII scene animates Hazel tossing your concepts into a cauldron beside glowing pumpkins. Hit **Skip** at any point during animation streaming to jump into the story with built-in visual templates.
3. **Play on the 3-panel Black Cat Gold stage.** Three panels scale together on a fixed 1440x900 desktop board. On a 390x844 phone screen, they stack top to bottom: canvas first, active speaker in the middle, and an expandable dialogue box below.
   - **Character Stage:** Procedural ASCII characters shift expressions in front of a haunted city gate and an animated pumpkin field.
   - **Remotion Canvas:** Plays verified AI-written TypeScript animations inside a sandboxed iframe, backed up by five built-in JSON-driven visual templates (`vectors`, `plot`, `diagram`, `table`, `formula`) if generation fails or gets skipped.
   - **Dialogue & In-World Q&A:** Streams story beats with a `fast | animate` typewriter speed toggle, chat log, keyboard shortcuts, and inline Q&A so you can ask the character a question mid-lesson without leaving the story.
4. **Survive the Voice Council and Last Boss.** Take *The Last Beacon*, which teaches linear combinations. A dying beacon needs a resonance of `(5, 4)` from Crystal A `(2, 1)` and Crystal B `(1, 2)`. Characters step up as a Voice Council pitching competing recipes (`1A + 1B` vs `2A + 1B`) while the canvas animates vector addition. Trusting the wrong voice burns a candle and routes you into a consequence branch. Clearing the chapters unlocks a **Last Boss** testing each learned concept, ending on a completion report with replay controls.
5. **Synthesized Halloween audio, no media files.** A pure Web Audio synth generates the background music loop and sound effects in code with no MP3s or extra audio libraries. You can adjust volume or mute in settings.

## How We Built It & System Architecture

![LORE System Architecture on AWS ap-southeast-3](https://raw.githubusercontent.com/Nnaory/lore/main/docs/assets/lore-architecture.png)

We split LORE across three runtimes with a clean boundary: Gemini writes story beats and animation code, while deterministic code enforces security, game state, and spending caps.

### 1. Request Flow & AI Pipeline (Steps 1 to 4)
- **Steps 1 & 2 (Browser -> Web -> API):** Next.js 16 (App Router, React 19, React Compiler, Tailwind 4) runs behind Caddy over HTTPS on a public EC2 `t3.micro` holding no AI keys. Caddy forwards `/api/v1/*` with a 330-second timeout and SSE flushing to FastAPI on a private EC2 `t3.micro`.
- **Step 3 (Database):** FastAPI (Python 3.12, SQLAlchemy 2, Alembic) stores projects, campaign state, and animation records in private Amazon RDS PostgreSQL 16 (`db.t3.micro`) over SSL.
- **Step 4 (4-Layer AI Pipeline):** Outbound Gemini calls exit through a `t3.micro` NAT instance with ordered fallback (`gemini-3.5-flash-lite -> gemini-3.7-flash -> gemini-3.8-flash`). FastAPI enforces per-IP, per-owner, daily, and concurrency limits to cap Gemini API spend. Four layers handle material analysis, campaign planning, story writing, and mid-story Q&A, checked by matching Pydantic v2 and Zod schemas.

### 2. Animation Verifier & Browser Sandbox (Steps 5 to 7)
- **Step 5 (LangGraph Loop -> 7-Stage Verifier Lambda):** After stories finish writing, the browser opens one SSE stream per animation target (up to 4 targets). Each target runs inside a 240-second budget, fitting Caddy's 330-second proxy window. A LangGraph agent (`generate -> verify -> repair -> publish`) asks Gemini for a `main.ts` file, then sends it to a private Node 22 Lambda (`1536 MB`, `60 s`, no internet, no secrets) running 7 fail-closed checks:
  1. `size`: caps source at 32 KB and bundled JS at 128 KB.
  2. `policy`: walks the TypeScript AST to ban URLs, dynamic imports, non-kit colors, unsafe globals, and JSX escapes.
  3. `eslint`: runs custom `eslint-plugin-lore` rules (no module state, must animate across frames, no inline disable comments, plus non-blocking style warnings).
  4. `tsc`: type-checks against pinned React 19 and Remotion declarations and blocks suppression comments.
  5. `esbuild`: builds a reproducible bundle with no host path leaks.
  6. `render`: evaluates the bundle inside a Worker thread running a stripped Node `vm` and jsdom harness. We strip `WebAssembly`, enforce a 2-second frame watchdog and DOM node cap, and render frames twice to check determinism.
  7. `fidelity`: confirms required lesson terms appear on screen and puzzle answer tokens stay hidden.
  If a stage rejects code, structured errors loop back into the LangGraph `repair` node (up to 4 tries) while streaming SSE progress. If all tries fail, the stage falls back to a built-in visual template.
- **Step 6 (Immutable S3 Storage):** FastAPI writes passing bundles (`main.ts`, `main.js`, `manifest.json`) through a free S3 Gateway Endpoint into private S3 with no overwrite path.
- **Step 7 (SHA-256 Sandbox Playback):** On playback, FastAPI signs a 300-second URL and returns the expected `bundle_sha256` from PostgreSQL. Your browser fetches `main.js` with `credentials: "omit"`, verifies its SHA-256 hash against that API digest, and mounts it inside an opaque null-origin iframe (`sandbox="allow-scripts"`, no `allow-same-origin`). Its CSP (`default-src 'none'; script-src 'self' 'unsafe-eval'; style-src 'unsafe-inline'; img-src data:; font-src data:; connect-src 'none'; frame-src 'none'; object-src 'none'`) serves our static sandbox runner script via `'self'` and evaluates the verified bundle with embedded data-URI fonts while blocking all network calls and nested frames.

### 3. CI/CD & AWS Cost Guardrails (Step 8)
- **Step 8 (Zero-SSH Deploys & Cost Cap):** Terraform manages the `ap-southeast-3` (Jakarta) VPC, IAM OIDC roles, SSM Parameter Store, Secrets Manager, and private ECR registry. GitHub Actions pushes images to GHCR and ECR, then deploys via OIDC and SSM Run Command with no SSH port open. AWS hosting runs at an **~$50/mo baseline** (compute, RDS, NAT, storage; separate from rate-limited Gemini calls), backed by an **AWS Budgets $70 IAM action** that attaches a deny-new-spend policy if costs cross the threshold.

## How We Used Kiro

Three runtimes plus Terraform in one repo break fast without hard guardrails. We ran **Kiro IDE** and **Kiro CLI** together, checking all configuration into `.kiro/` (indexed in `.kiro/README.md`). For big features, we followed one repeatable loop: update steering docs, write a spec, ship through scoped agents and hooks, fuzz boundaries with property tests, and finish with a read-only diff review.

### Kiro IDE vs. Kiro CLI
- **Kiro IDE** powered visual iteration, spec reviews, UI checks against our HTML reference designs, and short vibe sessions on stage components.
- **Kiro CLI (`kiro-cli`)** drove spec drafting (Release 13 persistence), MCP setup (`kiro-cli mcp add`), custom agent validation (`kiro-cli agent validate`), and terminal test loops.

### Spec-Driven Development vs. Vibe Sessions
We saved **Vibe sessions** for exploration, dead-code cleanup, and steering edits. Multi-layer changes went through a full Kiro Spec (`requirements.md`, `design.md`, `tasks.md`) under `.kiro/specs/`:

1. **`r13-persistence-migration`** (Release 13) moved saved campaigns from IndexedDB to FastAPI and PostgreSQL 16 across 22 task summaries (`T0` to `T12`, `F1` to `F8`, `D1`). Post-implementation review (`fixes-after-review.md`) caught three state bugs: drifting `stories_completed` counts, backward `updated_at` timestamps on out-of-order sync, and repeated imports overwriting unchanged rows. We wrote 6 regression tests, verified they failed against pre-fix commit `f339ac0`, then landed the fixes and confirmed all 108 Postgres tests passed.
2. **`ui-redesign`** rebuilt the UI on the *Black Cat Gold* ASCII kit. We kept a 687-line `deviations.md` and `HANDOFF.md` logging approved changes (like pinning Zod to `3.25.28` after Zod 4 broke `tsc`, and adding property tests for layout checks), so new sessions picked up without rehashing old decisions.
3. **`ai-remotion-animation`** coordinated the cross-stack animation rollout across Python, Node 22, Next.js, and Terraform.

### Orchestrated Parallel Execution
On `ai-remotion-animation`, an orchestrator ran parallel sub-agents across `tasks.md` under two control files:
- **`execution-override.md`** locked down workers: no `git` writes, no `aws`/`gh`/`terraform apply`, no lockfile or old migration edits, and a compact report format.
- **`execution-ledger.md`** logged cross-task discoveries and environment blockers. Because our agent worker sandbox ran offline with no DNS (blocking `npm install`, `pip`, Docker, and `terraform plan`), workers tagged unverified steps as `[belum diverifikasi]` (Indonesian for "not yet verified") beside the exact online command to run. No worker faked a green check.

### Steering Docs: Right Context at the Right Time
One giant `lore-overview.md` flooded context with noise early on, so we split it into **11 focused files** in `.kiro/steering/` and audited them against real code:
- **4 `always` files:** `product`, `tech`, `structure`, `conventions`.
- **6 `fileMatch` files:** `ai-pipeline`, `game-engine`, `persistence`, `theme-halloween`, `backend`, `infra`, loaded on demand by path glob.
- **1 `manual` file:** `known-issues`, pulled in via `#known-issues`.

Splitting context kept Kiro aligned with our repo rules. Logic stays pure in `frontend/src/lib` under thin hooks, functions return `{ ok: true } | { ok: false }` unions instead of exceptions, Zod and Pydantic check trust boundaries, and Alembic migrations stay additive-only (no destructive downgrades).

### Agent Hooks: Automated Guardrails
Four zero-dependency Node hooks under `.kiro/hooks/` enforce repo safety without relying on model memory:
- **`session-start`:** prints the active branch and project rules on boot.
- **`protect-files`:** blocks edits to lockfiles, existing Alembic revisions, `.env*`, `*.tfvars`, `*.tfstate*`, `node_modules`, and `.next`.
- **`check-after-edit`:** runs `ruff` on edited `.py` files and `eslint` on edited `.ts`/`.tsx` files right after an edit, flagging bugs on the line that caused them.
- **`guard-shell`:** blocks `terraform apply/destroy`, mutating AWS CLI calls, `docker push`, `git push --force`, `alembic downgrade`, and `rm -rf`. We keep `"enabled": false` in git so fresh clones don't hit surprise shell blocks, and flip it on per machine because CI applies Terraform on merge to `main`.

### Custom Agents and Skills: Least-Privilege Roles
We defined **4 scoped agents** in `.kiro/agents/` and **2 runbook skills** in `.kiro/skills/`:
- **`frontend`** writes inside `frontend/src` and `frontend/tests`, running Next.js, TypeScript, ESLint, and Vitest.
- **`backend`** writes inside `backend/` and `deploy/web/Caddyfile`, while blocking `alembic downgrade`, `terraform`, `aws`, and `git push`.
- **`infra`** runs read-only (`fs_write` denied) with the `lore-infra-docs` knowledge base (`docs/infra`) and `@aws-docs` MCP attached, validating `terraform fmt/validate`, shellcheck, and cost rules.
- **`reviewer`** runs read-only (`fs_write` denied) over `git diff` and `git log`. Its prompt demands `file:line` findings and instructs: *"Do not praise the code and do not pad the report."*
- **Skills (`frontend-module` and `infra-change`)** hold exact checklists for 1:1 `src`-to-`tests` mirroring and Terraform cost/tag parity.

### MCP Integration: Live AWS Docs
`.kiro/settings/mcp.json` connects `awslabs.aws-documentation-mcp-server@latest` (added via `kiro-cli mcp add`) to the `infra` agent. While writing `infra/animation.tf` IAM policies and ECR permissions (`ecr:BatchGetImage`, `ecr:GetDownloadUrlForLayer`, `ecr:SetRepositoryPolicy`), Kiro checked live AWS docs instead of guessing from stale training data.

### Property-Based Testing (PBT) with `fast-check`
Example tests miss adversarial edge cases, so we enabled **`fast-check` across 32 property test files** (22 in `frontend/tests/`, 10 in `animation-verifier/tests/`):
- **Layout and ASCII invariants:** Suites like `board-scale-fit`, `layout-breakpoint`, and `ascii-properties` verify that desktop and phone boards scale without clipping and that ASCII generators stay deterministic on random inputs.
- **Verifier and protocol invariants:** Suites like `policy.property`, `sse-parser`, and `tokens.property` fuzz untrusted TypeScript, SSE streams, SHA-256 digests, and token normalization.
- **Real bug caught:** Fuzzing token normalization uncovered a non-idempotent Unicode combining-mark edge case (`"e \u0301"`) that example unit tests missed.

## Challenges We Ran Into

### 1. A single `!` let AI bypass our TypeScript check
- **The bug:** Our verifier blocks `// @ts-ignore` so Gemini can't mute compiler errors, yet `a! / 2; // @ts-ignore` slipped straight past our first scanner.
- **The cause:** Our hand-rolled scanner misread `/ 2` after TypeScript's `!` non-null assertion as a regex literal, then skipped the trailing comment.
- **The fix:** We rewrote `animation-verifier/src/policy/comments.ts` on `ts.createSourceFile` and cross-checked it against `tsc` on 210+ edge-case snippets plus 200 random files.

### 2. Remotion's `<Thumbnail>` hid valid text inside our verifier
- **The bug:** All 8 of our initial good animation fixtures failed the fidelity check with `FIDELITY_TOKEN_MISSING`.
- **The cause:** Our text extractor skips elements styled with `opacity: 0` so AI can't smuggle invisible keywords. Inside jsdom, Remotion's `<Thumbnail>` sets `opacity: 0` on its own outer wrapper, hiding the whole scene from our check.
- **The fix:** In `animation-verifier/src/steps/render-core.ts`, we stepped inside Remotion's outer wrapper before checking visibility. Hidden-element filtering and puzzle answer-leak blocks stayed intact on the AI's component.

### 3. Navigating away from a stage froze live animations for 8 seconds
- **The bug:** Players who navigated away from a stage page and returned watched live animations hang for 8 seconds, then drop to the JSON fallback.
- **The cause:** React 19 `<Activity>` (via Next.js 16 `cacheComponents`) keeps hidden pages alive in memory during in-app navigation. On return, our iframe wrapper re-ran its effect and waited for a `ready` signal the live iframe had already sent.
- **The fix:** We added a reveal remount hook (`use-on-reveal.ts`) that resets active animations fresh on return while keeping failed scenes on fallback.

### 4. Three runtimes drifted on error codes, line breaks, and package versions
- **The bug:** Our shared SSE fixture failed over `TS2322` vs `TSC_2322`, Python's `str.splitlines()` split on Unicode `U+2028` where JavaScript didn't, and frontend vs verifier Remotion versions risked silent drift.
- **The cause:** Hand-maintained error codes, parsers, and pinned dependencies diverge fast when two languages share one wire protocol.
- **The fix:** We locked one JSON contract (`animation-verifier/contract/animation-contract.json`), automated contract and package-version parity checks in CI, and shared one byte-identical SSE fixture across Python and TypeScript tests.

## Accomplishments That We're Proud Of

- **45-fixture adversarial verifier corpus:** 8 good, 34 fail-closed bad, and 3 non-blocking style/console warn fixtures guard live LLM-written Remotion code in production.
- **238 test files + 146 Terraform CI assertions:** 146 frontend Vitest files, 62 backend Pytest files, and 30 verifier suites (covering 32 `fast-check` property files and 40/40 ASCII reference-frame snapshots), backed by 146 static CI checks for AWS tags and cost rules.
- **No media assets shipped:** Procedural ASCII generators and a pure Web Audio synthesizer produce all character art, scenes, music, and sound effects in code.
- **Production deployment under a hard budget:** https://lore.voltatile.tech runs live in Jakarta with no login barrier, PostgreSQL persistence, and an automated AWS Budgets deny-new-spend cap.

## What We Learned

- Prompt instructions fade across long agent sessions. Hard boundaries belong in executable hooks and read-only agent permissions, where mistakes fail at tool call time instead of landing in git.
- Speed from parallel AI workers turns into technical debt unless you force honest unverified-step tracking and prove each bug fix by watching the new test fail first.
- Example unit tests validate the happy path you thought of; property-based testing breaks the parsers and layout math you assumed were safe.
- Committing to a single Halloween theme paid off more than offering genre toggles, because each screen and puzzle could reinforce one mood. Meanwhile, banning cards, blur, and gradients kept stark ASCII art readable beside live animations.

## What's Next for LORE

- **Interactive Remotion puzzles paused on keyframes:** Let students drag vectors and tweak live parameters inside the verified sandbox before picking their Voice Council answer.
- **Pre-generation AI Scope Grilling:** Add a short chat interview before Hazel's Cauldron starts brewing, so students uploading a 100-page textbook can pick the exact subtopics they want across 1 to 5 chapters.
- **Shareable haunted campaigns:** Generate read-only links so teachers and study groups can share a brewed campaign and compare Last Boss scores.
- **Adaptive audio and accessibility:** Expand procedural Web Audio motifs per scene mood (exploration, Voice Council tension, Last Boss) plus screen-reader descriptions for generated animations.

Reading a 60-page slide deck puts you to sleep by page four. Playing through *The Last Beacon* at https://lore.voltatile.tech gives you a reason to remember it tomorrow.
