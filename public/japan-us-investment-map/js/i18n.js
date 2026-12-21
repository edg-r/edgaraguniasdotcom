/* Interface language: one strings table (en, ja), the URL/localStorage choice,
   and locale-aware money and date formatting. Loaded before the other scripts.
   Company, project, city and note text in Japanese comes from the data
   (parent_ja, project_ja, notes_ja); the tables below are the version 1
   fallback that scripts/build_data.py also reads. */
(function () {
  const STORE_KEY = "ji-lang";
  const LANGS = ["en", "ja"];

  const STRINGS = {
    en: {
      // Document and header
      docTitle: "Japanese investment, by state",
      metaDescription: "Documented investment events by Japanese-parented firms, by U.S. state, 2014 to 2026. Not FDI stock.",
      ogDescription: "Explore state totals and sourced investment events by Japanese-parented firms in the United States, 2014 to 2026. Not FDI stock.",
      ogImageAlt: "Map of documented Japanese investment by U.S. state.",
      title: "Japanese investment, by state",
      subHtml: '<span class="sub-detail">Documented investment events by Japanese-parented firms. </span>Not FDI stock.',
      statLabel: "documented subtotal",
      aboutOpenLabel: "{amount} documented subtotal. {coverage}. Open About these figures.",
      coverageResearch: "{events} · {states} · verified coverage at USD 50M+, {range}",
      titleState: "Japanese investment in {state}",
      titleCompanies: "Japanese investment, by company",
      legendMore: "How to read the arcs",
      legendLess: "Hide arc key",
      titleCompany: "{company} in the United States",
      focusCoverage: "{events} · {range}",
      rangeStates: "{states}, {range}",
      backToMap: "Back to the full map",
      coverageV1: "{events} · {states} · version 1 ledger, {range}",
      events_one: "{n} event",
      events_other: "{n} events",
      rangeYears: "{from} to {to}",
      headlineBattery: "One {company} battery campus in {state} is {fraction} of the total.",
      headlineProject: "One {company} project in {state} is {fraction} of the total.",
      headlineLargest: "Largest event: {company} in {state}, {amount}.",
      headlineEmpty: "No events match these filters.",
      fractionThird: "about a third",
      fractionHalf: "about half",
      fractionPercent: "about {pct}%",
      langToggle: "日本語",
      langToggleTitle: "View this page in Japanese",
      // Header controls
      // Search palette
      searchTrigger: "Search states, companies, sectors…",
      searchShort: "Search",
      searchOpenLabel: "Search states, companies and sectors",
      paletteTitle: "Search the map",
      paletteClose: "Close search",
      paletteStates: "States",
      paletteCompanies: "Companies",
      paletteSectors: "Sectors",
      paletteTopStates: "Largest states in this view",
      paletteTopCompanies: "Largest companies in this view",
      paletteSectorMeta: "Filter · {events}",
      paletteNoMatch: "Nothing matches “{q}”. Try a state, company or sector. Widen the years to search older events.",
      paletteCount: "{n} results",
      paletteSectorApplied: "Sector filter applied: {name}.",
      paletteKeyMove: "Move",
      paletteKeyOpen: "Open",
      paletteKeyClose: "Close",
      paletteKeyEsc: "esc",
      keyCtrl: "Ctrl",
      statesButton: "States",
      companiesButton: "Companies",
      mapTools: "Map tools",
      mapToolsActive: "Map tools, {n} filters active",
      yearsButton: "Years",
      legendButton: "Legend",
      filtersGroup: "Filters",
      scopeLabel: "Investment types",
      scopeAll: "All investments",
      scopeGreenfield: "Greenfield only",
      scopeGreenfieldTitle: "Hides acquisitions and stakes, which are credited to the target's headquarters state",
      timelineTitle: "Investment by year",
      timelinePeak: "Peak: {year} · {amount}",
      timelineAll: "All years",
      timelineUnits: "U.S. dollars in billions · data through {date}",
      timelineValue: "{year}: {amount}",
      timelineHelp: "Select a year on the chart, or drag across years to select a range.",
      timelineMethod: "Year filters include only verified year allocations. Amounts with uncertain timing appear in the all-years total.",
      yearFrom: "From year",
      yearTo: "To year",
      yearSep: "to",
      sectorLabel: "Sector",
      sectorAll: "All sectors",
      filtersReset: "Reset",
      filtersResetLabel: "Reset filters",
      undatedHidden_one: "{n} undated record is hidden by the year filter.",
      undatedHidden_other: "{n} undated records are hidden by the year filter.",
      statusFilters: "Filters updated: {events}, {total}.",
      mapLayers: "Map layers",
      modeHeat: "Heat map",
      modeFlows: "Flows",
      modeBoth: "Both",
      themeToLight: "Switch to light theme",
      themeToDark: "Switch to dark theme",
      motionPause: "Pause motion",
      motionPlay: "Play motion",
      motionReduced: "Motion off: reduced motion preference",
      replayLabel: "Replay flow animation",
      replayTitle: "Replay flows",
      // Map
      mapHelp: "Arrow keys move to the nearest state in that direction. Enter opens the records behind the focused state. Escape clears a company selection or closes the detail. Plus and minus zoom the map, and 0 resets it. Drag or pinch to move around when zoomed in.",
      zoomGroup: "Map zoom",
      zoomIn: "Zoom in",
      zoomOut: "Zoom out",
      zoomReset: "Reset zoom",
      clearCompany: "Clear company focus",
      showing: "Showing: {name}",
      statusCompany_one: "Showing: {name}, {total}, {n} state.",
      statusCompany_other: "Showing: {name}, {total}, {n} states.",
      statusState: "{name}: {total}, {records}.",
      statusCleared: "Company focus cleared. Showing all investments.",
      statusAll: "Showing all investments.",
      japan: "Japan",
      regionTsuruoka: "Tsuruoka",
      regionTokyo: "Tokyo area",
      regionNagoya: "Nagoya area",
      regionOsaka: "Osaka area",
      regionWestern: "Western Japan",
      shapesMismatch: "The state shapes did not match the ledger.",
      stateLabel: "{code}  {amount}",
      stateHitLabel_one: "{name}, {total}, {n} record",
      stateHitLabel_other: "{name}, {total}, {n} records",
      flowTipTitle: "{port} to {state}",
      flowTipMore_one: "and {n} more",
      flowTipMore_other: "and {n} more",
      // Legend
      legendTitle: "Documented amount, log scale",
      noStateTotal: "No state total",
      noRecordsKey: "No events in view",
      widthFollows: "Width follows amount",
      noAmount: "No amount",
      flowsCombined: "Arcs combine events by Japanese region and state.",
      flowsHint: "Select a state or company to see its flows.",
      motionNote: "Moving dots show direction of investment, not traced transfers.",
      // Amounts and qualifiers
      notDisclosed: "Not disclosed",
      undisclosed: "Undisclosed",
      atLeast: "At least",
      about: "About",
      upTo: "Up to",
      atLeastAmount: "At least {amount}",
      aboutAmount: "About {amount}",
      upToAmount: "Up to {amount}",
      // Tooltips
      records_one: "{n} record",
      records_other: "{n} records",
      tipStateReference: "State reference, {state}",
      tipPlace: "{place}, {state}",
      // Status, value basis and kind
      statusAnnounced: "Announced",
      statusDealAnnounced: "Deal announced",
      statusUnderConstruction: "Under construction",
      statusOperating: "Operating",
      statusClosedDeal: "Deal closed",
      statusUnconfirmed: "Operation unconfirmed",
      statusDealUnconfirmed: "Completion unconfirmed",
      statusCanceled: "Canceled",
      statusWithdrawn: "Withdrawn",
      basisAnnouncedTotal: "Announced commitment",
      basisReportedCost: "Reported cost",
      basisEquity: "Deal value, equity",
      basisEnterprise: "Deal value, enterprise",
      basisUndisclosed: "Value undisclosed",
      kindGreenfield: "Greenfield",
      kindExpansion: "Expansion",
      kindJointVenture: "Joint venture",
      kindAcquisition: "Acquisition",
      kindMinorityStake: "Minority stake",
      kindRealEstate: "Real estate",
      kindCredited: "{kind} · credited to headquarters state",
      // State summary
      summaryStatus: "Status",
      summaryValue: "Value basis",
      sumOperating_one: "{n} operating facility",
      sumOperating_other: "{n} operating facilities",
      sumUnderConstruction_one: "{n} under construction",
      sumUnderConstruction_other: "{n} under construction",
      sumAnnounced_one: "{n} announced project",
      sumAnnounced_other: "{n} announced projects",
      sumDealAnnounced_one: "{n} announced deal",
      sumDealAnnounced_other: "{n} announced deals",
      sumClosedDeal_one: "{n} closed deal",
      sumClosedDeal_other: "{n} closed deals",
      sumUnconfirmed_one: "{n} operation unconfirmed",
      sumUnconfirmed_other: "{n} operation unconfirmed",
      sumDealUnconfirmed_one: "{n} completion unconfirmed",
      sumDealUnconfirmed_other: "{n} completion unconfirmed",
      sumCanceled_one: "{n} canceled",
      sumCanceled_other: "{n} canceled",
      sumWithdrawn_one: "{n} withdrawn",
      sumWithdrawn_other: "{n} withdrawn",
      sumBasisAnnounced: "{amount} announced commitments",
      sumBasisReported: "{amount} reported cost",
      sumBasisEquity: "{amount} deal value, equity",
      sumBasisEnterprise: "{amount} deal value, enterprise",
      sumUndisclosed_one: "{n} value undisclosed",
      sumUndisclosed_other: "{n} values undisclosed",
      // Record cards
      chipYear: "{year}",
      jpShare: "Japanese share {pct}%",
      jpShareValue: "Japanese share {pct}%, {amount}",
      confHigh: "High confidence",
      confMedium: "Medium confidence",
      confLow: "Low confidence",
      confV1: "Version 1, not yet re-verified",
      belowThreshold: "Below USD 50M",
      notInTotal: "Not in total",
      reasonUndisclosed: "Not in total: value undisclosed",
      reasonCanceled: "Not in total: canceled",
      reasonWithdrawn: "Not in total: withdrawn",
      reasonLow: "Not in total: low confidence",
      reasonSingleSource: "Not in total: single independent source",
      reasonEvidencePending: "Not in total: source review pending",
      reasonVoting: "Not in total: voting power below 10% or unverified",
      revisionAmount: "Full revised value {amount}",
      timingPending: "{amount} included in all years only (timing unverified)",
      statSubtotals: "{paid} paid or reported spent · {budget} announced budget",
      reasonSuperseded: "Not in total: restated by a later record",
      noteEnglish: "Note in English",
      sourcesHeading_one: "{n} source",
      sourcesHeading_other: "{n} sources",
      sourcePrimary: "primary",
      sourceSecondary: "secondary",
      sourceArchived: "archived copy",
      investingEntity: "Investor: {name}",
      targetEntity: "Target: {name}",
      partnersEntity: "Partners: {name}",
      // Bottom sheet
      sheetExpand: "Expand details; drag or use arrow keys to resize",
      sheetCollapse: "Collapse details; drag or use arrow keys to resize",
      // State ranking
      closeRanking: "Close ranking",
      rankingTitle: "State ranking",
      rankingHint: "Select a state to explore its records. Sort with the column buttons.",
      rankingCaption: "States ranked by documented amount. States without a total follow quantified states.",
      colState: "State",
      colAmount: "Amount",
      colRecords: "Records",
      openStateLabel: "Open {name}, {total}, {n} records",
      // Companies
      closeCompanies: "Close companies",
      companiesTitle: "Companies",
      companiesHint: "Select a company to see its U.S. investments.",
      searchLabel: "Search companies or Japanese parents",
      searchPlaceholder: "Company or parent name",
      sortCompanies: "Sort companies",
      sortTotal: "Total",
      sortName: "Name",
      sortStates: "States",
      sortBy: "Sort by {label}",
      sortByAsc: "Sort by {label}, ascending",
      sortByDesc: "Sort by {label}, descending",
      companyCount: "{shown} of {all} companies",
      companiesList: "Companies",
      noCompanies: "No matching companies. Try another name.",
      states_one: "{n} state",
      states_other: "{n} states",
      // State detail
      closeDetails: "Close details",
      notInTotalCount: "{count} · {n} not in the total",
      noRecordsFiltered: "No records match the current filters.",
      recordDetailsLoading: "Loading notes and sources…",
      recordDetailsUnavailable: "Notes and sources could not load.",
      recordDetailsRetry: "Retry",
      showCompanyAcross: "Show {company} across the Pacific",
      // Company detail
      allCompanies: "← All companies",
      companyKicker: "Company",
      statesRecords: "{states} · {records}",
      // Footer and data dialog
      downloadData: "Download data",
      aboutData: "About the data & sources",
      notesTitle: "Data & sources",
      closeNotes: "Close data and sources",
      notesSections: "Data and sources sections",
      aboutTab: "About these figures",
      downloadsTab: "Download data",
      aboutHeading: "About these figures",
      aboutMapHtml: 'Each state\'s color is its documented subtotal, <span id="methods-total"></span>, on a log scale: darker green in the light theme, brighter green in the dark theme. A hatched state has events but no counted value. That blank is not zero.',
      methodsTotal: "{amount} for the current view",
      aboutV1: "This release still shows the {n} version 1 records, converted to the version 3 format. They have not yet been re-verified against the two-source rule, include events below USD 50 million, and do not form a complete census. Their confidence reads Version 1, not yet re-verified.",
      methodHeading: "Method in brief",
      methodUnit: "Unit: one investment event, a publicly announced commitment or completed transaction by one Japanese investor group at one site, or for one target company.",
      methodUniverse: "Universe: the ultimate parent is in Japan, or a Japanese parent holds at least 10% of the voting power; first announced from 1 January 2014 to 27 November 2026; at least USD 50 million; greenfield, expansion, joint venture, acquisition, minority stake (verified voting power of at least 10%) or real estate.",
      methodEvidence: "Each counted amount requires at least one verifiable primary source (securities filing, company release, or state notice); independent corroboration by a second publisher earns high confidence.",
      methodAllocation: "Geography: site events count in the state of the site. Acquisitions and stakes are credited to the state of the target's headquarters, so Greenfield only removes them.",
      methodTotals: "Totals combine transaction prices, reported spending and announced budgets. Year filters include verified increases. Amounts spanning unresolved revisions remain in the all-years total.",
      methodNotFdi: "Not foreign direct investment (FDI): these are announced and completed events, not Bureau of Economic Analysis (BEA) FDI stock or flows, and not traced transfers from Japan.",
      methodLink: "Read the full methodology",
      aboutFlows: "Flow arcs link a Japanese parent's home region to the U.S. state of an event. Arcs combine events by region and state, and their width follows the documented amount. Moving dots show direction of investment, not traced bank transfers.",
      creditsHtml: 'Map: U.S. Census / Natural Earth state shapes via <a href="https://github.com/topojson/us-atlas">us-atlas</a>; Natural Earth Japan outline via <a href="https://github.com/topojson/world-atlas">world-atlas</a>; drawn with <a href="https://d3js.org/">D3</a>. Fonts: <a href="https://rsms.me/inter/">Inter</a> and <a href="https://github.com/productiontype/Newsreader">Newsreader</a>, under the SIL Open Font License.',
      downloadsHeading: "Download data",
      downloadsIntro: "The downloads cover all 50 states and DC. {withRecords} jurisdictions have records ({records} total), and {withValue} have a verified dollar amount. Research cutoff: {cutoff}. Amounts are in U.S. dollars, millions. Blank amounts are missing, not zero.",
      dlZip: "All formats · ZIP",
      dlRecordsCsv: "CSV · Records",
      dlStatesCsv: "CSV · States",
      dlSourcesCsv: "CSV · Sources, one row per link",
      dlExclusionsCsv: "CSV · Excluded candidates and reasons",
      dlExcel: "Excel · Records, states, sources & codebook",
      dlRecordsDta: "Stata · Records",
      dlStatesDta: "Stata · States",
      dlGpkg: "GeoPackage · States & projects for QGIS",
      dlCodebook: "Codebook · Definitions & limitations",
      dlMethodology: "Methodology · Universe and verification rules",
      dlDo: "Stata import & labeling script",
      fileBytes: "{n} bytes",
      licenseHtml: 'Data compilation: <a href="https://creativecommons.org/licenses/by/4.0/">Creative Commons Attribution 4.0 (CC BY 4.0)</a>. Source materials and company marks retain their own rights.',
      citationHeading: "Suggested citation",
      citationText: "Agunias, E. (2026). Japanese investment in U.S. states, 2014 to {month} [Data set]. https://edg-r.github.io/japan-us-investment-map/",
      copyCitation: "Copy citation",
      citationCopied: "Citation copied.",
      citationSelected: "Citation selected. Press Ctrl+C or ⌘C to copy.",
    },
    ja: {
      docTitle: "日本企業の対米投資（州別）",
      metaDescription: "日本企業（日本に親会社を持つ企業）による対米投資案件の記録を、米国の州別に示します（2014年〜2026年）。直接投資（FDI）残高を示すものではありません。",
      ogDescription: "日本企業による対米投資案件を、州別の合計と出典付きの記録で確認できます（2014年〜2026年）。直接投資（FDI）残高を示すものではありません。",
      ogImageAlt: "日本企業の対米投資の記録を州別に示した地図。",
      title: "日本企業の対米投資（州別）",
      subHtml: '<span class="sub-detail">日本に親会社を持つ企業による投資案件の記録。</span>直接投資（FDI）残高ではありません。',
      statLabel: "記録上の小計",
      aboutOpenLabel: "記録上の小計{amount}。{coverage}。「数値について」を開く。",
      coverageResearch: "{events}・{states}・5,000万ドル以上の確認済み案件（{range}）",
      titleState: "{state}への日本企業の投資",
      titleCompanies: "日本企業の対米投資（企業別）",
      legendMore: "弧線の見方",
      legendLess: "弧線の凡例を閉じる",
      titleCompany: "{company}の対米投資",
      focusCoverage: "{events}・{range}",
      rangeStates: "{states}（{range}）",
      backToMap: "地図全体に戻る",
      coverageV1: "{events}・{states}・第1版の台帳（{range}）",
      events_one: "{n}件",
      events_other: "{n}件",
      rangeYears: "{from}〜{to}",
      headlineBattery: "{state}にある{company}の電池製造拠点1カ所が、合計の{fraction}を占めます。",
      headlineProject: "{state}にある{company}のプロジェクト1件が、合計の{fraction}を占めます。",
      headlineLargest: "最大の案件：{state}の{company}、{amount}。",
      headlineEmpty: "この条件に該当する案件はありません。",
      fractionThird: "約3分の1",
      fractionHalf: "約半分",
      fractionPercent: "約{pct}%",
      langToggle: "English",
      langToggleTitle: "英語で表示する",
      // Search palette
      searchTrigger: "州・企業・業種を検索…",
      searchShort: "検索",
      searchOpenLabel: "州・企業・業種を検索",
      paletteTitle: "地図を検索",
      paletteClose: "検索を閉じる",
      paletteStates: "州",
      paletteCompanies: "企業",
      paletteSectors: "業種",
      paletteTopStates: "この表示で上位の州",
      paletteTopCompanies: "この表示で上位の企業",
      paletteSectorMeta: "絞り込み · {events}",
      paletteNoMatch: "「{q}」に一致する候補はありません。州・企業・業種で試してください。年の範囲を広げると過去の案件も検索できます。",
      paletteCount: "{n}件の候補",
      paletteSectorApplied: "業種で絞り込みました：{name}。",
      paletteKeyMove: "移動",
      paletteKeyOpen: "開く",
      paletteKeyClose: "閉じる",
      paletteKeyEsc: "esc",
      keyCtrl: "Ctrl",
      statesButton: "州別",
      companiesButton: "企業別",
      mapTools: "地図設定",
      mapToolsActive: "地図設定（絞り込み{n}件適用中）",
      yearsButton: "年",
      legendButton: "凡例",
      filtersGroup: "絞り込み",
      scopeLabel: "投資の種類",
      scopeAll: "すべての投資",
      scopeGreenfield: "拠点投資のみ",
      scopeGreenfieldTitle: "買収と出資を除きます。これらは買収先の本社所在州に計上されています",
      timelineTitle: "年別の投資額",
      timelinePeak: "最高額：{year} · {amount}",
      timelineAll: "全期間",
      timelineUnits: "単位：10億米ドル · {date}までのデータ",
      timelineValue: "{year}：{amount}",
      timelineHelp: "グラフ上で年を選択するか、ドラッグして期間を指定できます。",
      timelineMethod: "年別集計には計上年を確認できた金額のみを含めます。時期未確定額は全期間の合計に含めます。",
      yearFrom: "開始年",
      yearTo: "終了年",
      yearSep: "〜",
      sectorLabel: "業種",
      sectorAll: "すべての業種",
      filtersReset: "リセット",
      filtersResetLabel: "絞り込みをリセット",
      undatedHidden_one: "年の絞り込みにより、日付不明の記録{n}件を除いています。",
      undatedHidden_other: "年の絞り込みにより、日付不明の記録{n}件を除いています。",
      statusFilters: "絞り込みを更新しました：{events}、{total}。",
      mapLayers: "地図の表示",
      modeHeat: "ヒートマップ",
      modeFlows: "フロー",
      modeBoth: "両方",
      themeToLight: "ライトテーマに切り替える",
      themeToDark: "ダークテーマに切り替える",
      motionPause: "動きを一時停止",
      motionPlay: "動きを再生",
      motionReduced: "動きはオフです（視差効果を減らす設定）",
      replayLabel: "フローのアニメーションを最初から再生",
      replayTitle: "フローを再生",
      mapHelp: "矢印キーで、その方向にある最も近い州へ移動できます。Enterキーで選択中の州の記録を開きます。Escキーで企業の絞り込みを解除するか、詳細を閉じます。＋キーと−キーで地図を拡大・縮小し、0キーで元に戻します。拡大中はドラッグやピンチで地図を動かせます。",
      zoomGroup: "地図の拡大・縮小",
      zoomIn: "拡大",
      zoomOut: "縮小",
      zoomReset: "拡大をリセット",
      clearCompany: "企業の絞り込みを解除",
      showing: "表示中：{name}",
      statusCompany_one: "表示中：{name}、{total}、{n}州。",
      statusCompany_other: "表示中：{name}、{total}、{n}州。",
      statusState: "{name}：{total}、{records}。",
      statusCleared: "企業の絞り込みを解除しました。すべての投資を表示しています。",
      statusAll: "すべての投資を表示しています。",
      japan: "日本",
      regionTsuruoka: "鶴岡",
      regionTokyo: "東京周辺",
      regionNagoya: "名古屋周辺",
      regionOsaka: "大阪周辺",
      regionWestern: "西日本",
      shapesMismatch: "州の地図データが台帳と一致しませんでした。",
      stateLabel: "{code} {amount}",
      stateHitLabel_one: "{name}、{total}、記録{n}件",
      stateHitLabel_other: "{name}、{total}、記録{n}件",
      flowTipTitle: "{port}から{state}へ",
      flowTipMore_one: "ほか{n}件",
      flowTipMore_other: "ほか{n}件",
      legendTitle: "記録上の金額（対数目盛）",
      noStateTotal: "州別合計なし",
      noRecordsKey: "表示中の案件なし",
      widthFollows: "線の太さは金額に対応",
      noAmount: "金額なし",
      flowsCombined: "弧線は、日本の地域と州の組み合わせごとに案件をまとめたものです。",
      flowsHint: "州または企業を選ぶと、投資のつながりを表示します。",
      motionNote: "動く点は投資の方向を示すもので、実際の資金移動を追跡したものではありません。",
      notDisclosed: "非公表",
      undisclosed: "非公表",
      atLeast: "下限値",
      about: "概算",
      upTo: "上限値",
      atLeastAmount: "{amount}以上",
      aboutAmount: "約{amount}",
      upToAmount: "最大{amount}",
      records_one: "記録{n}件",
      records_other: "記録{n}件",
      tipStateReference: "{state}（所在都市の記載なし）",
      tipPlace: "{state}　{place}",
      statusAnnounced: "発表済み",
      statusDealAnnounced: "取引発表済み",
      statusUnderConstruction: "建設中",
      statusOperating: "稼働中",
      statusClosedDeal: "取引完了",
      statusUnconfirmed: "稼働未確認",
      statusDealUnconfirmed: "完了未確認",
      statusCanceled: "中止",
      statusWithdrawn: "撤回",
      basisAnnouncedTotal: "発表された投資計画額",
      basisReportedCost: "報告された支出額",
      basisEquity: "取引額（株式価値）",
      basisEnterprise: "取引額（企業価値）",
      basisUndisclosed: "金額非公表",
      kindGreenfield: "新設",
      kindExpansion: "拡張",
      kindJointVenture: "合弁",
      kindAcquisition: "買収",
      kindMinorityStake: "少数株式の取得",
      kindRealEstate: "不動産",
      kindCredited: "{kind}・本社所在州に計上",
      summaryStatus: "状況",
      summaryValue: "金額の根拠",
      sumOperating_one: "稼働中の施設{n}件",
      sumOperating_other: "稼働中の施設{n}件",
      sumUnderConstruction_one: "建設中{n}件",
      sumUnderConstruction_other: "建設中{n}件",
      sumAnnounced_one: "発表済みの計画{n}件",
      sumAnnounced_other: "発表済みの計画{n}件",
      sumDealAnnounced_one: "発表済みの取引{n}件",
      sumDealAnnounced_other: "発表済みの取引{n}件",
      sumClosedDeal_one: "完了した取引{n}件",
      sumClosedDeal_other: "完了した取引{n}件",
      sumUnconfirmed_one: "稼働未確認{n}件",
      sumUnconfirmed_other: "稼働未確認{n}件",
      sumDealUnconfirmed_one: "完了未確認{n}件",
      sumDealUnconfirmed_other: "完了未確認{n}件",
      sumCanceled_one: "中止{n}件",
      sumCanceled_other: "中止{n}件",
      sumWithdrawn_one: "撤回{n}件",
      sumWithdrawn_other: "撤回{n}件",
      sumBasisAnnounced: "発表された投資計画 {amount}",
      sumBasisReported: "報告された支出 {amount}",
      sumBasisEquity: "取引額（株式価値） {amount}",
      sumBasisEnterprise: "取引額（企業価値） {amount}",
      sumUndisclosed_one: "金額非公表{n}件",
      sumUndisclosed_other: "金額非公表{n}件",
      chipYear: "{year}年",
      jpShare: "日本側の持分 {pct}%",
      jpShareValue: "日本側の持分 {pct}%（{amount}）",
      confHigh: "確度：高",
      confMedium: "確度：中",
      confLow: "確度：低",
      confV1: "第1版（再検証前）",
      belowThreshold: "5,000万ドル未満",
      notInTotal: "合計に含まず",
      reasonUndisclosed: "合計に含まず：金額非公表",
      reasonCanceled: "合計に含まず：中止",
      reasonWithdrawn: "合計に含まず：撤回",
      reasonLow: "合計に含まず：確度が低い",
      reasonSingleSource: "合計に含まず：独立した情報源が1件のみ",
      reasonEvidencePending: "合計に含まず：情報源の独立性を確認中",
      reasonVoting: "合計に含まず：議決権比率が10％未満、または未確認",
      revisionAmount: "改定後の総額 {amount}",
      timingPending: "計上年未確定 {amount}（全期間の合計にのみ計上）",
      statSubtotals: "取得対価・支出実績 {paid}・公表予算 {budget}",
      reasonSuperseded: "合計に含まず：後の記録で更新",
      noteEnglish: "注記（英語のみ）",
      sourcesHeading_one: "出典{n}件",
      sourcesHeading_other: "出典{n}件",
      sourcePrimary: "一次資料",
      sourceSecondary: "二次資料",
      sourceArchived: "アーカイブ",
      investingEntity: "投資主体：{name}",
      targetEntity: "買収・出資先：{name}",
      partnersEntity: "共同出資者：{name}",
      sheetExpand: "詳細を広げる。ドラッグまたは矢印キーで大きさを変えられます",
      sheetCollapse: "詳細を縮める。ドラッグまたは矢印キーで大きさを変えられます",
      closeRanking: "ランキングを閉じる",
      rankingTitle: "州別ランキング",
      rankingHint: "州を選ぶと、その州の記録を表示します。列見出しのボタンで並べ替えられます。",
      rankingCaption: "記録上の金額による州の順位。合計額のない州は、金額のある州の後に並びます。",
      colState: "州",
      colAmount: "金額",
      colRecords: "記録数",
      openStateLabel: "{name}を開く。{total}、記録{n}件",
      closeCompanies: "企業一覧を閉じる",
      companiesTitle: "企業一覧",
      companiesHint: "企業を選ぶと、その企業の米国での投資を表示します。",
      searchLabel: "企業名または日本の親会社名で検索",
      searchPlaceholder: "企業名・親会社名",
      sortCompanies: "企業の並べ替え",
      sortTotal: "金額",
      sortName: "企業名",
      sortStates: "州の数",
      sortBy: "{label}で並べ替え",
      sortByAsc: "{label}で並べ替え（昇順）",
      sortByDesc: "{label}で並べ替え（降順）",
      companyCount: "全{all}社中{shown}社",
      companiesList: "企業一覧",
      noCompanies: "該当する企業はありません。別の名前で検索してください。",
      states_one: "{n}州",
      states_other: "{n}州",
      closeDetails: "詳細を閉じる",
      notInTotalCount: "{count} · うち{n}件は合計に含まれません",
      noRecordsFiltered: "現在の条件に該当する記録はありません。",
      recordDetailsLoading: "注記と出典を読み込んでいます…",
      recordDetailsUnavailable: "注記と出典を読み込めませんでした。",
      recordDetailsRetry: "再試行",
      showCompanyAcross: "{company}の太平洋をまたぐ投資を表示",
      allCompanies: "← 企業一覧に戻る",
      companyKicker: "企業",
      statesRecords: "{states} · {records}",
      downloadData: "データをダウンロード",
      aboutData: "データと出典について",
      notesTitle: "データと出典",
      closeNotes: "データと出典を閉じる",
      notesSections: "データと出典の項目",
      aboutTab: "数値について",
      downloadsTab: "データのダウンロード",
      aboutHeading: "数値について",
      aboutMapHtml: '州の色は、記録上の小計（<span id="methods-total"></span>）を対数目盛で表します。金額が大きいほど、ライトテーマでは濃い緑、ダークテーマでは明るい緑で示します。斜線の州は、案件はあるものの合計に含まれる金額がない州です。この空欄はゼロを意味しません。',
      methodsTotal: "現在の表示で{amount}",
      aboutV1: "このリリースは、第1版の記録{n}件を第3版の形式に変換して表示しています。これらは2出典の基準による再検証が済んでおらず、5,000万ドル未満の案件を含み、全数調査でもありません。確度は「第1版（再検証前）」と表示しています。",
      methodHeading: "方法の概要",
      methodUnit: "単位：投資案件1件。1つの日本の投資グループが、1つの拠点または1つの買収・出資先について公表した投資計画、または完了した取引です。",
      methodUniverse: "対象：最終親会社が日本にあるか、日本の親会社が議決権の10%以上を保有していること。最初の公表が2014年1月1日から2026年11月27日までであること。金額が5,000万ドル以上であること。種類は新設、拡張、合弁、買収、少数持分の取得（議決権10％以上を確認）、不動産です。",
      methodEvidence: "計上する各金額は少なくとも1件の一次資料（有価証券報告書・適時開示・企業発表・州政府発表など）で確認し、独立した2件目の資料で裏付けられた案件を「確度：高」としています。",
      methodAllocation: "地域の割り当て：拠点への投資は、その拠点がある州に計上します。買収と出資は買収先の本社所在州に計上するため、「拠点投資のみ」ではこれらを除きます。",
      methodTotals: "合計には取得対価、支出実績、公表予算を含みます。年別集計には確認済みの増額分を計上し、改定時期を特定できない金額は全期間の合計に含めます。",
      methodNotFdi: "直接投資（FDI）ではありません：公表・完了した投資案件の記録であり、米国経済分析局（BEA）の直接投資残高やフローでも、日本からの資金移転を追跡したものでもありません。",
      methodLink: "方法の全文を読む（英語）",
      aboutFlows: "フローの弧線は、日本の親会社の所在地域と、案件のある米国の州を結びます。弧線は地域と州の組み合わせごとに案件をまとめ、線の太さは記録上の金額に対応します。動く点は投資の方向を示すもので、実際の銀行送金を追跡したものではありません。",
      creditsHtml: '地図：米国国勢調査局／Natural Earthの州境界データ（<a href="https://github.com/topojson/us-atlas">us-atlas</a>経由）、Natural Earthの日本の輪郭データ（<a href="https://github.com/topojson/world-atlas">world-atlas</a>経由）。描画には<a href="https://d3js.org/">D3</a>を使用。フォント：<a href="https://rsms.me/inter/">Inter</a>および<a href="https://github.com/productiontype/Newsreader">Newsreader</a>（SIL Open Font License）。',
      downloadsHeading: "データのダウンロード",
      downloadsIntro: "ダウンロードデータの対象は全50州とワシントンD.C.です。記録があるのは{withRecords}地域（計{records}件）で、金額を確認できたのは{withValue}地域です。調査の基準日は{cutoff}です。金額の単位は百万米ドルです。金額の空欄は欠測を意味し、ゼロではありません。ダウンロード用のファイルとコードブックは英語のみです。",
      dlZip: "全形式 · ZIP",
      dlRecordsCsv: "CSV · 記録",
      dlStatesCsv: "CSV · 州",
      dlSourcesCsv: "CSV · 出典（リンクごとに1行）",
      dlExclusionsCsv: "CSV · 除外した候補とその理由",
      dlExcel: "Excel · 記録、州、出典、コードブック",
      dlRecordsDta: "Stata · 記録",
      dlStatesDta: "Stata · 州",
      dlGpkg: "GeoPackage · QGIS用の州とプロジェクト",
      dlCodebook: "コードブック · 定義と限界",
      dlMethodology: "方法 · 対象範囲と検証の基準",
      dlDo: "Stata用の読み込み・ラベル付けスクリプト",
      fileBytes: "{n}バイト",
      licenseHtml: 'データの編集物：<a href="https://creativecommons.org/licenses/by/4.0/deed.ja">クリエイティブ・コモンズ 表示 4.0 国際（CC BY 4.0）</a>。出典資料と企業ロゴの権利は、それぞれの権利者に帰属します。',
      citationHeading: "推奨する引用表記",
      citationText: "Agunias, E. (2026). Japanese investment in U.S. states, 2014 to {month} [Data set]. https://edg-r.github.io/japan-us-investment-map/",
      copyCitation: "引用をコピー",
      citationCopied: "引用をコピーしました。",
      citationSelected: "引用を選択しました。Ctrl+C または ⌘C でコピーしてください。",
    },
  };

  // Two-digit NAICS sectors (official ranges for 31-33, 44-45 and 48-49).
  const SECTORS = {
    "11": ["Agriculture, forestry and fishing", "農林水産業"],
    "21": ["Mining, oil and gas", "鉱業・石油・ガス"],
    "22": ["Utilities", "電気・ガス・水道"],
    "23": ["Construction", "建設業"],
    "31-33": ["Manufacturing", "製造業"],
    "42": ["Wholesale trade", "卸売業"],
    "44-45": ["Retail trade", "小売業"],
    "48-49": ["Transportation and warehousing", "運輸・倉庫業"],
    "51": ["Information", "情報通信業"],
    "52": ["Finance and insurance", "金融・保険業"],
    "53": ["Real estate", "不動産業"],
    "54": ["Professional, scientific and technical services", "専門・科学技術サービス業"],
    "55": ["Management of companies", "持株会社・経営管理"],
    "56": ["Administrative and support services", "管理・支援サービス業"],
    "61": ["Educational services", "教育"],
    "62": ["Health care and social assistance", "医療・福祉"],
    "71": ["Arts, entertainment and recreation", "娯楽業"],
    "72": ["Accommodation and food services", "宿泊・飲食サービス業"],
    "81": ["Other services", "その他のサービス業"],
    "92": ["Public administration", "公務"],
  };

  // U.S. states and DC, by postal code.
  const STATES_JA = {
    AL: "アラバマ州", AK: "アラスカ州", AZ: "アリゾナ州", AR: "アーカンソー州", CA: "カリフォルニア州",
    CO: "コロラド州", CT: "コネチカット州", DE: "デラウェア州", DC: "ワシントンD.C.", FL: "フロリダ州",
    GA: "ジョージア州", HI: "ハワイ州", ID: "アイダホ州", IL: "イリノイ州", IN: "インディアナ州",
    IA: "アイオワ州", KS: "カンザス州", KY: "ケンタッキー州", LA: "ルイジアナ州", ME: "メイン州",
    MD: "メリーランド州", MA: "マサチューセッツ州", MI: "ミシガン州", MN: "ミネソタ州", MS: "ミシシッピ州",
    MO: "ミズーリ州", MT: "モンタナ州", NE: "ネブラスカ州", NV: "ネバダ州", NH: "ニューハンプシャー州",
    NJ: "ニュージャージー州", NM: "ニューメキシコ州", NY: "ニューヨーク州", NC: "ノースカロライナ州",
    ND: "ノースダコタ州", OH: "オハイオ州", OK: "オクラホマ州", OR: "オレゴン州", PA: "ペンシルベニア州",
    RI: "ロードアイランド州", SC: "サウスカロライナ州", SD: "サウスダコタ州", TN: "テネシー州", TX: "テキサス州",
    UT: "ユタ州", VT: "バーモント州", VA: "バージニア州", WA: "ワシントン州", WV: "ウェストバージニア州",
    WI: "ウィスコンシン州", WY: "ワイオミング州",
  };

  // Company groups as shown on the map, keyed by the English group name in the
  // ledger. Values: [official Japanese short name, hiragana reading for sorting].
  const COMPANIES_JA = {
    "Ajinomoto": ["味の素", "あじのもと"],
    "Astellas": ["アステラス製薬", "あすてらすせいやく"],
    "Astemo": ["Astemo", "あすても"],
    "Daikin": ["ダイキン工業", "だいきんこうぎょう"],
    "Denso": ["デンソー", "でんそー"],
    "Etria": ["ETRIA", "えとりあ"],
    "Fujifilm": ["富士フイルム", "ふじふいるむ"],
    "Fujitsu": ["富士通", "ふじつう"],
    "Hisamitsu": ["久光製薬", "ひさみつせいやく"],
    "Hitachi": ["日立製作所", "ひたちせいさくしょ"],
    "Honda": ["本田技研工業", "ほんだぎけんこうぎょう"],
    "Kawasaki": ["川崎重工業", "かわさきじゅうこうぎょう"],
    "Kikkoman": ["キッコーマン", "きっこーまん"],
    "Kubota": ["クボタ", "くぼた"],
    "Mazda & Toyota": ["マツダ／トヨタ自動車", "まつだ とよたじどうしゃ"],
    "Mitsubishi Corporation": ["三菱商事", "みつびししょうじ"],
    "Mitsubishi Electric": ["三菱電機", "みつびしでんき"],
    "Mitsubishi Heavy Industries": ["三菱重工業", "みつびしじゅうこうぎょう"],
    "Mitsui / JERA": ["三井物産／JERA", "みついぶっさん じぇら"],
    "Mitsui Fudosan": ["三井不動産", "みついふどうさん"],
    "Mori Trust": ["森トラスト", "もりとらすと"],
    "NIPPN": ["ニップン", "にっぷん"],
    "NTT": ["NTT", "えぬてぃーてぃー"],
    "Nippon Steel": ["日本製鉄", "にっぽんせいてつ"],
    "Nissui Corporation": ["ニッスイ", "にっすい"],
    "Olympus": ["オリンパス", "おりんぱす"],
    "Omron": ["オムロン", "おむろん"],
    "Otsuka": ["大塚製薬", "おおつかせいやく"],
    "Panasonic": ["パナソニック", "ぱなそにっく"],
    "Recruit": ["リクルート", "りくるーと"],
    "Resorttrust": ["リゾートトラスト", "りぞーととらすと"],
    "Sakae Casting": ["栄鋳造所", "さかえちゅうぞうしょ"],
    "Sekisui Chemical": ["積水化学工業", "せきすいかがくこうぎょう"],
    "Sekisui House REIT": ["積水ハウス・リート投資法人", "せきすいはうすりーととうしほうじん"],
    "Shimadzu": ["島津製作所", "しまづせいさくしょ"],
    "SoftBank": ["ソフトバンクグループ", "そふとばんくぐるーぷ"],
    "Spiber": ["Spiber", "すぱいばー"],
    "Sumitomo Rubber": ["住友ゴム工業", "すみともごむこうぎょう"],
    "Terumo": ["テルモ", "てるも"],
    "Tokyo Century": ["東京センチュリー", "とうきょうせんちゅりー"],
    "Tokyo Ohka / Hamamatsu": ["東京応化工業／浜松ホトニクス", "とうきょうおうかこうぎょう はままつほとにくす"],
    "Toray": ["東レ", "とうれ"],
    "Toyota": ["トヨタ自動車", "とよたじどうしゃ"],
    "Yamabiko Corporation": ["やまびこ", "やまびこ"],
    "Yamato Kogyo": ["大和工業", "やまとこうぎょう"],
    "Yokohama Rubber": ["横浜ゴム", "よこはまごむ"],
  };

  // Project descriptions, keyed by record id.
  const PROJECTS_JA = {
    "al-mazda-toyota-huntsville-2311": "ハンツビルの自動車組立合弁工場",
    "ak-unisea-dock-2015": "G1ドックの再建",
    "AZ-fujifilm-mesa-2022": "メサの半導体材料の製造・研究拠点の拡張",
    "AZ-panasonic-blueyonder-2021-unallocated": "Blue Yonderの買収（アリゾナ州は本社所在地のみ）",
    "ar-nucoryamato-sheetpiling": "2014年に完了した熱間圧延鋼矢板の生産拡張",
    "CA-hitachi-globallogic-2021-unallocated": "GlobalLogicの買収（カリフォルニア州は本社所在地のみ）",
    "CA-honda-firstelement-2014": "カリフォルニア州の水素ステーション整備に向けたFirstElement Fuelへの資金支援",
    "CO-terumo-douglas-2022": "ダグラス郡の医療機器製造工場",
    "ct-indeed-stamford-2017": "Indeedのスタンフォード・オフィスの拡張",
    "de-fujifilm-inkjet-2022": "水性インクジェット用顔料分散体の製造設備の増設",
    "dc-mori-601mass-2022": "601 Massachusetts Avenueのオフィスビルの取得",
    "fl-noven-miami-2024": "サウス・マイアミデイドの製造拠点と本社の拡張",
    "fl-softbank-lumu-2021": "サイバーセキュリティ企業LumuのシリーズA資金調達への参加",
    "ga-kubota-gainesville-2022": "ゲインズビルのローダー製造拠点の拡張",
    "ga-mhi-pooler-2026": "サバンナ機械工場（Savannah Machinery Works）の拡張",
    "hi-mitsui-halepuna-2019": "ホテル「ハレプナ ワイキキ」の改装と開業",
    "hi-resorttrust-kahala-2014": "ザ・カハラ・ホテル＆リゾートの買収",
    "ID-sakae-office-2017": "米国初の研究開発・販売拠点",
    "IL-ntt-itasca-2020": "イリノイ州の支援制度に基づくアイタスカのデータセンター投資計画",
    "IL-tokyo-century-ntt-equity-2024": "NTTのシカゴ・データセンター・キャンパスへの出資",
    "IN-toyota-princeton-bev-2024": "プリンストンでのSUV型電気自動車（EV）とバッテリーパックの組立に向けた投資",
    "IA-spiber-clinton-2020": "ADMクリントン・バイオリファイナリーでのBrewed Proteinポリマーの生産",
    "ks-panasonic-desoto": "デソトの電気自動車（EV）用電池工場",
    "ky-astemo-berea-2023": "ベレアの生産拡張",
    "ky-toyota-paint-2024": "ジョージタウンの先進塗装工場",
    "la-bluepoint-ammonia": "Blue Point低炭素アンモニア製造プロジェクト",
    "me-aqua-ventus-2020": "Diamond Offshore WindとRWE Renewables、メイン大学と共同でメイン州の浮体式洋上風力実証プロジェクトの開発を主導",
    "md-shimadzu-innovation-2015": "コロンビアの米国本社の拡張とイノベーションセンター",
    "ma-olympus-westborough-2021": "ウェストボローの医療機器研究開発拠点",
    "ma-otsuka-jnana-2024": "Jnana Therapeuticsの買収完了",
    "MI-ntt-secure24-acquisition-2018": "Secure-24の全株式の取得",
    "MI-toyota-battery-lab-2023": "ミシガン州の研究開発拠点内のToyota Battery Center of North America",
    "MN-daikin-plymouth-rd-2025": "プリマスの先端研究開発試験所",
    "MN-daikin-technical-institute-2026": "プリマスのSolutions & Technical Institute（技術研修施設）",
    "ms-yokohama-west-point-2015": "ウェストポイントの商用トラック用タイヤ工場",
    "MO-ajinomoto-joplin-2017": "ジョプリンの冷凍前菜（アペタイザー）工場",
    "MT-pastamontana-line-2017": "グレートフォールズでのパスタ製造ラインの増設",
    "ne-kawasaki-lincoln": "リンカーン工場の拡張と自動化",
    "NV-panasonic-reno-2021": "リノの事業部本部、技術研究所、研修キャンパス",
    "nh-fujifilm-dimatix-presence": "FUJIFILM Dimatixの会社概要",
    "nj-astellas-iveric-2023": "アステラス製薬、Iveric Bioの買収で最終契約を締結",
    "nm-fujitsu-nmsu-testbed": "富士通とニューメキシコ州立大学による国家規模のコンピューティング・テストベッド",
    "nm-fujitsu-quantum": "ニューメキシコ州で提案された量子コンピューティング研究センター",
    "ny-sumitomo-tonawanda-2016": "住友ゴム工業、米国のタイヤ工場の生産能力を増強",
    "nc-fujifilm-holly-springs-3200": "ホリースプリングスのバイオ医薬品製造拠点（両フェーズの合計）",
    "nc-toyota-liberty-13900": "リバティの電池製造拠点（発表された事業規模の全体）",
    "nd-yamabiko-crary-westfargo": "ウェストファーゴの農業機械製造（2020年時点で操業を確認）",
    "OH-honda-ev-hub-retooling-2025": "オハイオEVハブ構想に基づくメアリーズビル、イーストリバティ、アンナ各工場の設備更新",
    "ok-mitsubishi-pci": "PCI Energy Solutionsの買収合意",
    "or-ntt-sunpower-2019": "ヒルズボロにあるSunPowerの建物と土地の取得",
    "pa-nippon-mon-valley-2025": "USスチール、雇用、地域への投資、地域社会への貢献でペンシルベニア州経済を支える",
    "ri-toray-cogeneration-2014": "Toray Plastics (America)、2基目のコージェネレーション発電設備を稼働",
    "sc-toray-moore-2014": "ムーアの先端材料・炭素繊維の製造拠点",
    "sd-etria-mitchell": "ETRIAに統合されたミッチェルのトナー製造事業",
    "tn-denso-maryville-2017": "メアリービルの電動化・安全システム関連の拡張",
    "tn-nttdata-nashville-2021": "ナッシュビルのデジタル・イノベーション＆デリバリーセンター",
    "tx-daikin-waller": "ダイキン・テキサス・テクノロジーパーク",
    "tx-toyota-sanantonio-drivetrain": "サンアントニオの駆動系部品の生産拡張",
    "UT-nippn-utahflour-2023": "Utah Flour Millingへの25%出資",
    "vt-omron-onlogic-2026": "OnLogicとその親会社Interlogicの買収合意に関するお知らせ",
    "va-ntt-va3-2016": "アッシュバーンのVA3データセンター",
    "wa-sekisui-aim-2019": "AIM Aerospaceグループの買収（ワシントン州の事業）",
    "wa-shreit-ivey-2024": "賃貸住宅「The Ivey on Boren」の持分取得",
    "wa-nlm-2023": "NLM Photonicsの戦略的ベンチャー資金調達ラウンド",
    "wv-toyota-hybrid-2025": "次世代ハイブリッド用トランスアクスルの組立ライン",
    "WI-kikkoman-jefferson-2024": "ジェファーソンのしょうゆ工場と10年間の投資計画",
    "WY-kawasaki-jcoal-demo-2023": "Dry Fork発電所／Integrated Test Centerでの固体吸収材によるCO2回収の実証",
  };

  // Entity names shown under a record. U.S. subsidiaries keep their legal
  // names; Japanese entities and explanatory words are given in Japanese.
  const FIRMS_JA = {
    "Hitachi Astemo Americas (now Astemo Americas)": "Hitachi Astemo Americas（現Astemo Americas）",
    "Kawasaki Heavy Industries / Japan Carbon Frontier Organization": "川崎重工業／カーボンフロンティア機構",
    "Tokyo Ohka Kogyo / Hamamatsu Photonics": "東京応化工業／浜松ホトニクス",
    "Toray Carbon Fibers America / Toray Industries": "Toray Carbon Fibers America／東レ",
    "TC Global Investments Americas LLC / Tokyo Century": "TC Global Investments Americas LLC／東京センチュリー",
    "NIPPN Corporation": "ニップン",
    "SEKISUI CHEMICAL": "積水化学工業",
    "Panasonic Corporation": "パナソニック株式会社",
    "Panasonic Energy": "パナソニック エナジー",
    "Blue Point (Mitsui, JERA, CF Industries)": "Blue Point（三井物産、JERA、CF Industries）",
    "NTT Communications": "NTTコミュニケーションズ",
    "NTT Communications / RagingWire": "NTTコミュニケーションズ／RagingWire",
    "NTT / RagingWire Data Centers": "NTT／RagingWire Data Centers",
    "Daikin / Goodman": "ダイキン工業／Goodman",
  };

  // City names as they appear in the ledger.
  const CITIES_JA = {
    "Huntsville": "ハンツビル",
    "Dutch Harbor / Unalaska": "ダッチハーバー／ウナラスカ",
    "Mesa": "メサ",
    "Scottsdale": "スコッツデール",
    "Blytheville": "ブライスビル",
    "San Jose": "サンノゼ",
    "Littleton": "リトルトン",
    "Stamford": "スタンフォード",
    "New Castle": "ニューキャッスル",
    "Washington": "ワシントン",
    "Miami (South Miami-Dade County)": "マイアミ（サウス・マイアミデイド郡）",
    "Miami": "マイアミ",
    "Gainesville": "ゲインズビル",
    "Pooler": "プーラー",
    "Honolulu": "ホノルル",
    "Idaho Falls": "アイダホフォールズ",
    "Itasca": "アイタスカ",
    "Princeton": "プリンストン",
    "Clinton": "クリントン",
    "De Soto": "デソト",
    "Berea": "ベレア",
    "Georgetown": "ジョージタウン",
    "Monhegan (offshore demonstration site)": "モンヒーガン（洋上実証サイト）",
    "Columbia": "コロンビア",
    "Westborough": "ウェストボロー",
    "Boston": "ボストン",
    "Southfield": "サウスフィールド",
    "York Township": "ヨーク・タウンシップ",
    "Plymouth": "プリマス",
    "West Point": "ウェストポイント",
    "Joplin": "ジョプリン",
    "Great Falls": "グレートフォールズ",
    "Lincoln": "リンカーン",
    "Reno": "リノ",
    "Lebanon / West Lebanon": "レバノン／ウェストレバノン",
    "Parsippany": "パーシッパニー",
    "Las Cruces": "ラスクルーセス",
    "Tonawanda": "トナワンダ",
    "Holly Springs": "ホリースプリングス",
    "Liberty": "リバティ",
    "West Fargo": "ウェストファーゴ",
    "Marysville (representative point; also East Liberty and Anna)": "メアリーズビル（代表地点。イーストリバティとアンナも含む）",
    "Norman": "ノーマン",
    "Hillsboro": "ヒルズボロ",
    "Mon Valley (Braddock / West Mifflin / Clairton)": "モンバレー（ブラドック／ウェストミフリン／クレアトン）",
    "North Kingstown": "ノースキングスタウン",
    "Moore": "ムーア",
    "Mitchell": "ミッチェル",
    "Maryville": "メアリービル",
    "Nashville": "ナッシュビル",
    "Waller": "ウォーラー",
    "San Antonio": "サンアントニオ",
    "South Burlington": "サウスバーリントン",
    "Ashburn": "アッシュバーン",
    "Seattle": "シアトル",
    "Buffalo": "バッファロー",
    "Jefferson": "ジェファーソン",
    "Gillette": "ジレット",
  };

  function valid(value) {
    return LANGS.includes(value) ? value : null;
  }
  function hashLang() {
    const match = location.hash.slice(1).split("&").map((part) => /^lang=(en|ja)$/i.exec(part)).find(Boolean);
    return match ? match[1].toLowerCase() : null;
  }
  function queryLang() {
    return valid(String(new URLSearchParams(location.search).get("lang") || "").toLowerCase());
  }
  function storedLang() {
    try { return valid(localStorage.getItem(STORE_KEY)); } catch (e) { return null; }
  }

  let lang = queryLang() || hashLang() || storedLang() || "en";
  // A language named in the hash stays in the hash while the app rewrites it.
  let langInHash = !queryLang() && !!hashLang();
  const listeners = [];

  function t(key, vars) {
    const table = STRINGS[lang];
    let text = table[key] ?? STRINGS.en[key] ?? key;
    if (vars) text = text.replace(/\{(\w+)\}/g, (m, name) => (vars[name] ?? m));
    return text;
  }
  // Plural forms: key_one / key_other.
  function tn(key, n, vars) {
    return t(key + (n === 1 ? "_one" : "_other"), Object.assign({ n: number(n) }, vars));
  }
  function number(n) {
    return Number(n).toLocaleString(lang === "ja" ? "ja-JP" : "en-US");
  }

  /* Money arrives in U.S. dollar millions. English rounds billions to two
     decimals and millions to one; Japanese keeps the same precision in 億/万.
     style: "long" (sentences, totals), "short" (labels, ranking), "tick",
     "headline" (one decimal in billions: $41.0 billion, 410億ドル). */
  function money(m, style) {
    style = style || "long";
    const long = style === "long" || style === "headline";
    if (m == null) return t(long ? "noStateTotal" : "notDisclosed");
    if (style === "tick" && m >= 100) m = Math.round(m);
    if (lang === "ja") return moneyJa(m, long, style === "headline");
    const billions = Math.abs(m) >= 1000;
    let text;
    if (style === "headline") text = billions ? (Math.round(m / 100) / 10).toFixed(1) : String(Math.round(m));
    else text = billions ? (Math.round(m / 10) / 100).toFixed(2) : (Math.round(m * 10) / 10).toFixed(1).replace(/\.0$/, "");
    return "$" + text + (long ? (billions ? " billion" : " million") : (billions ? "B" : "M"));
  }
  function moneyJa(m, long, headline) {
    const group = (n) => n.toLocaleString("ja-JP");
    if (Math.abs(m) >= 1000) {
      // $41.04 billion = 410.4億ドル: ten-million precision in both languages.
      const oku = headline ? Math.round(m / 100) : Math.round(m / 10) / 10;
      return group(oku).replace(/\.0$/, "") + "億ドル";
    }
    const man = Math.round(m * (headline ? 1 : 10)) * (headline ? 100 : 10); // 0.1 million = 10万
    if (man < 10000) return group(man) + "万ドル";
    if (!long) return String(Math.round(man) / 10000).replace(/(\.\d*?)0+$/, "$1").replace(/\.$/, "") + "億ドル";
    const oku = Math.floor(man / 10000);
    const rest = man % 10000;
    return oku + "億" + (rest ? group(rest) + "万" : "") + "ドル";
  }
  function qualified(q, amountText) {
    if (q === "at_least" || q === "at least") return t("atLeastAmount", { amount: amountText });
    if (q === "about") return t("aboutAmount", { amount: amountText });
    if (q === "up_to") return t("upToAmount", { amount: amountText });
    return amountText;
  }
  const MONTHS = ["Jan", "Feb", "Mar", "Apr", "May", "Jun", "Jul", "Aug", "Sep", "Oct", "Nov", "Dec"];
  const MONTHS_LONG = ["January", "February", "March", "April", "May", "June", "July", "August", "September", "October", "November", "December"];
  function monthYear(iso) {
    const [y, m] = String(iso).split("-").map(Number);
    return lang === "ja" ? y + "年" + m + "月" : MONTHS[m - 1] + " " + y;
  }
  function dateLong(iso) {
    const [y, m, d] = String(iso).split("-").map(Number);
    if (lang === "ja") return y + "年" + (m ? m + "月" : "") + (d ? d + "日" : "");
    return (d ? d + " " : "") + (m ? MONTHS_LONG[m - 1] + " " : "") + y;
  }
  // Dataset titles stay in English in both interfaces.
  function monthYearEnglish(iso) {
    const [y, m] = String(iso).split("-").map(Number);
    return MONTHS_LONG[m - 1] + " " + y;
  }
  function year(y) {
    return lang === "ja" ? y + "年" : String(y);
  }

  // Company groups named in the data (group_ja, group_kana) take precedence
  // over the version 1 table, so new firms need no hand-written entries.
  const registry = new Map();
  function registerCompany(name, ja, kana) {
    if (!name || registry.has(name)) return;
    const known = COMPANIES_JA[name];
    registry.set(name, [ja || (known && known[0]) || null, kana || (known && known[1]) || null]);
  }
  function stateName(code, english) {
    return lang === "ja" && STATES_JA[code] ? STATES_JA[code] : english;
  }
  function companyJa(name) {
    const entry = registry.get(name) || COMPANIES_JA[name];
    return entry ? entry : [null, null];
  }
  function companyName(name) {
    return lang === "ja" ? companyJa(name)[0] || name : name;
  }
  function companySortKey(name) {
    if (lang !== "ja") return name;
    const [ja, kana] = companyJa(name);
    return kana || ja || name;
  }
  // Search matches English and Japanese names, and readings typed in katakana.
  function companySearchText(name) {
    const [ja, kana] = companyJa(name);
    return [ja, kana].filter(Boolean).join(" ");
  }
  function foldKana(text) {
    return String(text).toLocaleLowerCase().replace(/[ァ-ヶ]/g, (c) => String.fromCharCode(c.charCodeAt(0) - 0x60));
  }
  function project(p) {
    if (lang !== "ja") return p.project_en;
    return p.project_ja || PROJECTS_JA[p.id] || p.project_en;
  }
  // True when the Japanese interface shows an English fallback for this record.
  function projectIsEnglish(p) {
    return lang === "ja" && !p.project_ja && !PROJECTS_JA[p.id];
  }
  function firm(name, ja) {
    if (lang !== "ja") return name;
    return ja || FIRMS_JA[name] || name;
  }
  function city(name, ja) {
    if (!name) return name;
    return lang === "ja" ? ja || CITIES_JA[name] || name : name;
  }
  function notes(p) {
    if (lang === "ja" && p.notes_ja) return { text: p.notes_ja, lang: "ja" };
    return { text: p.notes || "", lang: "en" };
  }
  function sectorName(code) {
    const entry = SECTORS[code];
    return entry ? entry[lang === "ja" ? 1 : 0] : code;
  }
  // Both language names, so a sector is found from either interface language.
  function sectorSearchText(code) {
    const entry = SECTORS[code];
    return entry ? entry.join(" ") : code;
  }
  function compare(a, b) {
    return String(a).localeCompare(String(b), lang === "ja" ? "ja" : "en");
  }

  // Hash helpers keep "#company=toyota&lang=ja" style links intact.
  function hashBase() {
    return location.hash.slice(1).split("&").filter((part) => part && !/^lang=(en|ja)$/i.test(part)).join("&");
  }
  function url(base) {
    const parts = [];
    if (base) parts.push(base);
    if (langInHash) parts.push("lang=" + lang);
    return location.pathname + location.search + (parts.length ? "#" + parts.join("&") : "");
  }

  function setMeta(selector, value) {
    const node = document.querySelector(selector);
    if (node) node.setAttribute("content", value);
  }
  function applyStatic(root) {
    root = root || document;
    document.documentElement.lang = lang;
    document.title = t("docTitle");
    setMeta('meta[name="description"]', t("metaDescription"));
    setMeta('meta[property="og:title"]', t("docTitle"));
    setMeta('meta[name="twitter:title"]', t("docTitle"));
    setMeta('meta[property="og:description"]', t("ogDescription"));
    setMeta('meta[name="twitter:description"]', t("ogDescription"));
    setMeta('meta[property="og:image:alt"]', t("ogImageAlt"));
    setMeta('meta[name="twitter:image:alt"]', t("ogImageAlt"));
    setMeta('meta[property="og:locale"]', lang === "ja" ? "ja_JP" : "en_US");
    root.querySelectorAll("[data-i18n]").forEach((node) => { node.textContent = t(node.dataset.i18n); });
    root.querySelectorAll("[data-i18n-html]").forEach((node) => { node.innerHTML = t(node.dataset.i18nHtml); });
    root.querySelectorAll("[data-i18n-attr]").forEach((node) => {
      for (const pair of node.dataset.i18nAttr.split(";")) {
        const [attr, key] = pair.split(":");
        if (attr && key) node.setAttribute(attr.trim(), t(key.trim()));
      }
    });
    const toggle = document.getElementById("lang-toggle");
    if (toggle) {
      const other = lang === "ja" ? "en" : "ja";
      toggle.textContent = t("langToggle");
      toggle.setAttribute("lang", other);
      toggle.title = t("langToggleTitle");
    }
  }

  function setLang(next, options) {
    next = valid(next);
    if (!next) return;
    options = options || {};
    if (options.persist) {
      try { localStorage.setItem(STORE_KEY, next); } catch (e) {}
    }
    if (options.fromToggle) {
      // Make the address shareable: ?lang=ja for Japanese, no parameter for English.
      const params = new URLSearchParams(location.search);
      if (next === "ja") params.set("lang", "ja"); else params.delete("lang");
      langInHash = false;
      const search = params.toString();
      const base = hashBase();
      history.replaceState(null, "", location.pathname + (search ? "?" + search : "") + (base ? "#" + base : ""));
    } else if (options.fromHash) {
      langInHash = true;
    }
    if (next === lang) return;
    lang = next;
    applyStatic();
    for (const fn of listeners) fn(lang);
  }

  window.I18N = {
    get lang() { return lang; },
    t, tn, number, money, qualified, monthYear, monthYearEnglish, dateLong, year, registerCompany, stateName,
    companyName, companySortKey, companySearchText, foldKana, project, projectIsEnglish, firm, city,
    notes, sectorName, sectorSearchText, compare, hashBase, hashLang, queryLang, url, applyStatic, setLang,
    onChange(fn) { listeners.push(fn); },
    // Exposed for the strings dump; not used by the page.
    tables: { STRINGS, SECTORS, STATES_JA, COMPANIES_JA, PROJECTS_JA, FIRMS_JA, CITIES_JA },
  };

  applyStatic();
  const toggle = document.getElementById("lang-toggle");
  if (toggle) {
    toggle.addEventListener("click", () => setLang(lang === "ja" ? "en" : "ja", { persist: true, fromToggle: true }));
  }
})();
