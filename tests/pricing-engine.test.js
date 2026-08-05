"use strict";

const { describe, it } = require("node:test");
const assert = require("node:assert/strict");
const pricing = require("../client/js/pricing-engine.js");

const RULES = [
  {
    id: "eco-light",
    tariff_code: "ECO",
    service_level: "eco_48h",
    min_weight_kg: 0,
    max_weight_kg: 12,
    min_parcel_count: 1,
    max_parcel_count: 10,
    base_price_chf: 5,
    price_per_parcel_chf: 4.5,
    price_per_kg_chf: 0.8,
    included_km: 20,
    extra_km_price_chf: 1.2,
    fuel_surcharge_percent: 10,
    discount_percent: 0,
    urgent_surcharge_chf: 15,
    night_surcharge_chf: 8
  },
  {
    id: "eco-heavy",
    tariff_code: "ECO",
    service_level: "eco_48h",
    min_weight_kg: 12.01,
    max_weight_kg: 30,
    min_parcel_count: 1,
    max_parcel_count: null,
    base_price_chf: 9,
    price_per_parcel_chf: 4.5,
    price_per_kg_chf: 0.5,
    included_km: 20,
    extra_km_price_chf: 1.2,
    fuel_surcharge_percent: 0,
    discount_percent: 5
  },
  {
    id: "express",
    tariff_code: "EXP",
    service_level: "urgent_24h",
    min_weight_kg: 0,
    max_weight_kg: null,
    min_parcel_count: 1,
    max_parcel_count: null,
    base_price_chf: 12,
    price_per_parcel_chf: 0,
    price_per_kg_chf: 0,
    urgent_surcharge_chf: 20,
    fuel_surcharge_percent: 0,
    discount_percent: 0
  }
];

describe("selectTariffRule", () => {
  it("matches tariff code and weight band", () => {
    const rule = pricing.selectTariffRule(
      { tariff_code: "ECO", service_level: "eco_48h", weight_kg: 8, parcel_count: 1 },
      RULES
    );
    assert.equal(rule.id, "eco-light");
  });

  it("selects heavier band when weight crosses threshold", () => {
    const rule = pricing.selectTariffRule(
      { tariff_code: "eco", service_level: "eco_48h", weight_kg: 15, parcel_count: 2 },
      RULES
    );
    assert.equal(rule.id, "eco-heavy");
  });

  it("rejects rules outside parcel count range", () => {
    const rule = pricing.selectTariffRule(
      { tariff_code: "ECO", service_level: "eco_48h", weight_kg: 5, parcel_count: 20 },
      RULES
    );
    assert.equal(rule, null);
  });

  it("normalizes accented / spaced tariff codes", () => {
    const rule = pricing.selectTariffRule(
      { tariff_code: " é x p ", service_level: "urgent_24h", weight_kg: 3, parcel_count: 1 },
      RULES
    );
    assert.equal(rule.id, "express");
  });
});

describe("calculateOrderPrice", () => {
  it("marks missing rules as needs_review", () => {
    const result = pricing.calculateOrderPrice({ parcel_count: 1, weight_kg: 2 }, null);
    assert.equal(result.pricing_status, "needs_review");
    assert.equal(result.total_price_chf, null);
  });

  it("sums base + parcels + weight + extra km + fuel", () => {
    const rule = RULES[0];
    const result = pricing.calculateOrderPrice(
      { parcel_count: 2, weight_kg: 5, distance_km: 30, service_level: "eco_48h" },
      rule
    );
    // base 5 + parcels 9 + weight 4 + kmExtra (10*1.2=12) = 30; fuel 10% = 3; total 33
    assert.equal(result.pricing_status, "calculated");
    assert.equal(result.total_price_chf, 33);
    assert.equal(result.parts.kmExtra, 12);
    assert.equal(result.parts.fuel, 3);
  });

  it("applies urgent surcharge and special options", () => {
    const rule = RULES[2];
    const result = pricing.calculateOrderPrice(
      {
        parcel_count: 1,
        weight_kg: 2,
        service_level: "urgent_24h",
        special_option_code: "ETAGE",
        special_options: [{ code: "ETAGE", label: "Étage", amount_chf: 12 }]
      },
      rule
    );
    // 12 base + 20 urgent + 12 option = 44
    assert.equal(result.total_price_chf, 44);
    assert.equal(result.parts.specialOption, 12);
    assert.equal(result.parts.surcharges, 20);
  });

  it("applies discount percent after fuel", () => {
    const rule = RULES[1];
    const result = pricing.calculateOrderPrice(
      { parcel_count: 1, weight_kg: 20, distance_km: 20, service_level: "eco_48h" },
      rule
    );
    // base 9 + parcel 4.5 + weight 10 + km 0 = 23.5; fuel 0; discount 5% = 1.175; total 22.33
    assert.equal(result.total_price_chf, 22.33);
  });
});

describe("calculateFuelSurcharge", () => {
  it("handles non-numeric inputs as zero", () => {
    assert.equal(pricing.calculateFuelSurcharge("x", 10), 0);
    assert.equal(pricing.calculateFuelSurcharge(100, null), 0);
    assert.equal(pricing.calculateFuelSurcharge(100, 8.5), 8.5);
  });
});
