"use strict";

const { describe, it } = require("node:test");
const assert = require("node:assert/strict");
const sim = require("../brimot-ai-tool/vehicle-sim-compute.js");

describe("normalizeState", () => {
  it("clamps days, months, km bases, and target margin", () => {
    const s = sim.normalizeState({
      daysPerMonth: 0,
      monthsPerYear: 40,
      maintenanceKm: 0,
      tiresKm: -5,
      targetMarginRate: 120,
      grossSalary: "5000"
    });
    assert.equal(s.daysPerMonth, 1);
    assert.equal(s.monthsPerYear, 12);
    assert.equal(s.maintenanceKm, 1);
    assert.equal(s.tiresKm, 1);
    assert.equal(s.targetMarginRate, 95);
    assert.equal(s.grossSalary, 5000);
  });
});

describe("compute", () => {
  it("computes charged salary and social rate from defaults", () => {
    const r = sim.compute(sim.DEFAULTS);
    const expectedSocial =
      sim.DEFAULTS.extraSocialRate +
      sim.DEFAULTS.avsRate +
      sim.DEFAULTS.unemploymentRate +
      sim.DEFAULTS.lppRate +
      sim.DEFAULTS.vacationRate;
    assert.equal(r.totalSocialRate, expectedSocial);
    assert.ok(Math.abs(r.chargedSalaryMonthly - 5000 * (1 + expectedSocial / 100)) < 1e-9);
    assert.equal(r.daysPerYear, 22 * 12);
  });

  it("derives cost/km, cost/day, break-even and target margin price", () => {
    const r = sim.compute({
      daysPerMonth: 20,
      monthsPerYear: 12,
      grossSalary: 4000,
      extraSocialRate: 0,
      avsRate: 0,
      unemploymentRate: 0,
      lppRate: 0,
      vacationRate: 0,
      kmPerDay: 100,
      leasingMonthly: 0,
      vehicleInsuranceYearly: 0,
      companyInsuranceYearly: 0,
      taxYearly: 0,
      vignetteYearly: 0,
      maintenanceCost: 1000,
      maintenanceKm: 10000,
      tiresCost: 500,
      tiresKm: 10000,
      dieselPrice: 2,
      consumptionPer100: 10,
      parcelsPerDay: 50,
      pricePerParcel: 5,
      targetMarginRate: 20,
      otherDailyCosts: 10
    });

    // salary daily = 4000/20 = 200; fixed vehicle = 0; diesel/km = 0.2;
    // maint/km = 0.1; tires/km = 0.05 → variable = 0.35; cost/day = 200 + 35 + 10 = 245
    assert.ok(Math.abs(r.dieselPerKm - 0.2) < 1e-12);
    assert.ok(Math.abs(r.variablePerKm - 0.35) < 1e-12);
    assert.ok(Math.abs(r.costPerDay - 245) < 1e-9);
    assert.ok(Math.abs(r.costPerKm - 2.45) < 1e-9);
    assert.ok(Math.abs(r.costPerParcel - 4.9) < 1e-9);
    assert.ok(Math.abs(r.revenuePerDay - 250) < 1e-9);
    assert.ok(Math.abs(r.profitPerDay - 5) < 1e-9);
    assert.ok(Math.abs(r.breakEvenPricePerParcel - 4.9) < 1e-9);
    assert.ok(Math.abs(r.targetRevenuePerDay - 245 / 0.8) < 1e-9);
    assert.ok(Math.abs(r.targetPricePerParcel - 245 / 0.8 / 50) < 1e-9);
  });

  it("returns zero costPerKm and parcel metrics when denominators are zero", () => {
    const r = sim.compute({
      kmPerDay: 0,
      parcelsPerDay: 0,
      daysPerMonth: 22,
      monthsPerYear: 12,
      grossSalary: 0,
      extraSocialRate: 0,
      avsRate: 0,
      unemploymentRate: 0,
      lppRate: 0,
      vacationRate: 0,
      leasingMonthly: 0,
      vehicleInsuranceYearly: 0,
      companyInsuranceYearly: 0,
      taxYearly: 0,
      vignetteYearly: 0,
      maintenanceCost: 0,
      maintenanceKm: 1,
      tiresCost: 0,
      tiresKm: 1,
      dieselPrice: 0,
      consumptionPer100: 0,
      pricePerParcel: 0,
      targetMarginRate: 0,
      otherDailyCosts: 0
    });
    assert.equal(r.costPerKm, 0);
    assert.equal(r.costPerParcel, 0);
    assert.equal(r.breakEvenPricePerParcel, 0);
    assert.equal(r.targetPricePerParcel, 0);
    assert.equal(r.revenuePerDay, 0);
  });
});
