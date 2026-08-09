"use strict";

const { describe, it } = require("node:test");
const assert = require("node:assert/strict");
const pricing = require("../js/dispatch-pricing.js");

describe("getSystemLoadFromCounts", () => {
  it("classifies low / normal / high from active/driver ratio", () => {
    // 1 driver × 8 = capacity 8
    assert.equal(pricing.getSystemLoadFromCounts(2, 1), "low"); // 0.25
    assert.equal(pricing.getSystemLoadFromCounts(5, 1), "normal"); // 0.625
    assert.equal(pricing.getSystemLoadFromCounts(7, 1), "high"); // 0.875
  });

  it("treats missing drivers as 1", () => {
    assert.equal(pricing.getSystemLoadFromCounts(0, 0), "low");
  });
});

describe("getTourDensityFromCount", () => {
  it("marks missing tour ids as empty and dense tours from count", () => {
    assert.equal(pricing.getTourDensityFromCount(20, false), "empty");
    assert.equal(pricing.getTourDensityFromCount(1, true), "empty");
    assert.equal(pricing.getTourDensityFromCount(5, true), "normal");
    assert.equal(pricing.getTourDensityFromCount(10, true), "dense");
  });
});

describe("historyAdjustment / applyOutcome", () => {
  it("ignores sparse history (< 3 samples)", () => {
    assert.equal(pricing.historyAdjustment({ standard: { adjustment: 2, samples: 2 } }, "standard"), 0);
  });

  it("returns rounded adjustment once enough samples exist", () => {
    assert.equal(
      pricing.historyAdjustment({ standard: { adjustment: 1.26, samples: 4 } }, "standard"),
      1.3
    );
  });

  it("moves adjustment up on refusal and down on accept", () => {
    let hist = {};
    hist = pricing.applyOutcome(hist, "express", false);
    hist = pricing.applyOutcome(hist, "express", false);
    hist = pricing.applyOutcome(hist, "express", true);
    assert.equal(hist.express.samples, 3);
    assert.ok(hist.express.adjustment > 0);
  });
});

describe("calculateDynamicPrice", () => {
  it("starts from base and applies distance beyond threshold", () => {
    const result = pricing.calculateDynamicPrice({
      km: 15,
      serviceType: "standard",
      density: "normal",
      load: "normal"
    });
    // base 6 + (15-5)*0.5 = 11, floor/round → 11
    assert.equal(result.price, 11);
    assert.match(result.breakdown, /Base \+6 CHF/);
    assert.match(result.breakdown, /Distance \(15 km\) \+5 CHF/);
  });

  it("applies urgent / express / eco / density / load adjustments", () => {
    const urgent = pricing.calculateDynamicPrice({
      km: 5,
      serviceType: "prio",
      isUrgent: true,
      density: "empty",
      load: "high"
    });
    // 6 + 0 dist + 2 empty + 5 urgent + 2 high = 15
    assert.equal(urgent.price, 15);

    const ecoDense = pricing.calculateDynamicPrice({
      km: 5,
      serviceType: "eco",
      density: "dense",
      load: "low"
    });
    // 6 -1 dense -1 eco -1 low = 3 → floor 7
    assert.equal(ecoDense.price, pricing.MIN_PRICE);
  });

  it("rounds to the nearest 0.50 CHF", () => {
    const result = pricing.calculateDynamicPrice({
      km: 6.2,
      serviceType: "standard",
      density: "normal",
      load: "normal",
      histAdj: 0.2
    });
    // 6 + 0.6 + 0.2 = 6.8 → round half → 7
    assert.equal(result.price % 0.5, 0);
  });
});
