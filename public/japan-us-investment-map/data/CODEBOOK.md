# Codebook

## Title

Japanese investment in U.S. states, 2014 to November 2026

## Release

Version 3 research ledger. Counted values require two independent sources, including at least one primary source.

## Coverage

409 records, 352 counted in totals, 44 states with a total. Cutoff 2026-11-27.

## Documented subtotal

331,789.242 USD millions, nominal: the sum of value_usd_m where counted_in_total = 1. Not FDI stock or flows.

## Value classes

Paid or reported spent: 235,945.116 USD millions. Announced budgets: 95,844.126 USD millions.

## Year allocation

Sum year_allocations for annual figures. Add unallocated_usd_m once for the all-years total. 年別集計には year_allocations を使い、全期間の合計には時期未確定額を一度だけ加えます。

## Method

See METHODOLOGY.md: unit of observation, universe, variables, allocation, value rules and verification standard.

## Allocation

Site events count in the site's state. Acquisitions and stakes (allocation_rule target_hq) count in the target's headquarters state; greenfield_total_usd_million drops them.

## Sources

Sources holds one row per source link, keyed by id. Exclusions lists candidate events the researchers left out, with reasons.

## Formats

UTF-8 CSV, Excel, Stata 118 (Stata 14+) and GeoPackage for QGIS. Dates are text because some are YYYY-MM or YYYY. FIPS codes keep leading zeros.

## Geography

EPSG:4326. States from bundled us-atlas states-10m (Census / Natural Earth). Project points use ledger coordinates at geo_precision; records without coordinates keep a null geometry.

## License

Data compilation: CC BY 4.0. Source material and trademarks keep their own rights.

## Citation

Agunias, E. (2026). Japanese investment in U.S. states, 2014 to November 2026 [Data set]. https://edg-r.github.io/japan-us-investment-map/

## Reproduce

From the reproduction folder: python3 -I scripts/build_data.py [--v1], then python3 -I scripts/export_dataset.py. Any mismatch between the ledger, js/data.js and the exports aborts the export.

## Variables

Blank fields are missing, not zero. Allowed values list the categories present in this release. Stata stores categories as labeled integers in alphabetical order; use the value labels.

### Records

