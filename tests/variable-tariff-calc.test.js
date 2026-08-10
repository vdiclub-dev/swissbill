"use strict";

const { describe, it } = require("node:test");
const assert = require("node:assert/strict");
const calc = require("../js/variable-tariff-calc.js");

describe("calculateVariableTariff", () => {
  it("computes (base + variable × kg) × quantity for portal cards", () => {
    const result = calc.calculateVariableTariff({
      base: 10,
      incrementPerKg: 0.8,
      weightKg: 12.5,
      quantity: 3
    });
    assert.equal(result.enabled, true);
    assert.equal(result.ready, true);
    assert.equal(result.unitPrice, 20);
    assert.equal(result.total, 60);
  });

  it("matches admin calculator when quantity defaults to 1", () => {
    const result = calc.calculateVariableTariff({
      base: 5,
      incr: 1.5,
      kg: 4
    });
    assert.equal(result.unitPrice, 11);
    assert.equal(result.total, 11);
    assert.equal(result.quantity, 1);
  });

  it("is disabled when increment is missing or non-positive", () => {
    assert.equal(calc.calculateVariableTariff({ base: 10, incr: 0, kg: 5 }).enabled, false);
    assert.equal(calc.calculateVariableTariff({ base: 10, kg: 5 }).enabled, false);
    assert.equal(calc.calculateVariableTariff({ base: 10, incr: -1, kg: 5 }).ready, false);
  });

  it("waits for a positive weight before pricing", () => {
    const result = calc.calculateVariableTariff({
      base: 8,
      incrementPerKg: 2,
      weightKg: 0,
      quantity: 2
    });
    assert.equal(result.enabled, true);
    assert.equal(result.ready, false);
    assert.equal(result.total, 0);
  });

  it("clamps invalid quantity to at least 1", () => {
    assert.equal(
      calc.calculateVariableTariff({ base: 1, incr: 1, kg: 2, quantity: 0 }).quantity,
      1
    );
    assert.equal(
      calc.calculateVariableTariff({ base: 1, incr: 1, kg: 2, quantity: "x" }).total,
      3
    );
  });
});

describe("formatVariableTariffFormula", () => {
  it("shows pending formula before weight is entered", () => {
    const result = calc.calculateVariableTariff({ base: 10, incr: 0.5, kg: 0 });
    assert.equal(
      calc.formatVariableTariffFormula(result),
      "10.00 + 0.50 × kg"
    );
  });

  it("shows unit × quantity wording for multi-colis portal calc", () => {
    const result = calc.calculateVariableTariff({
      base: 10,
      incr: 0.8,
      kg: 12.5,
      qty: 3
    });
    assert.equal(calc.formatVariableTariffFormula(result), "20.00 × 3 colis");
  });

  it("shows expanded base + variable × kg for single colis", () => {
    const result = calc.calculateVariableTariff({ base: 0, incr: 1.25, kg: 8 });
    assert.equal(calc.formatVariableTariffFormula(result), "1.25 × 8.0 kg");
  });
});
