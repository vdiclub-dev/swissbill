"use strict";

const { describe, it } = require("node:test");
const assert = require("node:assert/strict");
const m = require("../js/analytics-metrics.js");

describe("orderCost / orderPrice", () => {
  it("uses explicit cost fields when non-zero", () => {
    assert.equal(m.orderCost({ estimated_cost: 42 }), 42);
    assert.equal(m.orderCost({ estimated_cost_chf: 10 }), 10);
    assert.equal(m.orderCost({ cost_chf: 7.5 }), 7.5);
  });

  it("falls back to distance×0.85 + 6.5 when cost missing or zero", () => {
    assert.equal(m.COST_PER_KM, 0.85);
    assert.equal(m.COST_BASE, 6.5);
    assert.equal(m.orderCost({ distance_km: 100 }), 100 * 0.85 + 6.5);
    assert.equal(m.orderCost({ km: 10 }), 10 * 0.85 + 6.5);
    // production || treats explicit 0 as missing
    assert.equal(m.orderCost({ estimated_cost: 0, distance_km: 20 }), 20 * 0.85 + 6.5);
    assert.equal(m.orderCost({}), 6.5);
  });

  it("resolves heterogeneous price field names", () => {
    assert.equal(m.orderPrice({ price_chf: 12 }), 12);
    assert.equal(m.orderPrice({ total_estimated_price_chf: 9 }), 9);
    assert.equal(m.orderPrice({ prix_chf: 3 }), 3);
    assert.equal(m.orderPrice({}), 0);
  });
});

describe("marginSummary", () => {
  it("aggregates revenue, cost, margin rate and low-margin alert", () => {
    const orders = [
      { price: 100, estimated_cost: 50, distance_km: 10 },
      { price_chf: 50, distance_km: 100 }
    ];
    // costs: 50 + (100*0.85+6.5)=141.5; revenue 150; rate low → alert
    const s = m.marginSummary(orders);
    assert.equal(s.revenue, 150);
    assert.ok(Math.abs(s.cost - 141.5) < 1e-9);
    assert.ok(Math.abs(s.margin - (150 - 141.5)) < 1e-9);
    assert.equal(s.lowMarginAlert, true);

    const healthy = m.marginSummary([
      { price: 200, estimated_cost: 50, distance_km: 5 }
    ]);
    assert.ok(healthy.marginRate > m.LOW_MARGIN_ALERT_PCT);
    assert.equal(healthy.lowMarginAlert, false);
  });

  it("does not alert when there is no km even if margin is low", () => {
    const s = m.marginSummary([{ price: 10, estimated_cost: 9, distance_km: 0 }]);
    assert.equal(s.totalKm, 0);
    assert.equal(s.lowMarginAlert, false);
  });
});

describe("buildForecast", () => {
  it("blends trailing months with current-month run-rate", () => {
    const now = new Date(2026, 7, 15); // 15 Aug 2026
    const orders = [];
    // May / Jun / Jul: 100, 100, 100 orders @ CHF 10
    for (const month of [4, 5, 6]) {
      for (let i = 0; i < 100; i++) {
        orders.push({
          created_at: new Date(2026, month, 10).toISOString(),
          price: 10
        });
      }
    }
    // August so far: 30 orders in 15 days → run-rate 62
    for (let i = 0; i < 30; i++) {
      orders.push({
        created_at: new Date(2026, 7, 5).toISOString(),
        price: 10
      });
    }

    const f = m.buildForecast(orders, now);
    // avgOrders=100, runRate=62 → round(100*0.65 + 62*0.35)=round(86.7)=87
    assert.equal(f.orders, 87);
    assert.equal(f.drivers, Math.max(1, Math.ceil(87 / 420)));
    assert.equal(f.vehicles, Math.max(1, Math.ceil(87 / 560)));
    assert.ok(f.revenue > 0);
  });

  it("floors drivers/vehicles at 1 even with empty history", () => {
    const f = m.buildForecast([], new Date(2026, 0, 1));
    assert.equal(f.orders, 0);
    assert.equal(f.drivers, 1);
    assert.equal(f.vehicles, 1);
    assert.equal(f.revenue, 0);
  });
});
