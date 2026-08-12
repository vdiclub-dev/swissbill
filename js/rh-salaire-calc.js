/**
 * RH salary fiche math (brut horaire breakdown + net).
 * Pure — extracted from admin/rh.html for Node unit tests.
 */
(function (root, factory) {
  "use strict";
  var api = factory();
  if (typeof module !== "undefined" && module.exports) {
    module.exports = api;
  }
  if (root) {
    root.ColixoRhSalaireCalc = api;
  }
})(typeof globalThis !== "undefined" ? globalThis : this, function () {
  "use strict";

  function n(v) {
    var x = parseFloat(v);
    return isFinite(x) ? x : 0;
  }

  function fmtPctDuBrut(brut, amt) {
    brut = n(brut);
    amt = n(amt);
    if (!brut || brut <= 0) return "(—)";
    var p = (amt / brut) * 100;
    var s = p.toFixed(3).replace(/\.?0+$/, "");
    return "(" + s + " % du brut)";
  }

  /**
   * Hourly gross: normales + supp(+%) + nuit/dim/fer supplements.
   * Night/sunday/holiday amounts are rate × hours × pct (not stacked on base).
   * Fériés reuse the dimanche percentage (production behavior).
   */
  function calcBrutHoraire(input) {
    input = input || {};
    var taux = n(input.taux);
    var pctSupp = n(input.pctSupp) / 100;
    var pctNuit = n(input.pctNuit) / 100;
    var pctDim = n(input.pctDim) / 100;
    var baseH = n(input.baseH);
    var suppH = n(input.suppH);
    var nuitH = n(input.nuitH);
    var dimH = n(input.dimH);
    var ferH = n(input.ferH);

    var cBase = baseH * taux;
    var cSupp = suppH * taux * (1 + pctSupp);
    var cNuit = nuitH * taux * pctNuit;
    var cDim = dimH * taux * pctDim;
    var cFer = ferH * taux * pctDim;
    var brut = cBase + cSupp + cNuit + cDim + cFer;

    return {
      cBase: cBase,
      cSupp: cSupp,
      cNuit: cNuit,
      cDim: cDim,
      cFer: cFer,
      brut: brut,
      brutRounded: Number(brut.toFixed(2))
    };
  }

  function computeNetSalaire(input) {
    input = input || {};
    var brut = n(input.brut);
    var avs = n(input.avs);
    var ac = n(input.ac);
    var lpp = n(input.lpp);
    var is = n(input.is);
    var aut = n(input.autres);
    var alloc = n(input.alloc);
    var remb = n(input.remb);
    var primes = n(input.primes);
    var sumDed = avs + ac + lpp + is + aut;
    var sumAj = alloc + remb + primes;
    var net = brut - sumDed + sumAj;
    return {
      sumDed: sumDed,
      sumAj: sumAj,
      apresCharges: brut - sumDed,
      net: net,
      netRounded: Number(net.toFixed(2)),
      pctAvs: fmtPctDuBrut(brut, avs),
      pctAc: fmtPctDuBrut(brut, ac),
      pctLpp: fmtPctDuBrut(brut, lpp),
      pctIs: fmtPctDuBrut(brut, is),
      pctAutres: fmtPctDuBrut(brut, aut)
    };
  }

  return {
    fmtPctDuBrut: fmtPctDuBrut,
    calcBrutHoraire: calcBrutHoraire,
    computeNetSalaire: computeNetSalaire
  };
});
