"use strict";

const { describe, it } = require("node:test");
const assert = require("node:assert/strict");
const brimot = require("../brimot-ai-tool/common.js");

const CFG = Object.assign({}, brimot.DEFAULT_CONFIG);

describe("computeEstimate", () => {
  it("computes a standard auto quote with provided config (no localStorage)", () => {
    const result = brimot.computeEstimate(
      { surfaceM2: 48, cleaningType: "standard", calcMode: "auto" },
      CFG
    );
    // 48 / 24 = 2h * 65 = 130
    assert.equal(result.breakdown.baseAmount, 130);
    assert.equal(result.breakdown.subtotal, 130);
    assert.equal(result.breakdown.total, 130);
  });

  it("stacks urgent + weekend majorations on the subtotal", () => {
    const result = brimot.computeEstimate(
      {
        surfaceM2: 48,
        cleaningType: "standard",
        calcMode: "auto",
        urgent: true,
        weekend: true
      },
      CFG
    );
    // majoration 0.3 + 0.25 = 0.55 → 130 * 0.55 = 71.5 → total 201.5
    assert.equal(result.breakdown.majorationRate, 0.55);
    assert.equal(result.breakdown.majorationAmount, 71.5);
    assert.equal(result.breakdown.total, 201.5);
    assert.equal(result.breakdown.majorations.length, 2);
  });

  it("bills travel km and skips windows fee for windows_storefront type", () => {
    const withWindows = brimot.computeEstimate(
      {
        surfaceM2: 20,
        cleaningType: "standard",
        windows: true,
        travelKm: 10
      },
      CFG
    );
    assert.ok(withWindows.breakdown.windowsAmount > 0);
    assert.equal(withWindows.breakdown.travelAmount, 12);

    const storefront = brimot.computeEstimate(
      {
        surfaceM2: 20,
        cleaningType: "windows_storefront",
        windows: true,
        travelKm: 0
      },
      CFG
    );
    assert.equal(storefront.breakdown.windowsAmount, 0);
  });

  it("uses bulkyWasteFlat as a floor for débarras", () => {
    const small = brimot.computeEstimate(
      { surfaceM2: 10, cleaningType: "standard", bulkyWaste: true },
      CFG
    );
    // max(120, 10*1.4) = 120
    assert.equal(small.breakdown.bulkyAmount, 120);
  });
});
