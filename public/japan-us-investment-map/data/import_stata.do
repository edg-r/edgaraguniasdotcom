* Run from the extracted data folder. Requires Stata 14 or later.
version 14
clear all
set more off

import delimited using "japan_us_investment_records.csv", clear varnames(1) encoding("utf-8") stringcols(_all) bindquote(strict)
label variable id "Stable record identifier; join key between Records and Sources."
label variable state_code "Two-letter U.S. postal code, including DC; join key to States."
label variable state_fips "Two-character FIPS state code with leading zero, from bundled us-atlas."
label variable state_name "State or District of Columbia name."
label variable parent_en "Ultimate Japanese parent, English name."
label variable parent_ja "Ultimate Japanese parent, official Japanese name."
label variable group_en "Company group used by the map's company view (derived from parent_en)."
label variable group_ja "Company group, Japanese name."
label variable investing_entity "Entity that made the investment."
label variable target "Acquired company or business (acquisitions and stakes only)."
label variable partners "Non-Japanese co-investors, if any."
label variable city "City of the site, or of the target headquarters for target_hq records."
destring lat, replace
label variable lat "Latitude, EPSG:4326, at geo_precision; not necessarily a facility."
destring lon, replace
label variable lon "Longitude, EPSG:4326, at geo_precision."
label variable geo_precision "Precision of the coordinates: site, city, county or state."
label variable project_en "Short description in English."
label variable project_ja "Short description in Japanese."
label variable sector_naics2 "Two-digit NAICS sector (31-33, 44-45 and 48-49 as official ranges)."
label variable record_kind "greenfield, expansion, joint_venture, acquisition, minority_stake or real_estate"
destring value_usd_m, replace
label variable value_usd_m "Event value, USD millions, nominal. Blank = undisclosed, not zero."
label variable value_basis "announced_total, reported_cost, transaction_equity, transaction_enterprise or un"
label variable value_class "Announced budget or paid or reported spent, derived from value_basis."
label variable value_qualifier "exact, at_least, about or up_to."
label variable orig_currency "Currency of the reported value when not U.S. dollars."
destring orig_value_m, replace
label variable orig_value_m "Reported value in orig_currency, millions."
destring fx_rate, replace
label variable fx_rate "orig_currency per U.S. dollar, Federal Reserve H.10, at fx_date."
label variable fx_date "Date of the exchange rate."
destring jp_share_pct, replace
label variable jp_share_pct "Japanese ownership share of the event, percent, when disclosed."
destring jp_value_usd_m, replace
label variable jp_value_usd_m "Implied Japanese value, USD millions, when disclosed."
destring target_voting_pct, replace
label variable target_voting_pct "Verified target voting power held after this transaction, percent."
destring fund_investment, replace
label variable fund_investment "1 if the investor is an investment fund and the voting-power test applies."
label variable announce_date "First public announcement: YYYY-MM-DD, YYYY-MM or YYYY (see date_precision)."
label variable date_precision "day, month or year."
destring year, replace
label variable year "This record’s announcement year. The map filters by year_allocations for revisio"
destring original_year, replace
label variable original_year "Announcement year of the first record in the revision chain."
label variable year_allocations "JSON object mapping each credited year to USD millions. Blank for uncounted reco"
destring unallocated_usd_m, replace
label variable unallocated_usd_m "Verified cumulative amount without a verified year, USD millions. 年別集計に含めない時期未確定"
label variable status "Status as of the cutoff: announced, under_construction, operating, closed_deal, "
label variable status_date "Date of the latest evidence for status."
label variable status_source "URL of the latest evidence for status."
destring jobs_announced, replace
label variable jobs_announced "Jobs announced, when given."
label variable supersedes "id of an earlier record this one restates."
label variable superseded_by "id of the later record that restates this one; superseded records are not counte"
label variable allocation_rule "site (physical location) or target_hq (credited to the target's headquarters sta"
destring below_threshold, replace
label variable below_threshold "1 if value_usd_m is under USD 50 million."
label variable confidence "Derived field-level corroboration grade. See METHODOLOGY section 7."
destring counted_in_total, replace
label variable counted_in_total "1 if the record counts in totals (METHODOLOGY section 6)."
label variable not_counted_reason "Why a record is not counted, when it is not."
destring source_count, replace
label variable source_count "Number of sources in Sources for this record."
destring primary_source_count, replace
label variable primary_source_count "Number of primary sources for this record."
label variable notes "Caveats shown on the site."
label variable notes_ja "Japanese translation of notes."
destring origin_lon, replace
label variable origin_lon "Longitude of the Japanese head office used for map arcs (not a financing source)"
destring origin_lat, replace
label variable origin_lat "Latitude of the Japanese head office used for map arcs."
label variable origin_label "Name of the Japanese head-office location used for map arcs."
label variable shard "Research shard the record came from (v1 for converted version 1 records)."
label variable as_of "Research cutoff of this release."
encode allocation_rule, gen(category_tmp)
drop allocation_rule
rename category_tmp allocation_rule
label variable allocation_rule "site (physical location) or target_hq (credited to the target's headquarters sta"
encode confidence, gen(category_tmp)
drop confidence
rename category_tmp confidence
label variable confidence "Derived field-level corroboration grade. See METHODOLOGY section 7."
encode date_precision, gen(category_tmp)
drop date_precision
rename category_tmp date_precision
label variable date_precision "day, month or year."
encode geo_precision, gen(category_tmp)
drop geo_precision
rename category_tmp geo_precision
label variable geo_precision "Precision of the coordinates: site, city, county or state."
encode record_kind, gen(category_tmp)
drop record_kind
rename category_tmp record_kind
label variable record_kind "greenfield, expansion, joint_venture, acquisition, minority_stake or real_estate"
encode sector_naics2, gen(category_tmp)
drop sector_naics2
rename category_tmp sector_naics2
label variable sector_naics2 "Two-digit NAICS sector (31-33, 44-45 and 48-49 as official ranges)."
encode shard, gen(category_tmp)
drop shard
rename category_tmp shard
label variable shard "Research shard the record came from (v1 for converted version 1 records)."
encode status, gen(category_tmp)
drop status
rename category_tmp status
label variable status "Status as of the cutoff: announced, under_construction, operating, closed_deal, "
encode value_basis, gen(category_tmp)
drop value_basis
rename category_tmp value_basis
label variable value_basis "announced_total, reported_cost, transaction_equity, transaction_enterprise or un"
encode value_class, gen(category_tmp)
drop value_class
rename category_tmp value_class
label variable value_class "Announced budget or paid or reported spent, derived from value_basis."
encode value_qualifier, gen(category_tmp)
drop value_qualifier
rename category_tmp value_qualifier
label variable value_qualifier "exact, at_least, about or up_to."
assert _N == 409
quietly summarize value_usd_m if counted_in_total == 1
assert abs(r(sum) - 331789.2421103068) < 0.001
save "japan_us_investment_records.dta", replace

