# Methodology: Japanese investment in U.S. states, 2014 to November 2026

Version 3.1 (2026-12-16). The research cutoff is November 27, 2026. The owner sets the ledger’s rules for eligibility, geography, timing and valuation. International statistical practice provides reference points.

## 1. Research question and measurement target
The data set measures **announced and completed investment events by Japanese-parented firms that are located in, or allocated to, a U.S. state**. It is an event ledger. It is not a measure of foreign direct investment (FDI) stock, FDI flows, or balance-of-payments positions, which the Bureau of Economic Analysis (BEA) publishes only at the national level and, for employment, by state.

## 2. Unit of observation
One **investment event**: a distinct, publicly announced commitment or transaction by one investor group, at one location (greenfield, expansion, joint venture, real estate) or for one target company (acquisition, minority stake).
- A later announcement that restates or enlarges the same project is a new record that `supersedes` the earlier one. The latest revision supplies the gross value for a counted project. Its year allocations preserve the original announcement and assign later increases to their own years (section 6).
- Multi-state projects with a stated per-state split are split into one record per state. Without a stated split, the event is one record allocated by the rule in section 5, and `allocation_rule` says so.

## 3. Universe (inclusion criteria)
A record is in scope when **all** of the following hold:
1. **Investor:** the ultimate parent is headquartered in Japan, or a Japanese parent holds at least 10% of the voting power of the investing entity. The owner chose voting power, consistent with the [OECD benchmark on direct investment](https://www.oecd.org/en/publications/2025/03/oecd-benchmark-definition-of-foreign-direct-investment-fifth-edition_38a25baf/full-report/main-concepts-and-definitions-of-foreign-direct-investment_c3240e7d.html). Joint ventures with non-Japanese partners qualify; record the Japanese share.
2. **Date:** first public announcement between 2014-01-01 and 2026-11-27 (the cutoff). Status is assessed as of the cutoff.
3. **Size:** total disclosed event value of **at least USD 50 million** at announcement. Events below the threshold that were in version 1 stay in the ledger with `below_threshold = 1` and are excluded from coverage claims, not from totals.
4. **Kind:** one of `greenfield`, `expansion`, `joint_venture`, `acquisition` (control of a U.S. company or purchase of a U.S. business unit), `minority_stake` (at least 10% of voting power and no controlling interest), `real_estate` (development or purchase of U.S. property).
5. **Evidence:** at least one verifiable **primary source** supporting the selected value (with value, date, location, and parent all documented) is required to count toward totals (section 7). Independent corroboration by a second publisher elevates a record from `medium` to `high` confidence. Records without a primary value source stay visible with `no primary value source` and contribute zero to totals.

Excluded, and logged in `source/exclusions.csv` with the reason: portfolio stakes under 10%, debt financing, loans, venture-fund commitments without a named U.S. location, U.S. firms' investments in Japan, sales or offices without a disclosed capital amount, and rumours.

## 4. Variables (see `source/schema.json` for types)
| Variable | Definition |
|---|---|
| `id` | Stable slug: `<state>-<parent>-<short>-<year>` (lowercase), where `<year>` is the `announce_date` year. Ids published in version 1 (the `id` column of version 1 `data/japan_us_investment_records.csv`, frozen in `source/v1/records_v1.csv`) never change, so links and citations to them stay valid; they are exempt from the pattern, state-prefix and year checks even when they use uppercase, omit the year or end in a value. New ids that break the pattern are renamed before release, and every `supersedes` reference is updated with them. |
| `parent_en`, `parent_ja` | Ultimate Japanese parent. `parent_ja` is the official Japanese name from the company's own Japanese site (for example トヨタ自動車). |
| `investing_entity` | The U.S. or Japanese entity that made the investment. |
| `target` | Acquired company or business (acquisitions and stakes only). |
| `partners` | Non-Japanese co-investors, if any. |
| `state_code`, `city`, `lat`, `lon` | Location (section 5). City-level coordinates; `geo_precision` = `site`, `city`, `county` or `state`. |
| `project_en`, `project_ja` | Short description in English and natural, formal written Japanese. |
| `sector_naics2` | Two-digit North American Industry Classification System (NAICS) sector. |
| `record_kind` | Section 3, item 4. |
| `value_usd_m` | Event value in millions of U.S. dollars, nominal. |
| `value_basis` | `announced_total` (planned project spending), `reported_cost` (spending a source says was made), `transaction_equity` (price paid for equity), `transaction_enterprise` (equity plus assumed debt), `undisclosed`. Use `transaction_equity` when both are given and record the other in `notes`. |
| `value_qualifier` | `exact`, `at_least`, `about`, `up_to`. |
| `orig_currency`, `orig_value_m`, `fx_rate`, `fx_date` | When a source reports a currency other than U.S. dollars, convert at the Federal Reserve H.10 noon rate on the announcement date (or the nearest business day) and record all four. |
| `jp_share_pct`, `jp_value_usd_m` | Japanese ownership share of the event and the implied Japanese value (`jp_value_usd_m` = `value_usd_m` × `jp_share_pct` / 100), when disclosed. The percentage of the target bought in an acquisition or stake is not this share; it goes in `notes`. Both blank when unknown; never assumed. |
| `announce_date` | First public announcement (YYYY-MM-DD; YYYY-MM or YYYY when that is all the sources give, with `date_precision`). |
| `status` | `announced`, `under_construction`, `operating` (facility producing or open), `closed_deal` (acquisition or stake completed), `canceled`, `withdrawn` (deal abandoned or blocked), `unconfirmed` (no source establishes status after announcement). |
| `status_date`, `status_source` | Date and URL of the latest evidence for `status`. |
| `jobs_announced` | Jobs announced, when given. |
| `supersedes` | `id` of an earlier record this one restates. |
| `original_year`, `year_allocations` | First announcement year in the revision chain and a JSON object mapping credited years to amounts in millions of U.S. dollars. Only counted records carry allocations. |
| `target_voting_pct`, `fund_investment` | Source-verified voting power held after the transaction, and whether the investor is a fund. Equity percentage alone does not establish voting power. |
| `value_class` | The derived class is `announced budget` or `paid or reported spent` (section 6). |
| `allocation_rule` | `site` (physical location) or `target_hq` (acquisition credited to the target's headquarters state). |
| `below_threshold` | 1 when value is under USD 50 million. |
| `sources` | Each has `url`, `title`, `publisher`, `date`, `type` (`primary` or `secondary`), `supports` (subset of `value`, `date`, `location`, `parent`, `status`), and `archived_url` when available. `independent_supports` identifies the subset reviewed for original evidence. `supports` can also tag `jp_share` or `voting_power`. |
| `confidence` | `high` (verified primary value source plus independent corroboration by at least one second publisher), `medium` (verified primary value source and all required fields documented, single independent source for value), `low` (no primary value source, failed voting-power check, or excluded on basis; kept for transparency and excluded from totals). |
| `notes` | Plain-language caveats a reader must see: Japanese share, phase structure, disagreement between sources, superseding history. Shown on the site. |
| `notes_ja` | Japanese translation of `notes`. |

## 5. Geographic allocation
- **Site events** (`greenfield`, `expansion`, `joint_venture`, `real_estate`): the state of the physical site.
- **Company events** (`acquisition`, `minority_stake`): the full value is credited to the state where the target was headquartered at announcement (`allocation_rule = target_hq`). The site offers a **Greenfield only** view that drops these records, because asset locations can span several states. Flag multistate acquisitions in the notes. For a carve-out with no standalone headquarters, use a documented headquarters of an acquired operating unit as a state-level proxy and omit the city. If no such location can be verified, retain the candidate outside totals. The owner chose this headquarters rule. The U.S. Bureau of Economic Analysis (BEA) generally attributes multistate acquisition expenditures to the state with the largest employment. [BEA, Concepts and Methods, §33.17–33.18](https://www.bea.gov/sites/default/files/2023-06/iea-concepts-methods-2023.pdf#page=278)
- Multi-site greenfield programs without a per-state split: allocate to the main named site and say so in `notes`.

## 6. Value rules
- Totals sum `value_usd_m` over records with `confidence` high or medium, `status` not `canceled` or `withdrawn`, and not superseded.
- The owner counts announced budgets alongside spending and transaction prices. The `announced budget` subtotal sums `announced_total`. The `paid or reported spent` subtotal sums `reported_cost`, `transaction_equity` and `transaction_enterprise`. The two add to the gross total. For closed deals use closing consideration when disclosed. When only an announced deal price is available, describe its basis and the status in the notes. A functioning site can still carry an announced budget, including future phases. Use `reported_cost` for documented expenditures and describe any difference in scope.
- Each cumulative checkpoint used to split years requires two independent publishers attesting to the amount, including a primary amount source, and evidence for the date. A repeated corporate release counts once. If an intermediate checkpoint is missing or fails review, retain the net increase across that interval in `unallocated_usd_m` whenever it spans multiple years. Resume verified year allocations after the next supported checkpoint. Annual figures exclude the reserve. The all-years total equals the sum of year allocations plus the reserve.
- The owner attributes the original amount to its original announcement year and assigns each revision’s increase to the revision year. The map and annual totals use the resulting `year_allocations`. A same-year revision stays in that year. A downward revision reduces the latest available prior allocations first so the sum matches the revised gross value. For example, $100 million in 2024 and a revision to $140 million in 2026 credit $100 million to 2024 and $40 million to 2026. The February 2026 figure for an earlier project enters the 2026 total only to the extent that it increases the previous value.
- Never use the value of a joint venture as the Japanese share. Record the full value, and record `jp_share_pct` when disclosed.
- No inflation adjustment in the ledger; the site reports nominal dollars.
- **Buyouts of remaining shares** (a Japanese parent that already controls a U.S. company buys out the minority): `value_usd_m` is the price paid for the shares acquired in this event, never the whole-company equity value. If only the whole-company value is disclosed, record it in `notes`, compute the acquired share's value when the share is disclosed, and otherwise mark `value_basis = undisclosed`.
- **Contingent consideration** (milestone or earn-out payments): `value_usd_m` is the upfront consideration plus any guaranteed deferred payments. The maximum contingent amount goes in `notes` ("up to USD X million including milestones"). `value_qualifier = up_to` is excluded from totals for acquisitions and minority stakes (contingent consideration ceilings); announced greenfield or expansion budget ceilings coded `up_to` may count when corroborated.
- **Foreign-domiciled targets:** an acquisition of a company headquartered outside the United States is out of scope, even when it has large U.S. operations, unless the sources state a separately priced U.S. business unit; then that unit is in scope and allocated to the unit's U.S. headquarters state.
- **Transfers between Japanese owners:** the sale of a U.S. asset or stake from one Japanese-parented owner to another brings no new Japanese capital into the United States, so it is out of scope and logged in exclusions with the reason "transfer between Japanese owners". The original Japanese investment stays in the ledger. A purchase from a non-Japanese seller is in scope even when a Japanese firm already holds part of the asset.
- **Investment funds:** an investment by a fund counts only when the fund itself is at least 10% Japanese-owned (for example, SoftBank Vision Fund 2, wholly owned by SoftBank Group) and a source establishes at least 10% of the target’s voting power. The owner applies this same evidence requirement to all minority stakes. Without evidence of the minimum voting power, the ledger records `voting power under 10% or unverified`. Fund commitments without a named U.S. target are excluded.

## 7. Verification standard
- **Primary source required:** every counted record requires at least one verifiable primary source supporting the dollar value (such as a company release or investor-relations disclosure, a securities filing including Japanese timely disclosures 適時開示, a state or local government release, or a regulator decision), plus documented evidence for date, location, and parent ownership. Records supported only by secondary reporting stay visible with `no primary value source` and contribute zero to totals.
- **Dual-source corroboration bonus (`high` confidence):** records whose exact value is independently confirmed by a second publisher with direct access to the figure (in addition to a primary source, with value, date, location, and parent independently verified) receive `high` confidence. Single-primary-source records receive `medium` confidence and still count toward headline totals. Financial reporting by two transaction parties qualifies when each independently reports the amount from its own records; a jointly authored release counts once, and syndication, translations, or articles merely citing a press release supply no second observation.
- **Same corporate group:** parent companies, wholly owned subsidiaries, SEC filings or releases from the same corporate group, and joint releases involving that group count as one publisher (enforced mechanically by `canonical_publisher()` in `scripts/build_data.py`). For acquisitions, target-side filings count as an independent counterparty when filed before closing (such as a definitive merger proxy DEFM14A, Schedule 14D-9, or pre-closing 8-K) or as the target's standalone closing-date 8-K; post-closing quarterly reports (10-Q) filed after the target becomes a wholly owned subsidiary of the buyer count as the buyer's corporate group.
- **Government recitals:** government financial reports (ACFR/CAFR), budgets, grant applications, legislative resolutions, or regional promotional brochures that restate a company's announced figure without an incentive contract, deed, or independent assessment supply no second observation.
- **Transaction advisers:** counsel or financial advisers count only for the counterparty they represent (for example, seller's counsel alongside the buyer's disclosure), never alongside their own client, and require a formal deal announcement or filing rather than a staff biography page.
- **News relays:** local or trade news that states a figure without naming an independent source, or quotes company officials, supplies no observation independent of that company's own disclosure.
- **Enforcement:** `scripts/build_data.py` mechanically merges same-corporate-group publishers and joint releases; government recitals, transaction advisers, and news relays are enforced through manual inspection and `independent_supports` curation.
- At least one source must be primary, such as a company release or investor-relations disclosure, a filing (including Japanese timely disclosures, 適時開示), a state or local government release, or a regulator decision.
- Verify value, location, announcement date and parent separately. Add checked fields to `independent_supports` only after inspecting the document and its provenance. High confidence requires two independent sources for value, date and location. Medium requires independent corroboration for value and at least one independent source for every other required field. Explain discrepancies in notes in both languages.
- Record a genuine but unsuccessful value corroboration search under `source/search-log/` and set `single_source_searched` in the shard. The output gives the reason `single independent source`. A record with unfinished review gets `independence review pending` and contributes zero. Unpriced and superseded records retain their respective reasons.
- Open each newly cited URL and check its field support. Preserve archival links where available.

## 8. Search protocol (coverage)
For each state, and for acquisitions by year, researchers search and log in `source/search-log/`:
1. The state economic development agency and governor's office news archive, 2014 to cutoff, for "Japan" and "Japanese".
2. State Tokyo or Japan offices, where the state has one.
3. JETRO (Japan External Trade Organization) and SelectUSA announcements.
4. Japanese-language company disclosures and news (適時開示, 日本経済新聞, 日刊工業新聞) for 米国, 新工場, 買収.
5. SEC EDGAR filings by U.S. targets (8-K, DEFM14A, SC TO) for Japanese acquirers.
6. Trade and site-selection press (Site Selection, Area Development, Automotive News, local business journals).
7. Wire and financial press (Reuters, Nikkei Asia, Bloomberg, AP).
Record candidates in the ledger or in `source/exclusions.csv` with a reason. The dated files in `source/search-log/` describe searches completed, sources checked and gaps. Earlier research shards also retain their original search logs.

## 9. Known limitations
- Announced values overstate realized spending; abandoned projects may never be publicly canceled.
- Small and private Japanese firms disclose less, so coverage near the USD 50 million threshold is less complete than for large events.
- Headquarters allocation of acquisitions concentrates value in headquarters states.
- Event values are not comparable to BEA FDI stock or flows.

## Changelog

- **Version 3.1, December 16, 2026.** Completed the full independence audit across all 153 previously pending records (0 pending remaining), updated eligibility to a **single verifiable primary source** for headline totals with **dual-source independent corroboration** as the `high`-confidence bonus tier (aligned with event trackers like the China Global Investment Tracker), added mechanical corporate-group publisher merging in `build_data.py`, codified Section 7 rules on corporate groups, pre-closing vs. post-closing target filings, government recitals, transaction advisers, and news relays, and re-exported all downloadable datasets.
- **Version 3, December 7, 2026.** Added field-level evidence review, voting-power checks, split-year allocation, distinct budget and expenditure classes, expanded reproduction files, and a revised search log. The 2026 cutoff and the target-headquarters allocation remain part of the series definition.
- **Version 2, November 28, 2026.** Introduced the research shards, event schema, bilingual entries and downloadable tables.
