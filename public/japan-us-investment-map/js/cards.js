/* Panel markup: record cards, the state summary and shared labels. Pure
   functions of a record and the current language; js/app.js inserts them. */
(function () {
  const i18n = window.I18N;
  const model = window.JIM_MODEL;
  const t = i18n.t;
  const tn = i18n.tn;

  const STATUS_LABEL = {
    operating: "statusOperating", closedDeal: "statusClosedDeal", underConstruction: "statusUnderConstruction",
    announced: "statusAnnounced", dealAnnounced: "statusDealAnnounced", unconfirmed: "statusUnconfirmed",
    dealUnconfirmed: "statusDealUnconfirmed", canceled: "statusCanceled", withdrawn: "statusWithdrawn",
  };
  const STATUS_SUM = {
    operating: "sumOperating", closedDeal: "sumClosedDeal", underConstruction: "sumUnderConstruction",
    announced: "sumAnnounced", dealAnnounced: "sumDealAnnounced", unconfirmed: "sumUnconfirmed",
    dealUnconfirmed: "sumDealUnconfirmed", canceled: "sumCanceled", withdrawn: "sumWithdrawn",
  };
  const BASIS_LABEL = {
    announced_total: "basisAnnouncedTotal", reported_cost: "basisReportedCost", transaction_equity: "basisEquity",
    transaction_enterprise: "basisEnterprise", undisclosed: "basisUndisclosed",
  };
  const BASIS_SUM = {
    announced_total: "sumBasisAnnounced", reported_cost: "sumBasisReported", transaction_equity: "sumBasisEquity",
    transaction_enterprise: "sumBasisEnterprise",
  };
  const KIND_LABEL = {
    greenfield: "kindGreenfield", expansion: "kindExpansion", joint_venture: "kindJointVenture",
    acquisition: "kindAcquisition", minority_stake: "kindMinorityStake", real_estate: "kindRealEstate",
  };
  const CONFIDENCE = { high: "confHigh", medium: "confMedium", low: "confLow", v1_unverified: "confV1" };

  function esc(s) {
    return String(s ?? "").replace(/[&<>"']/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" }[c]));
  }
  function money(m, style) {
    return i18n.money(m, style || "long");
  }
  function amountText(r) {
    return r.value == null ? t("undisclosed") : i18n.qualified(r.qualifier, money(r.value));
  }
  function statusLabel(r) {
    return t(STATUS_LABEL[model.statusKey(r)]);
  }
  function basisLabel(r) {
    return t(BASIS_LABEL[r.basis] || "basisUndisclosed");
  }
  function kindLabel(r) {
    const kind = t(KIND_LABEL[r.kind] || "kindGreenfield");
    return r.alloc === "target_hq" ? t("kindCredited", { kind }) : kind;
  }
  function notCountedLabel(r) {
    if (r.counted) return "";
    if (r.value == null) return t("reasonUndisclosed");
    if (r.status === "canceled") return t("reasonCanceled");
    if (r.status === "withdrawn") return t("reasonWithdrawn");
    if (r.superseded_by) return t("reasonSuperseded");
    if (r.not_counted === "single independent source") return t("reasonSingleSource");
    if (r.not_counted === "independence review pending") return t("reasonEvidencePending");
    if (r.not_counted === "voting power under 10% or unverified") return t("reasonVoting");
    if (r.confidence === "low") return t("reasonLow");
    return t("notInTotal");
  }

  // Status first (stage colored), then value basis beside it, then the rest.
  function chips(r) {
    const out = [{ text: statusLabel(r), cls: "status stage-" + model.stageOf(r) }];
    out.push({ text: basisLabel(r), cls: "basis" });
    out.push({ text: kindLabel(r), cls: r.alloc === "target_hq" ? "kind hq" : "kind" });
    if (r.unallocated_usd_m) out.push({ text: t("timingPending", { amount: money(r.unallocated_usd_m) }) });
    if (r.fullValue != null) out.push({ text: t("revisionAmount", { amount: money(r.fullValue) }) });
    if (r.year) out.push({ text: t("chipYear", { year: r.year }) });
    if (r.jp_share != null) {
      out.push({ text: r.jp_value != null && r.jp_share < 100
        ? t("jpShareValue", { pct: i18n.number(r.jp_share), amount: money(r.jp_value) })
        : t("jpShare", { pct: i18n.number(r.jp_share) }) });
    }
    if (r.below) out.push({ text: t("belowThreshold") });
    const reason = notCountedLabel(r);
    if (reason) out.push({ text: reason, cls: "excluded" });
    out.push({ text: t(CONFIDENCE[r.confidence] || "confV1"), cls: "confidence conf-" + r.confidence });
    return out;
  }
  // Status, basis and anything that changes the total stay as chips; the
  // descriptive rest (kind, year, Japanese share, confidence) reads as one line.
  const PRIMARY = /\b(status|basis|excluded)\b/;
  function chipsHtml(r) {
    const all = chips(r);
    const primary = all.filter((c) => c.cls && PRIMARY.test(c.cls) || c.text === t("belowThreshold"));
    const meta = all.filter((c) => !primary.includes(c));
    const sep = i18n.lang === "ja" ? "・" : " · ";
    return '<ul class="chips">' + primary.map((c) =>
      '<li class="chip' + (c.cls ? " " + c.cls : "") + '">' + esc(c.text) + "</li>").join("") + "</ul>" +
      (meta.length ? '<p class="chip-meta">' + meta.map((c) => esc(c.text)).join(sep) + "</p>" : "");
  }


  function sourcesHtml(r) {
    const list = r.sources || [];
    if (!list.length) return "";
    return '<div class="sources"><p class="sources-head">' + esc(tn("sourcesHeading", list.length)) + "</p><ol>" +
      list.map((s) => {
        const meta = [s.publisher, s.date ? i18n.dateLong(s.date) : "", s.type ? t(s.type === "primary" ? "sourcePrimary" : "sourceSecondary") : ""]
          .filter(Boolean).map(esc).join(" · ");
        return '<li><a href="' + esc(s.url) + '" target="_blank" rel="noopener noreferrer" lang="' + (s.language === "ja" || /[\u3040-\u30ff\u4e00-\u9fff]/.test(s.title || "") ? "ja" : "en") + '">' + esc(s.title || s.url) + "</a>" +
          (meta ? '<span class="source-meta">' + meta + "</span>" : "") +
          (s.archived_url ? ' <a class="source-archive" href="' + esc(s.archived_url) + '" target="_blank" rel="noopener noreferrer">' + esc(t("sourceArchived")) + "</a>" : "") +
          "</li>";
      }).join("") + "</ol></div>";
  }

  function notesHtml(r) {
    const note = i18n.notes(r);
    if (!note.text) return "";
    const english = note.lang === "en" && i18n.lang === "ja";
    return '<p class="note"' + (english ? ' lang="en"' : "") + ">" +
      (english ? '<span class="note-flag" lang="ja">' + esc(t("noteEnglish")) + "</span>" : "") + esc(note.text) + "</p>";
  }

  function entityHtml(r) {
    const lines = [];
    const company = r.group;
    if (r.entity && r.entity !== company && r.entity !== r.target) lines.push(t("investingEntity", { name: i18n.firm(r.entity, r.entity_ja) }));
    if (r.target) lines.push(t("targetEntity", { name: r.target }));
    if (r.partners) lines.push(t("partnersEntity", { name: r.partners }));
    return lines.map((line) => '<p class="parent">' + esc(line) + "</p>").join("");
  }

  function detailsHtml(r) {
    return notesHtml(r) + sourcesHtml(r);
  }

  /* heading: "company" (state panel) or "state" (company panel). */
  function recordCard(r, options) {
    options = options || {};
    const company = r.group;
    let head;
    if (options.heading === "state") {
      head = '<h3><button type="button" class="state-link" data-company-state="' + esc(r.state) + '">' +
        esc(i18n.stateName(r.state, (model.stateByCode.get(r.state) || {}).name || r.state)) + "</button></h3>";
    } else {
      head = '<button type="button" class="company-btn" data-company="' + esc(company) + '" aria-label="' +
        esc(t("showCompanyAcross", { company: i18n.companyName(company) })) + '">' + (options.logo ? options.logo(company) : "") +
        '<span class="name">' + esc(i18n.companyName(company)) + "</span></button>";
    }
    const projectLang = i18n.projectIsEnglish(r) ? ' lang="en"' : "";
    return '<article class="record' + (options.current ? " is-current" : "") + '" id="rec-' + esc(r.id) + '"' +
      (options.heading === "state" ? ' data-preview-state="' + esc(r.state) + '"' : "") + ">" +
      '<div class="record-top">' + head + '<p class="amt">' + esc(amountText(r)) + "</p></div>" +
      '<p class="project"' + projectLang + ">" + esc(i18n.project(r)) + "</p>" +
      entityHtml(r) + chipsHtml(r) + '<div class="record-details"' +
      (r.sources ? "" : ' data-record-details="' + esc(r.id) + '"') + '>' + (r.sources ? detailsHtml(r) : "") + "</div></article>";
  }

  /* State summary: facility status counts on one line, value by basis on the
     next. Status uses the stage colors; value basis stays neutral text. */
  function summaryHtml(list) {
    const s = model.summarize(list);
    if (!list.length) return "";
    const status = s.status.map((d) => '<span class="stage-item"><i class="stage-dot stage-' + d.stage + '" aria-hidden="true"></i>' +
      esc(tn(STATUS_SUM[d.key], d.n)) + "</span>").join("");
    const basis = s.basis.map((d) => '<span class="basis-item">' + esc(t(BASIS_SUM[d.key], { amount: money(d.amount, "short") })) + "</span>");
    if (s.undisclosed) basis.push('<span class="basis-item">' + esc(tn("sumUndisclosed", s.undisclosed)) + "</span>");
    return '<dl class="summary"><div><dt>' + esc(t("summaryStatus")) + "</dt><dd>" + status + "</dd></div>" +
      (basis.length ? "<div><dt>" + esc(t("summaryValue")) + "</dt><dd>" + basis.join("") + "</dd></div>" : "") + "</dl>";
  }

  window.JIM_CARDS = { esc, amountText, statusLabel, basisLabel, kindLabel, chips, recordCard, detailsHtml, summaryHtml };
})();
