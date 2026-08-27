"use strict";

const { describe, it } = require("node:test");
const assert = require("node:assert/strict");
const s = require("../js/depots-clients-stats.js");

const NOW = new Date(2026, 7, 27, 12, 0, 0); // 27 Aug 2026 local

describe("normalizeOrder field resolution", () => {
  it("picks first non-empty date / price / client / parcels aliases", () => {
    const o = s.normalizeOrder({
      date_depot: "2026-08-20",
      prix_chf: "42.5",
      entreprise_id: "c1",
      nombre_colis: "3"
    });
    assert.equal(o._day, "2026-08-20");
    assert.equal(o._price, 42.5);
    assert.equal(o._client_key, "c1");
    assert.equal(o._parcels, 3);
  });

  it("falls back to name-based client key and defaults parcels to 1", () => {
    const o = s.normalizeOrder({
      created_at: "2026-08-01T10:00:00.000Z",
      montant: 10,
      company_name: "Acme SA",
      qty: 0
    });
    assert.equal(o._client_key, "name:Acme SA");
    assert.equal(o._parcels, 1);
    assert.equal(o._price, 10);
  });

  it("prefers pickup_date over created_at", () => {
    const o = s.normalizeOrder({
      pickup_date: "2026-08-15",
      created_at: "2026-01-01T00:00:00.000Z",
      price: 1
    });
    assert.equal(o._day, "2026-08-15");
  });
});

describe("inRange period windows", () => {
  const mid = s.normalizeOrder({ pickup_date: "2026-08-25", price: 1 });
  const old = s.normalizeOrder({ pickup_date: "2026-07-01", price: 1 });
  const today = s.normalizeOrder({ pickup_date: "2026-08-27", price: 1 });

  it("includes last 7 / 30 days and excludes older", () => {
    assert.equal(s.inRange(mid, "7", NOW), true);
    assert.equal(s.inRange(old, "7", NOW), false);
    assert.equal(s.inRange(old, "30", NOW), false);
    assert.equal(s.inRange(today, "30", NOW), true);
  });

  it("supports month / year / all and rejects undated outside all", () => {
    const undated = s.normalizeOrder({ price: 5 });
    assert.equal(s.inRange(mid, "month", NOW), true);
    assert.equal(s.inRange(old, "month", NOW), false);
    assert.equal(s.inRange(old, "year", NOW), true);
    assert.equal(s.inRange(undated, "all", NOW), true);
    assert.equal(s.inRange(undated, "30", NOW), false);
  });
});

describe("dailyRows / clientRows aggregation", () => {
  const clients = [
    s.normalizeClient({ id: "c1", company_name: "Alpha" }),
    s.normalizeClient({ id: "c2", nom: "Beta" })
  ];
  const orders = [
    s.normalizeOrder({
      pickup_date: "2026-08-20",
      client_id: "c1",
      price_chf: 100,
      parcel_count: 2
    }),
    s.normalizeOrder({
      pickup_date: "2026-08-20",
      client_id: "c2",
      price_chf: 50,
      parcel_count: 5
    }),
    s.normalizeOrder({
      pickup_date: "2026-08-25",
      client_id: "c1",
      price_chf: 20,
      parcel_count: 1
    })
  ];

  it("builds daily revenue with top client by parcels", () => {
    const days = s.dailyRows(orders, clients);
    assert.equal(days.length, 2);
    assert.equal(days[0].day, "2026-08-25");
    assert.equal(days[1].day, "2026-08-20");
    assert.equal(days[1].revenue, 150);
    assert.equal(days[1].parcels, 7);
    assert.equal(days[1].topClient, "Beta");
    assert.equal(days[1].clients, 2);
  });

  it("ranks clients by revenue then parcels", () => {
    const rows = s.clientRows(orders, clients);
    assert.equal(rows[0].name, "Alpha");
    assert.equal(rows[0].revenue, 120);
    assert.equal(rows[0].avg, 60);
    assert.equal(rows[0].latest, "2026-08-25");
    assert.equal(rows[1].name, "Beta");
  });

  it("filters by period and accent-insensitive search", () => {
    const filtered = s.filterOrders(orders, {
      clients,
      period: "7",
      now: NOW,
      search: "ALPHÀ"
    });
    // Aug 25 is in the last 7 days from Aug 27; Aug 20 is not.
    assert.equal(filtered.length, 1);
    assert.equal(filtered[0]._client_key, "c1");
    assert.equal(filtered[0]._day, "2026-08-25");
  });
});
