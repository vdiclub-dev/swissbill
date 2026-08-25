/**
 * Pure commercial-offer pricing helpers (admin/offre-client).
 * Safe to unit-test in Node without a browser / DOM.
 */
(function (root, factory) {
  "use strict";
  var api = factory();
  if (typeof module !== "undefined" && module.exports) {
    module.exports = api;
  }
  if (root) {
    root.ColixoOffreClientPricing = api;
  }
})(typeof globalThis !== "undefined" ? globalThis : this, function () {
  "use strict";

  function toFiniteNumber(value, fallback) {
    var n = Number(value);
    return Number.isFinite(n) ? n : fallback == null ? 0 : fallback;
  }

  /**
   * Build daily cost params from raw commercial-offer inputs.
   * Mirrors lireParams() in js/offre-client.js.
   */
  function buildOffreCostParams(input) {
    input = input || {};
    var nbVehicules = toFiniteNumber(input.nbVehicules, 0) || 1;
    var nbChauffeurs =
      toFiniteNumber(input.nbChauffeurs, 0) || nbVehicules;
    var kmJour = toFiniteNumber(input.kmJour, 0);
    var litres100 = toFiniteNumber(input.litres100, 0) || 8;
    var prixCarburant = toFiniteNumber(input.prixCarburant, 0) || 1.9;
    var heuresJour = toFiniteNumber(input.heuresJour, 0);
    var coutHoraire = toFiniteNumber(input.coutHoraire, 0) || 35;
    var fraisFixes = toFiniteNumber(input.fraisFixes, 0);
    var joursParMois = toFiniteNumber(input.joursParMois, 0) || 22;
    var prepColis = !!input.prepColis;
    var coutPrep = toFiniteNumber(input.coutPrep, 0) || 2;
    var colisRenta = toFiniteNumber(input.colisRenta, 0) || 80;

    var coutCarburant =
      ((kmJour * litres100) / 100) * prixCarburant * nbChauffeurs;
    var coutChauffeur = heuresJour * coutHoraire * nbChauffeurs;
    var coutVehicule = fraisFixes * nbVehicules;
    var coutPrepColis = prepColis ? coutPrep : 0;

    return {
      nbVehicules: nbVehicules,
      nbChauffeurs: nbChauffeurs,
      coutCarburant: coutCarburant,
      coutChauffeur: coutChauffeur,
      coutVehicule: coutVehicule,
      coutPrepColis: coutPrepColis,
      colisRenta: colisRenta,
      joursParMois: joursParMois
    };
  }

  /**
   * Per-parcel sell price: all fixed/variable costs spread over
   * rentability threshold × vehicles, then margin applied.
   */
  function prixColisFor(_colisJour, marge, p) {
    p = p || {};
    var colisBase =
      toFiniteNumber(p.colisRenta, 80) * toFiniteNumber(p.nbVehicules, 1);
    if (!(colisBase > 0)) colisBase = 1;
    var cpVariable =
      (toFiniteNumber(p.coutCarburant, 0) +
        toFiniteNumber(p.coutChauffeur, 0)) /
      colisBase;
    var cpVehicule = toFiniteNumber(p.coutVehicule, 0) / colisBase;
    var cpLogistique = toFiniteNumber(p.coutPrepColis, 0);
    var m = toFiniteNumber(marge, 0);
    return (cpVariable + cpVehicule + cpLogistique) * (1 + m / 100);
  }

  /**
   * Full daily/monthly quote for the commercial offer calculator.
   */
  function computeOffreQuote(input) {
    input = input || {};
    var p = buildOffreCostParams(input);
    var marge = toFiniteNumber(input.marge, 0) || 20;
    var colisJour = toFiniteNumber(input.colisJour, 0) || 1;

    var coutLogistique = p.coutPrepColis * colisJour;
    var coutTotalJour =
      p.coutCarburant + p.coutChauffeur + p.coutVehicule + coutLogistique;
    var coutTotalMois = coutTotalJour * p.joursParMois;
    var prixParColis = prixColisFor(colisJour, marge, p);
    var prixClientJour = prixParColis * colisJour;
    var prixClientMois = prixClientJour * p.joursParMois;
    var margeCHFJour =
      prixClientJour - prixClientJour / (1 + marge / 100);

    return {
      params: p,
      marge: marge,
      colisJour: colisJour,
      coutLogistique: coutLogistique,
      coutTotalJour: coutTotalJour,
      coutTotalMois: coutTotalMois,
      prixParColis: prixParColis,
      prixClientJour: prixClientJour,
      prixClientMois: prixClientMois,
      margeCHFJour: margeCHFJour,
      poidsMini: prixParColis * 0.85,
      poidsLegers: prixParColis,
      poidsLourds: prixParColis * 1.2
    };
  }

  /**
   * Tranche speed row price: discounted base + supplement,
   * overridden by prixDirect when > 0.
   */
  function computeTrancheSpeedPrice(input) {
    input = input || {};
    var basePrice = toFiniteNumber(input.basePrice, 0);
    var rabais = toFiniteNumber(input.rabais, 0);
    var supplement = toFiniteNumber(input.supplement, 0);
    var prixDirect = toFiniteNumber(input.prixDirect, 0);
    var discountedBase = basePrice * (1 - rabais / 100);
    var pvCalc = discountedBase + supplement;
    var pv = prixDirect > 0 ? prixDirect : pvCalc;
    return {
      discountedBase: discountedBase,
      pvCalc: pvCalc,
      prix: pv,
      usedDirect: prixDirect > 0
    };
  }

  /**
   * Margin % on sell price vs cost (same bands as UI classes).
   */
  function computeMarginPercent(prixVente, coutBase) {
    var pv = toFiniteNumber(prixVente, 0);
    var cout = toFiniteNumber(coutBase, 0);
    if (!(pv > 0)) return -999;
    return ((pv - cout) / pv) * 100;
  }

  function marginClass(margeP) {
    var m = toFiniteNumber(margeP, -999);
    if (m >= 15) return "marge-ok";
    if (m >= 0) return "marge-warn";
    return "marge-loss";
  }

  return {
    buildOffreCostParams: buildOffreCostParams,
    prixColisFor: prixColisFor,
    computeOffreQuote: computeOffreQuote,
    computeTrancheSpeedPrice: computeTrancheSpeedPrice,
    computeMarginPercent: computeMarginPercent,
    marginClass: marginClass
  };
});
