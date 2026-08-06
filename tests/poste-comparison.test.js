"use strict";

const { describe, it } = require("node:test");
const assert = require("node:assert/strict");
const poste = require("../js/poste-comparison.js");

describe("getComparablePosteTariffId", () => {
  it("maps express / priority / eco labels used by the simulator", () => {
    assert.equal(poste.getComparablePosteTariffId({ id: "express", label: "Express" }), "express");
    assert.equal(poste.getComparablePosteTariffId({ id: "priority", label: "Priority 24h" }), "priority");
    assert.equal(poste.getComparablePosteTariffId({ id: "eco", label: "Eco 48h" }), "economique");
    assert.equal(poste.getComparablePosteTariffId({ label: "Service prioritaire" }), "priority");
  });
});

describe("getPosteTierForWeight", () => {
  const eco = poste.POSTE_COMPARISON_TARIFFS.find((t) => t.id === "economique");

  it("picks the lowest matching weight band", () => {
    assert.equal(poste.getPosteTierForWeight(2, eco).price, 9);
    assert.equal(poste.getPosteTierForWeight(2.1, eco).price, 12);
    assert.equal(poste.getPosteTierForWeight(30, eco).price, 21);
    assert.equal(poste.getPosteTierForWeight(30.1, eco).price, 31);
  });

  it("falls back to the last tier for empty/invalid weights", () => {
    assert.equal(poste.getPosteTierForWeight(Number.NaN, eco).price, 9);
    assert.equal(poste.getPosteTierForWeight(0, eco).price, 9);
  });
});

describe("calculatePosteComparison", () => {
  it("computes Colixo vs Poste difference rounded to five cents", () => {
    const result = poste.calculatePosteComparison(5, 14.12, { id: "eco", label: "Eco" });
    assert.equal(result.selected.id, "economique");
    assert.equal(result.selected.price, 12);
    assert.equal(result.difference, 2.1);
    assert.equal(result.references.length, 3);
  });

  it("selects express Poste reference for express Colixo tariffs", () => {
    const result = poste.calculatePosteComparison(8, 20, { id: "express", label: "Express" });
    assert.equal(result.selected.id, "express");
    assert.equal(result.selected.price, 23);
    assert.equal(result.difference, -3);
  });
});

describe("roundToFiveCents", () => {
  it("rounds half-up style money differences", () => {
    assert.equal(poste.roundToFiveCents(1.02), 1);
    assert.equal(poste.roundToFiveCents(1.03), 1.05);
    assert.equal(poste.roundToFiveCents(-1.03), -1.05);
  });
});
