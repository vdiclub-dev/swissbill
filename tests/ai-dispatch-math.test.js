"use strict";

const { describe, it } = require("node:test");
const assert = require("node:assert/strict");
const math = require("../js/ai-dispatch-math.js");

describe("haversine / routeKm", () => {
  it("returns ~0 for identical points", () => {
    assert.ok(math.haversine(46.8, 6.76, 46.8, 6.76) < 0.001);
  });

  it("adds depot round-trip and rounds to whole km", () => {
    const stop = { delivery_lat: 46.5197, delivery_lng: 6.6323 }; // Lausanne-ish
    const one = math.routeKm([stop], math.DEFAULT_DEPOT);
    assert.ok(one > 0);

    const two = math.routeKm(
      [
        stop,
        { delivery_lat: 46.2044, delivery_lng: 6.1432 } // Genève-ish
      ],
      math.DEFAULT_DEPOT
    );
    assert.ok(two > one);
    assert.equal(two, Math.round(two));
  });
});

describe("computeScore", () => {
  it("returns 0 for empty tours", () => {
    assert.equal(math.computeScore([], 10), 0);
  });

  it("scores a full short tour near 100", () => {
    const orders = Array.from({ length: 20 }, (_, i) => ({ id: i }));
    // fill=35, kmEff≈35*(1-40/200)=28, density=min(20/(40/12),1)*30=30 → 93
    assert.equal(math.computeScore(orders, 40), 93);
  });

  it("penalizes long sparse tours and treats 0 km as full km-efficiency", () => {
    const orders = Array.from({ length: 4 }, (_, i) => ({ id: i }));
    // fill=7, kmEff=0 (200km), density=min(4/(200/12),1)*30 = min(0.24,1)*30=7.2 → 14
    assert.equal(math.computeScore(orders, 200), 14);
    // fill=7, kmEff=35, density=0 → 42
    assert.equal(math.computeScore(orders, 0), 42);
  });
});

describe("scoreBadge", () => {
  it("maps thresholds to score-a/b/c", () => {
    assert.deepEqual(math.scoreBadge(75), { cls: "score-a", label: "75%" });
    assert.deepEqual(math.scoreBadge(50), { cls: "score-b", label: "50%" });
    assert.deepEqual(math.scoreBadge(49), { cls: "score-c", label: "49%" });
  });
});
