/**
 * Pure Brimot invoice helpers (intervention date tags + payment plans).
 * Safe to unit-test in Node without a browser.
 */
(function (root, factory) {
  "use strict";
  var api = factory();
  if (typeof module !== "undefined" && module.exports) {
    module.exports = api;
  }
  if (root) {
    root.ColixoBrimotInvoiceHelpers = api;
  }
})(typeof globalThis !== "undefined" ? globalThis : this, function () {
  "use strict";

  var LINE_INTERVENTION_TAG_RE = /\s*\[DI:(\d{4}-\d{2}-\d{2})\]\s*$/;

  function normalizeInterventionDate(v) {
    var s = String(v || "").trim();
    return /^\d{4}-\d{2}-\d{2}$/.test(s) ? s : "";
  }

  function splitDesignationAndIntervention(rawDesignation) {
    var raw = String(rawDesignation || "").trim();
    var m = raw.match(LINE_INTERVENTION_TAG_RE);
    if (!m) return { designation: raw, date_intervention: "" };
    return {
      designation: raw.slice(0, m.index).replace(/\s+$/, ""),
      date_intervention: m[1]
    };
  }

  function mergeDesignationAndIntervention(designation, dateIntervention) {
    var base = String(designation || "").trim();
    var di = normalizeInterventionDate(dateIntervention);
    return di ? base + " [DI:" + di + "]" : base;
  }

  /**
   * Build an installment plan from TTC total.
   * The last installment absorbs rounding remainder so parts sum to `reste`.
   */
  function buildPaiementPlanData(ttc, acomptePctRaw, nbPaiementsRaw) {
    var total = Number(ttc || 0);
    var acomptePct = Math.min(100, Math.max(0, Number(acomptePctRaw || 0)));
    var nbPaiements = Math.max(1, parseInt(nbPaiementsRaw || 1, 10) || 1);
    var acompteMontant = Number(((total * acomptePct) / 100).toFixed(2));
    var reste = Number((total - acompteMontant).toFixed(2));
    var unitaire = nbPaiements > 0 ? Number((reste / nbPaiements).toFixed(2)) : 0;
    var dernier = Number((reste - unitaire * (nbPaiements - 1)).toFixed(2));
    return { total: total, acomptePct: acomptePct, acompteMontant: acompteMontant, nbPaiements: nbPaiements, unitaire: unitaire, dernier: dernier };
  }

  return {
    LINE_INTERVENTION_TAG_RE: LINE_INTERVENTION_TAG_RE,
    normalizeInterventionDate: normalizeInterventionDate,
    splitDesignationAndIntervention: splitDesignationAndIntervention,
    mergeDesignationAndIntervention: mergeDesignationAndIntervention,
    buildPaiementPlanData: buildPaiementPlanData
  };
});
