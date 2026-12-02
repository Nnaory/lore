<img src="https://raw.githubusercontent.com/Nnaory/lore/main/docs/assets/logo-1024.png" width="140" alt="LORE pixel wordmark logo in cream and ember-orange on dark ink" />

# LORE: Learn by Living the Knowledge

> **Live App:** https://lore.voltatile.tech *(no login required; includes an instant demo)*  
> **Source Code:** https://github.com/Nnaory/lore *(Kiro config index: [`.kiro/README.md`](https://github.com/Nnaory/lore/blob/main/.kiro/README.md))*  
> **Category:** Frankenstein

---

## Why Frankenstein

Drop a lecture PDF into LORE, and the app stitches four unrelated stacks into one playable Halloween campaign.

1. **A video renderer hijacked as a live game stage.** Remotion exists to export MP4 files inside a build pipeline. We turned `@remotion/player` into the visual stage of a browser visual novel, then wired Gemini to write fresh TypeScript Remotion code (`main.ts`) on the fly for lessons and puzzles.
2. **A zero-egress Lambda prison for AI-written code.** Running LLM-generated TypeScript in a student's browser invites crashes and injection bugs. Before an animation reaches the screen, an AWS Lambda container running Node 22 with no outbound internet runs a 7-stage check (size, AST policy, ESLint, `tsc`, esbuild, a `vm` + jsdom render pass, and token fidelity so puzzle animations don't leak the answer). FastAPI uploads passing bundles to private S3, and your browser verifies a SHA-256 hash before mounting them inside an opaque-origin sandboxed iframe.
3. **Procedural ASCII art beside a modern animation canvas.** Deterministic ASCII generators draw the characters, haunted city gates, burning candles, Hazel's Cauldron, the Voice Council, and the animated pumpkin field, verified against 40/40 golden parity tests. Our *Black Cat Gold* kit (near-black ink, gold lines, cream text, one ember-orange accent) bans rounded corners, cards, blur, and AI images, placing stark terminal art right beside live React 19 animations.
4. **Browser document parsing wired to a deterministic game engine.** Your browser extracts text from PDF, DOCX, PPTX, TXT, and Markdown files on your device, keeping raw binary uploads off our servers. Gemini writes haunted story beats and animation code, while a deterministic state machine enforces health points, branching wrong-answer consequences, knowledge mastery, and the Last Boss fight.

Keeping three runtimes (Next.js 16 on Node 26, Python 3.12 FastAPI with LangGraph, and a Node 22 Lambda verifier) in sync took a fifth stitch: **Kiro-driven development** across Kiro IDE and Kiro CLI, backed by 3 specs, 11 steering docs, 4 hooks, 4 scoped custom agents, and 32 property-based test suites.

## Inspiration

You open a 60-page lecture deck the night before an exam. You read through the slides, but half the concepts vanish by morning. You paste the notes into an AI chat tool, and it hands back summary bullets and flat multiple-choice recall questions that put you to sleep.

A teammate pitched the spark behind LORE: take the study files sitting on a student's laptop and turn them into a playable story where understanding a concept unlocks the path forward. In a visual novel, a wrong choice costs health inside the plot, so you care enough to understand the idea and try again.

Building that idea forced each Frankenstein stitch into the architecture. Plain dialogue couldn't teach vectors, plots, or formulas, so we strapped Remotion onto the stage. Static templates broke on arbitrary coursework, pushing us to let Gemini generate custom TypeScript scenes through LangGraph, which in turn forced us to build the Lambda verifier and iframe sandbox to contain untrusted code.

We locked all generated campaigns into one Halloween mood (*Black Cat Gold*) with no genre picker to dilute it: candles measure your health, Hazel the witch brews your campaign in a cauldron during generation, a Voice Council of story characters challenges your puzzle answers, and a Last Boss tests mastery at the end. Both the UI and the generated narrative stay rooted in haunted worlds, so each spooky detail maps to a real game mechanic.