| Variable | Type | Units | Allowed values | Definition |
|---|---|---|---|---|
| id | string | none | text; blank = missing | Stable record identifier; join key between Records and Sources. |
| state_code | string | none | text; blank = missing | Two-letter U.S. postal code, including DC; join key to States. |
| state_fips | string | none | text; blank = missing | Two-character FIPS state code with leading zero, from bundled us-atlas. |
| state_name | string | none | text; blank = missing | State or District of Columbia name. |
| parent_en | string | none | text; blank = missing | Ultimate Japanese parent, English name. |
| parent_ja | string | none | text; blank = missing | Ultimate Japanese parent, official Japanese name. |
| group_en | string | none | text; blank = missing | Company group used by the map's company view (derived from parent_en). |
| group_ja | string | none | text; blank = missing | Company group, Japanese name. |
| investing_entity | string | none | text; blank = missing | Entity that made the investment. |
| target | string | none | text; blank = missing | Acquired company or business (acquisitions and stakes only). |
| partners | string | none | text; blank = missing | Non-Japanese co-investors, if any. |
| city | string | none | text; blank = missing | City of the site, or of the target headquarters for target_hq records. |
| lat | numeric | degrees (EPSG:4326) | number or blank | Latitude, EPSG:4326, at geo_precision; not necessarily a facility. |
| lon | numeric | degrees (EPSG:4326) | number or blank | Longitude, EPSG:4326, at geo_precision. |
| geo_precision | string | none | city; county; site; state | Precision of the coordinates: site, city, county or state. |
| project_en | string | none | text; blank = missing | Short description in English. |
| project_ja | string | none | text; blank = missing | Short description in Japanese. |
| sector_naics2 | string | none | 21; 22; 23; 31-33; 42; 44-45; 48-49; 51; 52; 53; 54; 55; 56; 61; 62; 72 | Two-digit NAICS sector (31-33, 44-45 and 48-49 as official ranges). |
| record_kind | string | none | acquisition; expansion; greenfield; joint_venture; minority_stake; real_estate | greenfield, expansion, joint_venture, acquisition, minority_stake or real_estate. |
| value_usd_m | numeric | USD millions (nominal) | number or blank | Event value, USD millions, nominal. Blank = undisclosed, not zero. |
| value_basis | string | none | announced_total; reported_cost; transaction_enterprise; transaction_equity | announced_total, reported_cost, transaction_equity, transaction_enterprise or undisclosed. |
| value_class | string | none | announced budget; paid or reported spent | Announced budget or paid or reported spent, derived from value_basis. |
| value_qualifier | string | none | about; at_least; exact; up_to | exact, at_least, about or up_to. |
| orig_currency | string | none | text; blank = missing | Currency of the reported value when not U.S. dollars. |
| orig_value_m | numeric | none | number or blank | Reported value in orig_currency, millions. |
| fx_rate | numeric | none | number or blank | orig_currency per U.S. dollar, Federal Reserve H.10, at fx_date. |
| fx_date | string | none | text; blank = missing | Date of the exchange rate. |
| jp_share_pct | numeric | percent | number or blank | Japanese ownership share of the event, percent, when disclosed. |
| jp_value_usd_m | numeric | USD millions (nominal) | number or blank | Implied Japanese value, USD millions, when disclosed. |
| target_voting_pct | numeric | percent | number or blank | Verified target voting power held after this transaction, percent. |
| fund_investment | integer | none | 0 = no; 1 = yes | 1 if the investor is an investment fund and the voting-power test applies. |
| announce_date | string | none | text; blank = missing | First public announcement: YYYY-MM-DD, YYYY-MM or YYYY (see date_precision). |
| date_precision | string | none | day; month; year | day, month or year. |
| year | integer | none | number or blank | This record’s announcement year. The map filters by year_allocations for revisions. |
| original_year | integer | none | number or blank | Announcement year of the first record in the revision chain. |
| year_allocations | string | none | text; blank = missing | JSON object mapping each credited year to USD millions. Blank for uncounted records. |
| unallocated_usd_m | numeric | USD millions (nominal) | number or blank | Verified cumulative amount without a verified year, USD millions. 年別集計に含めない時期未確定額（百万米ドル）。 |
| status | string | none | announced; canceled; closed_deal; operating; unconfirmed; under_construction; withdrawn | Status as of the cutoff: announced, under_construction, operating, closed_deal, canceled, withdrawn or unconfirmed. |
| status_date | string | none | text; blank = missing | Date of the latest evidence for status. |
| status_source | string | none | text; blank = missing | URL of the latest evidence for status. |
| jobs_announced | integer | none | number or blank | Jobs announced, when given. |
| supersedes | string | none | text; blank = missing | id of an earlier record this one restates. |
| superseded_by | string | none | text; blank = missing | id of the later record that restates this one; superseded records are not counted. |
| allocation_rule | string | none | site; target_hq | site (physical location) or target_hq (credited to the target's headquarters state). |
| below_threshold | integer | none | 0 = no; 1 = yes | 1 if value_usd_m is under USD 50 million. |
| confidence | string | none | high; low; medium | Derived field-level corroboration grade. See METHODOLOGY section 7. |
| counted_in_total | integer | none | 0 = no; 1 = yes | 1 if the record counts in totals (METHODOLOGY section 6). |
| not_counted_reason | string | none | text; blank = missing | Why a record is not counted, when it is not. |
| source_count | integer | none | number or blank | Number of sources in Sources for this record. |
| primary_source_count | integer | none | number or blank | Number of primary sources for this record. |
| notes | string | none | text; blank = missing | Caveats shown on the site. |
| notes_ja | string | none | text; blank = missing | Japanese translation of notes. |
| origin_lon | numeric | degrees (EPSG:4326) | number or blank | Longitude of the Japanese head office used for map arcs (not a financing source). |
| origin_lat | numeric | degrees (EPSG:4326) | number or blank | Latitude of the Japanese head office used for map arcs. |
| origin_label | string | none | text; blank = missing | Name of the Japanese head-office location used for map arcs. |
| shard | string | none | c1-coverage-gaps; c2-coverage-gaps; g1-southeast-a; g2-southeast-b; g3-great-lakes; g4-plains; g5-southwest-mountain; g6-pacific; g7-northeast; h1-handoffs; m1-acquisitions-2014-2017; m2-acquisitions-2018-2021; m3-acquisitions-2022-2026; z3-completeness | Research shard the record came from (v1 for converted version 1 records). |
| as_of | string | none | 2026-11-27 | Research cutoff of this release. |

### States

| Variable | Type | Units | Allowed values | Definition |
|---|---|---|---|---|
| state_fips | string | none | text; blank = missing | Two-character FIPS state code with leading zero, from bundled us-atlas. |
| state_code | string | none | text; blank = missing | Two-letter U.S. postal code, including DC; join key to States. |
| state_name | string | none | text; blank = missing | State or District of Columbia name. |
| documented_total_usd_million | numeric | USD millions (nominal) | number or blank | Sum of value_usd_m over counted records in the state. Blank = no counted value, not zero. |
| greenfield_total_usd_million | numeric | USD millions (nominal) | number or blank | As documented_total_usd_million, excluding acquisitions and stakes (the map's Greenfield only view). |
| announced_total_usd_million | numeric | USD millions (nominal) | number or blank | Counted value with value_basis announced_total. |
| paid_spent_usd_million | numeric | USD millions (nominal) | number or blank | Counted transaction equity, enterprise value and reported spending. |
| reported_cost_usd_million | numeric | USD millions (nominal) | number or blank | Counted value with value_basis reported_cost. |
| equity_value_usd_million | numeric | USD millions (nominal) | number or blank | Counted value with value_basis transaction_equity. |
| enterprise_value_usd_million | numeric | USD millions (nominal) | number or blank | Counted value with value_basis transaction_enterprise. |
| record_count | integer | none | number or blank | Records allocated to the state (superseded records excluded). |
| counted_record_count | integer | none | number or blank | Records counted in the state total. |
| not_counted_record_count | integer | none | number or blank | Records not counted (undisclosed value, canceled, withdrawn, low confidence). |
| operating_count | integer | none | number or blank | Records with status operating. |
| under_construction_count | integer | none | number or blank | Records with status under_construction. |
| announced_count | integer | none | number or blank | Records with status announced. |
| closed_deal_count | integer | none | number or blank | Records with status closed_deal. |
| unconfirmed_count | integer | none | number or blank | Records with status unconfirmed. |
| canceled_withdrawn_count | integer | none | number or blank | Records with status canceled or withdrawn. |
| no_state_total | integer | none | 0 = no; 1 = yes | 1 if the state has no counted value. Missing does not mean zero investment. |
| as_of | string | none | 2026-11-27 | Research cutoff of this release. |

### Sources

| Variable | Type | Units | Allowed values | Definition |
|---|---|---|---|---|
| id | string | none | text; blank = missing | Stable record identifier; join key between Records and Sources. |
| source_n | integer | none | number or blank | Order of the source within its record. |
| url | string | none | text; blank = missing | Source URL. |
| title | string | none | text; blank = missing | Source title. |
| publisher | string | none | text; blank = missing | Source publisher. |
| date | string | none | text; blank = missing | Source publication date. |
| type | string | none | primary; secondary | primary or secondary. |
| supports | string | none | text; blank = missing | Variables addressed by the source, separated by semicolons. |
| archived_url | string | none | text; blank = missing | Archived copy (Wayback Machine), when available. |
| language | string | none | text; blank = missing | Source language, when recorded. |
| independent_supports | string | none | text; blank = missing | Fields independently established by this publisher, after human review. |

### Exclusions

| Variable | Type | Units | Allowed values | Definition |
|---|---|---|---|---|
| shard | string | none | c1-coverage-gaps; c2-coverage-gaps; g1-southeast-a; g2-southeast-b; g3-great-lakes; g4-plains; g5-southwest-mountain; g6-pacific; g7-northeast; h1-handoffs; m1-acquisitions-2014-2017; m2-acquisitions-2018-2021; m3-acquisitions-2022-2026; z3-completeness | Research shard the record came from (v1 for converted version 1 records). |
| audit | string | none | text; blank = missing | Exclusion field written by the research shard. |
| candidate | string | none | text; blank = missing | Exclusion field written by the research shard. |
| id | string | none | text; blank = missing | Stable record identifier; join key between Records and Sources. |
| parent_en | string | none | text; blank = missing | Ultimate Japanese parent, English name. |
| reason | string | none | text; blank = missing | Exclusion field written by the research shard. |
| state_code | string | none | text; blank = missing | Two-letter U.S. postal code, including DC; join key to States. |
| urls | string | none | text; blank = missing | Exclusion field written by the research shard. |
| value_usd_m | numeric | USD millions (nominal) | number or blank | Event value, USD millions, nominal. Blank = undisclosed, not zero. |

## Geometry repair log

The quantized bundled topology has invalid rings in a few states. The GeoPackage repairs them with Shapely make_valid; the map topology is unchanged. Repairs: [{"state_code": "AL", "reason": "Too few points in geometry component[-88.3310233906339 30.2353870289603]", "method": "Shapely make_valid; polygon parts kept", "area_change_square_degrees": 0.0}, {"state_code": "AK", "reason": "Too few points in geometry component[-150.242755474855 61.1374822191122]", "method": "Shapely make_valid; polygon parts kept", "area_change_square_degrees": -4.547473508864641e-13}, {"state_code": "CA", "reason": "Too few points in geometry component[-119.058969264193 33.4912232563226]", "method": "Shapely make_valid; polygon parts kept", "area_change_square_degrees": 0.0}, {"state_code": "DE", "reason": "Too few points in geometry component[-75.5603153637536 39.630063805328]", "method": "Shapely make_valid; polygon parts kept", "area_change_square_degrees": 0.0}, {"state_code": "FL", "reason": "Too few points in geometry component[-80.7504344775448 24.8576733658237]", "method": "Shapely make_valid; polygon parts kept", "area_change_square_degrees": -5.329070518200751e-15}, {"state_code": "KY", "reason": "Too few points in geometry component[-89.4867760563606 36.4970731137211]", "method": "Shapely make_valid; polygon parts kept", "area_change_square_degrees": -7.105427357601002e-15}, {"state_code": "LA", "reason": "Too few points in geometry component[-88.8801853715537 30.0532663745537]", "method": "Shapely make_valid; polygon parts kept", "area_change_square_degrees": 3.552713678800501e-15}, {"state_code": "ME", "reason": "Too few points in geometry component[-68.370959495895 44.1933888817788]", "method": "Shapely make_valid; polygon parts kept", "area_change_square_degrees": -1.7763568394002505e-15}, {"state_code": "MD", "reason": "Too few points in geometry component[-75.9946199368994 37.9531792892829]", "method": "Shapely make_valid; polygon parts kept", "area_change_square_degrees": -2.220446049250313e-15}, {"state_code": "MI", "reason": "Too few points in geometry component[-85.394980904409 45.7783540109301]", "method": "Shapely make_valid; polygon parts kept", "area_change_square_degrees": 0.0}, {"state_code": "MS", "reason": "Too few points in geometry component[-88.5104880902809 30.2173467754577]", "method": "Shapely make_valid; polygon parts kept", "area_change_square_degrees": 0.0}, {"state_code": "NY", "reason": "Too few points in geometry component[-72.0356286626866 41.2554047399374]", "method": "Shapely make_valid; polygon parts kept", "area_change_square_degrees": -7.105427357601002e-15}, {"state_code": "NC", "reason": "Too few points in geometry component[-75.7254228874289 35.9361071357614]", "method": "Shapely make_valid; polygon parts kept", "area_change_square_degrees": -3.552713678800501e-15}, {"state_code": "OH", "reason": "Too few points in geometry component[-82.7353140556406 41.6033239146291]", "method": "Shapely make_valid; polygon parts kept", "area_change_square_degrees": 0.0}, {"state_code": "OR", "reason": "Self-intersection[-119.999364290343 41.9941960738507]", "method": "Shapely make_valid; polygon parts kept", "area_change_square_degrees": -1.4210854715202004e-14}, {"state_code": "RI", "reason": "Too few points in geometry component[-71.3644306860069 41.6608809138991]", "method": "Shapely make_valid; polygon parts kept", "area_change_square_degrees": 5.551115123125783e-17}, {"state_code": "VA", "reason": "Too few points in geometry component[-75.9982092308923 37.8483740070301]", "method": "Shapely make_valid; polygon parts kept", "area_change_square_degrees": 3.552713678800501e-15}, {"state_code": "WA", "reason": "Too few points in geometry component[-122.651852551126 48.5488215131051]", "method": "Shapely make_valid; polygon parts kept", "area_change_square_degrees": -1.0658141036401503e-14}, {"state_code": "WI", "reason": "Too few points in geometry component[-87.3762711885119 45.1993477794678]", "method": "Shapely make_valid; polygon parts kept", "area_change_square_degrees": -7.105427357601002e-15}]
