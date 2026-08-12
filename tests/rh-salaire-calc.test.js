"use strict";

const { describe, it } = require("node:test");
const assert = require("node:assert/strict");
const sal = require("../js/rh-salaire-calc.js");

describe("fmtPctDuBrut", () => {
  it("formats effective % and guards zero brut", () => {
    assert.equal(sal.fmtPctDuBrut(5000, 265), "(5.3 % du brut)");
    assert.equal(sal.fmtPctDuBrut(0, 10), "(—)");
  });
});

describe("calcBrutHoraire", () => {
  it("stacks base, overtime uplift, and additive night/sunday/holiday supplements", () => {
    const r = sal.calcBrutHoraire({
      taux: 30,
      pctSupp: 25,
      pctNuit: 10,
      pctDim: 50,
      baseH: 100,
      suppH: 10,
      nuitH: 20,
      dimH: 8,
      ferH: 4
    });
    // base 3000; supp 10*30*1.25=375; nuit 20*30*0.10=60; dim 8*30*0.5=120; fer 4*30*0.5=60
    assert.equal(r.cBase, 3000);
    assert.equal(r.cSupp, 375);
    assert.equal(r.cNuit, 60);
    assert.equal(r.cDim, 120);
    assert.equal(r.cFer, 60);
    assert.equal(r.brutRounded, 3615);
  });

  it("treats missing inputs as zero", () => {
    assert.equal(sal.calcBrutHoraire({}).brutRounded, 0);
  });
});

describe("computeNetSalaire", () => {
  it("nets deductions and additions, and exposes % du brut labels", () => {
    const r = sal.computeNetSalaire({
      brut: 5000,
      avs: 265,
      ac: 55,
      lpp: 200,
      is: 100,
      autres: 0,
      alloc: 300,
      remb: 50,
      primes: 100
    });
    assert.equal(r.sumDed, 620);
    assert.equal(r.sumAj, 450);
    assert.equal(r.apresCharges, 4380);
    assert.equal(r.netRounded, 4830);
    assert.equal(r.pctAvs, "(5.3 % du brut)");
  });
});