## What It Does

Try LORE live at https://lore.voltatile.tech with no account required. A `lore_device` cookie saves your campaigns in PostgreSQL, and a pre-baked demo (*The Last Beacon*) launches onto the stage with no generation wait.

1. **Drop your study file on the home composer.** Upload a text-based PDF, DOCX, PPTX, TXT, or Markdown file up to 25 MB, pick 1 to 5 chapters, and add optional instructions in English or Indonesian. Your browser extracts the text using `pdfjs-dist`, `mammoth`, or `jszip`, cutting upload bandwidth and server-side parsing risk before sending extracted text to the AI pipeline.
2. **Watch Hazel brew your campaign.** Gemini extracts structured concepts with source evidence from your material, and you pick which concepts stay. As the backend plans the haunted world, writes chapters, and streams animation builds over SSE, an ASCII scene animates Hazel tossing your chosen concept names into a cauldron beside glowing pumpkins.
3. **Play on the 3-panel Black Cat Gold stage.** Three synchronized panels run on a fixed 1440x900 desktop board (and a 390x844 phone board) scaled as one piece:
   - **Character Stage:** Procedural ASCII characters shift expressions as they teach and react in front of a haunted city gate and an animated pumpkin field.
   - **Remotion Canvas:** Plays custom AI-written TypeScript animations inside a verified sandbox iframe, with five JSON visual primitives (`vectors`, `plot`, `diagram`, `table`, `formula`) ready as a deterministic fallback.
   - **Dialogue & In-World Q&A:** Streams story beats with a `fast | animate` pacing toggle, a chat log, keyboard shortcuts, and inline Q&A so you can ask the character a question mid-lesson without leaving the story.
4. **Face the Voice Council and the Last Boss.** During puzzles, story characters step forward as a Voice Council, each making a claim while you choose whom to trust. Wrong answers burn a candle of HP and route you down a consequence branch; right answers build mastery. After you clear the chapters, a final **Last Boss** chapter tests distinct challenges from each concept you learned, ending on a full-height completion report with replay controls.
5. **Synthesized Halloween audio, no asset files.** A pure Web Audio synthesizer generates the background music loop and sound effects in code without MP3 downloads or extra packages, paired with volume and mute controls in the settings dialog.

## How We Built It & System Architecture

