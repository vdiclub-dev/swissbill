"use strict";

const { describe, it } = require("node:test");
const assert = require("node:assert/strict");
const ttc = require("../js/order-ttc.js");

describe("calcTtc", () => {
  it("applies percent TVA and rounds to 2 decimals", () => {
    assert.equal(ttc.calcTtc(100, 8.1), 108.1);
    assert.equal(ttc.calcTtc(33.33, 8.1), 36.03);
  });

  it("treats missing inputs as zero", () => {
    assert.equal(ttc.calcTtc(null, 8.1), 0);
    assert.equal(ttc.calcTtc(50, null), 50);
  });
});
