"use strict";

const { describe, it } = require("node:test");
const assert = require("node:assert/strict");
const loading = require("../js/parcel-loading-order.js");

const BASE = { base_lat: 46.8, base_lng: 6.74, nom: "Depot test" };

const NEAR = {
  id: "near",
  order_number: "LC-NEAR",
  delivery_address: "1 Rue Proche, Yverdon",
  destinataire_nom: "Client Near",
  delivery_lat: 46.81,
  delivery_lng: 6.75,
  quantity: 1,
  service_type: "eco"
};

const FAR = {
  id: "far",
  order_number: "LC-FAR",
  delivery_address: "99 Avenue Lointaine, Zurich",
  destinataire_nom: "Client Far",
  delivery_lat: 47.2,
  delivery_lng: 7.5,
  quantity: 2,
  service_type: "express"
};

const MID = {
  id: "mid",
  order_number: "LC-MID",
  delivery_address: "5 Place Centrale, Fribourg",
  destinataire_nom: "Client Mid",
  delivery_lat: 46.95,
  delivery_lng: 7.0,
  quantity: 1,
  stop_number: 1,
  delivery_time_from: "14:00",
  service_type: "prio"
};

describe("calculateLoadingOrder", () => {
  it("uses farthest-first delivery and reverse LIFO loading in regional mode", () => {
    const ordered = loading.calculateLoadingOrder([NEAR, FAR, MID], {
      route: BASE,
      mode: "regional"
    });
    assert.equal(ordered[0].id, "far");
    assert.equal(ordered[0].stop_number, 1);
    assert.equal(ordered[0].loading_order, 3);
    assert.equal(ordered[2].id, "near");
    assert.equal(ordered[2].loading_order, 1);
    // First loaded (loading_order 1) is the last delivery stop.
    assert.equal(ordered.find((o) => o.loading_order === 1).id, "near");
  });

  it("honors manual stop_number ordering", () => {
    const a = { id: "a", stop_number: 3, delivery_lat: 46.81, delivery_lng: 6.75 };
    const b = { id: "b", stop_number: 1, delivery_lat: 47.2, delivery_lng: 7.5 };
    const c = { id: "c", stop_number: 2, delivery_lat: 46.95, delivery_lng: 7.0 };
    const ordered = loading.calculateLoadingOrder([a, b, c], { mode: "manual", route: BASE });
    assert.deepEqual(
      ordered.map((o) => o.id),
      ["b", "c", "a"]
    );
    assert.deepEqual(
      ordered.map((o) => o.loading_order),
      [3, 2, 1]
    );
  });

  it("sorts urban / time_windows by delivery window start", () => {
    const late = { id: "late", delivery_time_from: "16:30", delivery_lat: 46.81, delivery_lng: 6.75 };
    const early = { id: "early", delivery_time_from: "09:15", delivery_lat: 47.2, delivery_lng: 7.5 };
    const ordered = loading.calculateLoadingOrder([late, early], {
      mode: "time_windows",
      route: BASE
    });
    assert.deepEqual(
      ordered.map((o) => o.id),
      ["early", "late"]
    );
  });

  it("maps known service types to display labels", () => {
    const ordered = loading.calculateLoadingOrder([FAR], { route: BASE });
    assert.equal(ordered[0].service_level, "Express");
  });
});

describe("groupParcelsByStop", () => {
  it("aggregates parcels by address + recipient and expands quantity", () => {
    const ordered = loading.calculateLoadingOrder([FAR, NEAR], { route: BASE });
    const groups = loading.groupParcelsByStop(ordered);
    const farGroup = groups.find((g) => g.orders.some((o) => o.id === "far"));
    assert.ok(farGroup);
    assert.equal(farGroup.totalParcels, 2);
    assert.equal(farGroup.parcels.length, 2);
    assert.equal(farGroup.parcels[0].parcel_id, "LC-FAR-01");
    assert.equal(farGroup.parcels[1].parcel_id, "LC-FAR-02");
  });
});

describe("quantity", () => {
  it("falls back to 1 for invalid quantities", () => {
    assert.equal(loading.quantity({ quantity: 0 }), 1);
    assert.equal(loading.quantity({ nb_colis: -2 }), 1);
    assert.equal(loading.quantity({ parcel_count: 4 }), 4);
  });
});
