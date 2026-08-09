/**
 * Pure client-portal order total composition helpers.
 * Locks km-only vs options/nuit billing rules without DOM.
 */
(function (root, factory) {
  "use strict";
  var api = factory();
  if (typeof module !== "undefined" && module.exports) {
    module.exports = api;
  }
  if (root) {
    root.ColixoPortalOrderTotal = api;
  }
})(typeof globalThis !== "undefined" ? globalThis : this, function () {
  "use strict";

  var OPT_PREFIX = ["OPT", "SUP", "OPTION"];

  function isOptionProduct(product) {
    var p = product || {};
    var r = String(p.ref || p.tariff_code || "")
      .trim()
      .toUpperCase();
    var name = String(p.nom || p.name || "").toLowerCase();
    if (
      OPT_PREFIX.some(function (pfx) {
        return r.indexOf(pfx) === 0;
      })
    ) {
      return true;
    }
    return /(montage|assurance|cave|étage|etage|fragile|appel|retrait|nuit|bagage|lourd|créneau|creneau|horaire|supplément|supplement)/i.test(
      name
    );
  }

  /**
   * Compose the billable portal total.
   * Regression: km_only tiered pricing still bills options + nuit supplements.
   */
  function composePortalOrderTotal(input) {
    input = input || {};
    var kmOnlyPricing = !!input.kmOnlyPricing;
    var baseTotal = Number(input.baseTotal) || 0;
    var optionsTotal = Number(input.optionsTotal) || 0;
    var nuitSuppl = Number(input.nuitSuppl) || 0;
    var colisSup = Number(input.colisSup) || 0;
    var kmCost = Number(input.kmCost) || 0;
    var rabaisPct = Number(input.rabaisPct) || 0;

    var billableBaseTotal = kmOnlyPricing ? 0 : baseTotal;
    var billableOptionsTotal = optionsTotal;
    var billableNuitSuppl = nuitSuppl;
    var billableColisSup = kmOnlyPricing ? 0 : colisSup;
    var subtotal =
      billableBaseTotal +
      billableOptionsTotal +
      billableNuitSuppl +
      kmCost +
      billableColisSup;
    var rabaisMontant = rabaisPct > 0 ? (subtotal * rabaisPct) / 100 : 0;
    var total = subtotal - rabaisMontant;

    return {
      billableBaseTotal: billableBaseTotal,
      billableOptionsTotal: billableOptionsTotal,
      billableNuitSuppl: billableNuitSuppl,
      billableColisSup: billableColisSup,
      kmCost: kmCost,
      subtotal: subtotal,
      rabaisMontant: rabaisMontant,
      total: total
    };
  }

  return {
    OPT_PREFIX: OPT_PREFIX,
    isOptionProduct: isOptionProduct,
    composePortalOrderTotal: composePortalOrderTotal
  };
});
