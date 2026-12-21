/* Japanese investment map: map drawing, panels and interaction.
   Data and filters: js/model.js. Card markup: js/cards.js. Strings: js/i18n.js.
   State color uses the filtered documented subtotal on a fixed log scale.
   SVG nodes persist across redraws; a camera change only moves them, so
   keyboard focus on a state survives panels opening and closing. */
(function () {
  /* Log ramps: more green means more documented funding. Blank totals use the hatch. */
  const LIGHT = ["#e7f6ec", "#b7e4c7", "#6fbf8d", "#2d9a58", "#15723c", "#08472a"];
  const DARK = ["#143528", "#20573c", "#328254", "#4eaf76", "#75cf99", "#9be5b4"];
  const i18n = window.I18N;
  const model = window.JIM_MODEL;
  const cards = window.JIM_CARDS;
  const t = i18n.t;
  const tn = i18n.tn;
  const esc = cards.esc;

  const reducedMotion = window.matchMedia("(prefers-reduced-motion: reduce)");
  const touchInput = window.matchMedia("(hover: none), (pointer: coarse)");
  const svg = d3.select("#map");
  const baseSvg = d3.select("#map-base");
  const motionCanvas = document.getElementById("map-motion");
  const mapLayers = () => [baseSvg.node(), svg.node(), motionCanvas];
  const stage = document.getElementById("stage");
  const panel = document.getElementById("panel");
  const tip = document.getElementById("tip");
  const legend = document.getElementById("legend");
  const header = document.querySelector("header");
  const miniMapButton = document.getElementById("mini-map-back");
  const motionButton = document.getElementById("flow-motion");
  const companiesButton = document.getElementById("companies-open");
  const rankingButton = document.getElementById("ranking-open");
  const companyChip = document.getElementById("company-focus");
  const selectionStatus = document.getElementById("selection-status");
  const filtersToggle = document.getElementById("filters-toggle");
  const timelineToggle = document.getElementById("timeline-open");
  const legendToggle = document.getElementById("legend-open");
  const mobileLayout = window.matchMedia("(max-width: 860px)");
  const mobileDisclosures = [
    [filtersToggle, header, "filters-open"],
    [timelineToggle, document.getElementById("timeline"), "is-open"],
    [legendToggle, legend, "is-open"],
  ];
  let mobileDisclosure = null;
  const yearFrom = document.getElementById("year-from");
  const yearTo = document.getElementById("year-to");
  const timelinePlot = document.querySelector(".timeline-plot");
  const timelineChart = d3.select("#timeline-chart");
  const timelineYears = d3.range(model.YEAR_MIN, model.YEAR_MAX + 1);
  const sectorSelect = document.getElementById("sector");

  const stateByCode = model.stateByCode;
  const stateByName = new Map(model.states.map((s) => [s.name, s]));
  const stateFeatures = topojson.feature(window.US_ATLAS, window.US_ATLAS.objects.states).features
    .filter((feature) => stateByName.has(feature.properties.name));
  for (const feature of stateFeatures) feature.properties.code = stateByName.get(feature.properties.name).code;
  const meshCache = new Map();

  const PORTS = ["Tsuruoka", "Tokyo area", "Nagoya area", "Osaka area", "Western Japan"];
  const PORT_KEYS = { "Tsuruoka": "regionTsuruoka", "Tokyo area": "regionTokyo", "Nagoya area": "regionNagoya",
    "Osaka area": "regionOsaka", "Western Japan": "regionWestern" };
  const PORT_AT = { "Tsuruoka": [139.830214, 38.700414], "Tokyo area": [139.749462, 35.686963],
    "Nagoya area": [136.913046, 35.156943], "Osaka area": [135.503754, 34.691095], "Western Japan": [132.440967, 34.389781] };
  const MOTION_LIMIT = 24;
  const LOGO_ALIASES = new Map([
    ["aisin-corporation", "aisin"],
    ["dai-ichi-life-insurance", "dai-ichi-life"],
    ["shin-etsu-chemical-co-ltd", "shin-etsu-chemical"],
    ["sony-group-corporation", "sony"],
  ]);

  const params = new URLSearchParams(location.search);
  const qMode = params.get("mode");
  let mode = qMode === "heat" || qMode === "flows" ? qMode : "both";
  let filters = filtersForHash(model.parseHash(i18n.hashBase()));
  let agg = model.aggregate(filters);
  let timelineKey = "", timelineDragging = false, timelineFade, mapShift;
  let hoverCompany = null, hoveredPanelRow = null, focusedPanelRow = null;
  let hoverCode = null, hoverFlow = null;
  let selectedCode = null, selectedFlow = null, selectedCompany = null;
  let lastFocus = "NC";
  let lastCompany = null;
  let hashTarget = "";
  let panelOpener = null;
  let panelView = "details";
  let companySort = "amount", companyAscending = false, companySearch = "";
  let rankingSort = "amount", rankingAscending = false;
  let sheetHeight = null, sheetFraction = 0.42, sheetDrag = null;
  let renderedFrame = "";
  let resizeQueued = false, booted = false;
  let motionPaused = false;
  try { motionPaused = localStorage.getItem("ji-flow-motion-paused") === "true"; } catch (e) {}
  let statusMessage = null;
  let geo = null;
  let flowEls = [];
  let flowKey = "";
  let labelKey = "";
  let centroids = new Map();
  let originNodes = [];
  const hits = new Map();
  const labelMetrics = new Map();

  // ------------------------------------------------------------ helpers
  function theme() { return document.documentElement.getAttribute("data-theme") === "dark" ? "dark" : "light"; }
  function reduced() { return reducedMotion.matches; }
  function mobileWidth() { return stage.clientWidth <= 860; }
  // Phones: an open state or company becomes a full-height reading view with the
  // map shrunk to a floating thumbnail in the header.
  const phoneLayout = window.matchMedia("(max-width: 599px)");
  const FOCUS_VIEWS = new Set(["details", "company", "companies", "ranking"]);
  function focusView() { return phoneLayout.matches && !panel.hidden && FOCUS_VIEWS.has(panelView); }
  // Any width: an open state or company retitles the header with its own total.
  function contextView() { return !panel.hidden && (panelView === "details" || panelView === "company"); }
  function syncFocusView() {
    const on = focusView();
    document.body.classList.toggle("focus-view", on);
    document.body.classList.toggle("context-view", on || contextView());
    miniMapButton.hidden = !on;
    renderHeaderText();
    document.documentElement.style.setProperty("--hdr-h", header.offsetHeight + "px");
  }
  function norm(value) { return Math.log(value / model.domain.min) / Math.log(model.domain.max / model.domain.min); }
  function colorFor(total) {
    const x = Math.max(0, Math.min(1, norm(total)));
    return d3.interpolateRgbBasis(theme() === "light" ? LIGHT : DARK)(x);
  }
  function fillFor(code) {
    const s = agg.byState.get(code);
    if (!s || !s.records.length) return "var(--empty)";
    if (s.total == null) return "url(#unquantified)";
    return mode === "flows" ? "var(--flat)" : colorFor(s.total);
  }
  function formatShort(m) { return i18n.money(m, "short"); }
  function formatTick(m) { return i18n.money(m, "tick"); }
  function formatLong(m) { return i18n.money(m, "long"); }
  function stateName(code) {
    const s = stateByCode.get(code);
    return i18n.stateName(code, s ? s.name : code);
  }
  function companyLabel(name) { return i18n.companyName(name); }
  function monogram(name) {
    const parts = String(name).split(/[^A-Za-z0-9]+/).filter(Boolean);
    return ((parts[0] || "?").slice(0, 1) + (parts[1] ? parts[1].slice(0, 1) : "")).toUpperCase();
  }
  function logoMark(company) {
    const mono = esc(monogram(company));
    const slug = model.slug(company);
    const asset = LOGO_ALIASES.get(slug) || slug;
    return '<span class="logo" data-logo="' + slug + '" aria-hidden="true"><img src="logos/' + asset +
      '.png?v=20261128e" alt="" loading="lazy" decoding="async" onerror="this.parentNode.classList.add(\'is-fallback\')"><span class="mono">' + mono + "</span></span>";
  }
  function stateTotalText(code) {
    const s = agg.byState.get(code);
    return i18n.qualified(model.sharedQualifier(s.records), formatLong(s.total));
  }
  function setStatus(fn) {
    statusMessage = fn;
    selectionStatus.textContent = fn ? fn() : "";
  }
  function portOf(r) {
    const p = r.hasOrigin ? r.origin : PORT_AT["Tokyo area"];
    return p[1] >= 37 ? "Tsuruoka" : p[0] >= 138 ? "Tokyo area" : p[0] >= 136 ? "Nagoya area" : p[0] >= 134 ? "Osaka area" : "Western Japan";
  }
  function activeCode() { return hoverCode || selectedCode; }
  function flowCompany() { return hoverCompany || (hoverCode ? null : selectedCompany); }
  // Flows show for a selected company or state; Both and Flows show them all.
  // On phones a selected state keeps the whole map; a company still shows Japan.
  function layoutFlows() {
    if (document.body.classList.contains("focus-view")) return false;
    if (mode !== "heat" || selectedCompany) return true;
    return !mobileWidth() && !!selectedCode;
  }

  // ------------------------------------------------------------ header
  function rangeText() {
    const f = agg.filters;
    if (f.from === f.to) return i18n.year(f.from);
    const to = f.to >= model.YEAR_MAX ? i18n.monthYear(model.asOf) : i18n.year(f.to);
    return t("rangeYears", { from: i18n.year(f.from), to });
  }
  function coverageText() {
    return t(model.mode === "research" ? "coverageResearch" : "coverageV1",
      { events: tn("events", agg.coverageEvents), states: tn("states", agg.coverageStates), range: rangeText() });
  }
  function focusSummary() {
    if (!document.body.classList.contains("context-view")) return null;
    if (panelView === "companies" || panelView === "ranking") {
      return { title: t(panelView === "companies" ? "titleCompanies" : "title"), total: agg.total, coverage: coverageText(), list: true };
    }
    if (panelView === "details" && selectedCode) {
      const s = agg.byState.get(selectedCode);
      const q = s && model.sharedQualifier(s.records);
      return s && { title: t("titleState", { state: stateName(selectedCode) }), total: s.total, records: s.records,
        qualifier: q ? t(q === "at_least" ? "atLeast" : q === "about" ? "about" : "upTo") : "",
        coverage: t("focusCoverage", { events: tn("events", s.records.length), range: rangeText() }) };
    }
    if (panelView === "company" && selectedCompany) {
      const c = agg.companyByName.get(selectedCompany) || { records: [], total: null, states: new Set() };
      return { title: t("titleCompany", { company: companyLabel(selectedCompany) }), total: c.total, records: c.records,
        coverage: t("focusCoverage", { events: tn("events", c.records.length), range: t("rangeStates", { states: tn("states", c.states.size), range: rangeText() }) }) };
    }
    return null;
  }
  function renderHeaderText() {
    const focus = focusSummary();
    document.querySelector("h1").textContent = focus ? focus.title : t("title");
    const total = focus ? focus.total : agg.total;
    const amount = total == null ? formatLong(null) : i18n.money(total, "headline");
    document.getElementById("stat-value").textContent = focus && focus.qualifier ? focus.qualifier + " " + amount : amount;
    document.querySelector(".stat-label").hidden = !!focus;
    document.getElementById("stat-coverage").textContent = focus ? focus.coverage : coverageText();
    const subtotals = model.valueSubtotals(focus?.records || agg.list);
    document.getElementById("stat-subtotals").textContent = t("statSubtotals", {
      paid: i18n.money(subtotals.paid, "headline"), budget: i18n.money(subtotals.budget, "headline"),
    });
    const pending = (focus?.records || agg.list).reduce((sum, r) => sum + (r.unallocated_usd_m || 0), 0);
    if (pending && model.fullYears(filters)) document.getElementById("stat-subtotals").textContent += " · " + t("timingPending", { amount: i18n.money(pending, "headline") });
    document.getElementById("about-open").setAttribute("aria-label", t("aboutOpenLabel", { amount, coverage: coverageText() }));
    const methods = document.getElementById("methods-total");
    if (methods) methods.textContent = t("methodsTotal", { amount: agg.total == null ? formatLong(null) : formatLong(agg.total) });
    const headline = document.getElementById("headline");
    // With a state or company open, describe its largest event instead.
    const scoped = focus && focus.records;
    const p = scoped ? d3.greatest(focus.records.filter((r) => r.counted && r.value != null), (r) => r.value) : agg.largest;
    if (scoped) headline.textContent = p ? t("headlineLargest", { company: companyLabel(p.group), state: stateName(p.state), amount: formatLong(p.value) }) : "";
    else if (!p || !agg.total) headline.textContent = t("headlineEmpty");
    else {
      const share = p.value / agg.total;
      const company = companyLabel(p.group);
      if (share >= 0.2) {
        const fraction = Math.abs(share - 1 / 3) < 0.035 ? t("fractionThird") : Math.abs(share - 0.5) < 0.04 ? t("fractionHalf") :
          t("fractionPercent", { pct: Math.round(share * 100) });
        headline.textContent = t(/batter/i.test(p.project_en) ? "headlineBattery" : "headlineProject", { company, state: stateName(p.state), fraction });
      } else headline.textContent = t("headlineLargest", { company, state: stateName(p.state), amount: formatLong(p.value) });
    }
    const intro = document.getElementById("downloads-intro");
    if (intro) intro.textContent = t("downloadsIntro", { records: i18n.number(model.all.length), withRecords: i18n.number(new Set(model.all.map(r => r.state)).size),
      withValue: i18n.number(new Set(model.all.filter(r => r.counted).map(r => r.state)).size), cutoff: i18n.dateLong(model.asOf) });
    document.getElementById("data-citation").textContent = t("citationText", { month: i18n.monthYearEnglish(model.asOf) });
    const v1 = document.getElementById("about-v1");
    if (v1) { v1.hidden = model.mode !== "v1"; v1.textContent = t("aboutV1", { n: i18n.number(model.all.length) }); }
  }

  // ------------------------------------------------------------ filters UI
  function setYears(from, to) {
    setFilters({ ...filters, from, to });
  }

  function renderTimeline() {
    const { clientWidth: width, clientHeight: height } = timelineChart.node();
    if (!width || timelineDragging) return;
    const key = [width, height, i18n.lang, filters.from, filters.to, filters.scope, filters.sector].join("|");
    if (key === timelineKey) return;
    timelineKey = key;
    const plotBottom = height - 44;
    const years = model.annualTotals(filters);
    const peak = d3.greatest(years, (entry) => entry.total);
    const x = d3.scaleLinear()
      .domain([model.YEAR_MIN - 0.5, model.YEAR_MAX + 0.5]).range([32, width - 8]);
    const y = d3.scaleLinear().domain([0, peak.total / 1000 || 1]).nice().range([plotBottom, 4]);
    const cellWidth = x(model.YEAR_MIN + 0.5) - x(model.YEAR_MIN - 0.5);
    const chartYear = (px) => Math.max(model.YEAR_MIN, Math.min(model.YEAR_MAX, Math.round(x.invert(px))));
    const valueLabel = (entry) => t("timelineValue", { year: i18n.year(entry.year), amount: formatLong(entry.total) });
    document.getElementById("timeline-peak").textContent = peak.total
      ? t("timelinePeak", { year: i18n.year(peak.year), amount: formatShort(peak.total) }) : "";
    document.getElementById("timeline-units").textContent = t("timelineUnits", { date: i18n.dateLong(model.asOf) });
    document.getElementById("timeline-values").textContent = years.map(valueLabel).join("; ");

    timelineChart.attr("viewBox", "0 0 " + width + " " + height);
    timelineChart.selectAll("*").remove();
    timelineChart.append("g").attr("class", "timeline-grid").attr("transform", "translate(32,0)")
      .call(d3.axisLeft(y).ticks(2).tickFormat(i18n.number).tickSize(-(width - 40)).tickSizeOuter(0));
    const labelStep = Math.max(1, Math.ceil(45 / cellWidth));
    const ticks = timelineYears.filter((year, index) => index % labelStep === 0 && model.YEAR_MAX - year >= labelStep);
    ticks.push(model.YEAR_MAX);
    timelineChart.append("g").attr("class", "timeline-axis").attr("transform", "translate(0," + plotBottom + ")")
      .call(d3.axisBottom(x).tickValues(ticks).tickFormat(String).tickSize(0).tickPadding(5));

    const cells = timelineChart.append("g").selectAll("g").data(years).join("g")
      .attr("class", (entry) => entry.year >= filters.from && entry.year <= filters.to ? "timeline-year is-selected" : "timeline-year")
      .attr("transform", (entry) => "translate(" + x(entry.year) + ",0)")
      .on("click", (_, entry) => setYears(entry.year, entry.year));
    cells.append("rect").attr("class", "timeline-bar")
      .attr("x", -cellWidth * 0.34).attr("width", cellWidth * 0.68)
      .attr("y", (entry) => y(entry.total / 1000)).attr("height", (entry) => plotBottom - y(entry.total / 1000));
    cells.append("rect").attr("fill", "transparent")
      .attr("x", -cellWidth / 2).attr("width", cellWidth).attr("height", plotBottom)
      .append("title").text(valueLabel);

    const left = x(model.YEAR_MIN - 0.5);
    const right = x(model.YEAR_MAX + 0.5);
    let newRange = false;
    const brush = d3.brushX().extent([[left, height - 25], [right, height - 2]]).handleSize(9)
      .on("start", (event) => {
        timelineDragging = !!event.sourceEvent;
        newRange = event.sourceEvent?.target.classList.contains("overlay") ?? false;
      })
      .on("end", (event) => {
        if (!event.sourceEvent) return;
        timelineDragging = false;
        // Re-snap even if the gesture stays within the current year(s).
        timelineKey = "";
        if (event.selection) {
          const [start, end] = event.selection;
          // Brush endpoints sit on the edges of the selected year cells.
          const inset = newRange ? 0 : Math.min(cellWidth / 2, (end - start) / 2);
          const from = chartYear(start + inset);
          const to = chartYear(end - inset);
          setYears(from, to);
        } else {
          const pointer = event.sourceEvent.changedTouches?.[0] || event.sourceEvent;
          const year = chartYear(d3.pointer(pointer, timelineChart.node())[0]);
          setYears(year, year);
        }
      });
    timelineChart.append("g").attr("class", "timeline-brush").call(brush)
      .call(brush.move, [x(filters.from - 0.5), x(filters.to + 0.5)]);
  }

  function renderFilterControls() {
    for (const [select, value] of [[yearFrom, filters.from], [yearTo, filters.to]]) {
      select.innerHTML = timelineYears.map((y) => '<option value="' + y + '"' + (y === value ? " selected" : "") + ">" + esc(i18n.year(y)) + "</option>").join("");
    }
    renderTimeline();
    const sectorWrap = document.getElementById("sector-field");
    sectorWrap.hidden = !model.sectorsClean;
    sectorSelect.innerHTML = '<option value="all">' + esc(t("sectorAll")) + "</option>" +
      model.sectors.map((s) => '<option value="' + esc(s) + '"' + (s === filters.sector ? " selected" : "") + ">" + esc(i18n.sectorName(s)) + "</option>").join("");
    sectorSelect.value = filters.sector;
    document.querySelectorAll("[data-scope]").forEach((btn) => {
      btn.setAttribute("aria-checked", String(btn.dataset.scope === filters.scope));
      btn.tabIndex = btn.dataset.scope === filters.scope ? 0 : -1;
    });
    const active = model.activeCount(filters);
    document.getElementById("filters-reset").hidden = !active;
    const mapFilters = Number(filters.scope !== "all") + Number(filters.sector !== "all");
    const badge = filtersToggle.querySelector(".badge");
    badge.textContent = mapFilters ? i18n.number(mapFilters) : "";
    badge.hidden = !mapFilters;
    filtersToggle.setAttribute("aria-label", mapFilters ? t("mapToolsActive", { n: mapFilters }) : t("mapTools"));
  }

  function setFilters(next, options) {
    options = options || {};
    const normalized = model.normalizeFilters(next);
    if (model.sameFilters(normalized, filters) && !options.force) { renderFilterControls(); return; }
    filters = normalized;
    agg = model.aggregate(filters);
    renderFilterControls();
    renderHeaderText();
    renderLegend();
    refreshPanel();
    updateHitLabels();
    flowKey = labelKey = "";
    applyFocus();
    if (geo) updateLabels(true);
    if (!options.silent) {
      writeHash();
      setStatus(() => t("statusFilters", { events: tn("events", agg.events), total: agg.total == null ? formatLong(null) : i18n.money(agg.total, "headline") }));
    }
  }

  // ------------------------------------------------------------ legend
  let legendExpanded = false;
  legend.addEventListener("click", (event) => {
    if (!event.target.closest(".legend-more")) return;
    legendExpanded = !legendExpanded;
    renderLegend();
    legend.querySelector(".legend-more")?.focus();
  });
  function renderLegend() {
    const range = theme() === "light" ? LIGHT : DARK;
    const stops = [0, 0.25, 0.5, 0.75, 1].map((x) => d3.interpolateRgbBasis(range)(x) + " " + x * 100 + "%").join(", ");
    const at = (x) => model.domain.min * Math.pow(model.domain.max / model.domain.min, x);
    const flows = flowEls.length > 0;
    legend.innerHTML =
      '<div class="heat-key">' +
      '<p class="legend-title">' + esc(t("legendTitle")) + "</p>" +
      '<div class="bar" style="background:linear-gradient(90deg,' + stops + ')"></div>' +
      '<div class="ticks"><span>' + formatTick(at(0)) + "</span><span>" + formatTick(at(0.5)) + "</span><span>" + formatTick(at(1)) + "</span></div>" +
      '<div class="key-rows"><div class="key-row"><span class="swatch"></span><span>' + esc(t("noStateTotal")) + "</span></div>" +
      '<div class="key-row"><span class="swatch empty"></span><span>' + esc(t("noRecordsKey")) + "</span></div></div>" +
      "</div>" +
      '<div class="flow-key">' +
      (flows
        ? '<div class="key-row"><span class="strokes" aria-hidden="true"><i style="height:1.6px"></i><i style="height:4px"></i><i style="height:7.5px"></i></span><span>' + esc(t("widthFollows")) + "</span></div>" +
          '<div class="key-row"><span class="dash-sample" aria-hidden="true"></span><span>' + esc(t("noAmount")) + "</span></div>" +
          '<p class="motion-note">' + esc(t("flowsCombined")) + " " + esc(t("motionNote")) + "</p>"
        : '<p class="motion-note">' + esc(t("flowsHint")) + "</p>") +
      "</div>" +
      (agg.undatedHidden ? '<p class="legend-note">' + esc(tn("undatedHidden", agg.undatedHidden)) + "</p>" : "") +
      '<button type="button" class="legend-more" aria-expanded="' + legendExpanded + '">' +
      esc(t(legendExpanded ? "legendLess" : "legendMore")) + "</button>";
    legend.classList.toggle("is-heat-off", mode === "flows");
    legend.classList.toggle("is-expanded", legendExpanded);
  }

  // ------------------------------------------------------------ SVG skeleton (built once)
  const defs = svg.append("defs");
  const pattern = defs.append("pattern").attr("id", "unquantified").attr("width", 6).attr("height", 6)
    .attr("patternUnits", "userSpaceOnUse").attr("patternTransform", "rotate(32)");
  pattern.append("rect").attr("width", 6).attr("height", 6).attr("fill", "var(--unq)");
  pattern.append("line").attr("x1", 0).attr("y1", 0).attr("x2", 0).attr("y2", 6).attr("stroke", "var(--unq-line)").attr("stroke-width", 1.35);
  const oceanHit = svg.append("rect").attr("class", "ocean-hit").attr("fill", "transparent")
    .on("click", () => { if (selectedCode) closePanel(); });
  const japanLayer = baseSvg.append("g").attr("class", "japan-layer");
  const japanPath = japanLayer.append("path").attr("class", "japan");
  const japanPlace = japanLayer.append("text").attr("class", "place").attr("text-anchor", "middle");
  const fills = baseSvg.append("g").attr("class", "fills");
  const statePaths = fills.selectAll("path.state").data(stateFeatures, (d) => d.properties.code).join("path")
    .attr("class", "state").attr("data-state", (d) => d.properties.code);
  const meshLayer = baseSvg.append("g").attr("class", "meshes");
  const meshPaths = {};
  for (const key of ["lower", "AK", "HI"]) {
    meshPaths[key] = [meshLayer.append("path").attr("class", "border"), meshLayer.append("path").attr("class", "coast")];
  }
  const insetLabels = { AK: baseSvg.append("text").attr("class", "inset-label").text("AK"), HI: baseSvg.append("text").attr("class", "inset-label").text("HI") };
  const dotLayer = baseSvg.append("g").attr("class", "dots");
  const flowLayer = svg.append("g").attr("class", "flows").attr("aria-hidden", "true");
  const originLayer = baseSvg.append("g").attr("class", "origins").attr("aria-hidden", "true");
  const ringUnder = svg.append("path").attr("class", "active-ring").attr("fill", "none").attr("stroke", "var(--bg)").attr("stroke-width", 4.5).attr("display", "none");
  const ring = svg.append("path").attr("class", "active-ring").attr("fill", "none").attr("stroke", "var(--ink)").attr("stroke-width", 1.5).attr("display", "none");
  const labelLayer = svg.append("g").attr("class", "labels").attr("aria-hidden", "true");
  const interaction = svg.append("g").attr("class", "interaction");
  const smallHitLayer = svg.append("g").attr("class", "small-hits").attr("aria-hidden", "true");

  function previewState(code, event) {
    if (touchInput.matches || (event && event.pointerType === "touch") || panning) return;
    hoverFlow = null;
    hoverCode = code;
    applyFocus();
    showStateTip(code);
    if (event) moveTip(event);
  }
  function endPreview(code) {
    if (hoverCode === code) hoverCode = null;
    applyFocus();
    hideTip();
  }
  function toggleState(code) {
    lastFocus = code;
    if (selectedCode === code && !selectedFlow && !selectedCompany) closePanel();
    else openState(code);
  }
  for (const feature of stateFeatures) {
    const code = feature.properties.code;
    const hit = interaction.append("path")
      .attr("class", "hit").attr("data-state", code).attr("fill", "transparent")
      .attr("role", "button").attr("tabindex", code === lastFocus ? 0 : -1)
      .attr("aria-describedby", "tip").attr("aria-expanded", "false")
      .on("pointerenter", (event) => previewState(code, event))
      .on("pointermove", moveTip)
      .on("pointerleave", () => endPreview(code))
      .on("click", (event) => { event.stopPropagation(); toggleState(code); })
      .on("keydown", (event) => {
        const dir = { ArrowRight: "right", ArrowLeft: "left", ArrowDown: "down", ArrowUp: "up" }[event.key];
        if (dir) {
          event.preventDefault();
          const next = neighbor(code, dir);
          if (next) focusState(next);
          return;
        }
        if (event.key === "Enter" || event.key === " ") {
          event.preventDefault();
          toggleState(code);
        }
      })
      .on("focus", () => {
        lastFocus = code;
        for (const [c, node] of hits) node.setAttribute("tabindex", c === code ? "0" : "-1");
        hoverCode = code;
        hoverFlow = null;
        applyFocus();
        showStateTip(code);
        const b = hit.node().getBoundingClientRect();
        moveTip({ clientX: b.left + b.width / 2, clientY: b.top + Math.min(24, b.height / 2) });
      })
      .on("blur", () => endPreview(code));
    hits.set(code, hit.node());
  }

  function updateHitLabels() {
    for (const [code, node] of hits) {
      const s = agg.byState.get(code);
      node.setAttribute("aria-label", tn("stateHitLabel", s.records.length, { name: stateName(code), total: stateTotalText(code) }));
    }
  }

  // ------------------------------------------------------------ zoom and pan
  // A gesture moves the layer wrapper with a CSS transform (compositor only).
  // When it settles, the map redraws at the new zoom, so lines and text stay
  // crisp and labels are placed again. Zoom {k, x, y} maps 1x stage pixels to
  // screen pixels: screen = base * k + shift.
  const mapLayersEl = document.getElementById("map-layers");
  const zoomControls = document.getElementById("zoom-controls");
  const zoomInButton = document.getElementById("zoom-in");
  const zoomOutButton = document.getElementById("zoom-out");
  const zoomResetButton = document.getElementById("zoom-reset");
  const ZOOM_MAX = 8;
  const IDENTITY = { k: 1, x: 0, y: 0 };
  let zoom = IDENTITY, drawnZoom = IDENTITY;
  let zoomSettle = null, zoomAnim = null, panning = false, travel = 0;
  const pointers = new Map();

  function activeZoom() { return document.body.classList.contains("focus-view") ? IDENTITY : zoom; }
  function isZoomed() { return zoom.k > 1.001; }
  function clampZoom(k, x, y, w = stage.clientWidth, h = stage.clientHeight) {
    k = Math.max(1, Math.min(ZOOM_MAX, k));
    if (k < 1.001) return IDENTITY;
    return { k, x: Math.min(0, Math.max(w - w * k, x)), y: Math.min(0, Math.max(h - h * k, y)) };
  }
  function stagePoint(event) {
    const r = stage.getBoundingClientRect();
    return { x: event.clientX - r.left, y: event.clientY - r.top };
  }
  function zoomable(target) {
    return !document.body.classList.contains("focus-view") && !!(target && target.closest && target.closest("#map"));
  }
  function setZoom(next, settleDelay) {
    zoom = clampZoom(next.k, next.x, next.y);
    const r = zoom.k / drawnZoom.k;
    mapLayersEl.style.transform = "matrix(" + r + ",0,0," + r + "," + (zoom.x - drawnZoom.x * r) + "," + (zoom.y - drawnZoom.y * r) + ")";
    hideTip();
    syncZoomControls();
    clearTimeout(zoomSettle);
    zoomSettle = settleDelay == null ? null : setTimeout(settleZoom, settleDelay);
  }
  function settleZoom() {
    clearTimeout(zoomSettle);
    zoomSettle = null;
    if (zoom.k !== drawnZoom.k || zoom.x !== drawnZoom.x || zoom.y !== drawnZoom.y) draw(false);
    mapLayersEl.style.transform = "";
  }
  function zoomAround(p, k, settleDelay) {
    const k1 = Math.max(1, Math.min(ZOOM_MAX, k)), f = k1 / zoom.k;
    setZoom({ k: k1, x: p.x - (p.x - zoom.x) * f, y: p.y - (p.y - zoom.y) * f }, settleDelay);
  }
  function cancelZoomAnim() {
    if (zoomAnim) cancelAnimationFrame(zoomAnim);
    zoomAnim = null;
  }
  // Buttons and keys: a short eased move, then one redraw.
  function animateZoom(target) {
    cancelZoomAnim();
    const from = zoom, to = clampZoom(target.k, target.x, target.y);
    if (reduced()) { setZoom(to); settleZoom(); return; }
    const start = performance.now();
    const step = (now) => {
      const u = Math.min(1, (now - start) / 260), e = 1 - Math.pow(1 - u, 3);
      setZoom({ k: from.k + (to.k - from.k) * e, x: from.x + (to.x - from.x) * e, y: from.y + (to.y - from.y) * e });
      if (u < 1) zoomAnim = requestAnimationFrame(step);
      else { zoomAnim = null; settleZoom(); }
    };
    zoomAnim = requestAnimationFrame(step);
  }
  // Steps zoom about the part of the U.S. that is on screen (left of an open
  // desktop panel); on phones the map sits low, so the stage center is sky.
  function zoomStep(factor) {
    const cover = !panel.hidden && !mobileWidth() ? panel.getBoundingClientRect().width : 0;
    const view = [0, 0, stage.clientWidth - cover, stage.clientHeight];
    const b = fills.node().getBBox(), r = zoom.k / drawnZoom.k;
    const sx = zoom.x - drawnZoom.x * r, sy = zoom.y - drawnZoom.y * r;
    const x0 = Math.max(view[0], b.x * r + sx), x1 = Math.min(view[2], (b.x + b.width) * r + sx);
    const y0 = Math.max(view[1], b.y * r + sy), y1 = Math.min(view[3], (b.y + b.height) * r + sy);
    const c = x1 > x0 && y1 > y0 ? { x: (x0 + x1) / 2, y: (y0 + y1) / 2 } : { x: view[2] / 2, y: view[3] / 2 };
    const k1 = Math.max(1, Math.min(ZOOM_MAX, zoom.k * factor)), f = k1 / zoom.k;
    animateZoom({ k: k1, x: c.x - (c.x - zoom.x) * f, y: c.y - (c.y - zoom.y) * f });
  }
  function syncZoomControls() {
    const zoomed = isZoomed();
    stage.classList.toggle("is-zoomed", zoomed);
    zoomInButton.disabled = zoom.k >= ZOOM_MAX - 0.001;
    zoomOutButton.disabled = !zoomed;
    if (!zoomed && document.activeElement === zoomResetButton) zoomInButton.focus();
    zoomResetButton.hidden = !zoomed;
  }
  zoomInButton.addEventListener("click", () => zoomStep(2));
  zoomOutButton.addEventListener("click", () => zoomStep(0.5));
  zoomResetButton.addEventListener("click", () => animateZoom(IDENTITY));
  svg.on("keydown.zoom", (event) => {
    if (event.ctrlKey || event.metaKey || event.altKey) return;
    const factor = { "+": 2, "=": 2, "-": 0.5, "_": 0.5 }[event.key];
    if (factor) { event.preventDefault(); zoomStep(factor); }
    else if (event.key === "0") { event.preventDefault(); animateZoom(IDENTITY); }
  });
  // Wheel and trackpad pinch (ctrl + wheel). At full extent, scrolling out
  // leaves the page free to scroll.
  stage.addEventListener("wheel", (event) => {
    if (!zoomable(event.target)) return;
    const delta = -event.deltaY * (event.deltaMode === 1 ? 0.05 : event.deltaMode ? 1 : 0.002) * (event.ctrlKey ? 10 : 1);
    if (!isZoomed() && delta <= 0) return;
    event.preventDefault();
    cancelZoomAnim();
    zoomAround(stagePoint(event), zoom.k * Math.pow(2, delta), 160);
  }, { passive: false });
  // Drag to pan once zoomed in; two pointers pinch. A short press stays a click.
  stage.addEventListener("pointerdown", (event) => {
    if (!zoomable(event.target) || (event.pointerType === "mouse" && event.button !== 0)) return;
    cancelZoomAnim();
    if (!pointers.size) travel = 0;
    pointers.set(event.pointerId, stagePoint(event));
    if (pointers.size > 1) beginPan();
  });
  function beginPan() {
    if (panning) return;
    panning = true;
    stage.classList.add("is-panning");
    hoverCode = null;
    hoverFlow = null;
    applyFocus();
    for (const id of pointers.keys()) { try { stage.setPointerCapture(id); } catch (e) {} }
  }
  window.addEventListener("pointermove", (event) => {
    const last = pointers.get(event.pointerId);
    if (!last) return;
    const p = stagePoint(event);
    if (pointers.size === 1) {
      travel += Math.hypot(p.x - last.x, p.y - last.y);
      pointers.set(event.pointerId, p);
      if (!panning && (travel < 5 || !isZoomed())) return;
      beginPan();
      setZoom({ k: zoom.k, x: zoom.x + p.x - last.x, y: zoom.y + p.y - last.y });
      return;
    }
    const [a0, b0] = [...pointers.values()];
    pointers.set(event.pointerId, p);
    const [a1, b1] = [...pointers.values()];
    const d0 = Math.hypot(b0.x - a0.x, b0.y - a0.y) || 1, d1 = Math.hypot(b1.x - a1.x, b1.y - a1.y);
    const m0 = { x: (a0.x + b0.x) / 2, y: (a0.y + b0.y) / 2 }, m1 = { x: (a1.x + b1.x) / 2, y: (a1.y + b1.y) / 2 };
    const k1 = Math.max(1, Math.min(ZOOM_MAX, zoom.k * d1 / d0)), f = k1 / zoom.k;
    setZoom({ k: k1, x: m1.x - (m0.x - zoom.x) * f, y: m1.y - (m0.y - zoom.y) * f });
  });
  function endPointer(event) {
    if (!pointers.delete(event.pointerId) || pointers.size || !panning) return;
    panning = false;
    stage.classList.remove("is-panning");
    // The click that ends a drag must not open or close a state.
    const swallow = (e) => { e.stopPropagation(); e.preventDefault(); };
    window.addEventListener("click", swallow, true);
    setTimeout(() => window.removeEventListener("click", swallow, true), 0);
    settleZoom();
  }
  window.addEventListener("pointerup", endPointer);
  window.addEventListener("pointercancel", endPointer);

  // ------------------------------------------------------------ layout and camera
  function layout(w, h) {
    const flows = layoutFlows();
    if (document.body.classList.contains("focus-view")) {
      return { mobile: true, mini: true, japan: null, lower: [3, 3, w - 3, h - 3] };
    }
    if (w <= 860) {
      const available = panel.hidden ? h : Math.max(150, window.innerHeight -
        (sheetHeight || window.innerHeight * sheetFraction) - stage.getBoundingClientRect().top - 6);
      const jTop = flows ? (panel.hidden ? Math.max(120, Math.min(160, available * 0.26)) : Math.max(64, Math.min(110, available * 0.3))) : 0;
      return {
        mobile: true,
        // The company chip sits top-left, so Japan moves to the right half.
        japan: flows ? [selectedCompany ? Math.round(w * 0.55) : 14, 6, w - 14, jTop] : null,
        lower: [8, flows ? jTop + 4 : 8, w - 8, Math.max(jTop + 90, available - (panel.hidden ? 16 : 6))],
      };
    }
    const legendH = legend.getBoundingClientRect().height + 24;
    const pacific = !!selectedCompany;
    const available = w - (panel.hidden ? 0 : panel.getBoundingClientRect().width);
    const left = panel.hidden ? Math.min(pacific ? 310 : 280, w * 0.22) : 300;
    return {
      mobile: false,
      japan: [20, 24, panel.hidden ? 278 : 220, Math.max(150, Math.min(h - legendH - 110, 310))],
      lower: [left + 20, flows ? Math.max(84, h * 0.12) : Math.max(36, h * 0.05), available - 20, h - 24],
    };
  }
  function fit(proj, box, feature, inset) {
    const pad = inset || 0;
    // The atlas is already dense: adaptive resampling only costs time.
    proj.precision(0);
    if (box[2] - box[0] < 4 || box[3] - box[1] < 4) return proj;
    proj.fitExtent([[box[0] + pad, box[1] + pad], [box[2] - pad, box[3] - pad]], feature);
    return proj;
  }
  function frameKey() {
    return [stage.clientWidth, stage.clientHeight, panel.hidden,
      stage.clientWidth <= 860 ? Math.round(sheetHeight || 0) : panel.offsetWidth,
      selectedCompany ? 1 : 0, layoutFlows() ? 1 : 0, document.body.classList.contains("focus-view") ? 1 : 0,
      zoom.k.toFixed(4), zoom.x.toFixed(1), zoom.y.toFixed(1)].join(":");
  }
  function frameBesidePanel() {
    if (renderedFrame !== frameKey()) draw(!sheetDrag);
  }
  // Read the shared panel timing so later CSS changes keep the camera in sync.
  function panelMotion() {
    const style = getComputedStyle(panel);
    const index = Math.max(0, style.transitionProperty.split(",").map((s) => s.trim()).indexOf("transform"));
    const durations = style.transitionDuration.split(",");
    const duration = durations[index % durations.length].trim();
    const easings = style.transitionTimingFunction.match(/cubic-bezier\([^)]+\)|[a-z-]+/g) || ["ease"];
    const easing = easings[index % easings.length];
    const presets = { linear: [0, 0, 1, 1], ease: [0.25, 0.1, 0.25, 1], "ease-in": [0.42, 0, 1, 1],
      "ease-out": [0, 0, 0.58, 1], "ease-in-out": [0.42, 0, 0.58, 1] };
    const controls = presets[easing] || (easing.match(/[\d.]+/g) || []).map(Number);
    return { duration: Math.max(1, parseFloat(duration) * (duration.endsWith("ms") ? 1 : 1000)),
      ease: (x) => panelEase(x, ...(controls.length === 4 ? controls : presets.ease)) };
  }
  function panelEase(x, x1, y1, x2, y2) {
    const bezier = (s, a, b) => 3 * (1 - s) * (1 - s) * s * a + 3 * (1 - s) * s * s * b + s * s * s;
    let low = 0, high = 1;
    for (let i = 0; i < 16; i++) {
      const mid = (low + high) / 2;
      if (bezier(mid, x1, x2) < x) low = mid; else high = mid;
    }
    return bezier((low + high) / 2, y1, y2);
  }
  // Camera refits move whole layers (HTML-level SVG and canvas), which the
  // compositor animates without repainting; the overlay fades back in.
  let refitAnimations = [];
  function snapshotGeometry() {
    const box = fills.node().getBBox();
    return box.width && box.height ? box : null;
  }
  function animateFrom(old) {
    if (!old) return;
    const motion = panelMotion();
    const timing = { duration: motion.duration, easing: "cubic-bezier(0.2, 0, 0, 1)" };
    for (const a of refitAnimations) a.cancel();
    refitAnimations = [];
    const now = fills.node().getBBox();
    if (!now.width || !now.height) return;
    const sx = old.width / now.width, sy = old.height / now.height;
    const tx = old.x - now.x * sx, ty = old.y - now.y * sy;
    const moved = !(Math.abs(sx - 1) < 0.002 && Math.abs(sy - 1) < 0.002 && Math.abs(tx) < 0.5 && Math.abs(ty) < 0.5);
    const from = `matrix(${sx},0,0,${sy},${tx},${ty})`;
    if (moved) refitAnimations.push(baseSvg.node().animate([{ transform: from }, { transform: "none" }], timing));
    for (const node of [svg.node(), motionCanvas]) {
      refitAnimations.push(node.animate(moved
        ? [{ transform: from, opacity: 0 }, { opacity: 0, offset: 0.55 }, { transform: "none", opacity: 1 }]
        : [{ opacity: 0 }, { opacity: 0, offset: 0.55 }, { opacity: 1 }], timing));
    }
  }

  function draw(animateRefit = false) {
    const w = Math.round(stage.clientWidth);
    const h = Math.round(stage.clientHeight);
    if (w < 40 || h < 40) return;
    const snapshot = animateRefit && booted && !reduced() ? snapshotGeometry() : null;
    if (!document.body.classList.contains("focus-view")) zoom = clampZoom(zoom.k, zoom.x, zoom.y, w, h);
    const z = drawnZoom = activeZoom();
    mapLayersEl.style.transform = "";
    renderedFrame = frameKey();
    const box = layout(w, h);
    // Zoom is a scale and shift of the layout boxes, so every projection
    // (Japan, the lower 48 and both insets) refits to the zoomed frame.
    const zbox = (b) => b && [b[0] * z.k + z.x, b[1] * z.k + z.y, b[2] * z.k + z.x, b[3] * z.k + z.y];
    box.lower = zbox(box.lower);
    box.japan = zbox(box.japan);
    if (stateFeatures.length !== 51) {
      stage.insertAdjacentHTML("beforeend", '<p class="noscript">' + esc(t("shapesMismatch")) + "</p>");
      return;
    }
    const lowerFeatures = stateFeatures.filter((f) => f.properties.code !== "AK" && f.properties.code !== "HI");
    const alaska = stateFeatures.find((f) => f.properties.code === "AK");
    const hawaii = stateFeatures.find((f) => f.properties.code === "HI");
    const lowerGeo = { type: "FeatureCollection", features: lowerFeatures };
    const usProj = fit(d3.geoAlbers(), box.lower, lowerGeo, 2 * z.k);
    // On narrow screens the U.S. is width-bound, so drop it to the bottom of its
    // box and let the Pacific arcs use the spare height above it.
    if (box.mobile && box.japan && panel.hidden) {
      const fitted = d3.geoPath(usProj).bounds(lowerGeo);
      const slack = box.lower[3] - 2 * z.k - fitted[1][1];
      if (slack > 8 * z.k) {
        const [tx, ty] = usProj.translate();
        usProj.translate([tx, ty + slack * 0.85]);
      }
    }
    const usBounds = d3.geoPath(usProj).bounds(lowerGeo);
    const usW = usBounds[1][0] - usBounds[0][0];
    const usH = usBounds[1][1] - usBounds[0][1];
    const insetBottom = usBounds[1][1] - 6 * z.k;
    box.alaska = [usBounds[0][0] + usW * 0.01, insetBottom - usH * 0.23, usBounds[0][0] + usW * 0.20, insetBottom];
    box.hawaii = [usBounds[0][0] + usW * 0.22, insetBottom - usH * 0.13, usBounds[0][0] + usW * 0.33, insetBottom];
    if (!box.mobile) {
      const bottom = legend.getBoundingClientRect().top - stage.getBoundingClientRect().top - 30;
      box.alaska = zbox([24, bottom - 78, 142, bottom]);
      box.hawaii = zbox([174, bottom - 43, 222, bottom]);
    }
    const akProj = fit(d3.geoConicEqualArea().rotate([154, 0]).center([-2, 58.5]).parallels([55, 65]), box.alaska, alaska, 1);
    const hiProj = fit(d3.geoConicEqualArea().rotate([157, 0]).center([-3, 19.9]).parallels([8, 18]), box.hawaii, hawaii, 1);
    const jpProj = d3.geoMercator().precision(0);
    if (box.japan) {
      const side = (box.mobile && box.japan[2] - box.japan[0] > 250 * z.k ? 60 : 12) * z.k;
      jpProj.fitExtent([[box.japan[0] + side, box.japan[1] + (box.mobile ? 20 : 28) * z.k],
        [box.japan[2] - side, box.japan[3] - (box.mobile ? 8 : 14) * z.k]], window.JAPAN);
    }
    const projFor = (code) => (code === "AK" ? akProj : code === "HI" ? hiProj : usProj);
    geo = { w, h, box, usProj, akProj, hiProj, jpProj, projFor, zoom: z };

    svg.attr("viewBox", "0 0 " + w + " " + h).attr("width", w).attr("height", h);
    baseSvg.attr("viewBox", "0 0 " + w + " " + h).attr("width", w).attr("height", h);
    sizeMotionCanvas(w, h);
    oceanHit.attr("width", w).attr("height", h);
    japanLayer.attr("display", box.japan ? null : "none");
    if (box.japan) {
      japanPath.attr("d", d3.geoPath(jpProj).digits(1)(window.JAPAN));
      japanPlace.attr("x", (box.japan[0] + box.japan[2]) / 2).attr("y", box.japan[1] + (box.mobile ? 12 : 17) * z.k).text(t("japan"));
    }
    centroids = new Map();
    const boxes = new Map();
    statePaths.each(function (d) {
      const path = d3.geoPath(projFor(d.properties.code)).digits(1);
      this.setAttribute("d", path(d));
      const c = path.centroid(d);
      if (Number.isFinite(c[0]) && Number.isFinite(c[1])) centroids.set(d.properties.code, c);
    });
    // DC has no area at this scale; anchor it inside Maryland's eastern shore gap.
    for (const [key, features, projection] of [["lower", lowerFeatures, usProj], ["AK", [alaska], akProj], ["HI", [hawaii], hiProj]]) {
      const meshKey = features.map((f) => f.id).join(",");
      if (!meshCache.has(meshKey)) {
        const ids = new Set(features.map((f) => String(f.id).padStart(2, "0")));
        const obj = { type: "GeometryCollection", geometries: window.US_ATLAS.objects.states.geometries.filter((g) => ids.has(String(g.id).padStart(2, "0"))) };
        meshCache.set(meshKey, [topojson.mesh(window.US_ATLAS, obj, (a, b) => a !== b), topojson.mesh(window.US_ATLAS, obj, (a, b) => a === b)]);
      }
      const [border, coast] = meshCache.get(meshKey);
      const path = d3.geoPath(projection).digits(1);
      meshPaths[key][0].attr("d", path(border));
      meshPaths[key][1].attr("d", path(coast));
    }
    for (const code of ["AK", "HI"]) {
      const b = d3.geoPath(projFor(code)).bounds(code === "AK" ? alaska : hawaii);
      insetLabels[code].attr("x", b[1][0] + (box.mobile ? 3 : 7)).attr("y", (b[0][1] + b[1][1]) / 2 + 4);
    }
    statePaths.each(function (d) {
      hits.get(d.properties.code).setAttribute("d", this.getAttribute("d"));
    });
    statePaths.each(function (d) {
      boxes.set(d.properties.code, this.getBBox());
    });
    drawSmallStates(boxes, w, h);
    drawOrigins();
    flowKey = labelKey = "";
    applyFocus();
    updateLabels(true);
    if (!booted) {
      booted = true;
      stage.querySelector(".prerender")?.remove();
      // Fetch record details (sources, notes) while the reader looks at the map,
      // so the first state they open does not wait on the network.
      const idle = window.requestIdleCallback || ((fn) => setTimeout(fn, 1200));
      idle(() => model.loadDetails().catch(() => {}), { timeout: 4000 });
      // Repeat visits load from the device (sw.js); register once the map is up.
      if ("serviceWorker" in navigator && location.protocol === "https:") {
        setTimeout(() => navigator.serviceWorker.register("sw.js").catch(() => {}), 1500);
      }
      openHash();
    }
    if (snapshot) animateFrom(snapshot);
    syncZoomControls();
    frameBesidePanel();
  }

  // Small states: a visible dot, plus a tap target of a Voronoi cell clipped to
  // a disk, so DC, Delaware and Rhode Island can be tapped without overlap.
  function drawSmallStates(boxes, w, h) {
    const coarse = touchInput.matches;
    const minSize = coarse ? 22 : 16;
    const radius = coarse ? 22 : 12;
    const lower = [...centroids].filter(([code]) => code !== "AK" && code !== "HI");
    const small = lower.filter(([code]) => { const b = boxes.get(code); return b && (b.width < minSize || b.height < minSize); });
    const dots = dotLayer.selectAll("circle").data(small.filter(([code]) => { const b = boxes.get(code); return b.width < 16 || b.height < 16; }), (d) => d[0])
      .join("circle").attr("class", "state-dot").attr("data-state", (d) => d[0])
      .attr("cx", (d) => d[1][0]).attr("cy", (d) => d[1][1]).attr("r", 3.2)
      .attr("stroke", "var(--line-strong)").attr("stroke-width", 0.6).attr("pointer-events", "none");
    dots.attr("fill", (d) => fillFor(d[0]));
    const delaunay = d3.Delaunay.from(lower.map((d) => d[1]));
    const voronoi = delaunay.voronoi([0, 0, w, h]);
    const index = new Map(lower.map((d, i) => [d[0], i]));
    const shapes = small.map(([code, c]) => {
      const cell = voronoi.cellPolygon(index.get(code));
      const disk = d3.range(24).map((k) => [c[0] + radius * Math.cos(k / 24 * 2 * Math.PI), c[1] + radius * Math.sin(k / 24 * 2 * Math.PI)]);
      const clipped = cell ? clipConvex(disk, cell) : disk;
      return { code, d: clipped.length > 2 ? "M" + clipped.map((p) => p[0].toFixed(1) + "," + p[1].toFixed(1)).join("L") + "Z" : null };
    }).filter((s) => s.d);
    smallHitLayer.selectAll("path").data(shapes, (d) => d.code).join((enter) => enter.append("path")
      .attr("class", "small-hit").attr("fill", "transparent")
      .on("pointerenter", (event, d) => previewState(d.code, event))
      .on("pointermove", moveTip)
      .on("pointerleave", (event, d) => endPreview(d.code))
      .on("click", (event, d) => { event.stopPropagation(); toggleState(d.code); }))
      .attr("data-state", (d) => d.code).attr("d", (d) => d.d);
  }
  // Sutherland-Hodgman clip of a polygon by a convex polygon.
  function clipConvex(subject, clip) {
    let output = subject;
    const n = clip.length - (clip[0][0] === clip[clip.length - 1][0] && clip[0][1] === clip[clip.length - 1][1] ? 1 : 0);
    let area = 0; // standard shoelace sign, matching the cross product below
    for (let i = 0; i < n; i++) area += clip[i][0] * clip[(i + 1) % n][1] - clip[(i + 1) % n][0] * clip[i][1];
    const inside = (p, a, b) => ((b[0] - a[0]) * (p[1] - a[1]) - (b[1] - a[1]) * (p[0] - a[0])) * Math.sign(area) >= 0;
    const cross = (p, q, a, b) => {
      const a1 = q[1] - p[1], b1 = p[0] - q[0], c1 = a1 * p[0] + b1 * p[1];
      const a2 = b[1] - a[1], b2 = a[0] - b[0], c2 = a2 * a[0] + b2 * a[1];
      const det = a1 * b2 - a2 * b1 || 1e-9;
      return [(b2 * c1 - b1 * c2) / det, (a1 * c2 - a2 * c1) / det];
    };
    for (let i = 0; i < n && output.length; i++) {
      const a = clip[i], b = clip[(i + 1) % n];
      const input = output;
      output = [];
      for (let j = 0; j < input.length; j++) {
        const p = input[j], q = input[(j + 1) % input.length];
        const pin = inside(p, a, b), qin = inside(q, a, b);
        if (pin) output.push(p);
        if (pin !== qin) output.push(cross(p, q, a, b));
      }
    }
    return output;
  }

  // ------------------------------------------------------------ origins (five regional ports)
  function drawOrigins() {
    originNodes = [];
    originLayer.selectAll("*").remove();
    if (!geo.box.japan) return;
    const { jpProj, box, w, zoom: z } = geo;
    const at = Object.fromEntries(PORTS.map((name) => [name, jpProj(PORT_AT[name])]));
    const southernPort = d3.max(PORTS, (name) => at[name][1]);
    const small = box.mobile && !panel.hidden;
    const offsets = {
      "Tsuruoka": [-80, -18], "Tokyo area": [box.mobile ? 42 : 18, box.mobile ? 5 : -4],
      "Nagoya area": [34, southernPort + 30], "Osaka area": [0, southernPort + 60], "Western Japan": [18, southernPort + 30],
    };
    for (const name of PORTS) {
      const p = at[name];
      const node = originLayer.append("circle").attr("class", "origin").attr("data-origin", name)
        .attr("cx", p[0]).attr("cy", p[1]).attr("r", 2.5).attr("fill", "var(--japan-line)").node();
      originNodes.push({ name, node, r: 2.5 });
      if (small) continue;
      const [dx, dy] = offsets[name];
      const southern = ["Western Japan", "Osaka area", "Nagoya area"].includes(name);
      const text = originLayer.append("text").attr("class", "origin-label").attr("data-origin", name)
        .attr("text-anchor", name === "Osaka area" ? "middle" : "start")
        .attr("x", name === "Western Japan" || (name === "Tokyo area" && !box.mobile) ? dx * z.k + z.x : p[0] + dx)
        .attr("y", southern ? dy : p[1] + dy).text(t(PORT_KEYS[name]));
      let b = text.node().getBBox();
      const shift = z.k > 1 ? 0 : Math.max(0, 18 - b.x) - Math.max(0, b.x + b.width - (w - 18));
      text.attr("x", +text.attr("x") + shift);
      b = text.node().getBBox();
      const end = southern ? [b.x + b.width / 2, b.y - 6] :
        [name === "Tsuruoka" || (name === "Tokyo area" && !box.mobile) ? b.x + b.width + 6 : b.x - 6, b.y + b.height / 2];
      const vx = end[0] - p[0], vy = end[1] - p[1];
      const distance = Math.hypot(vx, vy) || 1;
      originLayer.insert("line", "circle").attr("class", "origin-leader").attr("data-origin", name)
        .attr("x1", p[0] + vx / distance * 6).attr("y1", p[1] + vy / distance * 6).attr("x2", end[0]).attr("y2", end[1]);
    }
  }

  // ------------------------------------------------------------ flows
  function arcRecords() {
    const company = flowCompany();
    if (company) return { list: (agg.companyByName.get(company) || { records: [] }).records, all: true, key: "c:" + company };
    if (mode !== "heat") return { list: agg.list, all: false, key: "all" };
    if (selectedCode) return { list: agg.byState.get(selectedCode).records, all: true, key: "s:" + selectedCode };
    return { list: [], all: false, key: "none" };
  }
  function destination(r) {
    const proj = geo.projFor(r.state);
    if (r.lat != null && r.lon != null) {
      const p = proj([r.lon, r.lat]);
      if (p && Number.isFinite(p[0])) return p;
    }
    return centroids.get(r.state) || null;
  }
  // One arc per Japanese region and state; the end point is the value-weighted
  // mean of the events' projected sites.
  function aggregateArcs(list) {
    const arcs = new Map();
    for (const r of list) {
      const xy = destination(r);
      if (!xy) continue;
      const port = portOf(r);
      const key = port + ">" + r.state;
      let a = arcs.get(key);
      if (!a) arcs.set(key, a = { key, port, state: r.state, amount: 0, priced: 0, records: [], wx: 0, wy: 0, w: 0, sx: 0, sy: 0 });
      a.records.push(r);
      const weight = r.counted ? r.value : 0;
      if (r.counted) { a.amount += r.value; a.priced += 1; }
      a.wx += xy[0] * weight; a.wy += xy[1] * weight; a.w += weight;
      a.sx += xy[0]; a.sy += xy[1];
    }
    return [...arcs.values()].map((a) => Object.assign(a, {
      amount: a.priced ? a.amount : null,
      xy: a.w > 0 ? [a.wx / a.w, a.wy / a.w] : [a.sx / a.records.length, a.sy / a.records.length],
      origin: geo.jpProj(PORT_AT[a.port]),
    }));
  }
  let widthDomain = null;
  function widthScale(amount) {
    if (!widthDomain) widthDomain = d3.max(aggregateArcs(model.baseline.list), (a) => a.amount) || 1;
    return d3.scaleSqrt().domain([0, widthDomain]).range([1.6, 7.5]).clamp(true)(amount);
  }
  function curve(a, b, fan, inset) {
    const dx = b[0] - a[0];
    const dy = b[1] - a[1];
    const dist = Math.hypot(dx, dy) || 1;
    const z = geo.zoom;
    if (!inset && geo.box.mobile) {
      const side = (24 + fan * 22) * z.k;
      const m1 = [a[0] + dx * 0.2 + side, a[1] + dy * 0.45];
      const m2 = [b[0] + side * 0.6, b[1] - dy * 0.35];
      return { c: m2, d: "M" + a[0].toFixed(1) + "," + a[1].toFixed(1) + " C" + m1[0].toFixed(1) + "," + m1[1].toFixed(1) +
        " " + m2[0].toFixed(1) + "," + m2[1].toFixed(1) + " " + b[0].toFixed(1) + "," + b[1].toFixed(1) };
    }
    if (inset) {
      const k = z.k;
      const bend = Math.min(80 * k, dist * 0.25);
      const outer = geo.box.mobile ? (geo.w - 24) * k + z.x : Math.max(318 * k + z.x, a[0] + 135 * k);
      const turn = [outer, a[1] + 90 * k];
      const c1 = [a[0] + 65 * k, a[1] - 42 * k];
      const c = [b[0] + bend + fan * 18 * k, b[1] - bend];
      return { c, d: "M" + a[0].toFixed(1) + "," + a[1].toFixed(1) + " C" + c1[0].toFixed(1) + "," + c1[1].toFixed(1) +
        " " + outer.toFixed(1) + "," + (a[1] - 50 * k).toFixed(1) + " " + turn[0].toFixed(1) + "," + turn[1].toFixed(1) +
        " C" + outer.toFixed(1) + "," + (a[1] + 180 * k).toFixed(1) + " " + c[0].toFixed(1) + "," + c[1].toFixed(1) +
        " " + b[0].toFixed(1) + "," + b[1].toFixed(1) };
    }
    const band = (14 + (fan + 0.5) * Math.min(78, geo.h * 0.12)) * z.k + z.y;
    const c1 = [a[0] + dx * 0.22, band];
    const c2 = [a[0] + dx * 0.78 + fan * 24 * z.k, band];
    return { c: c2, d: "M" + a[0].toFixed(1) + "," + a[1].toFixed(1) + " C" + c1[0].toFixed(1) + "," + c1[1].toFixed(1) +
      " " + c2[0].toFixed(1) + "," + c2[1].toFixed(1) + " " + b[0].toFixed(1) + "," + b[1].toFixed(1) };
  }
  function arrowPath(c, b, size) {
    const tx = b[0] - c[0], ty = b[1] - c[1];
    const len = Math.hypot(tx, ty) || 1;
    const ux = tx / len, uy = ty / len, px = -uy, py = ux;
    const bx = b[0] - ux * size, by = b[1] - uy * size, w = size * 0.42;
    return "M" + b[0].toFixed(1) + "," + b[1].toFixed(1) + " L" + (bx + px * w).toFixed(1) + "," + (by + py * w).toFixed(1) +
      " L" + (bx - px * w).toFixed(1) + "," + (by + py * w).toFixed(1) + " Z";
  }

  // ------------------------------------------------------------ moving dots (canvas)
  // Dots ride precomputed points along each arc and draw on their own canvas
  // layer at the display's refresh rate; the SVG never repaints for motion.
  const motionCtx = motionCanvas.getContext("2d");
  let motionItems = [], motionFrame = null, motionRunning = false, motionVisible = false;
  let motionColor = "#527b66", motionDpr = 1, clockBase = 0, clockStart = null;
  const MOTION_SAMPLES = 64;
  function sizeMotionCanvas(w, h) {
    motionDpr = Math.min(2, window.devicePixelRatio || 1);
    motionCanvas.width = Math.round(w * motionDpr);
    motionCanvas.height = Math.round(h * motionDpr);
    drawMotion();
  }
  // Arcs are "M x,y C ... [C ...]" built by curve(); sample the cubics directly
  // and resample by arc length (getPointAtLength cost ~1 ms per arc).
  function samplePath(d) {
    const n = d.match(/-?\d+(?:\.\d+)?/g).map(Number);
    const fine = [n[0], n[1]];
    for (let k = 2; k + 5 < n.length; k += 6) {
      const x0 = fine[fine.length - 2], y0 = fine[fine.length - 1];
      for (let i = 1; i <= 32; i++) {
        const t = i / 32, u = 1 - t;
        fine.push(u * u * u * x0 + 3 * u * u * t * n[k] + 3 * u * t * t * n[k + 2] + t * t * t * n[k + 4],
          u * u * u * y0 + 3 * u * u * t * n[k + 1] + 3 * u * t * t * n[k + 3] + t * t * t * n[k + 5]);
      }
    }
    const count = fine.length / 2, cum = new Float32Array(count);
    for (let i = 1; i < count; i++) cum[i] = cum[i - 1] + Math.hypot(fine[2 * i] - fine[2 * i - 2], fine[2 * i + 1] - fine[2 * i - 1]);
    const length = cum[count - 1] || 1, pts = new Float32Array((MOTION_SAMPLES + 1) * 2);
    let j = 1;
    for (let i = 0; i <= MOTION_SAMPLES; i++) {
      const target = length * i / MOTION_SAMPLES;
      while (j < count - 1 && cum[j] < target) j++;
      const seg = cum[j] - cum[j - 1] || 1, f = Math.max(0, Math.min(1, (target - cum[j - 1]) / seg));
      pts[2 * i] = fine[2 * j - 2] + (fine[2 * j] - fine[2 * j - 2]) * f;
      pts[2 * i + 1] = fine[2 * j - 1] + (fine[2 * j + 1] - fine[2 * j - 1]) * f;
    }
    return { length, pts };
  }
  function motionPoint(m, s) {
    const u = Math.max(0, Math.min(MOTION_SAMPLES, s / m.length * MOTION_SAMPLES));
    const i = Math.min(MOTION_SAMPLES - 1, Math.floor(u)), f = u - i, p = m.pts;
    return [p[2 * i] + (p[2 * i + 2] - p[2 * i]) * f, p[2 * i + 1] + (p[2 * i + 3] - p[2 * i + 1]) * f];
  }
  function motionClock(now) { return clockStart == null ? clockBase : clockBase + (now - clockStart); }
  function drawMotion(now = performance.now()) {
    const ctx = motionCtx;
    ctx.setTransform(1, 0, 0, 1, 0, 0);
    ctx.clearRect(0, 0, motionCanvas.width, motionCanvas.height);
    if (!motionVisible || !motionItems.length) return;
    const t = motionClock(now);
    ctx.setTransform(motionDpr, 0, 0, motionDpr, 0, 0);
    ctx.strokeStyle = motionColor;
    ctx.lineWidth = 2.8;
    ctx.lineCap = "round";
    for (const m of motionItems) {
      if (m.opacity <= 0.01) continue;
      const s = ((t + m.phase) % m.duration) / m.duration * m.length;
      const a = motionPoint(m, s), b = motionPoint(m, Math.min(m.length, s + 1.8));
      ctx.globalAlpha = m.opacity;
      ctx.beginPath();
      ctx.moveTo(a[0], a[1]);
      ctx.lineTo(b[0], b[1]);
      ctx.stroke();
    }
  }
  function motionTick(now) {
    drawMotion(now);
    motionFrame = motionRunning ? requestAnimationFrame(motionTick) : null;
  }
  function setMotionRunning(on) {
    const now = performance.now();
    if (on && !motionRunning) clockStart = now;
    if (!on && motionRunning) { clockBase = motionClock(now); clockStart = null; }
    motionRunning = on;
    if (on && motionFrame == null) motionFrame = requestAnimationFrame(motionTick);
    if (!on) drawMotion(now);
  }

  function updateFlows(force) {
    if (!geo) return;
    const source = arcRecords();
    const key = [source.key, mode, renderedFrame, filters.from, filters.to, filters.scope, filters.sector, theme()].join("|");
    if (!force && key === flowKey) return;
    flowKey = key;
    const nextMotion = [];
    motionColor = getComputedStyle(document.documentElement).getPropertyValue("--flow").trim() || motionColor;
    const arcs = geo.box.japan ? aggregateArcs(source.list) : [];
    const fans = d3.group(arcs, (a) => a.port);
    for (const list of fans.values()) {
      list.sort((a, b) => a.xy[0] - b.xy[0] || a.xy[1] - b.xy[1]);
      list.forEach((a, i) => { a.fan = list.length === 1 ? 0 : i / (list.length - 1) - 0.5; });
    }
    arcs.sort((a, b) => (a.amount ?? 0) - (b.amount ?? 0));
    const moving = new Set(arcs.filter((a) => a.amount != null).slice(-MOTION_LIMIT).map((a) => a.key));
    const previous = new Set(flowEls.map((f) => f.key));
    const groups = flowLayer.selectAll("g.flow").data(arcs, (a) => a.key).join((enter) => {
      const g = enter.append("g").attr("class", "flow");
      g.append("path").attr("class", "flow-hit").attr("stroke", "#000").attr("stroke-opacity", 0).attr("stroke-width", 12)
        .on("pointerenter", (event, a) => {
          if (touchInput.matches || event.pointerType === "touch") return;
          hoverFlow = a.key;
          applyFocus();
          showFlowTip(a);
          moveTip(event);
        })
        .on("pointermove", moveTip)
        .on("pointerleave", () => { hoverFlow = null; applyFocus(); hideTip(); })
        .on("click", (event, a) => { event.stopPropagation(); openArc(a); });
      g.append("path").attr("class", "flow-line");
      g.append("path").attr("class", "mark");
      return g;
    });
    groups.order();
    flowEls = [];
    groups.each(function (a, index) {
      const g = d3.select(this).attr("data-flow", a.key).attr("data-state", a.state);
      const inset = a.state === "AK" || a.state === "HI";
      const shape = curve(a.origin, a.xy, a.fan, inset);
      const quiet = a.amount == null;
      g.select(".flow-hit").attr("d", shape.d);
      const path = g.select(".flow-line").attr("d", shape.d).attr("stroke", quiet ? "var(--flow-quiet)" : "var(--flow)").node();
      const size = Math.max(5, Math.min(12, (quiet ? 1.4 : widthScale(a.amount)) * 1.35));
      const mark = g.select(".mark").attr("d", quiet
        ? "M" + (a.xy[0] - 2.2).toFixed(1) + "," + a.xy[1].toFixed(1) + "a2.2,2.2 0 1,0 4.4,0a2.2,2.2 0 1,0 -4.4,0"
        : arrowPath(shape.c, a.xy, size))
        .attr("fill", quiet ? "var(--flow-quiet)" : "var(--flow)").node();
      let motion = null;
      if (moving.has(a.key) && !reduced()) {
        const duration = 5400 + (index * 431 % 1500);
        motion = { ...samplePath(shape.d), duration, phase: (index * 0.61803398875 % 1) * duration, opacity: 0.3 };
        nextMotion.push(motion);
      }
      const entering = !previous.has(a.key);
      flowEls.push({ key: a.key, arc: a, state: a.state, port: a.port, amount: a.amount, quiet, path, mark, group: g,
        motion, entering });
    });
    motionItems = nextMotion;
    revealFlows(flowEls.filter((f) => f.entering));
    renderLegend();
    syncFlowMotion();
  }
  // Draw entering arcs from Japan outward, largest first.
  function revealFlows(list, stagger) {
    for (const f of list) {
      f.path.style.transition = "none";
      f.path.style.strokeDasharray = f.quiet ? "2.2 3.4" : "none";
      f.path.style.strokeDashoffset = "0";
    }
    if (!booted || reduced() || !list.length) return;
    const items = list.filter((f) => !f.quiet).sort((a, b) => (b.amount ?? 0) - (a.amount ?? 0));
    for (const f of items) {
      const len = f.path.getTotalLength();
      f.path.style.strokeDasharray = String(len);
      f.path.style.strokeDashoffset = String(len);
      f.mark.style.opacity = "0";
    }
    requestAnimationFrame(() => {
      items.forEach((f, i) => {
        const delay = stagger ? 120 + i / Math.max(1, items.length - 1) * 650 : 0;
        const duration = stagger ? 820 : 520;
        f.path.style.transition = "stroke-dashoffset " + duration + "ms cubic-bezier(.22,.61,.36,1) " + delay +
          "ms, stroke-opacity 150ms ease, stroke-width 150ms ease, stroke 260ms ease";
        f.path.style.strokeDashoffset = "0";
        setTimeout(() => {
          if (!f.path.isConnected) return;
          f.path.style.transition = "";
          f.path.style.strokeDasharray = "none";
          f.mark.style.opacity = "";
          applyFocus();
        }, delay + duration);
      });
    });
  }
  function syncFlowMotion() {
    const available = !reduced() && flowEls.length > 0;
    const running = available && !motionPaused && !document.hidden;
    motionVisible = available;
    setMotionRunning(running);
    const label = reduced() ? t("motionReduced") : t(motionPaused ? "motionPlay" : "motionPause");
    motionButton.setAttribute("aria-label", label);
    motionButton.setAttribute("aria-pressed", String(motionPaused));
    motionButton.title = label;
    motionButton.querySelector(".control-tip").textContent = label;
    motionButton.disabled = reduced();
  }
  function openArc(a) {
    if (selectedCompany) {
      const card = panel.querySelector('[data-preview-state="' + a.state + '"]');
      if (card) { card.scrollIntoView({ block: "nearest", behavior: reduced() ? "auto" : "smooth" }); card.classList.add("is-current"); setTimeout(() => card.classList.remove("is-current"), 1600); }
      return;
    }
    if (a.records.length === 1) openRecord(a.records[0].id);
    else openState(a.state);
  }

  // ------------------------------------------------------------ labels
  function segmentsCross(p1, p2, p3, p4) {
    const d = (a, b, c) => (c[0] - a[0]) * (b[1] - a[1]) - (b[0] - a[0]) * (c[1] - a[1]);
    const d1 = d(p3, p4, p1), d2 = d(p3, p4, p2), d3v = d(p1, p2, p3), d4 = d(p1, p2, p4);
    return ((d1 > 0 && d2 < 0) || (d1 < 0 && d2 > 0)) && ((d3v > 0 && d4 < 0) || (d3v < 0 && d4 > 0));
  }
  function segmentHitsBox(a, z, b, pad = 5) {
    for (let k = 0; k <= 1; k += 0.025) {
      const x = a[0] + (z[0] - a[0]) * k, y = a[1] + (z[1] - a[1]) * k;
      if (x > b.x - pad && x < b.x + b.width + pad && y > b.y - pad && y < b.y + b.height + pad) return true;
    }
    return false;
  }
  function labelItems() {
    const small = geo.w < 600;
    if (selectedCompany) {
      const c = agg.companyByName.get(selectedCompany);
      if (!c) return [];
      return [...c.byState].sort((a, b) => b[1] - a[1]).slice(0, small ? 4 : 10).map(([code, amount]) => ({ code, amount }));
    }
    return [...agg.byState.values()].filter((s) => s.total != null).sort((a, b) => b.total - a.total)
      .slice(0, small ? 3 : 10).map((s) => ({ code: s.code, amount: s.total }));
  }
  function updateLabels(force) {
    if (!geo) return;
    const items = labelItems();
    const key = [renderedFrame, i18n.lang, selectedCompany || "", items.map((d) => d.code + d.amount).join(",")].join("|");
    if (!force && key === labelKey) return;
    labelKey = key;
    const { w, h, box } = geo;
    // Obstacles: the Japan frame, the legend and the company chip.
    const stageBox = stage.getBoundingClientRect();
    const obstacles = [];
    const rel = (el) => { const r = el.getBoundingClientRect(); return { x: r.left - stageBox.left, y: r.top - stageBox.top, width: r.width, height: r.height }; };
    if (box.japan) obstacles.push({ x: box.japan[0], y: box.japan[1], width: box.japan[2] - box.japan[0], height: box.japan[3] - box.japan[1] });
    if (legend.offsetWidth) obstacles.push(rel(legend));
    const floating = stage.querySelector(".map-controls");
    if (floating && floating.offsetWidth) obstacles.push(rel(floating));
    if (zoomControls.offsetWidth) obstacles.push(rel(zoomControls));
    if (!companyChip.hidden) obstacles.push(rel(companyChip));
    for (const node of Object.values(insetLabels)) obstacles.push(node.node().getBBox());
    const overlaps = (b, p, gap) => b.x < p.x + p.width + gap && b.x + b.width + gap > p.x && b.y < p.y + p.height + gap && b.y + b.height + gap > p.y;
    const placed = [], leaders = [], out = [];
    for (const item of items) {
      const c = centroids.get(item.code);
      if (!c) continue;
      const text = t("stateLabel", { code: item.code, amount: formatShort(item.amount) });
      const metricKey = i18n.lang + (w < 600 ? ":small:" : ":desktop:") + text;
      let metrics = labelMetrics.get(metricKey);
      if (!metrics) {
        const probe = labelLayer.append("text").attr("class", "state-label").attr("text-anchor", "middle").attr("x", 0).attr("y", 0).text(text);
        const b = probe.node().getBBox();
        probe.remove();
        metrics = { left: b.x, top: b.y, width: b.width, height: b.height };
        labelMetrics.set(metricKey, metrics);
      }
      const statePath = fills.select('.state[data-state="' + item.code + '"]').node();
      const preferred = { OH: [8, -10], IN: [0, 0], KY: [22, 8], TN: [-15, 14], AL: [0, 8] }[item.code] || [0, 0];
      const candidates = [preferred, [0, 0], [0, -32], [0, 32], [-44, 0], [44, 0], [0, -56], [0, 56], [-48, -32], [48, 32],
        [-72, 0], [72, 0], [-48, 32], [48, -32],
        ...[56, 80, 104, 128, 152, 176, 200].flatMap((radius) => d3.range(8).map((n) =>
          [Math.round(Math.cos(n * Math.PI / 4) * radius), Math.round(Math.sin(n * Math.PI / 4) * radius)]))];
      // A leader longer than ~a fifth of the map's width reads as another state's label.
      const reach = Math.max(72, (box.lower[2] - box.lower[0]) / geo.zoom.k * 0.2);
      for (const [dx, dy] of candidates) {
        if (Math.hypot(dx, dy) > reach) continue;
        const b = { x: c[0] + dx + metrics.left, y: c[1] + 4 + dy + metrics.top, width: metrics.width, height: metrics.height };
        if (b.x < 8 || b.y < 4 || b.x + b.width > w - 8 || b.y + b.height > h - 4) continue;
        if (b.x + b.width > box.lower[2] + 12) continue;
        if (items.some((other) => {
          const anchor = centroids.get(other.code);
          return other.code !== item.code && anchor && anchor[0] > b.x - 6 && anchor[0] < b.x + b.width + 6 && anchor[1] > b.y - 6 && anchor[1] < b.y + b.height + 6;
        })) continue;
        if (placed.some((p) => overlaps(b, p, 12)) || obstacles.some((o) => overlaps(b, o, 6))) continue;
        const inside = [0, 0.5, 1].every((x) => [0, 0.5, 1].every((y) =>
          statePath.isPointInFill(new DOMPoint(b.x - 2 + (b.width + 4) * x, b.y - 2 + (b.height + 4) * y))));
        if (!inside && Math.hypot(dx, dy) < 32) continue;
        const center = [b.x + b.width / 2, b.y + b.height / 2];
        const vx = c[0] - center[0], vy = c[1] - center[1];
        const edge = Math.min((b.width / 2 + 6) / (Math.abs(vx) || 1e-6), (b.height / 2 + 6) / (Math.abs(vy) || 1e-6));
        const end = [center[0] + vx * edge, center[1] + vy * edge];
        if (leaders.some(([a, z]) => segmentHitsBox(a, z, b))) continue;
        if (!inside && (placed.some((p) => segmentHitsBox(c, end, p)) || leaders.some(([a, z]) => segmentsCross(a, z, c, end)) ||
          obstacles.some((o) => segmentHitsBox(c, end, o, 2)))) continue;
        placed.push(b);
        if (!inside) leaders.push([c, end]);
        out.push({ code: item.code, text, x: c[0] + dx, y: c[1] + 4 + dy, inside, c, end });
        break;
      }
    }
    const groups = labelLayer.selectAll("g.label").data(out, (d) => d.code).join((enter) => {
      const g = enter.append("g").attr("class", "label");
      g.append("line").attr("class", "label-leader");
      g.append("circle").attr("class", "label-anchor").attr("r", 2).attr("fill", "var(--ink)");
      g.append("text").attr("class", "state-label").attr("text-anchor", "middle").attr("fill", "var(--ink)").attr("stroke", "var(--bg)");
      return g;
    });
    groups.attr("data-state", (d) => d.code);
    groups.select("line").attr("x1", (d) => d.c[0]).attr("y1", (d) => d.c[1]).attr("x2", (d) => (d.inside ? d.c[0] : d.end[0]))
      .attr("y2", (d) => (d.inside ? d.c[1] : d.end[1])).attr("opacity", (d) => (d.inside ? 0 : 1));
    groups.select("circle").attr("cx", (d) => d.c[0]).attr("cy", (d) => d.c[1]).attr("opacity", (d) => (d.inside ? 0 : 1));
    groups.select("text").attr("x", (d) => d.x).attr("y", (d) => d.y).text((d) => d.text);
    // Layers keep their DOM order; re-inserting the interaction layer would
    // blur a focused state.
  }

  // ------------------------------------------------------------ focus and emphasis
  function applyFocus() {
    companyChip.hidden = !selectedCompany;
    document.getElementById("company-focus-label").textContent = selectedCompany ? t("showing", { name: companyLabel(selectedCompany) }) : "";
    updateFlows(false);
    const company = flowCompany();
    const states = company ? (agg.companyByName.get(company) || { states: new Set() }).states : null;
    const code = states ? null : activeCode();
    statePaths.each(function (d) {
      const id = d.properties.code;
      const on = states ? states.has(id) : !code || id === code;
      this.style.opacity = on ? "1" : "0.22";
      this.style.fill = fillFor(id);
    });
    dotLayer.selectAll("circle").attr("fill", (d) => fillFor(d[0]))
      .style("opacity", (d) => (states ? (states.has(d[0]) ? 1 : 0.22) : !code || d[0] === code ? 1 : 0.22));
    svg.selectAll(".active-ring").attr("display", code ? null : "none");
    if (code) {
      const visual = fills.select('.state[data-state="' + code + '"]');
      if (!visual.empty()) {
        ringUnder.attr("d", visual.attr("d"));
        ring.attr("d", visual.attr("d"));
        visual.raise();
      }
    }
    const allHot = arcRecords().all;
    const hotPorts = new Set();
    for (const f of flowEls) {
      const mine = allHot || !code || f.state === code;
      const hot = hoverFlow ? f.key === hoverFlow : allHot || (!!code && f.state === code);
      if (hot) hotPorts.add(f.port);
      let op = allHot ? 0.62 : 0.27;
      let width = f.quiet ? 1.2 : widthScale(f.amount);
      if (code && !mine && !allHot) op = 0.04;
      if (hot && (!allHot || hoverFlow)) { op = 1; width += 0.8; }
      if (hoverFlow && f.key !== hoverFlow) op = Math.min(op, 0.18);
      f.path.style.strokeOpacity = String(op);
      f.path.style.strokeWidth = width + "px";
      if (f.mark.style.opacity !== "0") f.mark.style.opacity = String(Math.max(op, 0.3));
      if (f.motion) f.motion.opacity = hot ? 0.85 : code && !mine ? 0.025 : 0.3;
      if (hot && hoverFlow) f.group.raise();
    }
    if (!motionRunning) drawMotion();
    const idle = !code && !states && !allHot;
    for (const o of originNodes) {
      const hot = hotPorts.has(o.name);
      o.node.style.opacity = idle || hot ? "1" : "0.25";
      o.node.setAttribute("r", String(hot && !idle ? o.r + 1.5 : o.r));
    }
    for (const [c, node] of hits) node.setAttribute("aria-expanded", c === selectedCode && !panel.hidden ? "true" : "false");
    legend.classList.toggle("is-heat-off", mode === "flows");
    syncFlowMotion();
  }

  function neighbor(code, dir) {
    const cur = centroids.get(code);
    if (!cur) return null;
    const v = { right: [1, 0], left: [-1, 0], down: [0, 1], up: [0, -1] }[dir];
    // Nearest centroid in the arrow direction: inside a 60-degree cone, scored
    // by distance along the arrow plus a penalty for drifting off its axis.
    // Widen to 80 degrees when the cone is empty.
    for (const slope of [1.73, 5.67]) {
      let best = null, bestScore = Infinity;
      for (const [c, p] of centroids) {
        if (c === code) continue;
        const dx = p[0] - cur[0], dy = p[1] - cur[1];
        const along = dx * v[0] + dy * v[1];
        if (along <= 4) continue;
        const cross = Math.abs(dx * v[1] - dy * v[0]);
        if (cross > along * slope) continue;
        const score = along + cross * 1.6;
        if (score < bestScore) { bestScore = score; best = c; }
      }
      if (best) return best;
    }
    return null;
  }
  function focusState(code) {
    const hit = hits.get(code);
    if (!hit) return;
    hit.focus({ preventScroll: true });
  }

  // ------------------------------------------------------------ tooltips
  function showStateTip(code) {
    if (touchInput.matches) return;
    const s = agg.byState.get(code);
    tip.hidden = false;
    tip.innerHTML = '<p class="tip-name">' + esc(stateName(code)) + "</p>" +
      '<p class="tip-total">' + esc(stateTotalText(code)) + "</p>" +
      '<p class="tip-meta">' + esc(tn("records", s.records.length)) + "</p>";
  }
  function showFlowTip(a) {
    if (touchInput.matches) return;
    const byCompany = d3.rollups(a.records, (rs) => d3.sum(rs, (r) => (r.counted ? r.value : 0)), (r) => r.group).sort((x, y) => y[1] - x[1]);
    tip.hidden = false;
    tip.innerHTML = '<p class="tip-name">' + esc(t("flowTipTitle", { port: t(PORT_KEYS[a.port]), state: stateName(a.state) })) + "</p>" +
      '<p class="tip-total">' + esc(a.amount == null ? t("undisclosed") : formatLong(a.amount)) + "</p>" +
      '<p class="tip-meta">' + esc(tn("records", a.records.length)) + "</p>" +
      "<ul>" + byCompany.slice(0, 3).map(([name, amount]) => "<li><span>" + esc(companyLabel(name)) + "</span><span>" +
        esc(amount ? formatShort(amount) : t("undisclosed")) + "</span></li>").join("") +
      (byCompany.length > 3 ? '<li><span class="tip-more">' + esc(tn("flowTipMore", byCompany.length - 3)) + "</span><span></span></li>" : "") + "</ul>";
  }
  function moveTip(event) {
    if (tip.hidden) return;
    const rect = tip.getBoundingClientRect();
    let x = event.clientX + 16, y = event.clientY + 18;
    if (x + rect.width > window.innerWidth - 8) x = event.clientX - rect.width - 14;
    if (y + rect.height > window.innerHeight - 8) y = event.clientY - rect.height - 12;
    tip.style.left = Math.max(8, x) + "px";
    tip.style.top = Math.max(8, y) + "px";
  }
  function hideTip() { tip.hidden = true; }

  // ------------------------------------------------------------ mobile disclosures
  function setMobileDisclosure(button) {
    if (button === mobileDisclosure) return;
    const legendChanged = button === legendToggle || mobileDisclosure === legendToggle;
    mobileDisclosure = button;
    for (const [toggle, target, className] of mobileDisclosures) {
      const open = toggle === button;
      target.classList.toggle(className, open);
      toggle.setAttribute("aria-expanded", String(open));
    }
    if (legendChanged) updateLabels(true);
  }

  // ------------------------------------------------------------ panels
  function sheetHandle() {
    return '<button type="button" class="grabber" aria-label="' + esc(t("sheetExpand")) + '" aria-expanded="false"></button>';
  }
  function restingSheetHeight() {
    const height = window.innerHeight;
    const standard = height * 0.42;
    if (window.innerWidth > 860 || (panelView !== "details" && panelView !== "company")) return standard;
    // Leave some map visible above the panel on short screens.
    const available = height - stage.getBoundingClientRect().top - 96;
    return Math.max(standard, Math.min(height * 0.56, available));
  }
  function setSheetHeight(height) {
    sheetHeight = Math.max(window.innerHeight * 0.2, Math.min(window.innerHeight * 0.94, height));
    sheetFraction = sheetHeight / window.innerHeight;
    panel.style.setProperty("--sheet-height", sheetHeight + "px");
    const expanded = sheetHeight > window.innerHeight * 0.65;
    document.body.classList.toggle("company-sheet-expanded", expanded);
    const handle = panel.querySelector(".grabber");
    if (handle) {
      handle.setAttribute("aria-expanded", String(expanded));
      handle.setAttribute("aria-label", t(expanded ? "sheetCollapse" : "sheetExpand"));
    }
    frameBesidePanel();
  }
  function resetPanelPreview() {
    hoverCompany = null;
    hoveredPanelRow = focusedPanelRow = null;
    hoverCode = hoverFlow = null;
  }
  function setRecordLayout(active) {
    const body = document.body;
    if (body.classList.contains("has-record-panel") === active) return;
    const animate = booted && !reduced();
    const timing = { duration: 260, easing: "ease-out" };
    const oldMapTop = animate ? baseSvg.node().getBoundingClientRect().top : 0;
    const opacity = getComputedStyle(timelinePlot).opacity;
    timelineFade?.cancel();
    mapShift?.cancel();
    if (active && animate) {
      // Fade a copy of the chart while the camera refits to its final size once.
      const { left, top, width, height } = timelinePlot.getBoundingClientRect();
      if (width && height) {
        const copy = timelinePlot.cloneNode(true);
        copy.classList.add("is-fading");
        copy.setAttribute("aria-hidden", "true");
        copy.querySelectorAll("[id]").forEach((node) => node.removeAttribute("id"));
        Object.assign(copy.style, { left: left + "px", top: top + "px", width: width + "px", height: height + "px" });
        body.append(copy);
        timelineFade = copy.animate([{ opacity }, { opacity: 0, transform: "translateY(-6px)" }], timing);
        timelineFade.onfinish = timelineFade.oncancel = () => copy.remove();
      }
    }
    body.classList.toggle("has-record-panel", active);
    if (!animate) return;
    // Offset the page-level move so the existing map refit starts in place.
    const offset = oldMapTop - stage.getBoundingClientRect().top;
    if (offset) {
      const shift = [{ transform: "translateY(" + offset + "px)" }, { transform: "none" }];
      const runs = mapLayers().map((node) => node.animate(shift, timing));
      mapShift = { cancel: () => runs.forEach((a) => a.cancel()) };
    }
    if (!active) {
      renderTimeline();
      timelineFade = timelinePlot.animate([{ opacity: 0 }, { opacity: 1 }], timing);
    }
  }
  function showPanel(view) {
    resetPanelPreview();
    const wasHidden = panel.hidden;
    const changedView = panelView !== view;
    if (wasHidden || changedView) setMobileDisclosure(null);
    panelView = view;
    rankingButton.setAttribute("aria-expanded", String(view === "ranking"));
    companiesButton.setAttribute("aria-expanded", String(view === "companies" || view === "company"));
    document.body.classList.add("has-panel");
    setRecordLayout(view === "details" || view === "company");
    panel.hidden = false;
    syncFocusView();
    if (wasHidden || changedView) sheetHeight = null;
    setSheetHeight(sheetHeight || restingSheetHeight());
    if (wasHidden) panel.getBoundingClientRect();
    requestAnimationFrame(() => { if (!panel.hidden) panel.classList.add("is-in"); });
  }
  function focusPanelTitle() {
    const title = document.getElementById("panel-title");
    if (title) title.focus({ preventScroll: true });
  }
  function closeButton(key) {
    return '<button type="button" class="panel-close" data-close aria-label="' + esc(t(key)) + '">×</button>';
  }
  // Re-render the open panel in place (filters or language changed).
  function refreshPanel() {
    if (panel.hidden) return;
    const scroller = panel.querySelector(".panel-scroll");
    const top = scroller ? scroller.scrollTop : 0;
    const focusedId = document.activeElement && panel.contains(document.activeElement) ? document.activeElement.id : null;
    if (panelView === "ranking") renderRanking(false);
    else if (panelView === "companies") renderCompanies(false);
    else if (panelView === "company" && selectedCompany) renderCompanyPanel(false);
    else if (panelView === "details" && selectedCode) renderPanel(false);
    const next = panel.querySelector(".panel-scroll");
    if (next) next.scrollTop = top;
    if (focusedId && document.getElementById(focusedId)) document.getElementById(focusedId).focus({ preventScroll: true });
  }

  function renderRanking(focusTitle = true) {
    const rows = [...agg.byState.values()].sort((a, b) => {
      const ra = a.records.length ? (a.total == null ? 1 : 0) : 2, rb = b.records.length ? (b.total == null ? 1 : 0) : 2;
      if (ra !== rb && rankingSort === "amount") return ra - rb;
      const byName = i18n.compare(stateName(a.code), stateName(b.code));
      const diff = rankingSort === "state" ? byName : rankingSort === "records" ? a.records.length - b.records.length : (a.total || 0) - (b.total || 0);
      return (rankingAscending ? diff : -diff) || byName;
    });
    const max = d3.max(rows, (s) => s.total) || 1;
    const column = (key, label) => '<th scope="col" aria-sort="' + (rankingSort === key ? (rankingAscending ? "ascending" : "descending") : "none") +
      '"><button type="button" data-sort="' + key + '">' + label + (rankingSort === key ? (rankingAscending ? " ↑" : " ↓") : "") + "</button></th>";
    panel.innerHTML = sheetHandle() + '<div class="panel-head">' + closeButton("closeRanking") +
      '<h2 id="panel-title" tabindex="-1">' + esc(t("rankingTitle")) + "</h2>" +
      '<p class="quiet">' + esc(t("rankingHint")) + "</p></div>" +
      '<div class="panel-scroll"><table class="ranking-table"><caption class="sr">' + esc(t("rankingCaption")) + "</caption><thead><tr>" +
      column("state", esc(t("colState"))) + column("amount", esc(t("colAmount"))) + column("records", esc(t("colRecords"))) +
      "</tr></thead><tbody>" + rows.map((s) => {
        const amount = s.records.length ? (s.total == null ? t("noStateTotal") : formatShort(s.total)) : t("noRecordsKey");
        return '<tr data-ranking-state="' + s.code + '"><td><button type="button" id="rank-' + s.code + '" data-select-state="' + s.code +
          '" aria-label="' + esc(t("openStateLabel", { name: stateName(s.code), total: stateTotalText(s.code), n: s.records.length })) + '">' +
          esc(stateName(s.code)) + '</button></td><td class="ranking-amount' + (s.total == null ? " no-total" : "") + '">' + esc(amount) +
          (s.total == null ? "" : '<span class="ranking-bar" aria-hidden="true"><i style="width:' + (s.total / max * 100) + '%"></i></span>') +
          "</td><td>" + i18n.number(s.records.length) + "</td></tr>";
      }).join("") + "</tbody></table></div>";
    showPanel("ranking");
    if (focusTitle) focusPanelTitle();
  }
  function openRanking() {
    if (!panel.hidden && panelView === "ranking") { closePanel(); return; }
    panelOpener = rankingButton;
    selectedCode = selectedFlow = selectedCompany = hoverCode = hoverFlow = null;
    hideTip();
    hashTarget = "";
    writeHash();
    renderRanking();
    frameBesidePanel();
    applyFocus();
  }

  function renderCompanyRows() {
    resetPanelPreview();
    const query = i18n.foldKana(companySearch.trim());
    const max = d3.max(agg.companies, (c) => c.total) || 1;
    const rows = agg.companies.filter((c) => c.search.includes(query)).sort((a, b) => {
      if (companySort === "amount" && (a.total == null) !== (b.total == null)) return a.total == null ? 1 : -1;
      const byName = i18n.compare(i18n.companySortKey(a.name), i18n.companySortKey(b.name));
      const diff = companySort === "name" ? byName : companySort === "states" ? a.states.size - b.states.size : (a.total || 0) - (b.total || 0);
      return (companyAscending ? diff : -diff) || byName;
    });
    document.getElementById("company-count").textContent = t("companyCount", { shown: i18n.number(rows.length), all: i18n.number(agg.companies.length) });
    document.getElementById("company-list").innerHTML = rows.map((c) =>
      '<li><button type="button" class="company-row" id="co-' + esc(c.slug) + '" data-company="' + esc(c.name) + '">' + logoMark(c.name) +
      '<span class="company-row-body"><span class="company-row-name">' + esc(companyLabel(c.name)) + "</span>" +
      '<span class="company-row-metrics"><span>' + esc(formatLong(c.total)) + "</span><span>" + esc(tn("states", c.states.size)) + "</span></span>" +
      '<span class="ranking-bar" aria-hidden="true"><i style="width:' + ((c.total || 0) / max * 100) + '%"></i></span></span></button></li>').join("");
    document.getElementById("company-empty").hidden = !!rows.length;
    applyFocus();
  }
  function renderCompanies(focusTitle = true) {
    const sortButton = (key, label) => '<button type="button" id="sort-' + key + '" data-company-sort="' + key + '" aria-pressed="' + (companySort === key) +
      '" aria-label="' + esc(t(companySort === key ? (companyAscending ? "sortByAsc" : "sortByDesc") : "sortBy", { label: i18n.lang === "en" ? label.toLowerCase() : label })) +
      '">' + esc(label) + (companySort === key ? (companyAscending ? " ↑" : " ↓") : "") + "</button>";
    panel.innerHTML = sheetHandle() + '<div class="panel-head">' + closeButton("closeCompanies") +
      '<h2 id="panel-title" tabindex="-1">' + esc(t("companiesTitle")) + "</h2>" +
      '<p class="quiet">' + esc(t("companiesHint")) + "</p></div>" +
      '<div class="company-controls"><label for="company-search">' + esc(t("searchLabel")) + "</label>" +
      '<input type="search" id="company-search" autocomplete="off" placeholder="' + esc(t("searchPlaceholder")) + '" value="' + esc(companySearch) + '">' +
      '<div class="company-sort" role="group" aria-label="' + esc(t("sortCompanies")) + '">' + sortButton("amount", t("sortTotal")) +
      sortButton("name", t("sortName")) + sortButton("states", t("sortStates")) + "</div>" +
      '<p id="company-count" class="quiet" role="status" aria-live="polite"></p></div>' +
      '<div class="panel-scroll"><ul id="company-list" class="company-list" aria-label="' + esc(t("companiesList")) + '"></ul>' +
      '<p id="company-empty" class="quiet" hidden>' + esc(t("noCompanies")) + "</p></div>";
    renderCompanyRows();
    showPanel("companies");
    if (focusTitle) focusPanelTitle();
  }
  function openCompanies() {
    if (!panel.hidden && (panelView === "companies" || panelView === "company")) { closePanel(); return; }
    panelOpener = companiesButton;
    selectedCompany = selectedCode = selectedFlow = hoverCode = hoverFlow = null;
    hideTip();
    hashTarget = "";
    writeHash();
    renderCompanies();
    frameBesidePanel();
    applyFocus();
  }
  function clearCompany() {
    if (!selectedCompany) return;
    selectedCompany = selectedCode = selectedFlow = hoverCode = hoverFlow = null;
    hideTip();
    hashTarget = "";
    writeHash();
    renderCompanies(false);
    frameBesidePanel();
    applyFocus();
    updateLabels(true);
    setStatus(() => t("statusCleared"));
    const row = [...panel.querySelectorAll("[data-company]")].find((el) => el.dataset.company === lastCompany);
    (row || document.getElementById("company-search")).focus({ preventScroll: true });
    row?.scrollIntoView({ block: "nearest" });
  }

  function hydrateRecordDetails() {
    const scroller = panel.querySelector(".panel-scroll");
    const slots = scroller.querySelectorAll("[data-record-details]");
    if (!slots.length) return;
    const status = document.createElement("p");
    status.className = "quiet";
    status.setAttribute("role", "status");
    status.textContent = t("recordDetailsLoading");
    scroller.prepend(status);
    model.loadDetails().then(() => {
      if (!scroller.isConnected || panel.hidden) return;
      for (const slot of slots) {
        slot.innerHTML = cards.detailsHtml(model.byId.get(slot.dataset.recordDetails));
        slot.removeAttribute("data-record-details");
      }
      status.remove();
    }).catch(() => {
      if (!scroller.isConnected || panel.hidden) return;
      status.textContent = t("recordDetailsUnavailable") + " ";
      const retry = document.createElement("button");
      retry.type = "button";
      retry.className = "text-btn";
      retry.textContent = t("recordDetailsRetry");
      retry.addEventListener("click", () => {
        status.remove();
        focusPanelTitle();
        hydrateRecordDetails();
      });
      status.append(retry);
    });
  }

  function renderPanel(focusTitle) {
    const s = agg.byState.get(selectedCode);
    const rows = s.records;
    const q = model.sharedQualifier(rows);
    let count = tn("records", rows.length);
    if (s.total != null && s.unpriced) count = t("notInTotalCount", { count, n: i18n.number(s.unpriced) });
    panel.innerHTML = sheetHandle() + '<div class="panel-head">' + closeButton("closeDetails") +
      '<h2 id="panel-title" tabindex="-1">' + esc(stateName(s.code)) + "</h2>" +
      (q ? '<p class="kicker">' + esc(t(q === "at_least" ? "atLeast" : q === "about" ? "about" : "upTo")) + "</p>" : "") +
      '<p class="big" id="panel-total">' + esc(formatLong(s.total)) + "</p>" +
      '<p class="quiet">' + esc(rows.length ? count : t("noRecordsFiltered")) + "</p>" +
      '</div><div class="panel-scroll">' + cards.summaryHtml(rows) + rows.map((p) => cards.recordCard(p, { heading: "company", logo: logoMark, current: p.id === selectedFlow })).join("") + "</div>";
    showPanel("details");
    hydrateRecordDetails();
    if (focusTitle) focusPanelTitle();
    if (selectedFlow) document.getElementById("rec-" + selectedFlow)?.scrollIntoView({ block: "nearest" });
  }
  function renderCompanyPanel(focusTitle) {
    const c = agg.companyByName.get(selectedCompany) || { records: [], total: null, states: new Set() };
    panel.innerHTML = sheetHandle() + '<div class="panel-head">' + closeButton("closeDetails") +
      '<button type="button" class="text-btn" data-company-back>' + esc(t("allCompanies")) + "</button>" +
      '<p class="kicker">' + esc(t("companyKicker")) + "</p>" +
      '<div class="company-lockup">' + logoMark(selectedCompany) + '<h2 id="panel-title" tabindex="-1">' + esc(companyLabel(selectedCompany)) + "</h2></div>" +
      '<p class="big">' + esc(formatLong(c.total)) + "</p>" +
      '<p class="quiet">' + esc(c.records.length ? t("statesRecords", { states: tn("states", c.states.size), records: tn("records", c.records.length) }) : t("noRecordsFiltered")) + "</p>" +
      '</div><div class="panel-scroll">' + cards.summaryHtml(c.records) + c.records.map((p) => cards.recordCard(p, { heading: "state" })).join("") + "</div>";
    showPanel("company");
    hydrateRecordDetails();
    if (focusTitle) focusPanelTitle();
  }

  // ------------------------------------------------------------ selection
  function writeHash() {
    const parts = [];
    if (hashTarget) parts.push(hashTarget);
    parts.push(...model.filterHash(filters));
    history.replaceState(null, "", i18n.url(parts.join("&")));
  }
  function openCompany(name, focusTitle) {
    if (!agg.companyByName.has(name) && !model.baseline.companyByName.has(name)) return;
    if (panel.hidden) panelOpener = companiesButton;
    selectedCompany = lastCompany = name;
    selectedCode = selectedFlow = hoverCode = hoverFlow = null;
    hideTip();
    renderCompanyPanel(focusTitle !== false);
    hashTarget = "company=" + encodeURIComponent(model.slug(name));
    writeHash();
    const c = agg.companyByName.get(name);
    setStatus(() => tn("statusCompany", c ? c.states.size : 0, { name: companyLabel(name), total: formatLong(c ? c.total : null) }));
    frameBesidePanel();
    applyFocus();
    updateLabels(true);
  }
  function openState(code, focusTitle) {
    if (panel.hidden) panelOpener = null;
    const hadCompany = !!selectedCompany;
    selectedCompany = hoverCode = hoverFlow = null;
    selectedCode = code;
    selectedFlow = null;
    lastFocus = code;
    for (const [c, node] of hits) node.setAttribute("tabindex", c === code ? "0" : "-1");
    hideTip();
    renderPanel(focusTitle !== false);
    hashTarget = code;
    writeHash();
    setStatus(() => t("statusState", { name: stateName(code), total: stateTotalText(code), records: tn("records", agg.byState.get(code).records.length) }));
    frameBesidePanel();
    applyFocus();
    if (hadCompany) updateLabels(true);
  }
  function openRecord(id, focusTitle) {
    const p = model.byId.get(id);
    if (!p || !stateByCode.has(p.state)) return;
    if (panel.hidden) panelOpener = null;
    const hadCompany = !!selectedCompany;
    selectedCompany = hoverCode = hoverFlow = null;
    selectedCode = p.state;
    selectedFlow = id;
    lastFocus = p.state;
    hideTip();
    renderPanel(focusTitle !== false);
    hashTarget = encodeURIComponent(id);
    writeHash();
    frameBesidePanel();
    applyFocus();
    if (hadCompany) updateLabels(true);
  }
  function closePanel() {
    const hadCompany = !!selectedCompany;
    resetPanelPreview();
    selectedCompany = selectedCode = selectedFlow = null;
    panel.classList.remove("is-in");
    panel.hidden = true;
    document.body.classList.remove("has-panel", "company-sheet-expanded");
    syncFocusView();
    setRecordLayout(false);
    rankingButton.setAttribute("aria-expanded", "false");
    companiesButton.setAttribute("aria-expanded", "false");
    hashTarget = "";
    writeHash();
    frameBesidePanel();
    const hit = hits.get(lastFocus);
    if (panelOpener && panelOpener.isConnected) panelOpener.focus({ preventScroll: true });
    else if (hit) {
      for (const [c, node] of hits) node.setAttribute("tabindex", c === lastFocus ? "0" : "-1");
      hit.focus({ preventScroll: true });
    }
    hoverCode = hoverFlow = null;
    applyFocus();
    if (hadCompany) updateLabels(true);
    hideTip();
    setStatus(() => t("statusAll"));
  }

  // ------------------------------------------------------------ redraw scheduling
  function schedule() {
    if (resizeQueued) return;
    resizeQueued = true;
    requestAnimationFrame(() => {
      resizeQueued = false;
      renderLegend();
      frameBesidePanel();
    });
  }
  function setMode(next) {
    mode = next;
    document.querySelectorAll("[data-mode]").forEach((btn) => {
      btn.setAttribute("aria-checked", String(btn.dataset.mode === mode));
      btn.tabIndex = btn.dataset.mode === mode ? 0 : -1;
    });
    if (geo) { frameBesidePanel(); applyFocus(); }
    renderLegend();
  }
  // The page follows the device's light or dark setting. The toggle saves an
  // override only when it differs from the device; matching it clears the
  // override, so later device changes apply again.
  const systemDark = window.matchMedia("(prefers-color-scheme: dark)");
  const systemTheme = () => (systemDark.matches ? "dark" : "light");
  const urlTheme = /^(light|dark)$/.test(new URLSearchParams(location.search).get("theme") || "");
  function savedTheme() { try { return localStorage.getItem("ji-theme-v5"); } catch (e) { return null; } }
  systemDark.addEventListener?.("change", () => {
    if (!urlTheme && !savedTheme() && theme() !== systemTheme()) setTheme(systemTheme(), false);
  });
  function setTheme(next, save = true) {
    document.documentElement.setAttribute("data-theme", next);
    if (save) {
      try {
        if (next === systemTheme()) localStorage.removeItem("ji-theme-v5");
        else localStorage.setItem("ji-theme-v5", next);
      } catch (e) {}
    }
    document.getElementById("theme").setAttribute("aria-label", t(next === "dark" ? "themeToLight" : "themeToDark"));
    applyFocus();
    renderLegend();
  }
  function radioKeys(group, selector) {
    group.addEventListener("keydown", (event) => {
      if (!["ArrowRight", "ArrowLeft", "ArrowDown", "ArrowUp"].includes(event.key)) return;
      event.preventDefault();
      const buttons = [...group.querySelectorAll(selector)];
      let i = buttons.findIndex((b) => b.getAttribute("aria-checked") === "true");
      const forward = event.key === "ArrowRight" || event.key === "ArrowDown";
      i = (i + (forward ? 1 : buttons.length - 1)) % buttons.length;
      buttons[i].click();
      buttons[i].focus();
    });
  }

  function filtersForHash(parsed) {
    const record = model.byId.get(parsed.target);
    if (!parsed.hasFilters && record?.unallocated_usd_m) return model.normalizeFilters({ from: model.YEAR_MIN, to: model.YEAR_MAX });
    return model.normalizeFilters(!parsed.hasFilters && record
      ? { from: record.year ?? model.YEAR_MIN, to: record.year ?? model.YEAR_MAX }
      : parsed.filters);
  }

  function openHash() {
    const hashLang = i18n.hashLang();
    if (hashLang && !i18n.queryLang() && hashLang !== i18n.lang) i18n.setLang(hashLang, { fromHash: true });
    const parsed = model.parseHash(i18n.hashBase());
    const nextFilters = filtersForHash(parsed);
    if (!model.sameFilters(nextFilters, filters)) setFilters(nextFilters, { silent: true });
    if (parsed.company) {
      const c = agg.companyBySlug.get(parsed.company) || model.baseline.companyBySlug.get(parsed.company);
      if (c) openCompany(c.name, false);
    } else if (parsed.target.startsWith("co-")) openCompany(parsed.target.slice(3), false);
    else if (model.byId.has(parsed.target)) openRecord(parsed.target, false);
    else if (stateByCode.has(parsed.target.toUpperCase())) openState(parsed.target.toUpperCase(), false);
    else if (!parsed.target && !panel.hidden) closePanel();
  }

  // ------------------------------------------------------------ events
  document.querySelectorAll("[data-mode]").forEach((btn) => btn.addEventListener("click", () => setMode(btn.dataset.mode)));
  radioKeys(document.querySelector(".seg-mode"), "[data-mode]");
  document.querySelectorAll("[data-scope]").forEach((btn) => btn.addEventListener("click", () => setFilters(Object.assign({}, filters, { scope: btn.dataset.scope }))));
  radioKeys(document.querySelector(".seg-scope"), "[data-scope]");
  yearFrom.addEventListener("change", () => setYears(+yearFrom.value, Math.max(+yearFrom.value, filters.to)));
  yearTo.addEventListener("change", () => setYears(Math.min(filters.from, +yearTo.value), +yearTo.value));
  document.getElementById("timeline-all").addEventListener("click", () => setYears(model.YEAR_MIN, model.YEAR_MAX));
  sectorSelect.addEventListener("change", () => setFilters(Object.assign({}, filters, { sector: sectorSelect.value })));
  document.getElementById("filters-reset").addEventListener("click", () => {
    setFilters(model.DEFAULTS);
    filtersToggle.offsetParent ? filtersToggle.focus() : yearFrom.focus();
  });
  for (const [button] of mobileDisclosures) {
    button.addEventListener("click", () => setMobileDisclosure(mobileDisclosure === button ? null : button));
  }
  mobileLayout.addEventListener("change", () => setMobileDisclosure(null));
  document.addEventListener("click", (event) => {
    if (!mobileDisclosure || event.target.closest("dialog")) return;
    const content = document.getElementById(mobileDisclosure.getAttribute("aria-controls"));
    if (!content.contains(event.target) && !mobileDisclosure.contains(event.target)) setMobileDisclosure(null);
  });
  document.getElementById("theme").addEventListener("click", () => setTheme(theme() === "dark" ? "light" : "dark"));
  document.getElementById("theme").setAttribute("aria-label", t(theme() === "dark" ? "themeToLight" : "themeToDark"));
  document.getElementById("replay").addEventListener("click", () => {
    if (!flowEls.length) setMode("both");
    revealFlows(flowEls, true);
  });
  motionButton.addEventListener("click", () => {
    motionPaused = !motionPaused;
    try { localStorage.setItem("ji-flow-motion-paused", String(motionPaused)); } catch (e) {}
    syncFlowMotion();
  });
  document.addEventListener("visibilitychange", syncFlowMotion);
  window.addEventListener("hashchange", openHash);
  rankingButton.addEventListener("click", openRanking);
  companiesButton.addEventListener("click", openCompanies);
  document.getElementById("company-clear").addEventListener("click", clearCompany);
  panel.addEventListener("input", (event) => {
    if (event.target.id !== "company-search") return;
    companySearch = event.target.value;
    renderCompanyRows();
  });
  // Panel previews reuse the map focus path. Pointer previews are mouse-only.
  const previewRowSelector = "[data-ranking-state],.company-row[data-company],[data-preview-state]";
  function previewPanelRow() {
    const row = hoveredPanelRow?.isConnected ? hoveredPanelRow : focusedPanelRow?.isConnected ? focusedPanelRow : null;
    hoverCompany = row?.dataset.company || null;
    hoverCode = row?.dataset.rankingState || row?.dataset.previewState || null;
    hoverFlow = null;
    applyFocus();
  }
  panel.addEventListener("pointerover", (event) => {
    if (touchInput.matches || event.pointerType !== "mouse") return;
    const row = event.target.closest(previewRowSelector);
    if (!row || row.contains(event.relatedTarget)) return;
    hoveredPanelRow = row;
    previewPanelRow();
  });
  panel.addEventListener("pointerout", (event) => {
    if (touchInput.matches || event.pointerType !== "mouse") return;
    const row = event.target.closest(previewRowSelector);
    if (!row || row.contains(event.relatedTarget)) return;
    hoveredPanelRow = event.relatedTarget?.closest?.(previewRowSelector) || null;
    previewPanelRow();
  });
  panel.addEventListener("focusin", (event) => {
    const row = event.target.closest(previewRowSelector);
    focusedPanelRow = row && event.target.matches(":focus-visible") ? row : null;
    if (focusedPanelRow) hoveredPanelRow = null;
    previewPanelRow();
  });
  panel.addEventListener("focusout", () => { focusedPanelRow = null; previewPanelRow(); });
  let suppressHandleClick = false;
  panel.addEventListener("pointerdown", (event) => {
    if (!event.target.closest(".grabber") || window.innerWidth > 860) return;
    sheetDrag = { y: event.clientY, height: panel.getBoundingClientRect().height, moved: false };
    suppressHandleClick = false;
    event.target.closest(".grabber").setPointerCapture(event.pointerId);
    panel.classList.add("is-dragging");
  });
  panel.addEventListener("pointermove", (event) => {
    if (!sheetDrag) return;
    const distance = sheetDrag.y - event.clientY;
    if (Math.abs(distance) > 6) sheetDrag.moved = true;
    setSheetHeight(sheetDrag.height + distance);
  });
  function finishSheetDrag(event) {
    if (!sheetDrag) return;
    const drag = sheetDrag;
    sheetDrag = null;
    panel.classList.remove("is-dragging");
    const handle = panel.querySelector(".grabber");
    if (handle && handle.hasPointerCapture(event.pointerId)) handle.releasePointerCapture(event.pointerId);
    suppressHandleClick = drag.moved;
    if (!drag.moved || event.type === "pointercancel") { setSheetHeight(drag.height); return; }
    if (sheetHeight < window.innerHeight * 0.28) closePanel();
    else {
      const upward = drag.y - event.clientY > 35, downward = event.clientY - drag.y > 35;
      const expand = upward || (!downward && sheetHeight > window.innerHeight * 0.67);
      setSheetHeight(expand ? window.innerHeight * 0.94 : restingSheetHeight());
    }
  }
  panel.addEventListener("pointerup", finishSheetDrag);
  panel.addEventListener("pointercancel", finishSheetDrag);
  panel.addEventListener("keydown", (event) => {
    if (event.target.closest(".grabber") && ["ArrowUp", "ArrowDown", "Home", "End"].includes(event.key)) {
      event.preventDefault();
      const resting = restingSheetHeight();
      if (event.key === "ArrowDown" && sheetHeight <= resting + 1) closePanel();
      else setSheetHeight(["ArrowUp", "End"].includes(event.key) ? window.innerHeight * 0.94 : resting);
      return;
    }
    const selector = panelView === "companies" ? "[data-company]" : panelView === "company" ? "[data-company-state]" : "[data-select-state]";
    const row = event.target.closest(selector);
    if (!row || !["ArrowDown", "ArrowUp", "Home", "End"].includes(event.key)) return;
    event.preventDefault();
    const buttons = [...panel.querySelectorAll(selector)];
    const index = buttons.indexOf(row);
    const next = event.key === "Home" ? 0 : event.key === "End" ? buttons.length - 1 : (index + (event.key === "ArrowDown" ? 1 : buttons.length - 1)) % buttons.length;
    buttons[next].focus();
  });
  panel.addEventListener("click", (event) => {
    if (event.target.closest(".grabber")) {
      if (!suppressHandleClick) setSheetHeight(sheetHeight > window.innerHeight * 0.65 ? restingSheetHeight() : window.innerHeight * 0.94);
      suppressHandleClick = false;
      return;
    }
    const sortButton = event.target.closest("[data-company-sort]");
    if (sortButton) {
      const key = sortButton.dataset.companySort;
      companyAscending = companySort === key ? !companyAscending : key === "name";
      companySort = key;
      renderCompanies(false);
      panel.querySelector('[data-company-sort="' + key + '"]').focus({ preventScroll: true });
      return;
    }
    if (event.target.closest("[data-company-back]")) { clearCompany(); return; }
    const companyState = event.target.closest("[data-company-state]");
    if (companyState) { openState(companyState.dataset.companyState); return; }
    const sort = event.target.closest("[data-sort]");
    if (sort) {
      const key = sort.getAttribute("data-sort");
      rankingAscending = rankingSort === key ? !rankingAscending : key === "state";
      rankingSort = key;
      renderRanking(false);
      panel.querySelector('[data-sort="' + key + '"]').focus({ preventScroll: true });
      return;
    }
    const stateRow = event.target.closest("[data-ranking-state]");
    if (stateRow) { openState(stateRow.getAttribute("data-ranking-state")); return; }
    if (event.target.closest("[data-close]")) { closePanel(); return; }
    const company = event.target.closest("[data-company]");
    if (company) openCompany(company.getAttribute("data-company"));
  });
  document.addEventListener("keydown", (event) => {
    if (event.key !== "Escape" || document.querySelector("dialog[open]")) return;
    if (mobileDisclosure) {
      event.preventDefault();
      const opener = mobileDisclosure;
      setMobileDisclosure(null);
      opener.focus({ preventScroll: true });
    } else if (!panel.hidden) {
      event.preventDefault();
      if (selectedCompany) clearCompany();
      else closePanel();
    }
    hideTip();
  });
  // ------------------------------------------------------------ search palette
  const palette = document.getElementById("palette");
  const paletteInput = document.getElementById("palette-input");
  const paletteList = document.getElementById("palette-list");
  const paletteStatus = document.getElementById("palette-status");
  const searchButton = document.getElementById("search-open");
  const isApple = /Mac|iPhone|iPad/i.test(navigator.platform || navigator.userAgent);
  let paletteItems = [], paletteActive = 0, paletteChose = false;
  function renderKeycap() {
    document.getElementById("search-keycap").textContent = isApple ? "⌘K" : t("keyCtrl") + " K";
  }
  // Tokens must all appear in the folded haystack; a leading match ranks first.
  function paletteRank(haystack, tokens) {
    if (!tokens.every((token) => haystack.includes(token))) return null;
    return haystack.startsWith(tokens[0]) || haystack.includes(" " + tokens[0]) ? 0 : 1;
  }
  function heatChip(code) {
    const s = agg.byState.get(code);
    if (!s || s.total == null) return "";
    const rgb = colorFor(s.total).match(/\d+/g).map(Number);
    const light = (0.299 * rgb[0] + 0.587 * rgb[1] + 0.114 * rgb[2]) > 150;
    return "background:rgb(" + rgb.slice(0, 3).join(",") + ");color:" + (light ? "#10231a" : "#ffffff") + ";border-color:transparent";
  }
  function buildPalette(query) {
    const tokens = i18n.foldKana(query.trim()).split(/\s+/).filter(Boolean);
    const groups = [];
    const stateRows = [...agg.byState.values()].map((s) => ({ type: "state", id: s.code, name: stateName(s.code), total: s.total, n: s.records.length,
      hay: i18n.foldKana([s.name, stateName(s.code), s.code].join(" ")) }));
    const companyRows = agg.companies.map((c) => ({ type: "company", id: c.name, name: companyLabel(c.name), total: c.total, n: c.states.size, hay: c.search }));
    const byTotal = (a, b) => (b.total == null ? -1 : b.total) - (a.total == null ? -1 : a.total) || i18n.compare(a.name, b.name);
    if (!tokens.length) {
      groups.push({ label: t("paletteTopStates"), rows: stateRows.filter((r) => r.n).sort(byTotal).slice(0, 5) });
      groups.push({ label: t("paletteTopCompanies"), rows: companyRows.sort(byTotal).slice(0, 5) });
      return groups;
    }
    const pick = (rows, limit) => rows.map((r) => ({ r, rank: r.id.toLowerCase() === tokens[0] && r.type === "state" ? -1 : paletteRank(r.hay, tokens) }))
      .filter((x) => x.rank != null).sort((a, b) => a.rank - b.rank || (b.r.n ? 1 : 0) - (a.r.n ? 1 : 0) || byTotal(a.r, b.r)).slice(0, limit).map((x) => x.r);
    groups.push({ label: t("paletteStates"), rows: pick(stateRows, 6) });
    groups.push({ label: t("paletteCompanies"), rows: pick(companyRows, 8) });
    if (model.sectorsClean) {
      const sectorRows = model.sectors.map((code) => ({ type: "sector", id: code, name: i18n.sectorName(code), code,
        n: model.records.filter((r) => r.sector === code).length,
        hay: i18n.foldKana(code + " " + i18n.sectorSearchText(code)) }));
      groups.push({ label: t("paletteSectors"), rows: pick(sectorRows, 4) });
    }
    return groups;
  }
  function renderPalette() {
    const query = paletteInput.value;
    const groups = buildPalette(query).filter((g) => g.rows.length);
    paletteItems = groups.flatMap((g) => g.rows);
    paletteActive = Math.min(paletteActive, Math.max(0, paletteItems.length - 1));
    let index = 0;
    const html = groups.map((g) => '<li role="presentation" class="palette-group">' + esc(g.label) + "</li>" + g.rows.map((r) => {
      const i = index++;
      let lead, meta;
      if (r.type === "state") {
        lead = '<span class="palette-chip" style="' + heatChip(r.id) + '" aria-hidden="true">' + esc(r.id) + "</span>";
        meta = formatShort(r.total) + " · " + tn("records", r.n);
      } else if (r.type === "company") {
        lead = logoMark(r.id);
        meta = formatShort(r.total) + " · " + tn("states", r.n);
      } else {
        lead = '<span class="palette-chip palette-sector" aria-hidden="true"><svg viewBox="0 0 24 24"><path d="M4 6h16M7 12h10M10 18h4"/></svg></span>';
        meta = t("paletteSectorMeta", { events: tn("records", r.n) });
      }
      return '<li role="option" class="palette-row" id="pal-' + i + '" data-index="' + i + '" aria-selected="' + (i === paletteActive) + '">' + lead +
        '<span class="palette-name">' + esc(r.name) + '</span><span class="palette-meta">' + esc(meta) + "</span></li>";
    }).join("")).join("");
    paletteList.innerHTML = html || '<li role="presentation" class="palette-empty">' + esc(t("paletteNoMatch", { q: query.trim() })) + "</li>";
    paletteInput.setAttribute("aria-activedescendant", paletteItems.length ? "pal-" + paletteActive : "");
    paletteStatus.textContent = query.trim() ? (paletteItems.length ? t("paletteCount", { n: i18n.number(paletteItems.length) }) : t("paletteNoMatch", { q: query.trim() })) : "";
  }
  function setPaletteActive(next, scroll) {
    if (!paletteItems.length) return;
    paletteActive = (next + paletteItems.length) % paletteItems.length;
    paletteList.querySelectorAll(".palette-row").forEach((row) => row.setAttribute("aria-selected", String(+row.dataset.index === paletteActive)));
    paletteInput.setAttribute("aria-activedescendant", "pal-" + paletteActive);
    if (scroll) {
      const row = document.getElementById("pal-" + paletteActive);
      row && row.scrollIntoView({ block: "nearest" });
      if (paletteActive === 0) paletteList.parentNode.scrollTop = 0;
    }
  }
  function openPalette() {
    if (palette.open) { paletteInput.focus(); return; }
    if (document.querySelector("dialog[open]")) return;
    paletteChose = false;
    paletteActive = 0;
    paletteInput.value = "";
    renderPalette();
    palette.showModal();
    paletteInput.focus();
  }
  function choosePalette(index) {
    const r = paletteItems[index];
    if (!r) return;
    paletteChose = true;
    palette.close();
    if (r.type === "state") openState(r.id);
    else if (r.type === "company") openCompany(r.id);
    else {
      setFilters(Object.assign({}, filters, { sector: r.id }));
      setStatus(() => t("paletteSectorApplied", { name: i18n.sectorName(r.id) }));
    }
  }
  searchButton.addEventListener("click", openPalette);
  document.getElementById("palette-close").addEventListener("click", () => palette.close());
  paletteInput.addEventListener("input", () => { paletteActive = 0; renderPalette(); paletteList.parentNode.scrollTop = 0; });
  paletteInput.addEventListener("keydown", (event) => {
    if (event.isComposing || event.keyCode === 229) return;
    if (event.key === "ArrowDown") { event.preventDefault(); setPaletteActive(paletteActive + 1, true); }
    else if (event.key === "ArrowUp") { event.preventDefault(); setPaletteActive(paletteActive - 1, true); }
    else if (event.key === "Enter") { event.preventDefault(); choosePalette(paletteActive); }
  });
  paletteList.addEventListener("pointermove", (event) => {
    const row = event.target.closest(".palette-row");
    if (row && +row.dataset.index !== paletteActive) setPaletteActive(+row.dataset.index, false);
  });
  paletteList.addEventListener("click", (event) => {
    const row = event.target.closest(".palette-row");
    if (row) choosePalette(+row.dataset.index);
  });
  palette.addEventListener("click", (event) => { if (event.target === palette) palette.close(); });
  document.addEventListener("keydown", (event) => {
    if (event.defaultPrevented || event.isComposing) return;
    if ((event.metaKey || event.ctrlKey) && !event.altKey && !event.shiftKey && event.key.toLowerCase() === "k") {
      event.preventDefault();
      if (palette.open) palette.close(); else openPalette();
    } else if (event.key === "/" && !event.metaKey && !event.ctrlKey && !event.altKey && !document.querySelector("dialog[open]")) {
      const el = event.target;
      if (el.closest && el.closest("input, textarea, select, [contenteditable=''], [contenteditable='true']")) return;
      event.preventDefault();
      openPalette();
    }
  });
  renderKeycap();

  // Re-render every generated string in place when the language changes.
  i18n.onChange(() => {
    renderKeycap();
    if (palette.open) renderPalette();
    hideTip();
    renderHeaderText();
    renderFilterControls();
    document.getElementById("theme").setAttribute("aria-label", t(theme() === "dark" ? "themeToLight" : "themeToDark"));
    agg = model.aggregate(filters);
    refreshPanel();
    updateHitLabels();
    renderLegend();
    if (geo) { japanPlace.text(t("japan")); drawOrigins(); flowKey = ""; applyFocus(); updateLabels(true); }
    if (statusMessage) selectionStatus.textContent = statusMessage();
  });

  // ------------------------------------------------------------ boot
  renderFilterControls();
  renderHeaderText();
  updateHitLabels();
  setMode(mode);
  new ResizeObserver(schedule).observe(stage);
  new ResizeObserver(renderTimeline).observe(timelineChart.node());
  document.fonts.addEventListener("loadingdone", () => {
    labelMetrics.clear();
    renderedFrame = "";
    schedule();
  });
  // Fit and paint the map with the system fonts before fetching web fonts.
  requestAnimationFrame(() => requestAnimationFrame(() => {
    const fonts = document.createElement("link");
    fonts.rel = "stylesheet";
    fonts.href = "css/fonts.css?v=20261128f";
    document.head.append(fonts);
  }));
  const panelObserver = new ResizeObserver(() => { if (geo) frameBesidePanel(); });
  panelObserver.observe(panel);
  reducedMotion.addEventListener("change", () => {
    timelineFade?.cancel();
    mapShift?.cancel();
    for (const a of refitAnimations) a.cancel();
    flowKey = "";
    applyFocus();
    syncFlowMotion();
  });
  touchInput.addEventListener?.("change", () => { renderedFrame = ""; schedule(); });
  phoneLayout.addEventListener("change", () => { syncFocusView(); frameBesidePanel(); });
  // Desktop: layer and motion controls float on the map; phones keep them in the tools sheet.
  const viewTools = document.querySelector(".view-tools");
  const viewToolsHome = viewTools.parentNode, viewToolsNext = viewTools.nextSibling;
  function placeViewTools() {
    if (!mobileLayout.matches) {
      viewTools.classList.add("map-controls");
      stage.append(viewTools);
    } else if (viewTools.parentNode !== viewToolsHome) {
      viewTools.classList.remove("map-controls");
      viewToolsHome.insertBefore(viewTools, viewToolsNext);
    }
  }
  // Desktop: the year range sits in the header's empty right side instead of its own row.
  const yearControls = document.querySelector(".timeline-controls");
  const yearControlsHome = yearControls.parentNode, yearControlsNext = yearControls.nextSibling;
  const toolbar = header.querySelector(".toolbar");
  const wideHeader = window.matchMedia("(min-width: 1100px)");
  function placeYearControls() {
    if (wideHeader.matches) {
      yearControls.classList.add("header-years");
      toolbar.append(yearControls);
    } else if (yearControls.parentNode !== yearControlsHome) {
      yearControls.classList.remove("header-years");
      yearControlsHome.insertBefore(yearControls, yearControlsNext);
    }
  }
  placeViewTools();
  placeYearControls();
  mobileLayout.addEventListener("change", () => { placeViewTools(); frameBesidePanel(); });
  wideHeader.addEventListener("change", () => { placeYearControls(); frameBesidePanel(); });
  miniMapButton.addEventListener("click", () => closePanel());
  window.addEventListener("resize", () => {
    if (document.body.classList.contains("focus-view")) {
      document.documentElement.style.setProperty("--hdr-h", header.offsetHeight + "px");
      frameBesidePanel();
      return;
    }
    if (!panel.hidden && window.innerWidth <= 860) setSheetHeight(window.innerHeight * sheetFraction);
    else frameBesidePanel();
  });
  schedule();
})();
