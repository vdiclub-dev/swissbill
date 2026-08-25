/**
 * Pure Colixo Pro commercial calculator helpers.
 * Safe to unit-test in Node without a browser / DOM.
 */
(function (root, factory) {
  "use strict";
  var api = factory();
  if (typeof module !== "undefined" && module.exports) {
    module.exports = api;
  }
  if (root) {
    root.ColixoProPricing = api;
  }
})(typeof globalThis !== "undefined" ? globalThis : this, function () {
  "use strict";

  function toFiniteNumber(value, fallback) {
    var n = Number(value);
    return Number.isFinite(n) ? n : fallback;
  }

  /**
   * Dynamic margin bands used by the Pro calculator.
   * objectif: "securite" | "premium" | "cible" (default)
   */
  function calculerMargeDynamique(volumeMensuel, margeMinimum, margeCible, objectif) {
    var min = toFiniteNumber(margeMinimum, 0);
    var cible = toFiniteNumber(margeCible, 0);
    var volume = toFiniteNumber(volumeMensuel, 0);

    if (objectif === "securite") return min;
    if (objectif === "premium") return Math.max(cible + 25, 55);

    if (volume >= 3000) return Math.max(min, 25);
    if (volume >= 1500) return Math.max(min, 30);
    if (volume >= 700) return Math.max(min, cible);
    return Math.max(min, cible + 10);
  }

  /**
   * Resolve commercial objectif after simulation overrides.
   * negociation → securite, rentabilite → premium.
   */
  function resolveObjectif(objectif, objectifSimulation) {
    var resolved = objectif || "cible";
    if (objectifSimulation === "negociation") return "securite";
    if (objectifSimulation === "rentabilite") return "premium";
    return resolved;
  }

  /**
   * Pure price computation from numeric / flag inputs.
   * Mirrors admin/calculateur-colixo-pro.html calculerPrix() math.
   */
  function calculerPrixPro(input) {
    input = input || {};

    var colisJour = toFiniteNumber(input.colisJour, 0);
    var joursMois = toFiniteNumber(input.joursMois, 0);
    var nbVehicules = Math.max(toFiniteNumber(input.nbVehicules, 1), 1);
    var modeLogistique = input.modeLogistique === "avec" ? "avec" : "sans";

    var salaire = toFiniteNumber(input.salaire, 0);
    var leasing = toFiniteNumber(input.leasing, 0);
    var assurance = toFiniteNumber(input.assurance, 0);
    var local = toFiniteNumber(input.local, 0);
    var admin = toFiniteNumber(input.admin, 0);
    var imprevus = toFiniteNumber(input.imprevus, 0);

    var kmVehiculeJour = toFiniteNumber(input.kmVehiculeJour, 0);
    var litres100 = toFiniteNumber(input.litres100, 0);
    var prixLitre = toFiniteNumber(input.prixLitre, 0);
    var inclureCarburant = input.inclureCarburant === "oui" ? "oui" : "non";

    var kmTournee = toFiniteNumber(input.kmTournee, 0);
    var colisTournee = Math.max(toFiniteNumber(input.colisTournee, 1), 1);
    var coutKm = toFiniteNumber(input.coutKm, 0);
    var remplissage = Math.max(toFiniteNumber(input.remplissage, 10), 10) / 100;

    var preparation = toFiniteNumber(input.preparation, 0);
    var emballage = toFiniteNumber(input.emballage, 0);
    var manutention = toFiniteNumber(input.manutention, 0);
    var adminColis = toFiniteNumber(input.adminColis, 0);

    var margeMinimum = toFiniteNumber(input.margeMinimum, 0);
    var margeCible = toFiniteNumber(input.margeCible, 0);
    var prixPlancher = toFiniteNumber(input.prixPlancher, 0);
    var remise = toFiniteNumber(input.remise, 0);
    var coefficientClient = toFiniteNumber(input.coefficientClient, 1);

    var objectif = resolveObjectif(input.objectif, input.objectifSimulation);

    var etage = toFiniteNumber(input.etage, 0);
    var supplementManuel = toFiniteNumber(input.supplementManuel, 0);
    var express = !!input.express;
    var urgent = !!input.urgent;
    var sansAscenseur = !!input.sansAscenseur;

    var volumeMensuel = Math.max(colisJour * joursMois, 1);
    var litresJourTotal = (kmVehiculeJour * nbVehicules * litres100) / 100;
    var coutCarburantJour = litresJourTotal * prixLitre;
    var coutCarburantMois = coutCarburantJour * joursMois;
    var coutCarburantColis = coutCarburantMois / volumeMensuel;

    var coutFixeMensuelBase =
      (salaire + leasing + assurance) * nbVehicules + local + admin + imprevus;
    var coutFixeMensuel =
      inclureCarburant === "oui"
        ? coutFixeMensuelBase + coutCarburantMois
        : coutFixeMensuelBase;
    var coutFixeParColis = coutFixeMensuel / volumeMensuel;

    var kmParColisBrut = kmTournee / colisTournee;
    var kmParColisCorrige = kmParColisBrut / remplissage;
    var coutKmParColis = kmParColisCorrige * coutKm;

    var coutVariable =
      modeLogistique === "avec"
        ? preparation + emballage + manutention + adminColis
        : adminColis;
    var coutReel = coutFixeParColis + coutKmParColis + coutVariable;

    var margeDynamique = calculerMargeDynamique(
      volumeMensuel,
      margeMinimum,
      margeCible,
      objectif
    );
    var prixSecurite = Math.max(coutReel * (1 + margeMinimum / 100), prixPlancher);

    var options = 0;
    if (express) options += 6;
    if (urgent) options += 10;
    if (sansAscenseur && etage >= 2) options += (etage - 1) * 5;
    options += supplementManuel;

    var prixClient = coutReel * (1 + margeDynamique / 100);
    prixClient = prixClient * coefficientClient;
    prixClient = prixClient + options;
    prixClient = prixClient * (1 - remise / 100);
    prixClient = Math.max(prixClient, prixSecurite, prixPlancher);

    var margeColis = prixClient - coutReel;
    var margeMensuelle = margeColis * volumeMensuel;
    var tauxMargeReel = prixClient > 0 ? (margeColis / prixClient) * 100 : 0;

    var statusLevel = "ok";
    if (margeColis < 0 || prixClient < prixSecurite) {
      statusLevel = "danger";
    } else if (tauxMargeReel < 20 || remplissage < 0.5) {
      statusLevel = "warn";
    }

    return {
      objectif: objectif,
      volumeMensuel: volumeMensuel,
      nbVehicules: nbVehicules,
      coutCarburantMois: coutCarburantMois,
      coutCarburantColis: coutCarburantColis,
      inclureCarburant: inclureCarburant,
      coutFixeParColis: coutFixeParColis,
      kmParColisCorrige: kmParColisCorrige,
      coutKmParColis: coutKmParColis,
      coutVariable: coutVariable,
      coutReel: coutReel,
      margeDynamique: margeDynamique,
      prixSecurite: prixSecurite,
      options: options,
      prixClient: prixClient,
      margeColis: margeColis,
      margeMensuelle: margeMensuelle,
      tauxMargeReel: tauxMargeReel,
      remplissage: remplissage,
      modeLogistique: modeLogistique,
      statusLevel: statusLevel
    };
  }

  return {
    calculerMargeDynamique: calculerMargeDynamique,
    resolveObjectif: resolveObjectif,
    calculerPrixPro: calculerPrixPro
  };
});
