# Quick-grid Agent Guide

## Repository map

- `src/` is the Vite frontend (physics `car.js`, AI `ai.js`, tracks `track.js`/`f1Tracks.js`, controls, UI, rendering and `online/`). `src/ml/` holds lineage and telemetry.
- `server/src/` holds the Express/PostgreSQL API, WebSockets and security. `server/data/` persists `records.json` and `bot_training.json`.
- `scripts/` holds tests, benchmarks and ML3 inventory. `public/` holds assets. `dist/` is generated.

## Source of truth

Open only docs relevant to the task.

| Area | Document |
|---|---|
| ML architecture & telemetry | `docs/ai_architecture.md`, `docs/ml_telemetry.md`, `docs/ml_feature_manifest.md` |
| ML2.2 accepted baseline & lineage | `docs/ml2_2_baseline_freeze.md`, `docs/ml2_2_final_acceptance.md` |
| ML3 dataset inventory | `docs/ml3_0_dataset_inventory.md` |
| ML2.2 deployment | `docs/ml2_2_deployment.md` |
| Multiplayer / online | `docs/online_multiplayer.md` |
| Player accounts / auth | `docs/player_accounts.md` |
| Controls | `docs/custom_controls.md` |
| Physics (RWD, drift, aerodynamics) | `docs/rwd_handling.md`, `docs/drift_boost_coast.md`, `docs/aerodynamic_wake.md` |
| Rendering performance | `docs/rendering_performance.md` |
| Deployment (Render + Vercel) | `render.yaml`, `vercel.json`, `docs/ml2_2_deployment.md` |
| Environment variables | `.env.example` |

## Critical invariants

- **`acceptedBaseline.js` is a historical freeze** (ML2.2-J). Do not edit it to match runtime tuning; changes belong in `baselineManifest.js`.
- **ML3 inventory** (`scripts/ml3/inventoryCore.js`) imports lineage from `acceptedBaseline.js`. Do not switch it to `baselineManifest.js` — mixing lineages produces invalid dataset fingerprints.
- **`SIMULATION_FINGERPRINT_SHA256`** in each manifest must match the stable serialization of its own `BASELINE_MANIFEST`. Changing any constant without updating the SHA breaks `test:ml22:final`.
- Feature and target arrays in both manifests are order-sensitive — reordering invalidates stored telemetry.
- No ML phase advances implicitly; each transition requires an explicit task and a passing gate test.
- Keep Physics V1 as the default and V2 experimental until authorized. In the organized workspace, develop in the active simulator checkout and preserve archive and validation evidence. Get explicit authorization for merges, migrations and deploys.

## Git safety

- Run `git status` and `git diff --stat` before editing any file.
- Never run `reset --hard`, `restore`, `clean -fd`, or `stash drop` without explicit user authorization.
- Do not force-push. Do not move or delete existing tags.
- If unrelated dirty changes exist, work only on files relevant to the task; do not stage or commit them.
- Do not push or create commits unless explicitly requested.

## Security

- Keep `DATABASE_URL`, `INGEST_TOKEN_SECRET`, passwords, tokens and JWTs out of source, commits, logs and command output.
- Use placeholders (as shown in `.env.example`) in examples and docs.
- Do not expose backend secrets through `VITE_` prefixed variables.
- Do not disable TLS verification to fix connection errors.
- Edit auth or middleware in `server/src/security/` only for explicitly scoped authentication work. Preserve TLS and auth enforcement.

## Workflow

Use targeted edits and `rg`. Report files, changes, checks and blockers. Keep long sanitized logs in ignored `.harness/logs/` and share the relevant excerpt.

## Testing strategy

Start with the focused check, then run all applicable delivery checks. Run full regression when requested, for cross-cutting changes or critical invariants, and before integration or release.

| Changed area | First test |
|---|---|
| ML lineage / physics constants | `npm run test:ml22:final` |
| ML telemetry / upload pipeline | `npm run test:ml` |
| ML3 inventory | `npm run test:ml3:inventory` |
| Online / multiplayer | `npm run test:online` |
| Auth / accounts | `npm run test:auth` |
| Controls | `npm run test:controls` |
| Braking boards | `npm run test:boards` |
| Backend API | `npm run test:api` |
| Aerodynamics / wake | `npm run test:wake` |
| Build / frontend integration | `npm run build` |

Full command list is in `package.json` → `scripts`.
