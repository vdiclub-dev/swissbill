"use strict";

const { describe, it } = require("node:test");
const assert = require("node:assert/strict");
const grid = require("../js/km-grid-payload.js");

describe("normalizeKmGridRows", () => {
  it("accepts comma decimals and drops non-positive prices", () => {
    const rows = grid.normalizeKmGridRows([
      { from: "0", up_to: "10", price: "29,50" },
      { from: "10", up_to: "30", price: "0" },
      { from: "", up_to: "70", amount: "79" }
    ]);
    assert.equal(rows.length, 2);
    assert.equal(rows[0].price, 29.5);
    assert.equal(rows[1].from, 10);
    assert.equal(rows[1].up_to, 70);
    assert.equal(rows[1].price, 79);
  });

  it("sorts tiers by up_to", () => {
    const rows = grid.normalizeKmGridRows([
      { from: 30, up_to: 70, price: 79 },
      { from: 0, up_to: 10, price: 29 }
    ]);
    assert.deepEqual(
      rows.map((r) => r.up_to),
      [10, 70]
    );
  });
});

describe("kmGridRowsFromConfig", () => {
  it("reads delivery tiers and falls back to defaults", () => {
    const fromConfig = grid.kmGridRowsFromConfig({
      profiles: {
        delivery: {
          tiers: [
            { up_to: 15, fixed_price_chf: 25 },
            { from: 15, up_to: 40, amount: 45 }
          ]
        }
      }
    });
    assert.equal(fromConfig[0].from, 0);
    assert.equal(fromConfig[0].price, 25);
    assert.equal(fromConfig[1].from, 15);
    assert.equal(fromConfig[1].price, 45);

    const fallback = grid.kmGridRowsFromConfig(null);
    assert.deepEqual(fallback, grid.DEFAULT_KM_GRID);
  });
});

describe("buildKmPricingPayload", () => {
  it("builds host baggage km_only fixed_tier payload used by admin save", () => {
    const payload = grid.buildKmPricingPayload([
      { from: 0, up_to: 10, price: 29 },
      { from: 10, up_to: 30, price: 49 }
    ]);
    assert.equal(payload.mode, "fixed_tier");
    assert.equal(payload.km_only, true);
    assert.equal(payload.preset, "host_partner_baggage_2026");
    assert.equal(payload.default_profile, "delivery");
    assert.equal(payload.profiles.delivery.mode, "fixed_tier");
    assert.equal(payload.profiles.delivery.km_only, true);
    assert.equal(payload.profiles.delivery.label, "Offre partenaire hôte");
    assert.equal(payload.profiles.delivery.tiers.length, 2);
    assert.equal(payload.supplements.length, 4);
  });

  it("normalizes rows before persisting tiers", () => {
    const payload = grid.buildKmPricingPayload([
      { from: "10", up_to: "30", price: "49,00" },
      { from: "0", up_to: "10", price: "29" },
      { from: "30", up_to: "70", price: "0" }
    ]);
    assert.deepEqual(
      payload.profiles.delivery.tiers.map((t) => t.up_to),
      [10, 30]
    );
  });
});
