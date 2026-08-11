"use strict";

const { describe, it } = require("node:test");
const assert = require("node:assert/strict");
const portal = require("../js/portal-service-pricing.js");

describe("isKmPricedService", () => {
  it("detects delivery / pickup refs and labels", () => {
    assert.equal(portal.isKmPricedService("PEC-24", ""), true);
    assert.equal(portal.isKmPricedService("LEV", ""), true);
    assert.equal(portal.isKmPricedService("LIVR-10", ""), true);
    assert.equal(portal.isKmPricedService("VINO24", "Livraison vin"), true);
    assert.equal(portal.isKmPricedService("OPT_NUIT", "Nuit"), false);
    assert.equal(portal.isKmPricedService("STD", "Standard local"), false);
  });
});

describe("resolveKmProfileKey", () => {
  const config = {
    pickup_profile: "host_pickup",
    delivery_profile: "host_delivery",
    default_profile: "host_pickup"
  };

  it("routes prise-en-charge services to the pickup profile", () => {
    assert.equal(
      portal.resolveKmProfileKey(config, [
        { ref: "LEV-S", label: "Prise en charge" }
      ]),
      "host_pickup"
    );
  });

  it("routes livraison services to the delivery profile", () => {
    assert.equal(
      portal.resolveKmProfileKey(config, [{ ref: "PEC", label: "Livraison" }]),
      "host_delivery"
    );
  });

  it("returns null when no km service is selected", () => {
    assert.equal(
      portal.resolveKmProfileKey(config, [{ ref: "OPT_ASS", label: "Assurance" }]),
      null
    );
  });
});

describe("resolveNightSupplement", () => {
  it("applies client suppl_nuit_chf when toggle is on and no NUIT option", () => {
    assert.equal(
      portal.resolveNightSupplement({
        nightDelivery: true,
        products: [{ ref: "OPT_ASS", nom: "Assurance" }],
        supplNuitChf: 30
      }),
      30
    );
  });

  it("defaults to 25 when suppl is missing", () => {
    assert.equal(
      portal.resolveNightSupplement({
        nightDelivery: true,
        products: [],
        supplNuitChf: null
      }),
      25
    );
  });

  it("does not double-bill when OPT_NUIT is already selected", () => {
    assert.equal(
      portal.resolveNightSupplement({
        nightDelivery: true,
        products: [{ ref: "OPT_NUIT", nom: "Livraison de nuit" }],
        supplNuitChf: 30
      }),
      0
    );
  });

  it("returns 0 when night toggle is off", () => {
    assert.equal(
      portal.resolveNightSupplement({
        nightDelivery: false,
        products: [],
        supplNuitChf: 30
      }),
      0
    );
  });
});
