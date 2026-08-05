"use strict";

const { describe, it } = require("node:test");
const assert = require("node:assert/strict");
const km = require("../js/km-pricing.js");

const SINGLE_RATE_TIERS = [
  { from: 0, up_to: 10, rate: 2.5 },
  { from: 10, up_to: 30, rate: 2.0 },
  { from: 30, up_to: 80, rate: 1.6 }
];

const FIXED_TIERS = [
  { from: 0, up_to: 15, price: 25 },
  { from: 15, up_to: 40, fixed_price_chf: 45 },
  { from: 40, up_to: 80, amount: 70 }
];

describe("normalizeKmPricingMode", () => {
  it("defaults to single_rate (regression: must not silently use progressive)", () => {
    assert.equal(km.normalizeKmPricingMode(""), "single_rate");
    assert.equal(km.normalizeKmPricingMode(undefined), "single_rate");
  });

  it("maps aliases used by portal configs", () => {
    assert.equal(km.normalizeKmPricingMode("fixed"), "fixed_tier");
    assert.equal(km.normalizeKmPricingMode("flat_tier"), "fixed_tier");
    assert.equal(km.normalizeKmPricingMode("whole_distance"), "single_rate");
    assert.equal(km.normalizeKmPricingMode("rate_by_distance"), "single_rate");
    assert.equal(km.normalizeKmPricingMode("progressive"), "progressive");
    assert.equal(km.normalizeKmPricingMode("tranche"), "progressive");
  });

  it("forces single_rate for Panzella-style labels (bugfix path)", () => {
    assert.equal(
      km.normalizeKmPricingMode("progressive", {}, {}, "Client Panzella SA"),
      "single_rate"
    );
  });

  it("honors rate_application on profile/config", () => {
    assert.equal(
      km.normalizeKmPricingMode("progressive", { rate_application: "whole_distance" }, {}),
      "single_rate"
    );
    assert.equal(
      km.normalizeKmPricingMode("", {}, { rate_mode: "rate_by_distance" }),
      "single_rate"
    );
  });
});

describe("calculateTieredKmCost", () => {
  it("applies the matching bracket rate to the whole distance in single_rate mode", () => {
    const calc = km.calculateTieredKmCost(22, SINGLE_RATE_TIERS, "single_rate");
    assert.equal(calc.cost, 44); // 22 * 2.0
    assert.equal(calc.segments.length, 1);
    assert.equal(calc.segments[0].rate, 2);
  });

  it("differs from progressive when crossing multiple brackets", () => {
    const single = km.calculateTieredKmCost(22, SINGLE_RATE_TIERS, "single_rate");
    const progressive = km.calculateTieredKmCost(22, SINGLE_RATE_TIERS, "progressive");
    // progressive: 10*2.5 + 12*2.0 = 25 + 24 = 49
    assert.equal(progressive.cost, 49);
    assert.equal(single.cost, 44);
    assert.notEqual(single.cost, progressive.cost);
  });

  it("returns fixed flat price for fixed_tier without treating price as a km rate", () => {
    const calc = km.calculateTieredKmCost(12, FIXED_TIERS, "fixed_tier");
    assert.equal(calc.cost, 25);
    assert.equal(calc.segments[0].rate, 0);
  });

  it("marks distances beyond the last fixed tier as out of range", () => {
    const calc = km.calculateTieredKmCost(120, FIXED_TIERS, "fixed_tier");
    assert.equal(calc.outOfRange, true);
    assert.equal(calc.cost, 0);
    assert.equal(calc.maxDistance, 80);
  });

  it("treats bare price as km rate in single_rate, but as flat amount in fixed_tier", () => {
    const tiers = [{ from: 0, up_to: 50, price: 1.8 }];
    const single = km.calculateTieredKmCost(10, tiers, "single_rate");
    assert.equal(single.cost, 18); // 10 km × 1.8
    const fixed = km.calculateTieredKmCost(10, tiers, "fixed_tier");
    assert.equal(fixed.cost, 1.8); // flat tier amount, not rate × km
  });

  it("handles invalid inputs safely", () => {
    assert.deepEqual(km.calculateTieredKmCost(null, SINGLE_RATE_TIERS, "single_rate"), {
      cost: 0,
      segments: []
    });
    assert.deepEqual(km.calculateTieredKmCost(10, null, "single_rate"), {
      cost: 0,
      segments: []
    });
  });
});

describe("calculateRuleKmCost", () => {
  it("bills only km beyond includedKm when using extraKmRate", () => {
    const calc = km.calculateRuleKmCost({ includedKm: 20, extraKmRate: 1.5 }, 35);
    assert.equal(calc.extraKm, 15);
    assert.equal(calc.kmCost, 22.5);
    assert.equal(calc.priceMode, "extra_km");
  });

  it("prefers flat per-km pricing when pricePerKm is set", () => {
    const calc = km.calculateRuleKmCost({ includedKm: 20, extraKmRate: 1.5, pricePerKm: 2 }, 35);
    assert.equal(calc.priceMode, "per_km");
    assert.equal(calc.kmCost, 30); // (35-20) * 2
  });
});

describe("calculateVariableLinePrice", () => {
  it("computes (base + incr × kg) × quantity", () => {
    const priced = km.calculateVariableLinePrice(5, 0.8, 12.5, 3);
    assert.equal(priced.unitPrice, 15); // 5 + 0.8*12.5
    assert.equal(priced.total, 45);
    assert.equal(priced.quantity, 3);
  });

  it("requires positive increment and weight", () => {
    assert.equal(km.calculateVariableLinePrice(5, 0, 10, 1).total, null);
    assert.equal(km.calculateVariableLinePrice(5, 0.5, 0, 1).total, null);
  });

  it("clamps invalid quantity to at least 1", () => {
    const priced = km.calculateVariableLinePrice(0, 1, 4, 0);
    assert.equal(priced.quantity, 1);
    assert.equal(priced.total, 4);
  });
});

describe("bestProdForPoids", () => {
  const bands = [
    { ref: "S", poids_min: 0, prix: 8 },
    { ref: "M", poids_min: 12, prix: 12 },
    { ref: "L", poids_min: 20, prix: 18 }
  ];

  it("selects the highest eligible weight band", () => {
    assert.equal(km.bestProdForPoids(bands, 15).ref, "M");
    assert.equal(km.bestProdForPoids(bands, 20).ref, "L");
    assert.equal(km.bestProdForPoids(bands, 2).ref, "S");
  });

  it("falls back to highest band when weight is below all mins", () => {
    const highOnly = [{ ref: "M", poids_min: 12 }, { ref: "L", poids_min: 20 }];
    assert.equal(km.bestProdForPoids(highOnly, 5).ref, "L");
  });
});