import delimited using "japan_us_investment_states.csv", clear varnames(1) encoding("utf-8") stringcols(_all) bindquote(strict)
label variable state_fips "Two-character FIPS state code with leading zero, from bundled us-atlas."
label variable state_code "Two-letter U.S. postal code, including DC; join key to States."
label variable state_name "State or District of Columbia name."
destring documented_total_usd_million, replace
label variable documented_total_usd_million "Sum of value_usd_m over counted records in the state. Blank = no counted value, "
destring greenfield_total_usd_million, replace
label variable greenfield_total_usd_million "As documented_total_usd_million, excluding acquisitions and stakes (the map's Gr"
destring announced_total_usd_million, replace
label variable announced_total_usd_million "Counted value with value_basis announced_total."
destring paid_spent_usd_million, replace
label variable paid_spent_usd_million "Counted transaction equity, enterprise value and reported spending."
destring reported_cost_usd_million, replace
label variable reported_cost_usd_million "Counted value with value_basis reported_cost."
destring equity_value_usd_million, replace
label variable equity_value_usd_million "Counted value with value_basis transaction_equity."
destring enterprise_value_usd_million, replace
label variable enterprise_value_usd_million "Counted value with value_basis transaction_enterprise."
destring record_count, replace
label variable record_count "Records allocated to the state (superseded records excluded)."
destring counted_record_count, replace
label variable counted_record_count "Records counted in the state total."
destring not_counted_record_count, replace
label variable not_counted_record_count "Records not counted (undisclosed value, canceled, withdrawn, low confidence)."
destring operating_count, replace
label variable operating_count "Records with status operating."
destring under_construction_count, replace
label variable under_construction_count "Records with status under_construction."
destring announced_count, replace
label variable announced_count "Records with status announced."
destring closed_deal_count, replace
label variable closed_deal_count "Records with status closed_deal."
destring unconfirmed_count, replace
label variable unconfirmed_count "Records with status unconfirmed."
destring canceled_withdrawn_count, replace
label variable canceled_withdrawn_count "Records with status canceled or withdrawn."
destring no_state_total, replace
label variable no_state_total "1 if the state has no counted value. Missing does not mean zero investment."
label variable as_of "Research cutoff of this release."
assert _N == 51
quietly summarize documented_total_usd_million
assert abs(r(sum) - 331789.2421103068) < 0.001
save "japan_us_investment_states.dta", replace

import delimited using "japan_us_investment_sources.csv", clear varnames(1) encoding("utf-8") stringcols(_all) bindquote(strict)
label variable id "Stable record identifier; join key between Records and Sources."
destring source_n, replace
label variable source_n "Order of the source within its record."
label variable url "Source URL."
label variable title "Source title."
label variable publisher "Source publisher."
label variable date "Source publication date."
label variable type "primary or secondary."
label variable supports "Variables addressed by the source, separated by semicolons."
label variable archived_url "Archived copy (Wayback Machine), when available."
label variable language "Source language, when recorded."
label variable independent_supports "Fields independently established by this publisher, after human review."
encode type, gen(category_tmp)
drop type
rename category_tmp type
label variable type "primary or secondary."
assert _N == 1930
save "japan_us_investment_sources.dta", replace

