"use strict";

const { describe, it } = require("node:test");
const assert = require("node:assert/strict");
const fx = require("../js/offre-client-pricing.js");

describe("buildOffreCostParams", () => {
  it("defaults vehicles/drivers/energy and scales chauffeur costs", () => {
    const p = fx.buildOffreCostParams({
      kmJour: 100,
      heuresJour: 8,
      fraisFixes: 50,
      prepColis: true
    });
    assert.equal(p.nbVehicules, 1);
    assert.equal(p.nbChauffeurs, 1);
    assert.equal(p.joursParMois, 22);
    assert.equal(p.colisRenta, 80);
    // fuel: 100 * 8/100 * 1.9 * 1 = 15.2
    assert.equal(p.coutCarburant, 15.2);
    // chauffeur: 8 * 35 * 1 = 280
    assert.equal(p.coutChauffeur, 280);
    assert.equal(p.coutVehicule, 50);
    assert.equal(p.coutPrepColis, 2);
  });

  it("multiplies fuel/chauffeur by drivers and vehicle fixed cost by fleet size", () => {
    const p = fx.buildOffreCostParams({
      nbVehicules: 2,
      nbChauffeurs: 3,
      kmJour: 50,
      litres100: 10,
      prixCarburant: 2,
      heuresJour: 4,
      coutHoraire: 40,
      fraisFixes: 30,
      prepColis: false
    });
    assert.equal(p.coutCarburant, 30); // 50*0.1*2*3
    assert.equal(p.coutChauffeur, 480); // 4*40*3
    assert.equal(p.coutVehicule, 60); // 30*2
    assert.equal(p.coutPrepColis, 0);
  });
});

describe("prixColisFor / computeOffreQuote", () => {
  it("spreads costs over rentability threshold × vehicles", () => {
    const p = {
      nbVehicules: 1,
      coutCarburant: 16,
      coutChauffeur: 280,
      coutVehicule: 40,
      coutPrepColis: 0,
      colisRenta: 80,
      joursParMois: 20
    };
    // (16+280)/80 + 40/80 = 3.7 + 0.5 = 4.2 → *1.2 = 5.04
    assert.equal(Number(fx.prixColisFor(10, 20, p).toFixed(4)), 5.04);

    const quote = fx.computeOffreQuote({
      kmJour: 100,
      litres100: 8,
      prixCarburant: 2,
      heuresJour: 8,
      coutHoraire: 35,
      fraisFixes: 40,
      joursParMois: 20,
      marge: 20,
      colisJour: 10
    });
    assert.equal(Number(quote.prixParColis.toFixed(4)), 5.04);
    assert.equal(Number(quote.prixClientJour.toFixed(4)), 50.4);
    assert.equal(Number(quote.prixClientMois.toFixed(4)), 1008);
    assert.equal(Number(quote.poidsMini.toFixed(4)), Number((5.04 * 0.85).toFixed(4)));
    assert.equal(Number(quote.poidsLourds.toFixed(4)), Number((5.04 * 1.2).toFixed(4)));
  });

  it("does not inflate per-parcel price when daily volume rises", () => {
    const low = fx.computeOffreQuote({
      kmJour: 100,
      heuresJour: 8,
      fraisFixes: 40,
      marge: 20,
      colisJour: 5
    });
    const high = fx.computeOffreQuote({
      kmJour: 100,
      heuresJour: 8,
      fraisFixes: 40,
      marge: 20,
      colisJour: 50
    });
    assert.equal(low.prixParColis, high.prixParColis);
    assert.ok(high.prixClientJour > low.prixClientJour);
  });
});

describe("tranche speed pricing + margin class", () => {
  it("applies rabais then supplement, with prixDirect override", () => {
    const auto = fx.computeTrancheSpeedPrice({
      basePrice: 10,
      rabais: 20,
      supplement: 2,
      prixDirect: 0
    });
    assert.equal(auto.discountedBase, 8);
    assert.equal(auto.pvCalc, 10);
    assert.equal(auto.prix, 10);
    assert.equal(auto.usedDirect, false);

    const direct = fx.computeTrancheSpeedPrice({
      basePrice: 10,
      rabais: 20,
      supplement: 2,
      prixDirect: 7.5
    });
    assert.equal(direct.prix, 7.5);
    assert.equal(direct.usedDirect, true);
  });

  it("classifies margin bands for UI badges", () => {
    assert.equal(fx.computeMarginPercent(10, 8), 20);
    assert.equal(fx.marginClass(20), "marge-ok");
    assert.equal(fx.marginClass(5), "marge-warn");
    assert.equal(fx.marginClass(-1), "marge-loss");
    assert.equal(fx.computeMarginPercent(0, 5), -999);
  });
});
