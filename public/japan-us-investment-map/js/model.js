/* Data model: reads window.MAP_INDEX (written by scripts/build_data.py),
   applies view filters, aggregates records and loads evidence on demand. */
(function () {
  const raw = window.MAP_INDEX;
  const i18n = window.I18N;
  const COMPANY_KINDS = new Set(["acquisition", "minority_stake"]);
  const YEAR_MIN = raw.yearMin || 2014;
  const YEAR_MAX = raw.yearMax || 2026;

  const states = raw.states.slice();
  const stateByCode = new Map(states.map((s) => [s.code, s]));
  const all = raw.records.map((r) => Object.assign({}, r, {
    companyEvent: COMPANY_KINDS.has(r.kind) || r.alloc === "target_hq",
    hasOrigin: Array.isArray(r.origin) && Number.isFinite(r.origin[0]) && Number.isFinite(r.origin[1]),
  }));
  // A record restated by a later one stays in the downloads, not on the map.
  const records = all.filter((r) => !r.superseded_by && stateByCode.has(r.state));
  const byId = new Map(all.map((r) => [r.id, r]));
  let detailsRequest;
  function loadDetails() {
    if (detailsRequest) return detailsRequest;
    detailsRequest = new Promise((resolve, reject) => {
      const script = document.createElement("script");
      script.src = "js/data.js?v=" + raw.detailsVersion;
      const fail = () => {
        script.remove();
        reject(new Error("Record details unavailable"));
      };
      script.onerror = fail;
      script.onload = () => {
        const data = window.MAP_DATA;
        delete window.MAP_DATA;
        if (!data?.records || data.records.length !== all.length || data.records.some((r) => !byId.has(r.id))) {
          fail();
          return;
        }
        for (const { id, notes, notes_ja, sources } of data.records) {
          Object.assign(byId.get(id), { notes, notes_ja, sources });
        }
        script.remove();
        resolve();
      };
      document.head.append(script);
    }).catch((error) => {
      detailsRequest = undefined;
      throw error;
    });
    return detailsRequest;
  }
  for (const r of records) i18n.registerCompany(r.group, r.group_ja, r.group_kana);

  const sectorCounts = new Map();
  for (const r of records) if (r.sector) sectorCounts.set(r.sector, (sectorCounts.get(r.sector) || 0) + 1);
  const sectors = [...sectorCounts.keys()].sort((a, b) => parseInt(a, 10) - parseInt(b, 10));
  // Offer a sector filter only when nearly every record carries a code.
  const sectorsClean = records.length > 0 && records.filter((r) => r.sector).length / records.length >= 0.9 && sectors.length > 1;

  const DEFAULTS = Object.freeze({ from: YEAR_MAX, to: YEAR_MAX, scope: "all", sector: "all" });
  function normalizeFilters(f) {
    const out = Object.assign({}, DEFAULTS, f);
    out.from = Math.max(YEAR_MIN, Math.min(YEAR_MAX, parseInt(out.from, 10) || DEFAULTS.from));
    out.to = Math.max(YEAR_MIN, Math.min(YEAR_MAX, parseInt(out.to, 10) || YEAR_MAX));
    if (out.from > out.to) [out.from, out.to] = [out.to, out.from];
    if (out.scope !== "greenfield") out.scope = "all";
    if (out.sector !== "all" && !sectorCounts.has(out.sector)) out.sector = "all";
    if (!sectorsClean) out.sector = "all";
    return out;
  }
  function fullYears(f) {
    return f.from <= YEAR_MIN && f.to >= YEAR_MAX;
  }
  function activeCount(f) {
    return (f.from === DEFAULTS.from && f.to === DEFAULTS.to ? 0 : 1) + (f.scope !== "all" ? 1 : 0) + (f.sector !== "all" ? 1 : 0);
  }
  function sameFilters(a, b) {
    return a.from === b.from && a.to === b.to && a.scope === b.scope && a.sector === b.sector;
  }
  function passesNonYear(r, f) {
    if (f.scope === "greenfield" && r.companyEvent) return false;
    if (f.sector !== "all" && r.sector !== f.sector) return false;
    return true;
  }
  function matches(r, f) {
    if (!passesNonYear(r, f)) return false;
    if (r.year_allocations && fullYears(f)) return true;
    if (r.year_allocations) return Object.keys(r.year_allocations).some((year) => year >= f.from && year <= f.to);
    if (r.year == null) return fullYears(f);
    return r.year >= f.from && r.year <= f.to;
  }
  function annualTotals(f) {
    const totals = Array.from({ length: YEAR_MAX - YEAR_MIN + 1 }, (_, index) => ({
      year: YEAR_MIN + index, total: 0,
    }));
    for (const r of records) {
      if (!r.counted || !passesNonYear(r, f)) continue;
      for (const [year, amount] of Object.entries(r.year_allocations || { [r.year]: r.value })) {
        const bucket = totals[year - YEAR_MIN];
        if (bucket) bucket.total += amount;
      }
    }
    return totals;
  }
  function byValue(a, b) {
    return (b.counted ? b.value : -1) - (a.counted ? a.value : -1) || String(a.group).localeCompare(String(b.group)) || a.id.localeCompare(b.id);
  }

  function slug(name) {
    return String(name).toLowerCase().replace(/[^a-z0-9]+/g, "-").replace(/^-|-$/g, "");
  }

  function aggregate(f) {
    f = normalizeFilters(f);
    const list = records.filter((r) => matches(r, f)).map((r) => {
      if (!r.year_allocations || fullYears(f)) return r;
      const amount = Object.entries(r.year_allocations)
        .filter(([year]) => year >= f.from && year <= f.to)
        .reduce((sum, [, value]) => sum + value, 0);
      if (Math.abs(amount - r.value) < 1e-7) return r;
      // Inherit evidence that can be loaded asynchronously after aggregation.
      return Object.assign(Object.create(r), { value: amount, fullValue: r.value,
        jp_value: r.jp_share == null ? null : amount * r.jp_share / 100 });
    });
    const byState = new Map(states.map((s) => [s.code, { code: s.code, name: s.name, records: [], total: null, counted: 0, unpriced: 0 }]));
    const companyMap = new Map();
    let total = 0;
    for (const r of list) {
      const st = byState.get(r.state);
      st.records.push(r);
      if (r.counted) { st.total = (st.total || 0) + r.value; st.counted += 1; total += r.value; } else st.unpriced += 1;
      let c = companyMap.get(r.group);
      if (!c) companyMap.set(r.group, c = { name: r.group, slug: slug(r.group), records: [], total: null, states: new Set(), byState: new Map() });
      c.records.push(r);
      c.states.add(r.state);
      if (r.counted) {
        c.total = (c.total || 0) + r.value;
        c.byState.set(r.state, (c.byState.get(r.state) || 0) + r.value);
      }
    }
    for (const st of byState.values()) st.records.sort(byValue);
    const companies = [...companyMap.values()];
    for (const c of companies) {
      c.records.sort((a, b) => byValue(a, b) || a.state.localeCompare(b.state));
      c.search = i18n.foldKana([c.name, i18n.companySearchText(c.name),
        ...c.records.flatMap((r) => [r.parent_en, r.parent_ja, r.entity, r.target])].filter(Boolean).join(" "));
    }
    const largest = list.filter((r) => r.counted).sort(byValue)[0] || null;
    const coverage = raw.mode === "research" ? list.filter((r) => r.counted && !r.below) : list;
    return {
      filters: f, list, byState, companies, total: list.some((r) => r.counted) ? total : null,
      companyByName: companyMap, companyBySlug: new Map(companies.map((c) => [c.slug, c])),
      events: list.length,
      coverageEvents: coverage.length,
      coverageStates: new Set(coverage.map((r) => r.state)).size,
      statesWithRecords: [...byState.values()].filter((s) => s.records.length).length,
      statesWithTotal: [...byState.values()].filter((s) => s.total != null).length,
      undatedHidden: fullYears(f) ? 0 : records.filter((r) => r.year == null && passesNonYear(r, f)).length,
      largest,
    };
  }

  // Fixed color and width domains, from the unfiltered view, so a color means
  // the same amount whatever the filter.
  const baseline = aggregate({ from: YEAR_MIN, to: YEAR_MAX });
  const stateTotals = [...baseline.byState.values()].map((s) => s.total).filter((v) => v != null && v > 0);
  const domain = { min: Math.min(...stateTotals, Infinity), max: Math.max(...stateTotals, 0) };
  if (!Number.isFinite(domain.min)) { domain.min = 1; domain.max = 10; }
  if (domain.max <= domain.min) domain.max = domain.min * 10;

  function valueSubtotals(list) {
    let paid = 0;
    let budget = 0;
    for (const r of list) {
      if (!r.counted) continue;
      if (r.value_class === "announced budget") budget += r.value;
      if (r.value_class === "paid or reported spent") paid += r.value;
    }
    return { paid, budget };
  }

  // Status keys separate facility stages from deal stages.
  function statusKey(r) {
    const deal = COMPANY_KINDS.has(r.kind);
    switch (r.status) {
      case "announced": return deal ? "dealAnnounced" : "announced";
      case "under_construction": return "underConstruction";
      case "operating": return "operating";
      case "closed_deal": return "closedDeal";
      case "unconfirmed": return deal ? "dealUnconfirmed" : "unconfirmed";
      case "canceled": return "canceled";
      case "withdrawn": return "withdrawn";
      default: return "unconfirmed";
    }
  }
  const STATUS_ORDER = ["operating", "closedDeal", "underConstruction", "announced", "dealAnnounced", "unconfirmed", "dealUnconfirmed", "canceled", "withdrawn"];
  const STAGE = { operating: "live", closedDeal: "live", underConstruction: "pending", announced: "pending", dealAnnounced: "pending",
    unconfirmed: "other", dealUnconfirmed: "other", canceled: "ended", withdrawn: "ended" };
  function stageOf(r) {
    return STAGE[statusKey(r)];
  }
  const BASIS_ORDER = ["announced_total", "reported_cost", "transaction_equity", "transaction_enterprise"];
  function summarize(list) {
    const status = new Map();
    const basis = new Map();
    let undisclosed = 0;
    for (const r of list) {
      const key = statusKey(r);
      status.set(key, (status.get(key) || 0) + 1);
      if (r.counted) basis.set(r.basis, (basis.get(r.basis) || 0) + r.value);
      else if (r.value == null) undisclosed += 1;
    }
    return {
      status: STATUS_ORDER.filter((k) => status.has(k)).map((k) => ({ key: k, n: status.get(k), stage: STAGE[k] })),
      basis: BASIS_ORDER.filter((k) => basis.has(k)).map((k) => ({ key: k, amount: basis.get(k) })),
      undisclosed,
    };
  }
  // One qualifier for a set of amounts, when every counted record shares it.
  function sharedQualifier(list) {
    const kinds = new Set(list.filter((r) => r.counted).map((r) => r.qualifier));
    if (kinds.size !== 1) return "";
    const q = [...kinds][0];
    return q === "at_least" || q === "about" || q === "up_to" ? q : "";
  }

  // Hash: "#NC&from=2018&to=2024&scope=greenfield&sector=31-33&lang=ja".
  const FILTER_KEYS = ["from", "to", "scope", "sector"];
  function parseHash(text) {
    const out = { target: "", company: null, filters: {}, hasFilters: false };
    for (const part of String(text || "").split("&")) {
      if (!part) continue;
      let decoded;
      try { decoded = decodeURIComponent(part); } catch (e) { continue; }
      const eq = decoded.indexOf("=");
      const key = eq > 0 ? decoded.slice(0, eq) : null;
      const value = eq > 0 ? decoded.slice(eq + 1) : decoded;
      if (key === "company") out.company = value;
      else if (key && FILTER_KEYS.includes(key)) { out.filters[key] = value; out.hasFilters = true; }
      else if (key === "lang") continue;
      else if (!key && !out.target) out.target = value;
    }
    // Older links omitted either endpoint when it matched the full range.
    if ("to" in out.filters && !("from" in out.filters)) out.filters.from = YEAR_MIN;
    return out;
  }
  function filterHash(f) {
    const parts = [];
    if (f.from !== DEFAULTS.from || f.to !== DEFAULTS.to) {
      parts.push("from=" + f.from, "to=" + f.to);
    }
    if (f.scope !== "all") parts.push("scope=" + f.scope);
    if (f.sector !== "all") parts.push("sector=" + encodeURIComponent(f.sector));
    return parts;
  }

  window.JIM_MODEL = {
    raw, mode: raw.mode, asOf: raw.asOf, cutoff: raw.cutoff, threshold: raw.threshold,
    YEAR_MIN, YEAR_MAX, DEFAULTS, states, stateByCode, records, all, byId, sectors, sectorsClean,
    domain, baseline, COMPANY_KINDS,
    normalizeFilters, fullYears, activeCount, sameFilters, matches, annualTotals, aggregate, slug, loadDetails,
    statusKey, stageOf, summarize, sharedQualifier, valueSubtotals, parseHash, filterHash,
  };
})();
