# Steam Simplified-Chinese Review Opportunity Source

Date: 2026-07-16

Source contract: `steam-schinese-reviews-v1`

This source is the audit-only data layer approved in PLAN.md PR 5. It does not activate the `ea_mobile_high_traction` or `china_heat_ops` CRM lanes. Workflow scheduling, backfill state, create-only import, and synchronization remain PR 6 work.

## Entrypoints And Artifact

- Source and pure decision: `automations/jobs/steam_review_opportunity_source.mjs`
- Artifact builder and integrity contract: `automations/jobs/steam_review_opportunity_artifact.mjs`
- Standalone writer: `automations/jobs/steam_review_opportunity_audit.mjs`
- JSON schema: `schemas/steam_review_opportunities.schema.json`
- Output: `data/steam_review_opportunities/YYYY-MM-DD.json`
- Schema/integrity validator: `scripts/validate-steam-review-opportunities.mjs`

The artifact is an evidence and decision audit. It is not a Daily report, sourcing-candidate replacement, Lead payload, automation receipt, or CRM import input.

## Collection Contract

1. Page through the public Steam search results endpoint with the PC-game and Windows filters (`category1=998`, `os=win`) and simplified-Chinese China storefront context (`cc=cn`, `l=schinese`).
2. Preserve each unique Steam AppID once and record page/catalog coverage.
3. Parse the localized catalog review summary only as a prefilter. It may trigger an official lookup but can never qualify a project.
4. Prefilter either:
   - a catalog Early Access-tagged project with at least 1,000 summarized reviews; or
   - any project with at least 10,000 summarized reviews.
5. Confirm every prefilter hit through `https://api.steampowered.com/IUserReviewsService/GetAppReviews/v1/` with `input_json`: `appid`, `filter=0`, `languages=["schinese"]`, `day_range=365`, `cursor="*"`, `review_type=0`, `purchase_type=1`, and `num_per_page=1`. These numeric enums preserve helpful/all-review/all-purchase semantics; no API key is required.
6. Store the official `total_positive`, `total_negative`, and `total_reviews` facts and calculate positive rate as `total_positive / total_reviews * 100`.
7. Fetch official AppDetails/store metadata separately. Current Early Access requires both the catalog EA tag and official store/AppDetails EA state.

The official review response contract is documented by [Steamworks IUserReviewsService](https://partner.steamgames.com/doc/webAPI/IUserReviewsService). The retired store `/appreviews` endpoint is no longer used. Read `response.query_summary` after HTTP success; there is no `success` field. Counts must be non-negative safe integers and positive plus negative must equal total; missing or invalid counts remain unknown. New evidence records `source_status=steam_user_reviews_service_v1`; historical `steam_appreviews` artifacts remain valid without rewriting them. The `steam-schinese-reviews-v1` qualification contract and thresholds are unchanged. Migration checkpoint: [Steam review API repair](checkpoints/fix-steam-reviews-service-20261209.md).

## Pure Qualification Contract

- `ea_mobile_high_traction` requires confirmed current EA, at least 1,000 simplified-Chinese reviews, and at least 80% positive.
- `china_heat_ops` requires at least 10,000 simplified-Chinese reviews; positive rate is recorded but does not gate admission.
- When both match, `china_heat_ops` is the primary lane and both matched rules remain in the artifact.
- The source does not cap, rank away, truncate, or backfill matching projects.
- Missing official evidence becomes `needs_evidence`; catalog text cannot substitute for the official review summary or the second EA fact.

Locked edge cases:

- `999 / 80%`: not qualified for EA.
- `1000 / 79.99%`: not qualified for EA.
- `1000 / 80%`: qualified for EA when both EA facts are confirmed.
- `10000 / any positive rate`: qualified for China heat.

## Completeness And Safety

- `scan_complete=true` is valid only when pagination reaches the reported catalog end and every selected official review/AppDetails lookup succeeds.
- A bounded `--maxPages` scan or any catalog/review/AppDetails failure records `scan_complete=false` and explicit source failures.
- Unknown review metrics remain `null`; the validator rejects synthetic zeroes, count drift, duplicate AppIDs, invalid lane precedence, and a false complete scan.
- The writer uses the shared recursive private-field sanitizer.
- The current Daily runner, production daily workflows, report import, and CRM sync code do not reference `steam_review_opportunities`.
- CI runs only fixed fixture pages, review responses, and AppDetails. It never calls live Steam.

## Local Contract Checks

```bash
node --test automations/test/steamReviewOpportunity*.test.mjs
npm run validate:steam-review-opportunities -- --file=data/steam_review_opportunities/YYYY-MM-DD.json
```

Do not run the live full-catalog writer as a substitute for PR 6 production workflow/backfill delivery, and do not synchronize this artifact to CRM.

## Occupancy Policy (2026-12-15, approved by Neo)

Implementation: `automations/jobs/steam_review_opportunity_occupancy.mjs`. Machine rule: `automations/rules/steam-review-opportunities.json#admission.occupancy_policy`.

The review thresholds above are unchanged. After a project passes a threshold, official AppDetails are fetched for every match (previously only EA matches) and applied as follows:

- **Excluded** (`not_qualified`, reason `domestic_major_publisher`): any developer or publisher matches the domestic major list (Tencent, NetEase, miHoYo, XD, bilibili, Perfect World, Seasun, Papergames, Hypergryph, Kuro, Lilith, 37, Century Huatong, Giant, Youzu, 4399, Shengqu, Duoyi, G-bits, CMGE, Zulong, Moonton, ByteDance).
- **`china_heat_ops` window**: only products first released within 730 days of the report date stay. Older releases lose the lane (reason `china_heat_release_older_than_2y`); an EA project that also passes `ea_mobile_high_traction` keeps that lane. An unparseable release date becomes `needs_evidence` (`steam_release_date`).
- **Flag only, never excluded**: overseas majors (`overseas_major`), free online multiplayer (`free_online_multiplayer`), existing domestic indie publishers such as 2P Games, Gamera, indienova, 轻语 (`domestic_indie_publisher`). Flags are written to the Lead `publisher_status` and `risks`.
- Missing AppDetails for a heat-only match becomes `needs_evidence` (`steam_app_details`) without blocking the weekly scan; EA store-state confirmation failures keep blocking as before.
- Each opportunity records `occupancy` (developers, publishers, release_date, days_since_release, domestic_major, flags) in the artifact; the validator rejects a qualified domestic major or a heat match older than 730 days.
