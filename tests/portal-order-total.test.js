"use strict";

const { describe, it } = require("node:test");
const assert = require("node:assert/strict");
const portal = require("../js/portal-order-total.js");

describe("isOptionProduct", () => {
  it("detects option refs by OPT/SUP/OPTION prefix", () => {
    assert.equal(portal.isOptionProduct({ ref: "OPT_NUIT" }), true);
    assert.equal(portal.isOptionProduct({ tariff_code: "SUP_BAGAGE" }), true);
    assert.equal(portal.isOptionProduct({ ref: "OPTION_MONTAGE" }), true);
    assert.equal(portal.isOptionProduct({ ref: "ECO_24H", nom: "Livraison eco" }), false);
  });

  it("detects option-like names including bagage / créneau / supplément", () => {
    assert.equal(portal.isOptionProduct({ nom: "Bagage supplémentaire" }), true);
    assert.equal(portal.isOptionProduct({ name: "Créneau horaire précis" }), true);
    assert.equal(portal.isOptionProduct({ nom: "Supplément étage" }), true);
    assert.equal(portal.isOptionProduct({ nom: "Livraison standard" }), false);
  });
});

describe("composePortalOrderTotal", () => {
  it("keeps options + nuit billable on km_only tiered pricing (regression)", () => {
    const result = portal.composePortalOrderTotal({
      kmOnlyPricing: true,
      baseTotal: 40,
      optionsTotal: 15,
      nuitSuppl: 25,
      colisSup: 8,
      kmCost: 32,
      rabaisPct: 0
    });
    assert.equal(result.billableBaseTotal, 0);
    assert.equal(result.billableColisSup, 0);
    assert.equal(result.billableOptionsTotal, 15);
    assert.equal(result.billableNuitSuppl, 25);
    assert.equal(result.kmCost, 32);
    assert.equal(result.total, 72); // 15+25+32
  });

  it("includes base + colis supplements when not km_only", () => {
    const result = portal.composePortalOrderTotal({
      kmOnlyPricing: false,
      baseTotal: 40,
      optionsTotal: 10,
      nuitSuppl: 0,
      colisSup: 5,
      kmCost: 0,
      rabaisPct: 10
    });
    assert.equal(result.billableBaseTotal, 40);
    assert.equal(result.billableColisSup, 5);
    assert.equal(result.subtotal, 55);
    assert.equal(result.rabaisMontant, 5.5);
    assert.equal(result.total, 49.5);
  });

  it("handles invalid numeric inputs safely", () => {
    const result = portal.composePortalOrderTotal({
      kmOnlyPricing: true,
      baseTotal: "x",
      optionsTotal: null,
      kmCost: undefined
    });
    assert.equal(result.total, 0);
  });
});
