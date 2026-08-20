"use strict";

const { describe, it } = require("node:test");
const assert = require("node:assert/strict");
const fx = require("../js/devis-pricing.js");

const SETTINGS = { pricing: fx.DEFAULT_PRICING, ai: fx.DEFAULT_AI };

function baseOrder(overrides) {
  return Object.assign(
    {
      tariff_family: "standard",
      weight_kg: 5,
      distance_km: 0,
      floors: 0,
      extra_stops: 0,
      packages_per_day: 1,
      working_days_per_month: 20,
      service_level: "eco",
      package_type: "colis",
      options: {}
    },
    overrides || {}
  );
}

describe("getPricingTable", () => {
  it("selects vinologue family and falls back to standard", () => {
    assert.equal(fx.getPricingTable(SETTINGS, "vinologue").forfait_0_30, 22);
    assert.equal(fx.getPricingTable(SETTINGS, "unknown").weight_0_2, 8.5);
  });
});

describe("calculateBasePrice", () => {
  it("uses weight bands at 2 / 10 / 30 edges", () => {
    assert.equal(fx.calculateBasePrice(baseOrder({ weight_kg: 2 }), SETTINGS).total, 8.5);
    assert.equal(fx.calculateBasePrice(baseOrder({ weight_kg: 2.1 }), SETTINGS).total, 11.5);
    assert.equal(fx.calculateBasePrice(baseOrder({ weight_kg: 10 }), SETTINGS).total, 11.5);
    assert.equal(fx.calculateBasePrice(baseOrder({ weight_kg: 10.1 }), SETTINGS).total, 20.5);
    assert.equal(fx.calculateBasePrice(baseOrder({ weight_kg: 30 }), SETTINGS).total, 20.5);
  });

  it("adds over-30kg surcharge using max(distance_rate*0.25, 0.4)", () => {
    // distance_rate 1.5 → 0.375 → floored to 0.4 per kg over 30
    const r = fx.calculateBasePrice(baseOrder({ weight_kg: 32 }), SETTINGS);
    assert.equal(r.total, 29.8); // 29 + 2*0.4
  });

  it("applies forfait 0–30 and optional pickup forfait", () => {
    const solo = fx.calculateBasePrice(
      baseOrder({ weight_kg: 20, options: { use_forfait_0_30: true } }),
      SETTINGS
    );
    assert.equal(solo.total, 18);
    const withPickup = fx.calculateBasePrice(
      baseOrder({
        weight_kg: 20,
        options: { use_forfait_0_30: true, include_pickup_0_30: true }
      }),
      SETTINGS
    );
    assert.equal(withPickup.total, 36);
  });

  it("ignores forfait when weight exceeds 30 kg", () => {
    const r = fx.calculateBasePrice(
      baseOrder({ weight_kg: 31, options: { use_forfait_0_30: true } }),
      SETTINGS
    );
    assert.equal(r.total, 29.4); // 29 + 0.4
  });

  it("stacks distance, floors, stops, service and option surcharges", () => {
    const r = fx.calculateBasePrice(
      baseOrder({
        weight_kg: 1,
        distance_km: 10,
        floors: 2,
        extra_stops: 1,
        service_level: "express",
        package_type: "wine",
        options: { call_before: true, night: true, fragile: true, weekend: true, cod: true }
      }),
      SETTINGS
    );
    // 8.5 + 15 + 2 + 3 + 5 + 2 + 4 + 25 + 6 + 8 + 5 = 83.5
    assert.equal(r.total, 83.5);
    assert.equal(r.breakdown.length, 11);
  });

  it("applies combined-tour discount then floors at zero", () => {
    const r = fx.calculateBasePrice(
      baseOrder({
        weight_kg: 1,
        options: { combined: true }
      }),
      SETTINGS
    );
    // 8.5 - 8% = 7.82
    assert.equal(r.total, 7.82);
    assert.equal(r.breakdown.at(-1).amount, -0.68);
  });

  it("computes daily and monthly revenue from packages/days", () => {
    const r = fx.calculateBasePrice(
      baseOrder({
        weight_kg: 1,
        packages_per_day: 3,
        working_days_per_month: 22
      }),
      SETTINGS
    );
    assert.equal(r.total, 8.5);
    assert.equal(r.dailyRevenue, 25.5);
    assert.equal(r.monthlyRevenue, 561);
  });
});

describe("buildAiFallback", () => {
  it("raises price for urgent + long distance + night within caps", () => {
    const base = { total: 100 };
    const advice = fx.buildAiFallback(
      baseOrder({
        service_level: "urgent",
        distance_km: 40,
        options: { night: true }
      }),
      base,
      { ai: SETTINGS.ai }
    );
    // 6 + 4 + 4 = 14, under markup cap 15
    assert.equal(advice.adjustment_percent, 14);
    assert.equal(advice.recommended_price, 114);
    assert.equal(advice.source, "heuristic_fallback");
    assert.ok(advice.confidence > 0.62);
  });

  it("caps adjustment by client markup/discount limits", () => {
    const high = fx.buildAiFallback(
      baseOrder({ service_level: "super_urgent", distance_km: 50, options: { weekend: true } }),
      { total: 100 },
      { ai: SETTINGS.ai, client: { markup_cap_percent: 5 } }
    );
    assert.equal(high.adjustment_percent, 5);
    assert.equal(high.recommended_price, 105);

    const low = fx.buildAiFallback(
      baseOrder({ options: { combined: true } }),
      { total: 100 },
      {
        ai: SETTINGS.ai,
        client: { ai_sensitivity: "conversion_first", discount_cap_percent: 2 }
      }
    );
    // combined -3 + conversion -2 = -5 → capped to -2
    assert.equal(low.adjustment_percent, -2);
    assert.equal(low.recommended_price, 98);
  });

  it("uses margin_first sensitivity and neutral fallback message", () => {
    const advice = fx.buildAiFallback(
      baseOrder({}),
      { total: 50 },
      { ai: SETTINGS.ai, client: { ai_sensitivity: "margin_first" } }
    );
    assert.equal(advice.adjustment_percent, 2);
    assert.equal(advice.recommended_price, 51);
    assert.match(advice.summary, /hausse/i);

    const neutral = fx.buildAiFallback(baseOrder({}), { total: 50 }, { ai: SETTINGS.ai });
    assert.equal(neutral.adjustment_percent, 0);
    assert.equal(neutral.recommended_price, 50);
    assert.match(neutral.summary, /aligné|aligne/i);
    assert.equal(neutral.reasons.length, 1);
  });
});