![LORE System Architecture on AWS ap-southeast-3](https://raw.githubusercontent.com/Nnaory/lore/main/docs/assets/lore-architecture.png)

We split LORE into three runtimes so Gemini writes narrative beats and animation code while deterministic code holds security, game state, and cost boundaries.

### 1. The Brain and Nerves (Steps 1 to 4)
- **Step 1 & 2 (Browser -> Web Tier -> API):** Next.js 16 (App Router, React 19, React Compiler, Tailwind 4) runs behind Caddy over HTTPS on a public EC2 `t3.micro` instance with no AI keys. Caddy proxies `/api/v1/*` with a 330-second timeout and SSE flushing to FastAPI on a private EC2 `t3.micro` instance (`10.20.10.10:8000`).
- **Step 3 (Persistence):** FastAPI (Python 3.12, SQLAlchemy 2, Alembic) stores projects, campaign state, and animation records in private Amazon RDS PostgreSQL 16 (`db.t3.micro`) over SSL.
- **Step 4 (4-Layer AI Pipeline & Egress):** Outbound Gemini calls route through a `t3.micro` NAT instance using ordered model fallback (`gemini-3.5-flash-lite -> gemini-3.7-flash -> gemini-3.8-flash`). FastAPI enforces per-IP, per-owner, daily, and concurrency rate limits to cap Gemini API spend. Four pipeline layers handle material analysis, campaign planning, story writing, and mid-story Q&A, with matching Pydantic v2 and Zod schemas validating each response.

### 2. The Self-Healing Animation Heart (Steps 5 to 7)
- **Step 5 (LangGraph Repair Loop -> 7-Stage Verifier Lambda):** After stories finish writing, the client opens a separate SSE stream per animation target (up to 4 targets per campaign, each inside a 240-second budget that fits inside Caddy's 330-second timeout). A LangGraph state machine (`generate -> verify -> repair -> publish`) asks Gemini for a single `main.ts` Remotion file and invokes a private Node 22 AWS Lambda container (`1536 MB`, `60 s`, no outbound internet, no secrets). The Lambda runs seven fail-closed stages in order:
  1. `size`: caps source at 32 KB and bundled output at 128 KB.
  2. `policy`: walks the TypeScript AST to ban URLs, dynamic imports, non-kit hex colors, unsafe identifiers, and JSX escapes.
  3. `eslint`: runs custom `eslint-plugin-lore` rules (no module state, frame usage required, no inline disable directives, plus non-blocking kit-style warnings).
  4. `tsc`: type-checks against pinned React 19 and Remotion declarations and blocks suppression directives.
  5. `esbuild`: compiles a reproducible bundle without host path leaks.
  6. `render`: runs the bundle in a Worker thread inside a stripped Node `vm` + jsdom harness (`WebAssembly` removed, 2-second frame watchdog, DOM node cap, determinism check).
  7. `fidelity`: confirms required lesson tokens render on screen and forbidden answer tokens stay hidden on puzzles.
  If a stage rejects the code, structured diagnostics loop back into the LangGraph `repair` node (up to 4 attempts) while streaming live stage events over SSE. If all attempts fail, the stage renders the deterministic JSON Remotion scene.
- **Step 6 & 7 (Immutable S3 -> SHA-256 Sandbox Iframe):** FastAPI writes passing bundles (`main.ts`, `main.js`, `manifest.json`) through a free S3 Gateway Endpoint into private S3 with no overwrite path. During playback, FastAPI issues a 300-second presigned URL. Your browser downloads `main.js` from S3, verifies its SHA-256 digest against the manifest hash, and runs it inside an iframe locked to `sandbox="allow-scripts"` (no `allow-same-origin`, opaque null origin) with CSP `default-src 'none'; connect-src 'none'; img-src data:; font-src data:` and embedded data-URI fonts.

### 3. The Lab Guardrails (Step 8)
- **Step 8 (Zero-SSH CI/CD & AWS Cost Ceiling):** Terraform manages the `ap-southeast-3` (Jakarta) VPC, subnets, IAM OIDC roles, SSM Parameter Store, Secrets Manager, and private ECR registry. GitHub Actions pushes images to GHCR/ECR and deploys via OIDC and AWS Systems Manager Run Command with no SSH port open. The AWS infrastructure runs at an **~$50/mo baseline** (AWS compute, RDS, NAT, and storage; separate from rate-limited Gemini API calls), guarded by an **AWS Budgets $70 auto-deny policy** and 146 static Python CI checks enforcing tags and cost limits on pull requests.

## How We Used Kiro

Keeping four stacks in one repo (Next.js 16, FastAPI/LangGraph, Node 22 Lambda, Terraform) required strict guardrails. We ran **Kiro IDE** and **Kiro CLI** together, committing all configuration under `.kiro/` (indexed in `.kiro/README.md`). For each major subsystem, our workflow moved through five stages: update steering docs, author a spec, implement via least-privilege custom agents and hooks, lock invariants with `fast-check` property tests, and finish with a read-only diff review.

### Kiro IDE vs. Kiro CLI
- **Kiro IDE** drove visual iteration, spec reviews, UI kit verification against our reference canvas frames, and focused vibe sessions on interactive stage components.
- **Kiro CLI (`kiro-cli`)** handled structured spec authoring (Release 13 persistence migration), MCP server setup (`kiro-cli mcp add`), custom agent validation (`kiro-cli agent validate`), and terminal-driven test and review loops.

### Spec-Driven Development vs. Vibe Sessions
We used **Vibe sessions** for exploration, dead-code cleanup, and refactoring steering files. Any change crossing multiple layers went through a full Kiro Spec (`requirements.md`, `design.md`, `tasks.md`) under `.kiro/specs/`:

1. **`r13-persistence-migration`** (Release 13) moved campaign storage from browser IndexedDB to FastAPI and PostgreSQL 16. We logged 22 task summaries (`T0` through `T12`, `F1` through `F8`, `D1`) plus `fixes-after-review.md`. Post-implementation review caught three state bugs: `stories_completed` drifting from stored state, `updated_at` moving backward on out-of-order sync, and repeated imports rewriting unchanged records. We wrote six new tests, ran them against pre-fix commit `f339ac0` to prove they failed there, then landed the fixes and confirmed all 108 Postgres tests passed.
2. **`ui-redesign`** rebuilt each screen around the *Black Cat Gold* ASCII kit. Alongside the spec, we kept a 687-line `deviations.md` and a `HANDOFF.md` recording each user-approved adjustment (such as pinning Zod to `3.25.28` after `tsc` broke on Zod 4 and adding `fast-check` for layout invariants), so new sessions resumed without repeated questions.
3. **`ai-remotion-animation`** coordinated our largest cross-runtime feature: LangGraph generation, the 7-stage Lambda verifier, S3 storage, Terraform resources, and the SHA-256 browser sandbox.

### Orchestrated Parallel Execution
For `ai-remotion-animation`, an orchestrator ran sub-agents in parallel across `tasks.md`, controlled by two operational files:
- **`execution-override.md`** enforced worker limits: no `git` writes, no `aws`/`gh`/`terraform apply` calls, no edits to lockfiles or existing migrations, and a compact fixed report format.
- **`execution-ledger.md`** tracked cross-task discoveries and environment limits. While the execution sandbox ran offline (blocking `npm install`, `pip`, Docker, and `terraform plan`), workers tagged unverified steps as `[belum diverifikasi]` (Indonesian for "not yet verified") beside the exact online verification command, leaving no fake green checks behind.

### Steering Docs: Progressive Context Without Bloat
At the start of development, one large `lore-overview.md` flooded context with unrelated details. We split it into **11 targeted files** inside `.kiro/steering/` and audited each file against real source code:
- **4 `always` files:** `product`, `tech`, `structure`, and `conventions`.
- **6 `fileMatch` files:** `ai-pipeline`, `game-engine`, `persistence`, `theme-halloween`, `backend`, and `infra`, loaded on demand by path glob.
- **1 `manual` file:** `known-issues`, pulled into context via `#known-issues`.

This split kept Kiro aligned with core repo conventions across sessions: pure logic under `frontend/src/lib` with thin React hooks on top, `{ ok: true } | { ok: false }` result unions instead of thrown exceptions, Zod and Pydantic validation at trust boundaries, and expand-only Alembic migrations.

### Agent Hooks: Automated Guardrails
Four zero-dependency Node hooks under `.kiro/hooks/` enforce repo safety without relying on model memory:
- **`session-start`:** prints the active branch and repo guardrails at session start.
- **`protect-files`:** blocks hand edits to lockfiles, existing Alembic revisions, `.env*`, `*.tfvars`, `*.tfstate*`, `node_modules`, and `.next`.
- **`check-after-edit`:** runs `ruff` on edited backend `.py` files and `eslint` on edited frontend `.ts`/`.tsx` files right after each edit, catching errors at the line that introduced them.
- **`guard-shell`:** blocks `terraform apply/destroy`, mutating AWS CLI calls, `docker push`, `git push --force`, `alembic downgrade`, and `rm -rf` (shipped with `"enabled": false` for explicit opt-in per machine). Because CI applies Terraform on merge to `main`, blocking local applies prevents expensive mistakes.

### Custom Agents and Skills: Least-Privilege Workflows
We defined **4 scoped custom agents** in `.kiro/agents/` and **2 reusable runbook skills** in `.kiro/skills/`:
- **`frontend`** writes inside `frontend/src` and `frontend/tests` and runs Next.js, TypeScript, ESLint, and Vitest checks.
- **`backend`** writes inside `backend/` and `deploy/web/Caddyfile`, while denying `alembic downgrade`, `terraform`, `aws`, and `git push`.
- **`infra`** runs read-only (`fs_write` denied) with the `lore-infra-docs` knowledge base (`docs/infra`) and `@aws-docs` MCP attached, validating `terraform fmt/validate`, shellcheck, and cost guardrails.
- **`reviewer`** runs read-only (`fs_write` denied) over `git diff` and `git log`, instructed to report bugs, security flaws, and missing tests with `file:line` precision and *"Do not praise the code and do not pad the report."*
- **Skills (`frontend-module` and `infra-change`)** codify exact checklists for adding new modules with mirrored tests and keeping Terraform cost and tag checkers synchronized.

### MCP Integration: Live AWS Documentation
`.kiro/settings/mcp.json` registers `awslabs.aws-documentation-mcp-server@latest` (configured through `kiro-cli mcp add`) and exposes it to the `infra` agent. While authoring `infra/animation.tf` IAM policies, Lambda container image rules, and ECR permissions (`ecr:BatchGetImage`, `ecr:GetDownloadUrlForLayer`, `ecr:SetRepositoryPolicy`), Kiro pulled current AWS documentation instead of guessing from stale training data.

### Property-Based Testing (PBT) with `fast-check`
Hand-written unit tests miss adversarial inputs, so we enabled **Property-Based Testing (`fast-check`) across 32 test files** (22 inside `frontend/tests/`, 10 inside `animation-verifier/tests/`):
- **Stage and UI invariants:** Suites like `board-scale-fit`, `layout-breakpoint`, and `ascii-properties` verify that desktop (`1440x900`) and phone (`390x844`) layouts fit without clipping and that procedural ASCII generators stay total and deterministic across arbitrary inputs.
- **Animation security and protocol invariants:** Suites like `policy.property`, `sse-parser`, and `tokens.property` fuzz untrusted TypeScript code, SSE streams (including U+2028 line separators), SHA-256 checks, and token normalization rules.
- PBT caught real edge cases example tests missed, including a non-idempotent Unicode combining-mark case (`"e \u0301"`) in token normalization and lexer edge cases inside our comment scanner.

## Challenges We Ran Into

### 1. The `a! / 2; // @ts-ignore` Lexer Escape
Our 7-stage animation verifier blocks TypeScript suppression comments (`@ts-ignore`, `@ts-expect-error`) so Gemini cannot silence compiler errors. An early hand-rolled comment scanner misread `a! / 2; // @ts-ignore`: it treated `!` as a non-terminating token, parsed `/ 2` as a regex literal, and skipped straight past `// @ts-ignore`. We rewrote `animation-verifier/src/policy/comments.ts` around `ts.createSourceFile` with per-segment scanning, cross-checked it against the TypeScript compiler across 210+ paired cases and 200 random sources, and locked the regression into `fixtures/bad/ts-ignore-after-non-null.ts`.

### 2. Sandboxing Remotion Renders Inside Node `vm` + jsdom
Running untrusted Remotion components inside a zero-egress Lambda hit two surprises during Stage 6 (`render`) and Stage 7 (`fidelity`). Node's default `vm` context exposes `WebAssembly`, opening a potential escape surface for LLM-written code, so we stripped `WebAssembly` out of the `vm` context before evaluating any bundle. Inside jsdom, Remotion's `<Thumbnail>` also sets `opacity: 0` on an outer wrapper, causing all initial good fixtures to fail `FIDELITY_TOKEN_MISSING`. Inspecting inside the wrapper fixed token extraction while preserving our puzzle answer-leak check (`fidelity-forbidden-token-visible.ts`).

### 3. Next.js 16 `<Activity>` and the Silent Iframe Timeout
Next.js 16 `cacheComponents` preserves hidden pages inside `<Activity>`. If a player left a story stage with a running sandboxed animation and returned, `SandboxFrame` re-ran its effect and waited for a `ready` message that the already-booted iframe had already sent, hitting an 8-second timeout and dropping to fallback. We built a targeted remount boundary on reveal (`use-on-reveal.ts`) that re-initializes active animations while keeping failed animations pinned to deterministic fallback.

### 4. Keeping Three Runtimes Byte-Identical Under One Contract
LORE runs Next.js 16 on Node 26, FastAPI on Python 3.12, and the Lambda verifier on AWS's Node 22 container image. All three depend on identical animation limits, diagnostic codes, SSE framing, and React/Remotion package versions. Drift between any two layers causes silent runtime breaks. We solved this with a single source of truth (`animation-verifier/contract/animation-contract.json`), a CI parity checker (`scripts/sync-animation-contract.py --check`), pinned exact versions verified by `scripts/ci/check-animation-versions.py`, and shared SSE fixtures.

## Accomplishments That We're Proud Of

- **Live production stack on AWS Jakarta (`ap-southeast-3`):** https://lore.voltatile.tech runs end to end with no login wall, PostgreSQL 16 persistence, Zero-SSH OIDC deploys, an ~$50/mo AWS baseline, and a $70 Budgets auto-deny cap.
- **Verified AI code generation at runtime:** Our 45-fixture verifier corpus (8 good, 34 fail-closed bad, 3 non-blocking style/console warn) protects the browser while letting Gemini write live Remotion animations for arbitrary study material.
- **Procedural audiovisual polish with no media assets:** 40/40 golden parity ASCII tests plus a pure Web Audio Halloween soundtrack and SFX engine.
- **Full-repo verification depth:** 146 frontend Vitest files (including 22 `fast-check` PBT suites), 62 backend Pytest files, 30 verifier test files (including 10 `fast-check` PBT suites), and 146 static Python CI guardrail test cases for Terraform cost and tags.

## What We Learned

- **Prompt reminders failed under multi-session drift; hooks held.** Moving rules out of chat instructions into `.kiro/hooks/` (`protect-files`, `check-after-edit`, `guard-shell`) and read-only agents stopped lockfile edits, stale Alembic changes, and risky local Terraform runs before they touched git history.
- **Honest ledgers and failing pre-fix tests beat blind green badges.** Running six new `r13-persistence-migration` tests against pre-fix commit `f339ac0` proved our fixes caught real bugs, and logging offline gaps in `execution-ledger.md` kept parallel sub-agents from faking completion.
- **Property-based testing earns its keep fastest on security boundaries.** Fuzzing the AST comment scanner, Unicode token normalizer, SSE parser, and stage scaler with `fast-check` exposed edge cases (`"e \u0301"`, U+2028 line breaks, lexer regex escapes) that example-based unit tests missed.
- **Tight visual constraints made the theme stronger.** Banning rounded corners, cards, gradients, and multi-genre pickers forced each Halloween element (candles, Hazel's Cauldron, Voice Council, Last Boss) to serve a real gameplay role.

## What's Next for LORE

- **Interactive Remotion simulations paused on keyframes:** Let learners drag vectors, tweak plot parameters, and manipulate live sandboxed scenes before locking in their Voice Council answer.
- **Pre-generation AI Scope Grilling:** Add a short human-in-the-loop interview before Hazel's Cauldron starts brewing so broad 100-page textbooks narrow down to the exact subtopics a student wants for 1 to 5 chapters.
- **Shareable haunted campaigns:** Generate read-only links so teachers and study groups can share a brewed campaign and compare completion reports and Last Boss scores.
- **Richer adaptive audio and accessibility:** Expand procedural Web Audio motifs per chapter state (exploration, Voice Council tension, Last Boss) alongside screen-reader descriptions for generated animations.
