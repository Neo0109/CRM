# Steam review API migration

## Current Goal
Restore independent Steam review collection and verified create-only delivery without changing qualification rules.

## Completed
- Main baseline: 095e8657110b1d2b0d0540f1e72331760fd577f2; no open PRs at start.
- User approved PR 1 on 2026-12-09; statistics correction is a separate phase.
- Official migration documentation: https://partner.steamgames.com/doc/webAPI/IUserReviewsService
- Old endpoint redirects to Steam homepage; new endpoint returned JSON for 570 and 1174180 with schinese/all-purchase counts.

- Red phase: migration regressions 3 failed / 1 passed on ce77d42b.
- Green phase: source plus migration regressions 16/16 passed after adapter/provenance migration.
- New service provenance accepted by artifact validator/schema; legacy artifacts remain valid.

- Verified code head: 2793e7df51bef390559521b2d945387fc81fd5a4.
- Steam tests 36/36; Daily tests 417/417; npm run verify:all exit 0 (frontend/backend/Functions tests, typechecks, contracts, liveness replay and temporary build).
- Branch diff check passed against baseline; no local tracked-file changes.
- Actual migrated source returned available schinese/all-purchase summaries for 570 and 1174180.
- GitHub Build and Cloudflare Pages checks passed on 2793e7d.
- Exact code diff reviewed: request/normalization/provenance only; no workflow or threshold change.

## Remaining
- Focused and full verification, exact-head review, PR/merge/deployment.
- Independent workflow full scan and strict successful receipt.

## Next Action
Create PR, verify final-head checks/reviews, merge, then run guarded independent recovery.

## Git Status
Remote API branch codex/fix-steam-reviews-service-20261209. No main writes or local business checkout edits.

## Boundaries
No gate relaxation, UI/API/database change, Daily workflow trigger change or direct sync request. Existing scheduler/backoff, full scan and create-only invariants remain.
