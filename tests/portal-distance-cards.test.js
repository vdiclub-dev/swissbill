"use strict";

const { describe, it } = require("node:test");
const assert = require("node:assert/strict");
const cards = require("../js/portal-distance-cards.js");

describe("shouldShowDistanceTariffCards", () => {
  it("is hidden by default (km_only / baggage portals without explicit flag)", () => {
    assert.equal(
      cards.shouldShowDistanceTariffCards({
        config: { km_only: true, default_profile: "delivery" },
        profile: { km_only: true, mode: "fixed_tier" }
      }),
      false
    );
  });

  it("shows cards when config or profile sets an explicit flag", () => {
    assert.equal(
      cards.shouldShowDistanceTariffCards({
        config: { show_tariff_cards: true },
        profile: {}
      }),
      true
    );
    assert.equal(
      cards.shouldShowDistanceTariffCards({
        config: {},
        profile: { show_cards: true }
      }),
      true
    );
    assert.equal(
      cards.shouldShowDistanceTariffCards({
        config: { display_tariff_cards: true },
        profile: {}
      }),
      true
    );
  });

  it("ignores truthy non-boolean flags", () => {
    assert.equal(
      cards.shouldShowDistanceTariffCards({
        config: { show_tariff_cards: "yes" },
        profile: { show_cards: 1 }
      }),
      false
    );
  });
});

describe("normalizeDistanceCards", () => {
  it("maps tiers to priced cards with inferred from ranges", () => {
    const normalized = cards.normalizeDistanceCards({
      tiers: [
        { up_to: 10, fixed_price_chf: 15 },
        { from: 10, up_to: 30, amount: 25 },
        { up_to: 80, price: 40 }
      ]
    });
    assert.equal(normalized.length, 3);
    assert.equal(normalized[0].from, 0);
    assert.equal(normalized[0].up_to, 10);
    assert.equal(normalized[0].price, 15);
    assert.equal(normalized[0].label, "Même ville ou zone proche");
    assert.equal(normalized[1].from, 10);
    assert.equal(normalized[1].price, 25);
    assert.equal(normalized[2].price, 40);
  });

  it("drops zero/negative prices and sorts by up_to", () => {
    const normalized = cards.normalizeDistanceCards({
      tiers: [
        { up_to: 50, price: 30 },
        { up_to: 10, price: 0 },
        { up_to: 20, rate: 18 }
      ]
    });
    assert.deepEqual(
      normalized.map((c) => c.up_to),
      [20, 50]
    );
  });

  it("returns empty list for missing tiers", () => {
    assert.deepEqual(cards.normalizeDistanceCards(null), []);
    assert.deepEqual(cards.normalizeDistanceCards({}), []);
  });
});
