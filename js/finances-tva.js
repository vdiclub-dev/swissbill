/**
 * Finances CH TVA helpers (Colixo TTC→HT split + rate bucketing).
 * Pure — no DOM / Supabase.
 */
(function (root, factory) {
  "use strict";
  var api = factory();
  if (typeof module !== "undefined" && module.exports) {
    module.exports = api;
  }
  if (root) {
    root.ColixoFinancesTva = api;
  }
})(typeof globalThis !== "undefined" ? globalThis : this, function () {
  "use strict";

  var COLIXO_TTC_FACTOR = 1.081;

  var TVA_CH_LIB = {
    "8.1": "Taux normal 8,1 %",
    "2.6": "Taux réduit 2,6 %",
    "3.8": "Hébergement 3,8 %",
    "0": "0 % / exonéré"
  };

  function normTvaKey(pct) {
    var n = parseFloat(pct);
    if (isNaN(n) || n < 0.01) return "0";
    if (Math.abs(n - 8.1) < 0.06) return "8.1";
    if (Math.abs(n - 2.6) < 0.06) return "2.6";
    if (Math.abs(n - 3.8) < 0.06) return "3.8";
    return n.toFixed(2);
  }

  function colixoTtcSplit(ttc) {
    var t = parseFloat(ttc) || 0;
    var ht = t / COLIXO_TTC_FACTOR;
    var tva = t - ht;
    return { ttc: t, ht: ht, tva: tva };
  }

  function brimotComptaOk(f) {
    if (!f || f.type === "devis") return false;
    return f.statut === "facture" || f.statut === "payee";
  }

  /**
   * Aggregate Colixo transports (TTC) + Brimot invoices into TVA buckets.
   * @param {object} opts
   * @param {'colixo'|'brimot'|'both'} opts.entity
   * @param {Array} [opts.colixoTransports] rows with price_chf
   * @param {Array} [opts.brimotFactures] rows with montant_*, tva_pct, statut, type
   * @param {object} [opts.labels] optional rate→label map
   */
  function aggregateTvaBuckets(opts) {
    opts = opts || {};
    var entity = opts.entity || "both";
    var labels = opts.labels || TVA_CH_LIB;
    var buckets = new Map();

    function addBucket(key, ht, tva) {
      var k = normTvaKey(key === "8.1" ? 8.1 : key);
      if (!buckets.has(k)) buckets.set(k, { rate: k, ht: 0, tva: 0 });
      var b = buckets.get(k);
      b.ht += ht;
      b.tva += tva;
    }

    var sumHt = 0;
    var sumTva = 0;
    var sumTtc = 0;
    var nb = 0;

    if (entity === "colixo" || entity === "both") {
      (opts.colixoTransports || []).forEach(function (t) {
        var split = colixoTtcSplit(t && t.price_chf);
        sumHt += split.ht;
        sumTva += split.tva;
        sumTtc += split.ttc;
        nb += 1;
        addBucket("8.1", split.ht, split.tva);
      });
    }

    if (entity === "brimot" || entity === "both") {
      (opts.brimotFactures || []).forEach(function (f) {
        if (!brimotComptaOk(f)) return;
        var ht = parseFloat(f.montant_ht) || 0;
        var tva = parseFloat(f.montant_tva) || 0;
        var ttc = parseFloat(f.montant_ttc) || 0;
        sumHt += ht;
        sumTva += tva;
        sumTtc += ttc;
        nb += 1;
        addBucket(f.tva_pct, ht, tva);
      });
    }

    var rowsTva = Array.from(buckets.entries())
      .map(function (entry) {
        var k = entry[0];
        var v = entry[1];
        return {
          taux: k,
          lib: labels[k] || k + " %",
          ht: v.ht,
          tva: v.tva
        };
      })
      .sort(function (a, b) {
        return parseFloat(b.taux) - parseFloat(a.taux);
      });

    return {
      rowsTva: rowsTva,
      tot: { ht: sumHt, tva: sumTva, ttc: sumTtc, nb: nb }
    };
  }

  return {
    COLIXO_TTC_FACTOR: COLIXO_TTC_FACTOR,
    TVA_CH_LIB: TVA_CH_LIB,
    normTvaKey: normTvaKey,
    colixoTtcSplit: colixoTtcSplit,
    brimotComptaOk: brimotComptaOk,
    aggregateTvaBuckets: aggregateTvaBuckets
  };
});
