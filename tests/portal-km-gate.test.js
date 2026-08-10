"use strict";

const { describe, it } = require("node:test");
const assert = require("node:assert/strict");
const gate = require("../js/portal-km-gate.js");

describe("normalizeLabel", () => {
  it("strips accents used in hôte / bagage labels", () => {
    assert.equal(gate.normalizeLabel("Offre partenaire hôte"), "offre partenaire hote");
    assert.equal(gate.normalizeLabel("Bagage"), "bagage");
  });
});

describe("isHostBaggageKmConfig", () => {
  it("detects explicit host_partner_baggage preset", () => {
    assert.equal(
      gate.isHostBaggageKmConfig({
        preset: "host_partner_baggage_2026",
        profiles: { delivery: { label: "Standard" } }
      }),
      true
    );
  });

  it("detects hôte / bagage wording even without preset", () => {
    assert.equal(
      gate.isHostBaggageKmConfig({
        profiles: { delivery: { label: "Offre partenaire hôte" } }
      }),
      true
    );
    assert.equal(
      gate.isHostBaggageKmConfig({
        label: "Tarif bagage hôtel",
        profiles: { delivery: { label: "Distance" } }
      }),
      true
    );
  });

  it("ignores ordinary delivery configs", () => {
    assert.equal(
      gate.isHostBaggageKmConfig({
        label: "Grille km client",
        profiles: { delivery: { label: "Livraison" } }
      }),
      false
    );
  });
});

describe("isPortalKmPricingEnabled", () => {
  it("rejects configs without profiles", () => {
    assert.equal(gate.isPortalKmPricingEnabled(null), false);
    assert.equal(gate.isPortalKmPricingEnabled({ preset: "host_partner_baggage_2026" }), false);
  });

  it("keeps regular km pricing enabled", () => {
    assert.equal(
      gate.isPortalKmPricingEnabled({
        label: "Grille km",
        profiles: { delivery: { label: "Livraison", tiers: [] } }
      }),
      true
    );
  });

  it("hides host/baggage tariffs unless an explicit portal flag is true (regression 263d80e)", () => {
    const hostCfg = {
      preset: "host_partner_baggage_2026",
      profiles: { delivery: { label: "Offre partenaire hôte", tiers: [] } }
    };
    assert.equal(gate.isPortalKmPricingEnabled(hostCfg), false);
    assert.equal(
      gate.isPortalKmPricingEnabled(Object.assign({}, hostCfg, { portal_enabled: false })),
      false
    );
    assert.equal(
      gate.isPortalKmPricingEnabled(Object.assign({}, hostCfg, { portal_enabled: "true" })),
      false
    );
    assert.equal(
      gate.isPortalKmPricingEnabled(Object.assign({}, hostCfg, { portal_enabled: true })),
      true
    );
    assert.equal(
      gate.isPortalKmPricingEnabled(Object.assign({}, hostCfg, { show_in_portal: true })),
      true
    );
    assert.equal(
      gate.isPortalKmPricingEnabled(
        Object.assign({}, hostCfg, { enabled_for_client_portal: true })
      ),
      true
    );
  });
});
