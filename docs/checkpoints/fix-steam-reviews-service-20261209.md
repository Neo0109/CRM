# Steam review API migration

## Current Goal
Restore independent Steam review collection and verified create-only delivery without changing qualification rules.

## Completed
- Main baseline: 095e8657110b1d2b0d0540f1e72331760fd577f2; no open PRs at start.
- User approved PR 1 on 2026-12-09; statistics correction is a separate phase.
- Official migration documentation: https://partner.steamgames.com/doc/webAPI/IUserReviewsService
- Old endpoint redirects to Steam homepage; new endpoint returned JSON for 570 and 1174180 with schinese/all-purchase counts.

## Remaining
- Red/green migration tests, source adapter and provenance compatibility.
- Focused and full verification, exact-head review, PR/merge/deployment.
- Independent workflow full scan and strict successful receipt.

## Next Action
Commit migration regressions and confirm they fail against the current source.

## Git Status
Remote API branch codex/fix-steam-reviews-service-20261209. No main writes or local business checkout edits.

## Boundaries
No gate relaxation, UI/API/database change, Daily workflow trigger change or direct sync request. Existing scheduler/backoff, full scan and create-only invariants remain.
