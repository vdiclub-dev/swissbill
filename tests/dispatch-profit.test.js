"use strict";

const { describe, it } = require("node:test");
const assert = require("node:assert/strict");
const profit = require("../js/dispatch-profit.js");

describe("missionRevenue", () => {
  it("prefers explicit price_chf", () => {
    assert.equal(profit.missionRevenue({ price_chf: 42, service_type: "express", quantity: 3 }), 42);
  });

  it("falls back to service × quantity market prices", () => {
    assert.equal(profit.missionRevenue({ service_type: "express", quantity: 2 }), 50);
    assert.equal(profit.missionRevenue({ speed: "eco" }), 9);
  });
});

describe("calculateMissionCost", () => {
  it("uses only external carrier price for subcontracted missions", () => {
    assert.equal(
      profit.calculateMissionCost({
        external_carrier_name: "UPS",
        external_carrier_price: 18.5,
        distance_km: 100
      }),
      18.5
    );
  });

  it("combines km + time cost for internal missions", () => {
    const cost = profit.calculateMissionCost({ distance_km: 35 });
    // 35*0.25 + (35/35)*25 = 8.75 + 25 = 33.75
    assert.equal(cost, 33.75);
  });
});

describe("realRouteKm", () => {
  it("excludes external-carrier stops from the driven route", () => {
    const km = profit.realRouteKm([
      { distance_km: 12, external_carrier_name: "DHL", external_carrier_price: 20 },
      { distance_km: 10 }
    ]);
    assert.equal(km, 10);
  });

  it("builds a depot round-trip when coordinates are present", () => {
    const nearDepot = {
      delivery_lat: profit.DEPOT.lat + 0.01,
      delivery_lng: profit.DEPOT.lng + 0.01
    };
    const km = profit.realRouteKm([nearDepot]);
    assert.ok(km > 0);
    // Single stop: outbound ≈ return, so roughly 2× haversine depot→stop
    const oneWay = profit.haversine(
      profit.DEPOT.lat,
      profit.DEPOT.lng,
      nearDepot.delivery_lat,
      nearDepot.delivery_lng
    );
    assert.ok(Math.abs(km - oneWay * 2) < 0.001);
  });
});

describe("calculateTourProfit", () => {
  it("returns null for empty tours", () => {
    assert.equal(profit.calculateTourProfit([]), null);
    assert.equal(profit.calculateTourProfit(null), null);
  });

  it("skips fixed tour cost when every mission is external", () => {
    const result = profit.calculateTourProfit([
      {
        price_chf: 40,
        external_carrier_name: "Partner",
        external_carrier_price: 22
      },
      {
        price_chf: 30,
        external_carrier_name: "Partner",
        external_carrier_price: 18
      }
    ]);
    assert.equal(result.revenue, 70);
    assert.equal(result.cost, 40); // 22+18, no FIXED_COST, no km
    assert.equal(result.profit, 30);
    assert.equal(result.km, 0);
  });

  it("includes fixed cost + route km for internal missions", () => {
    const result = profit.calculateTourProfit([
      { price_chf: 100, distance_km: 20 },
      { price_chf: 50, distance_km: 12 }
    ]);
    // km = 20+12 = 32; cost = 20 + 32*0.25 + (32/35)*25 = 20 + 8 + 22.857...
    assert.equal(result.revenue, 150);
    assert.equal(result.km, 32);
    assert.ok(result.cost > profit.FIXED_COST);
    assert.equal(result.missionCount, 2);
  });
});

describe("suggestPrice / profitClass", () => {
  it("never suggests below the fallback market price", () => {
    const suggested = profit.suggestPrice(
      { distance_km: 1, service_type: "standard", quantity: 1 },
      { km: 100, missionCount: 20 }
    );
    assert.ok(suggested >= profit.FALLBACK_PRICE.standard);
  });

  it("classifies margins for badge styling", () => {
    assert.equal(profit.profitClass(40), "profit-good");
    assert.equal(profit.profitClass(10), "profit-ok");
    assert.equal(profit.profitClass(-5), "profit-bad");
  });
});
