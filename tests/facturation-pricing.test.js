"use strict";

const { describe, it } = require("node:test");
const assert = require("node:assert/strict");
const fx = require("../js/facturation-pricing.js");

const TARIF = fx.DEFAULT_TARIF;

describe("calcPrixColis", () => {
  it("prefers price_chf override and multiplies by quantity", () => {
    const r = fx.calcPrixColis({ price_chf: 14.5, quantity: 3, weight: 1 }, TARIF);
    assert.equal(r.base, 14.5);
    assert.equal(r.suppl, 0);
    assert.equal(r.nuit, 0);
    assert.equal(r.total, 43.5);
  });

  it("selects weight bands at <2 / <10 / ≥10 edges", () => {
    assert.equal(fx.calcPrixColis({ weight: 1.9 }, TARIF).base, 8.5);
    assert.equal(fx.calcPrixColis({ poids_reel: 2 }, TARIF).base, 11.5);
    assert.equal(fx.calcPrixColis({ weight: 9.9 }, TARIF).base, 11.5);
    assert.equal(fx.calcPrixColis({ weight: 10 }, TARIF).base, 20.5);
  });

  it("adds service supplements and multiplies base+suppl by qty but not nuit", () => {
    const r = fx.calcPrixColis(
      { weight: 1, service_type: "urgent", night_delivery: true, quantity: 2 },
      TARIF
    );
    // (8.5 + 10) * 2 + 25 = 62
    assert.equal(r.suppl, 10);
    assert.equal(r.nuit, 25);
    assert.equal(r.total, 62);
  });

  it("maps prioritaire / express / eco supplements", () => {
    assert.equal(fx.calcPrixColis({ weight: 1, service_type: "prioritaire" }, TARIF).suppl, 1);
    assert.equal(fx.calcPrixColis({ weight: 1, service_type: "express" }, TARIF).suppl, 5);
    assert.equal(fx.calcPrixColis({ weight: 1, service_type: "eco" }, TARIF).suppl, 0);
  });
});

describe("calcRemise", () => {
  it("uses exclusive >250 for 250plus vs inclusive >=250 band", () => {
    assert.equal(fx.calcRemise(49, TARIF), 0);
    assert.equal(fx.calcRemise(50, TARIF), 2);
    assert.equal(fx.calcRemise(199, TARIF), 7);
    assert.equal(fx.calcRemise(200, TARIF), 10);
    assert.equal(fx.calcRemise(249, TARIF), 10);
    assert.equal(fx.calcRemise(250, TARIF), 12);
    assert.equal(fx.calcRemise(251, TARIF), 15);
  });
});

describe("calcRemiseCA", () => {
  it("applies CA HT thresholds", () => {
    assert.equal(fx.calcRemiseCA(499), 0);
    assert.equal(fx.calcRemiseCA(500), 2);
    assert.equal(fx.calcRemiseCA(1000), 4);
    assert.equal(fx.calcRemiseCA(1500), 6);
    assert.equal(fx.calcRemiseCA(2000), 8);
  });
});

describe("computeInvoiceTotals", () => {
  it("nets remise then applies 8.1% TVA with CHF rounding", () => {
    const r = fx.computeInvoiceTotals(1000, 10, 8.1);
    assert.equal(r.remiseMnt, 100);
    assert.equal(r.net, 900);
    assert.equal(r.tva, 72.9);
    assert.equal(r.ttc, 972.9);
    assert.equal(r.montant_ttc, 972.9);
    assert.equal(r.tva_pct, 8.1);
  });

  it("skips remise when pct is zero", () => {
    const r = fx.computeInvoiceTotals(100, 0);
    assert.equal(r.remiseMnt, 0);
    assert.equal(r.tva_mnt, 8.1);
    assert.equal(r.montant_ttc, 108.1);
  });
});
