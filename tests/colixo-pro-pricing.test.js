"use strict";

const { describe, it } = require("node:test");
const assert = require("node:assert/strict");
const fx = require("../js/colixo-pro-pricing.js");

describe("calculerMargeDynamique", () => {
  it("honors securite / premium objectifs", () => {
    assert.equal(fx.calculerMargeDynamique(100, 15, 35, "securite"), 15);
    assert.equal(fx.calculerMargeDynamique(100, 15, 35, "premium"), 60); // max(35+25, 55)
    assert.equal(fx.calculerMargeDynamique(100, 15, 20, "premium"), 55); // floor 55
  });

  it("applies volume bands for cible objectif", () => {
    assert.equal(fx.calculerMargeDynamique(699, 15, 35, "cible"), 45); // cible+10
    assert.equal(fx.calculerMargeDynamique(700, 15, 35, "cible"), 35);
    assert.equal(fx.calculerMargeDynamique(1500, 15, 35, "cible"), 30);
    assert.equal(fx.calculerMargeDynamique(3000, 15, 35, "cible"), 25);
    assert.equal(fx.calculerMargeDynamique(3000, 28, 35, "cible"), 28); // respects minimum
  });
});

describe("resolveObjectif", () => {
  it("maps simulation overrides to securite/premium", () => {
    assert.equal(fx.resolveObjectif("cible", "negociation"), "securite");
    assert.equal(fx.resolveObjectif("cible", "rentabilite"), "premium");
    assert.equal(fx.resolveObjectif("premium", "normal"), "premium");
  });
});

describe("calculerPrixPro", () => {
  const base = {
    colisJour: 40,
    joursMois: 20, // volume 800 → marge cible band
    nbVehicules: 1,
    modeLogistique: "sans",
    salaire: 5000,
    leasing: 800,
    assurance: 200,
    local: 0,
    admin: 0,
    imprevus: 0,
    kmVehiculeJour: 100,
    litres100: 8,
    prixLitre: 2,
    inclureCarburant: "non",
    kmTournee: 80,
    colisTournee: 40,
    coutKm: 0.5,
    remplissage: 80, // percent → 0.8
    preparation: 1,
    emballage: 1,
    manutention: 1,
    adminColis: 0.5,
    margeMinimum: 15,
    margeCible: 35,
    prixPlancher: 5,
    remise: 0,
    coefficientClient: 1,
    objectif: "cible",
    objectifSimulation: "normal",
    etage: 0,
    supplementManuel: 0,
    express: false,
    urgent: false,
    sansAscenseur: false
  };

  it("stacks fixed + km + variable costs then margin", () => {
    const r = fx.calculerPrixPro(base);
    // fixed monthly = 6000 → /800 = 7.5
    // km/colis brut = 2 → /0.8 = 2.5 → *0.5 = 1.25
    // variable sans logistique = 0.5
    // coutReel = 9.25; volume 800 → marge 35%
    assert.equal(r.volumeMensuel, 800);
    assert.equal(r.margeDynamique, 35);
    assert.equal(Number(r.coutFixeParColis.toFixed(4)), 7.5);
    assert.equal(Number(r.coutKmParColis.toFixed(4)), 1.25);
    assert.equal(Number(r.coutReel.toFixed(4)), 9.25);
    assert.equal(Number(r.prixClient.toFixed(4)), Number((9.25 * 1.35).toFixed(4)));
    assert.equal(r.statusLevel, "ok");
  });

  it("adds express/urgent/floor options and respects remise + plancher", () => {
    const r = fx.calculerPrixPro(
      Object.assign({}, base, {
        express: true,
        urgent: true,
        sansAscenseur: true,
        etage: 3, // (3-1)*5 = 10
        supplementManuel: 2,
        remise: 10,
        prixPlancher: 50
      })
    );
    // options = 6+10+10+2 = 28
    assert.equal(r.options, 28);
    // raw = (9.25*1.35 + 28) * 0.9 = 36.43875 → clamped to plancher 50
    assert.equal(r.prixClient, 50);
    assert.equal(r.prixSecurite, 50);
  });

  it("includes fuel in fixed cost when opted in and marks fragile fill", () => {
    const r = fx.calculerPrixPro(
      Object.assign({}, base, {
        inclureCarburant: "oui",
        remplissage: 40, // → 0.4 → warn
        modeLogistique: "avec",
        preparation: 1,
        emballage: 0.5,
        manutention: 0.5,
        adminColis: 0.25
      })
    );
    // fuel/day = 100*1*8/100*2 = 16 → *20 = 320/month → included in fixed
    assert.equal(r.coutCarburantMois, 320);
    assert.equal(Number(r.coutFixeParColis.toFixed(4)), 7.9); // (6000+320)/800
    assert.equal(r.coutVariable, 2.25);
    assert.equal(r.statusLevel, "warn");
  });
});
