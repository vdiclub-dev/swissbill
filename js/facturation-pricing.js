/**
 * Colixo admin facturation pricing helpers.
 * Pure — safe to unit-test in Node without a browser.
 */
(function (root, factory) {
  "use strict";
  var api = factory();
  if (typeof module !== "undefined" && module.exports) {
    module.exports = api;
  }
  if (root) {
    root.ColixoFacturationPricing = api;
  }
})(typeof globalThis !== "undefined" ? globalThis : this, function () {
  "use strict";

  var DEFAULT_TARIF = {
    prix_inf_2kg: 8.5,
    prix_inf_10kg: 11.5,
    prix_inf_30kg: 20.5,
    suppl_prioritaire: 1,
    suppl_express: 5,
    suppl_urgent: 10,
    suppl_nuit_chf: 25,
    remise_50: 2,
    remise_100: 5,
    remise_150: 7,
    remise_200: 10,
    remise_250: 12,
    remise_250plus: 15
  };

  function round2(value) {
    return parseFloat(Number(value || 0).toFixed(2));
  }

  function calcPrixColis(order, tarif) {
    order = order || {};
    var t = tarif || DEFAULT_TARIF;
    if (order.price_chf && parseFloat(order.price_chf) > 0) {
      var unit = parseFloat(order.price_chf);
      var qtyOverride = parseInt(order.quantity, 10) || 1;
      return { base: unit, suppl: 0, nuit: 0, total: unit * qtyOverride };
    }
    var poids = parseFloat(order.poids_reel || order.weight || 0);
    var base =
      poids < 2
        ? parseFloat(t.prix_inf_2kg || 8.5)
        : poids < 10
          ? parseFloat(t.prix_inf_10kg || 11.5)
          : parseFloat(t.prix_inf_30kg || 20.5);
    var svc = order.service_type || "eco";
    var suppl =
      svc === "prioritaire"
        ? parseFloat(t.suppl_prioritaire || 1)
        : svc === "express"
          ? parseFloat(t.suppl_express || 5)
          : svc === "urgent"
            ? parseFloat(t.suppl_urgent || 10)
            : 0;
    var nuit = order.night_delivery ? parseFloat(t.suppl_nuit_chf || 25) : 0;
    var qty = parseInt(order.quantity, 10) || 1;
    return { base: base, suppl: suppl, nuit: nuit, total: (base + suppl) * qty + nuit };
  }

  function calcRemise(qty, tarif) {
    var t = tarif || DEFAULT_TARIF;
    var n = Number(qty) || 0;
    if (n > 250) return parseFloat(t.remise_250plus || 15);
    if (n >= 250) return parseFloat(t.remise_250 || 12);
    if (n >= 200) return parseFloat(t.remise_200 || 10);
    if (n >= 150) return parseFloat(t.remise_150 || 7);
    if (n >= 100) return parseFloat(t.remise_100 || 5);
    if (n >= 50) return parseFloat(t.remise_50 || 2);
    return 0;
  }

  function calcRemiseCA(caHT) {
    var ca = Number(caHT) || 0;
    if (ca >= 2000) return 8;
    if (ca >= 1500) return 6;
    if (ca >= 1000) return 4;
    if (ca >= 500) return 2;
    return 0;
  }

  /**
   * HT → remise → net → TVA → TTC (Swiss invoice path used by admin facturation).
   * Default TVA is 8.1% matching production factures.
   */
  function computeInvoiceTotals(montantHT, remisePct, tvaPct) {
    var ht = Number(montantHT) || 0;
    var pct = Number(remisePct) || 0;
    var rate = tvaPct == null ? 8.1 : Number(tvaPct) || 0;
    var remiseMnt = pct > 0 ? (ht * pct) / 100 : 0;
    var net = ht - remiseMnt;
    var tva = net * (rate / 100);
    var ttc = net + tva;
    return {
      montantHT: ht,
      remisePct: pct,
      remiseMnt: remiseMnt,
      net: net,
      tva: tva,
      ttc: ttc,
      tva_pct: rate,
      montant_ht: round2(ht),
      remise_mnt: round2(remiseMnt),
      montant_net: round2(net),
      tva_mnt: round2(tva),
      montant_ttc: round2(ttc)
    };
  }

  return {
    DEFAULT_TARIF: DEFAULT_TARIF,
    round2: round2,
    calcPrixColis: calcPrixColis,
    calcRemise: calcRemise,
    calcRemiseCA: calcRemiseCA,
    computeInvoiceTotals: computeInvoiceTotals
  };
});
