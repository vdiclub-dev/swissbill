"use strict";

const { describe, it } = require("node:test");
const assert = require("node:assert/strict");
const codes = require("../js/access-code.js");

describe("normalizeAccessCode", () => {
  it("uppercases, strips junk, and caps at 8 chars", () => {
    assert.equal(codes.normalizeAccessCode(" clt-7290 "), "CLT-7290");
    assert.equal(codes.normalizeAccessCode("ab12!!"), "AB12");
    assert.equal(codes.normalizeAccessCode("ABCDEFGHIJ"), "ABCDEFGH");
    assert.equal(codes.normalizeAccessCode("code@#1"), "CODE1");
  });

  it("tolerates empty / null input", () => {
    assert.equal(codes.normalizeAccessCode(""), "");
    assert.equal(codes.normalizeAccessCode(null), "");
  });
});

describe("looksLikeAccessCode", () => {
  it("accepts portal codes and CLT-#### style", () => {
    assert.equal(codes.looksLikeAccessCode("AB12"), true);
    assert.equal(codes.looksLikeAccessCode("CLT-7290"), true);
    assert.equal(codes.looksLikeAccessCode("--"), false);
    assert.equal(codes.looksLikeAccessCode(""), false);
  });
});
